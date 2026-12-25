import * as T from 'three'
import {coachkit,steel,mix,hump,wave,ease,at,blend,honeycomb,marking,roadWindow,lampGlass,lampHousing,roundGrid,roadDuct,tailVane,roofScoop,flankDuct,lightPipe,panelOutlets} from './coachkit.js'

const body=[
  [-2.361,0.859,0.472,0.538,0.074],[-2.239,0.914,0.531,0.598,0.069],[-1.969,0.968,0.596,0.734,0.072],
  [-1.631,0.999,0.661,0.823,0.067],[-1.352,1.004,0.693,0.848,0.076],[-1.056,0.975,0.739,0.814,0.071],
  [-0.676,0.932,0.757,0.771,0.076],[-0.249,0.91,0.767,0.768,0.077],[0.243,0.921,0.787,0.782,0.068],
  [0.638,0.969,0.802,0.836,0.079],[1.034,1.003,0.835,0.931,0.085],[1.352,1.015,0.861,0.967,0.078],
  [1.775,0.997,0.873,0.929,0.076],[2.051,0.966,0.855,0.891,0.078],[2.277,0.919,0.838,0.853,0.079],[2.486,0.839,0.831,0.826,0.087]
]
const canopy=[
  [-1.181,0.694,0.704],[-0.983,0.815,0.68],[-0.719,0.977,0.63],[-0.471,1.084,0.583],[-0.239,1.139,0.562],
  [0.036,1.159,0.559],[0.298,1.143,0.561],[0.536,1.086,0.574],[0.819,1.021,0.569],[1.191,0.948,0.551],
  [1.531,0.901,0.512],[1.892,0.848,0.483]
]

export function jeskoCover(axle,side,depth,rest){
  const shell=steel(0x616469,0.582,0.283),rim=steel(0x181b20,0.612,0.268),amber=steel(0xf58322,0.337,0.256)
  const profile=[[0.115,0.029],[0.122,0.035],[0.131,0.037],[0.175,0.034],[0.209,0.038],[0.241,0.042],[0.251,0.044],[0.263,0.042]]
  const scale=rest/0.3642
  const surface=new T.Mesh(new T.LatheGeometry(profile.map(([radial,push])=>new T.Vector2(radial*scale,push)),96),shell)
  surface.rotation.z=-side*Math.PI/2;surface.position.x=side*depth/2;axle.add(surface)
  for(const [size,level,material] of [[0.042,0.047,amber],[0.124,0.038,rim],[0.252,0.045,rim],[0.263,0.042,rim]]){
    const ring=new T.Mesh(new T.TorusGeometry(size*scale,0.0027,7,89),material)
    ring.rotation.y=Math.PI/2;ring.position.x=side*(depth/2+level);axle.add(ring)
  }
  const hub=new T.Mesh(new T.CylinderGeometry(0.029,0.033,0.016,12),amber)
  hub.rotation.z=-side*Math.PI/2;hub.position.x=side*(depth/2+0.046);axle.add(hub)
  for(let slot=0;slot<5;slot++){
    const angle=Math.PI*2*slot/5
    for(const [width,level,material] of [[0.022,0.043,rim],[0.004,0.05,shell]]){
      const fin=new T.Mesh(new T.BoxGeometry(0.012,0.221*scale,width),material)
      fin.position.set(side*(depth/2+level),0.154*Math.cos(angle)*scale,0.154*Math.sin(angle)*scale)
      fin.rotation.x=angle;axle.add(fin)
    }
  }
}

const windowUV=(along,ratio)=>[mix(-0.286-0.809*ratio+0.077*ratio**7,0.284+0.474*ratio-0.073*ratio**7,along),mix(0.047,0.942-0.184*along**6,ratio)]
const windscreen=-0.846,firewall=0.572
const cabinWidth=depth=>0.912-0.183*ease((depth-0.641)/0.78)
export function jesko(config){
  const {paint,glass,black,white,red,silver,low}=config
  const kit=coachkit(config,{body,floor:0.105,front:0.204,back:0.229,tailRoll:.017,
    quarterOutlets(panel,profile,tools,side){
      const shape=(along,down)=>{
        const station=mix(2.204-.216*down,2.376-.053*down,along)
        return tools.wall(side,station,.575-.282*down+.048*along+.017*wave(along)*(1-down),.006)
      }
      panelOutlets(tools,panel,profile,[{shape,axis:0,depth:.072,bounds:[.221,.953,.142,.797]}],paint,tools.inlet,low)
      const fence=(along,down,inner)=>{
        const point=shape(.156+.725*along,down)
        point[0]+=side*(.013*wave(along)-.036*along-.004*inner)*wave(down)
        return point
      }
      for(const inner of [0,1])tools.grid(inner?tools.carbon:paint,26,24,(along,down)=>fence(along,down,inner)).name='jesko-quarter-fin'
      for(const edge of [0,1])tools.grid(tools.carbon,3,24,(inner,down)=>fence(edge,down,inner)).name='jesko-quarter-edge'
    },
    opening:depth=>low?0:mix(cabinWidth(depth),0.409,ease((depth-firewall+0.024)/0.131))*ease((depth-windscreen+0.08)/0.08)*(1-ease((depth-1.508)/0.095)),
    glazing:{windowUV,columns:63,rows:24,road:true,sensors:false,engineCover:true,color:0x283549,opacity:0.392,metalness:0.373,roughness:0.093},
    crease:(depth,ratio)=>0.019*hump((ratio-0.437-0.182*(depth+2.081))*26)*hump((depth+1.608)/0.641)-0.024*hump((ratio-0.519)*11)*hump((depth-1.206)/0.716),
    scallop:(depth,level)=>hump(depth/1.023)*(-0.086*hump((level-0.419-0.152*depth)/0.174)+0.025*hump((level-0.254-0.121*depth)/0.058)),
    fascia:(end,level,ratio)=>end<0?0.021*hump(ratio*2.89)-0.039*hump((level-0.277)*6.78):-0.062*hump((level-0.461)*5.412)
  })
  const {carbon,grate,lens,inlet,grid,trim,oval,border,cap,wall,face,cabin,mirror,nose,tail}=kit
  const clear=low?null:lampGlass(0xe6f2fb,.143),garnet=low?null:lampGlass(0xc12235,.172)
  const stripe=steel(0xf47919,0.424,0.261),ruby=steel(0x6a0510,0.516,0.122)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.181,-1.069,black],[-1.069,-0.367,glass],[-0.367,0.55,carbon],[0.55,1.629,glass],[1.629,1.892,carbon]],depth=>0.283*hump((depth+1.059)*2.35)-0.089*hump((depth-1.403)*2.198),cabinWidth,0.062)
  const frames=roadWindow(config,windowUV,63,24)
  frames.frame(kit,pillar)
  const snorkel=(along,ratio,rise=1)=>{
    const across=2*along-1,depth=-0.058+ratio*1.355
    const width=0.238+0.085*ratio-0.212*ease((ratio-0.426)/0.529)
    return roof(across<0?-1:1,depth,Math.abs(across)*width,mix(.003,.011+.035*(1-ratio)*Math.sqrt(Math.max(0,1-across**6)),rise))
  }
  roofScoop(kit,snorkel,black,low)
  trim(stripe,0.007,ratio=>snorkel(0.5,ratio),43)
  trim(stripe,0.008,along=>cap(1,mix(nose,-1.135,along),0,0.004),49)
  trim(stripe,0.007,along=>cap(1,mix(1.859,tail,along),0,0.003),29)
  const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.538+0.076*ratio),.144+.243*ratio-.028*wave(along),.013+push)
  const wire=low?inlet:honeycomb(69)
  roadDuct(kit,wire,grille,47,16,.021,.037,.043,carbon,grate)
  trim(grate,0.006,along=>grille(along,0.561,0.013),39)
  trim(stripe,0.004,ratio=>face(-1,0,0.351+0.118*ratio,0.018),16)
  jeskoTail(config,kit,wire,ruby)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.009:0)
    grid(glass,63,24,window);border(black,0.011,window,57,24)
    frames.post(kit,pillar,side,0.235,0.4455,0.077,carbon)
    trim(black,0.014,along=>roof(side,mix(-1.049,0.49,along),0.993,0.003),49)
    trim(black,0.005,along=>roof(side,mix(-1.056,-0.353,along),0.941,0.004),37)
    mirror(side,pillar(side,-0.707,0.919),[1.037*side,0.907,-0.592],0.924,carbon)
    if(!low)trim(black,0.003,along=>roof(side,0.379-0.046*wave(along),0.264+0.736*along,0.002),27)
    trim(black,0.003,along=>cap(side,mix(nose,-1.121,along),0.357+0.224*along,0.004),42)
    const vent=(along,ratio,push=0)=>wall(side,mix(0.338+0.052*ratio,0.506+0.419*ratio,along),0.318+0.309*ratio+0.074*along,0.011+push)
    const recess=(along,ratio,push)=>vent(.105+.895*along,ratio,push)
    flankDuct(kit,recess,38,20,.027,paint,low)
    const sweep=(along,ratio,push=0)=>wall(side,mix(-0.541-0.211*ratio,0.338+0.052*ratio,along),0.206+0.112*along**2+ratio*(0.398-0.089*along),0.002+0.011*along**4+0.017*wave(along)*wave(ratio)+push)
    grid(paint,57,32,sweep)
    const sill=depth=>0.199+0.112*((depth+0.541)/0.879)**2
    const trailing=along=>{
      if(along<0.024)return blend(wall(side,0.338,sill(0.338)),vent(0,0,0.003),along/0.024)
      if(along<0.786)return vent(0,(along-0.024)/0.762,0.003)
      const ratio=(along-0.786)/0.214
      return wall(side,0.39+0.06*ratio,mix(0.627,kit.deck(0.45,1),ratio),0.014*(1-ratio))
    }
    doorJoints(side,sill,[[-0.545,-0.779,-1.018,-0.011],[0.338,0.45,0.4455,0,trailing]])
    const latch=(around,radius,push=0)=>sweep(0.922+0.026*radius*Math.cos(2*Math.PI*around),0.875+0.064*radius*Math.sin(2*Math.PI*around),0.003+push)
    roundGrid(grid,inlet,25,6,latch,true).name='door-handle'
    trim(grate,0.002,around=>latch(around,0.872,0.002),24)
    roundGrid(grid,carbon,24,5,(around,radius)=>latch(around,0.681*radius,0.004-0.002*radius**2),true)
    const blade=(along,ratio)=>vent(0.022+0.978*along,0.648+0.051*ratio-0.091*along,0.019+0.043*wave(ratio))
    grid(grate,38,12,blade)
    trim(stripe,0.003,along=>blade(along,0.392),37)
    grid(carbon,4,12,(along,ratio)=>blend(vent(0.022,0.648+0.051*ratio),blade(0,ratio),along))
    trim(carbon,0.009,along=>wall(side,mix(-0.909,0.927,along),0.119+0.027*wave(along),0.036),48)
    const badge=(along,ratio)=>pillar(side,0.706+0.193*(side<0?along:1-along)+0.014*ratio,0.392+0.158*ratio,0.006)
    if(!low)marking(grid,black,'JESKO',badge)
    const corner=(along,ratio,push=0)=>face(-1,side*(0.611+0.338*along+0.061*ratio*(1-along)),0.154+0.094*along+0.157*ratio,0.013+push)
    roadDuct(kit,wire,corner,24,12,.022,.042,.047,carbon,grate)
    trim(carbon,0.016,along=>corner(along,0.414,0.019),18)
    trim(stripe,0.004,along=>face(-1,side*along,0.122+0.014*along,0.046),38)
    const light=(along,ratio,up=0)=>cap(side,-2.241+along*0.514+0.041*ratio,0.672+0.142*along+(ratio-0.5)*(0.078+0.096*wave(along)**0.541),0.008+up)
    grid(lens,36,16,light);border(black,0.007,light,35,14)
    if(!low){
      const cover=(along,ratio)=>{
        const edge=.023*ease(along/.214),crown=.025*ease(along/.058)
        return light(along,ratio,.003+mix(edge,crown,ease(wave(ratio)/.316))+.005*wave(along)*wave(ratio))
      }
      lampHousing(kit,'hyper-head',69,24,clear,cover,(along,ratio)=>light(along,ratio,-.021),{frame:grate,bead:.002})
    }
    trim(white,0.008,along=>light(0.146+0.749*along,0.855,0.011),25).name='daylight-guide'
    trim(white,0.008,along=>light(0.146+0.33*along,0.138,0.011),18).name='daylight-guide'
    trim(white,0.008,ratio=>light(0.146-0.088*wave(ratio),0.138+ratio*0.717,0.011),17).name='daylight-guide'
    for(let unit=0;unit<3;unit++){
      const projector=(around,extent,rise=0)=>light(0.284+0.192*unit+0.061*extent*Math.cos(Math.PI*2*around),0.526+0.189*extent*Math.sin(Math.PI*2*around),0.006+rise)
      kit.headlamp(projector,white,false,low?0:.009)
    }
    const fin=(along,rise,reach)=>{
      const bevel=wave(reach)**2
      const start=.747+.493*rise**1.28-.006*bevel
      const end=1.557+.611*ease((rise-.252)/.664)-.055*rise**10+.002*bevel
      const depth=mix(start,end,along)
      const chord=.003+.012*wave(along)**.61*(1-.553*along)+.003*(1-along)**6
      const half=chord*(1-.372*rise)+.009*(1-rise)**8
      const across=.552+.023*along+.041*rise+.015*wave(rise)+(2*reach-1)*half
      const root=cap(side,depth,across,-.009)
      root[1]=mix(root[1],1.088-.022*along+.014*wave(along)+.002*bevel,rise)
      return root
    }
    for(const edge of [0,1]){
      grid(carbon,43,21,(along,rise)=>fin(along,rise,edge)).name='jesko-fin-skin'
      grid(grate,6,21,(reach,rise)=>fin(edge,rise,reach)).name='jesko-fin-tip'
      grid(carbon,43,6,(along,reach)=>fin(along,edge,reach)).name='jesko-fin-edge'
      if(!low)trim(grate,.0028,along=>fin(along,.079,edge),43)
    }
    trim(grate,.0025,along=>fin(along,1,.5),43)
    const mesh=(along,ratio)=>roof(side,0.679+along*1.023,mix(0.501-0.087*along,0.931,ratio),0.009)
    grid(inlet,36,18,mesh);border(carbon,0.007,mesh,32,16)
    for(let vane=0;vane<14;vane++)trim(grate,0.007,ratio=>mesh(0.057+vane*0.067,ratio),17)
    const lamp=(along,ratio,push=0)=>face(1,side*(0.427+0.569*along),0.656+0.034*along+0.008*wave(along)+(0.018+0.092*wave(along)**0.651)*ratio,0.037+push)
    grid(lens,43,12,lamp);border(black,0.006,lamp,41,10)
    if(!low){
      const cover=(along,ratio)=>lamp(along,ratio,.023+.005*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-tail',68,16,garnet,cover,(along,ratio)=>lamp(along,ratio,-.051),{frame:grate,bead:.0018})
    }
    if(low){
      trim(red,0.009,along=>lamp(along,0.12,0.013),38)
      trim(ruby,0.009,along=>lamp(along,0.816,0.013),38)
      trim(red,0.008,ratio=>lamp(0.978-0.261*ratio**1.286,0.121+0.695*ratio,0.013),22)
    }else{
      const strip=(finish,level)=>lightPipe(grid,finish,68,(along,up,reach)=>{
        const station=.019+.957*along,thickness=.009/(.061+.049*wave(station))
        return lamp(station,level+up*thickness,.012+.006*reach)
      })
      strip(red,.179)
      strip(ruby,.807)
      lightPipe(grid,red,44,(along,up,reach)=>lamp(.976-.259*along**1.286+.003*up,mix(.179,.807,along)+.077*up,.012+.006*reach))
    }
    if(!low){
      for(let fin=0;fin<32;fin++){
        const rib=(along,ratio)=>lamp(0.019+0.0279*fin+0.009*along+0.014*ratio,0.317+0.363*ratio,0.003+0.006*wave(along))
        grid(ruby,4,4,rib)
        trim(red,0.0016,ratio=>rib(0.5,ratio),4)
      }
      for(const along of [0.082,0.923]){
        const mount=fin(along,0.014,0.014)
        oval(grate,mount,[0.011,0.013,0.026])
        oval(silver,fin(along,0.014,0.024),[0.003,0.006,0.006])
      }
    }
  }
  if(!low)jeskoCabin(kit,{roof,pillar,black,silver,stripe})
}

function jeskoTail({black,silver,low},{face,wall,grid,border,trim,oval,showPlate,grate,carbon,inlet,tail},wire,ruby){
  const rear=(along,ratio,push=0)=>{
    const across=2*along-1
    return face(1,across*(0.927-0.052*ratio),0.108+0.393*ratio+0.067*across**4+0.032*wave(along)*ratio,0.017+push)
  }
  grid(inlet,77,26,rear).name='tail-vane-bed';border(carbon,0.009,rear,68,25)
  grid(wire,73,13,(along,ratio)=>rear(along,0.573+0.426*ratio,0.006))
  const moulding=(along,ratio)=>face(1,(2*along-1)*(0.176+0.257*ratio**2),0.479+0.227*ratio,0.037+0.017*wave(along))
  grid(carbon,47,24,moulding);border(grate,0.005,moulding,39,21)
  const tip=(around,size,push=0)=>{
    const angle=Math.PI*2*around,shape=value=>Math.sign(value)*Math.abs(value)**0.485
    const rise=size*shape(Math.sin(angle)),across=size*shape(Math.cos(angle))
    return face(1,across*(0.17+0.007*rise),0.604+0.063*rise,0.132+push-0.018*across**2)
  }
  grid(grate,72,8,(around,ratio)=>tip(around,1.056-0.056*ratio,-0.091*(1-ratio)))
  grid(silver,72,9,(around,ratio)=>tip(around,0.943+0.057*Math.cos(Math.PI*ratio),0.005*wave(ratio)))
  grid(carbon,72,5,(around,ratio)=>tip(around,0.886-0.116*ratio,-0.042*ratio))
  grid(inlet,72,7,(around,ratio)=>tip(around,ratio*0.77,-0.042))
  trim(grate,0.003,around=>tip(around,0.942,0.005),61)
  grid(grate,8,9,(along,ratio)=>blend(tip(0.25,0.892,-0.003-0.042*along),tip(0.75,0.892,-0.003-0.042*along),ratio))
  trim(silver,0.0024,ratio=>blend(tip(0.25,0.892,-0.003),tip(0.75,0.892,-0.003),ratio),11)
  const plate=(along,ratio)=>face(1,(along-0.5)*0.479,0.331+0.116*ratio,0.155)
  showPlate(plate,grate,0.005)
  const shelf=(along,ratio)=>rear(along,0.667+0.074*ratio+0.022*wave(along),0.042+0.073*ratio)
  grid(carbon,69,7,shelf);trim(grate,0.007,along=>shelf(along,1),63)
  const arch=(along,ratio)=>{
    const across=2*along-1
    return rear(along,0.016+0.023*wave(along)+(1-ease((Math.abs(across)-0.518)/0.145))*0.477+0.038*ratio,0.112*ratio+0.026)
  }
  grid(carbon,99,13,arch);trim(grate,0.007,along=>arch(along,1),92)
  for(const side of [-1,1]){
    const lateral=(depth,ratio)=>wall(side,mix(1.769,tail,depth),0.104+0.176*ratio+0.032*depth,0.007)
    grid(carbon,47,14,lateral);trim(grate,0.004,along=>lateral(along,1),39)
    const reflector=(along,ratio,push=0)=>rear(0.5+side*(0.239+0.132*along),0.538+0.116*ratio-0.017*along,0.101+push)
    grid(grate,17,8,reflector);border(carbon,0.006,reflector,17,8)
    grid(ruby,21,6,(along,ratio)=>reflector(0.201+0.733*along,0.162+0.657*ratio,0.004))
    oval(black,reflector(0.096,0.511,0.005),[0.009,0.009,0.006])
    const vane=(along,ratio)=>rear(.5+side*(.109+.021*ratio),.029+.506*ratio-.074*along,-.012+.128*along+.013*along*wave(ratio))
    tailVane({grid,carbon,grate},vane,.009)
    const lip=(along,ratio)=>blend(lateral(1,ratio),rear(side<0?0:1,0.42*ratio),along)
    grid(carbon,18,15,lip)
    grid(carbon,39,8,(along,ratio)=>blend(rear(0.5+side*0.5*along,0,0.032),face(1,side*along,0.103,0.042),ratio))
    if(!low)marking(grid,grate,side<0?'JESKO':'ABSOLUT',(along,ratio)=>face(1,side*0.524+0.211*(along-0.5)-0.023*ratio,0.615-0.024*ratio,0.009),0.764)
  }
}

function jeskoCabin(kit,{roof,pillar,black,silver,stripe}){
  const {grid,trim,block,oval,border,line,path,carbon,grate,lens,inlet}=kit
  const hide=steel(0x43464b,0.08,0.7),quilt=steel(0x24282e,0.086,0.81),satin=steel(0x847b6d,0.792,0.272)
  const profile=[
    [0.265,0.225,0.136,0.157],[0.434,0.247,0.151,0.163],[0.611,0.239,0.204,0.11],
    [0.721,0.251,0.243,0.101],[0.796,0.207,0.259,0.068],[0.861,0.149,0.284,0.044],
    [0.971,0.136,0.318,0.043],[1.011,0.106,0.336,0.028],[1.036,0.044,0.351,0.012]
  ]
  block(inlet,[0,0.176,-0.154],[1.468,0.049,1.528])
  for(const side of [-1,1]){
    const inner=(along,ratio)=>{
      const depth=mix(windscreen,firewall,along)
      const upper=pillar(side,depth,1,-0.006)
      const point=blend([side*0.697,0.195,depth],upper,ratio)
      point[0]-=side*(0.052*wave(ratio)+0.062*hump((ratio-0.702)*13)*wave(along))
      return point
    }
    grid(quilt,46,24,inner)
    trim(hide,0.021,along=>inner(along,0.964),42)
    trim(stripe,0.002,along=>inner(along,0.915),39)
    trim(silver,0.011,along=>inner(0.271+0.317*along,0.699+0.093*wave(along)),21)
    for(const edge of [0,1]){
      grid(inlet,19,9,(along,ratio)=>{
        const point=inner(edge,ratio);point[0]*=along;return point
      })
    }
    grid(quilt,25,12,(along,ratio)=>{
      const point=pillar(side,firewall,ratio);point[0]*=along
      point[1]+=0.062*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    const center=0.352*side
    const rest=(across,level,lift=0)=>[center+across*at(profile,level,1),level,at(profile,level,2)-across**4*at(profile,level,3)-lift]
    const bucket=(along,ratio)=>rest(2*along-1,0.265+0.771*ratio)
    grid(carbon,34,46,bucket);border(carbon,0.014,bucket,22,41)
    const upholstery=(along,ratio)=>{
      const level=0.309+0.706*ratio,across=(2*along-1)*(0.824+0.071*wave(ratio))
      const cushion=0.019+0.022*wave(along)**2+0.035*hump((Math.abs(across)-0.72)*8.471)
      return rest(across,level,cushion)
    }
    grid(hide,32,39,upholstery);border(hide,0.009,upholstery,24,29)
    const pad=(along,ratio)=>{
      const point=upholstery(0.182+0.636*along,0.037+0.621*ratio)
      point[2]-=0.01+0.006*wave(4*along+6*ratio)**2*wave(4*along-6*ratio)**2
      return point
    }
    grid(quilt,32,48,pad);border(quilt,0.006,pad,23,31)
    for(const edge of [0,1]){
      trim(stripe,0.0024,ratio=>upholstery(0.039+0.922*edge,ratio),36)
      const port=(along,ratio)=>upholstery(0.176+0.423*edge+0.217*along,0.658+0.069*ratio+0.019*wave(along))
      grid(inlet,11,6,port);border(satin,0.004,port,11,5)
    }
    const bottom=(along,ratio)=>[center+0.239*(along*2-1),0.268+0.078*ratio+0.13*(2*along-1)**4*(1-0.573*ratio**3),0.141-0.421*ratio]
    grid(hide,25,16,bottom);border(carbon,0.013,bottom,25,13)
    trim(stripe,0.0024,along=>bottom(along,0.956),23)
    line(grate,0.032,[center,0.23,-0.202],[center,0.23,0.183])
    const shoulder=(along,ratio)=>[side*(0.653-0.521*ratio+0.052*along),0.882-0.526*ratio,0.313-0.344*ratio-0.083*wave(ratio)]
    grid(inlet,4,24,shoulder)
    trim(grate,0.002,ratio=>shoulder(0.129,ratio),23)
    block(satin,shoulder(0.5,1),[0.043,0.032,0.031])
  }
  const dash=(along,ratio)=>{
    const span=along*2-1
    return [0.771*span,0.705+0.034*wave(ratio)-0.033*span**2,-0.833+0.384*ratio-0.106*span**6]
  }
  grid(quilt,54,16,dash)
  grid(carbon,54,8,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.176*ratio;point[2]-=0.055*ratio;return point
  })
  trim(satin,0.009,along=>dash(along,1),47)
  trim(stripe,0.0025,along=>dash(along,0.941),44)
  const hub=[-0.352,0.636,-0.296]
  const wheel=around=>{
    const angle=2*Math.PI*around,level=Math.min(0.857,Math.max(-0.817,Math.cos(angle)))
    return [hub[0]+0.169*Math.sin(angle),hub[1]+0.163*level,hub[2]-0.046*level]
  }
  line(black,0.047,hub,[-0.352,0.566,-0.51])
  const finishWheel=kit.steering(hub,0.046/0.163)
  trim(carbon,0.018,wheel,58)
  oval(quilt,hub,[0.074,0.067,0.041])
  block(grate,[-0.352,0.725,-0.372],[0.141,0.083,0.032]).rotation.x=-0.23
  block(lens,[-0.352,0.727,-0.354],[0.127,0.068,0.006]).rotation.x=-0.23
  trim(stripe,0.002,around=>[-0.352+0.044*Math.cos(around*4.4-0.6),0.718+0.029*Math.sin(around*4.4-0.6),-0.343],21)
  for(const side of [-1,1]){
    trim(hide,0.02,ratio=>wheel(side*(0.17+0.152*ratio)),18)
    line(carbon,0.023,hub,wheel(side*0.246))
    line(carbon,0.012,hub,wheel(side*0.439))
    block(lens,[hub[0]+side*0.102,0.639,-0.281],[0.049,0.048,0.013])
    path(satin,0.011,[[hub[0]+side*0.114,0.566,-0.334],[hub[0]+side*0.138,0.625,-0.348],[hub[0]+side*0.121,0.741,-0.394]],13)
  }
  finishWheel()
  block(carbon,[0,0.317,-0.057],[0.178,0.269,0.866])
  block(quilt,[0,0.462,0.138],[0.165,0.034,0.274])
  block(grate,[0,0.562,-0.364],[0.183,0.253,0.041]).rotation.x=-0.468
  block(lens,[0,0.564,-0.34],[0.165,0.226,0.011]).rotation.x=-0.468
  for(const center of [-0.646,-0.071,0.071,0.646]){
    const depth=Math.abs(center)>0.3?-0.473:-0.42
    const port=around=>[center+0.052*Math.cos(2*Math.PI*around),0.683+0.047*Math.sin(2*Math.PI*around),depth]
    trim(satin,0.006,port,26)
    oval(inlet,[center,0.683,depth-0.004],[0.052,0.047,0.006])
    for(let blade=-2;blade<=2;blade++)block(grate,[center,0.683+0.014*blade,depth+0.003],[0.092-0.005*blade**2,0.004,0.009])
  }
  jeskoEngine(kit,{roof,satin,stripe})
}

function jeskoEngine(kit,{roof,satin,stripe}){
  const {grid,trim,block,oval,border,path,carbon,grate,inlet}=kit
  block(inlet,[0,0.583,1.082],[0.895,0.062,1.032])
  block(grate,[0,0.684,1.021],[0.607,0.176,0.749])
  for(const side of [-1,1]){
    grid(inlet,27,3,(along,ratio)=>[side*0.405,0.596+ratio*0.264,0.581+along*0.952])
    const lid=(along,ratio)=>[side*(0.038+0.193*ratio),0.859+0.025*wave(ratio)-0.044*ratio-0.045*along,0.731+0.698*along]
    grid(carbon,32,11,lid);border(grate,0.007,lid,28,9)
    trim(stripe,0.004,along=>lid(0.059+0.876*along,0.283),23)
    for(const offset of [0.337,0.63]){
      trim(satin,0.003,along=>lid(0.071+0.865*along,offset),22)
      for(const along of [0.069,0.932])oval(satin,lid(along,offset),[0.008,0.006,0.008])
    }
    for(let cylinder=0;cylinder<4;cylinder++){
      const depth=0.808+cylinder*0.163
      path(satin,0.031,[[0.246*side,0.692,depth],[0.204*side,0.791,depth],[0.087*side,0.821,depth],[0.019*side,0.792,depth]],13)
      oval(grate,[0.013*side,0.824,depth],[0.018,0.013,0.039])
    }
    const runner=along=>roof(side,0.581+0.972*along,0.501-0.087*along,-0.026)
    trim(carbon,0.018,runner,32)
    path(grate,0.029,[[0.071*side,0.877,0.648],[0.26*side,0.833,0.731],[0.313*side,0.774,0.969],[0.314*side,0.768,1.271]],24)
    trim(carbon,0.009,along=>roof(side,0.614,along,-0.003),21)
    trim(carbon,0.009,along=>roof(side,1.614,along,-0.003),21)
  }
}
