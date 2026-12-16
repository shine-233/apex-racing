import {coachkit,steel,mix,hump,wave,ease,at,blend,liftingWing,honeycomb,marking,roadWindow,roadDuct,lampHousing,lampGlass,tailVane,smokedPane,lightPipe,panelOutlets} from './coachkit.js'

const body=[
  [-2.362,0.846,0.546,0.603,0.08],[-2.254,0.899,0.591,0.674,0.075],[-2.018,0.951,0.634,0.771,0.077],
  [-1.702,0.979,0.685,0.84,0.073],[-1.372,0.989,0.72,0.867,0.072],[-1.041,0.968,0.751,0.831,0.078],
  [-0.67,0.941,0.766,0.793,0.078],[-0.21,0.926,0.781,0.797,0.079],[0.287,0.927,0.793,0.822,0.077],
  [0.675,0.947,0.806,0.866,0.084],[1.038,0.979,0.828,0.932,0.089],[1.374,0.993,0.869,0.967,0.089],
  [1.782,0.981,0.881,0.954,0.087],[2.087,0.949,0.886,0.909,0.085],[2.361,0.87,0.873,0.861,0.077]
]
const canopy=[
  [-1.169,0.719,0.707],[-0.964,0.834,0.682],[-0.661,1.002,0.633],[-0.438,1.114,0.586],[-0.207,1.182,0.558],
  [0.112,1.208,0.551],[0.371,1.196,0.555],[0.685,1.133,0.572],[1.049,1.034,0.581],[1.442,0.935,0.593],[1.77,0.854,0.612]
]
const cowl=-0.821,divider=0.61
const reach=depth=>0.891-0.133*ease((depth-0.541)/0.85)
const sideUV=(along,ratio)=>[mix(-0.206-0.762*ratio+0.048*ratio**8,0.441+0.578*ratio-0.122*ratio**7,along),mix(0.058,0.935-0.231*along**6,ratio)]
export function nevera(config){
  const {paint,black,glass,silver,red,white,low}=config
  const screen=low?null:honeycomb(88)
  if(screen)screen.userData.panelFollower=true
  const kit=coachkit(config,{body,floor:0.115,front:0.239,back:0.154,tailRoll:.016,
    rearOutlets(panel,profile,tools){
      const holes=[-1,1].map(side=>{
        const shape=(along,up)=>{
          const span=side<0?1-along:along
          const across=mix(.346+.015*(1-up)**5,.454+.417*up-.023*up**8,span)
          return tools.face(1,side*across,.353+.187*up+.017*(1-span),.017)
        }
        return {axis:2,depth:.062,shape,bounds:side<0?[.039,.338,.256,.656]:[.662,.961,.256,.656]}
      })
      panelOutlets(tools,panel,profile,holes,tools.carbon,screen??tools.inlet,low)
    },
    opening:depth=>low?0:reach(depth)*ease((depth-cowl+0.084)/0.084)*ease((divider-depth+0.11)/0.11),
    glazing:{windowUV:sideUV,columns:59,rows:22,road:true,tinted:true,color:0x142839,opacity:0.43,metalness:0.343,roughness:0.091},
    crease:(depth,ratio)=>0.014*hump((ratio-0.217-0.273*(depth+2.154))*22)*hump((depth+1.599)/0.688)-0.013*hump((ratio-0.502)*16)*hump((depth+1.383)/0.591),
    scallop:(depth,level)=>hump(depth/1.107)*(-0.056*hump((level-0.429-0.213*depth)*8.752)+0.026*hump((level-0.247-0.168*depth)*19.523)),
    fascia:(end,level,ratio)=>end<0?0.033*hump(ratio*3.414)-0.034*hump((level-0.251)*7.21):-0.049*hump((level-0.463)*6.895)
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,border,cap,wall,face,cabin,mirror,nose,tail}=kit
  const clear=low?null:lampGlass(0xd9e8fa,.128),garnet=low?null:lampGlass(0xc02236,.135)
  const midnight=steel(0x162637,0.643,0.164),ruby=steel(0x78071a,0.431,0.191)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.169,-1.071,black],[-1.071,-0.288,glass],[-0.288,-0.235,black],[-0.235,0.611,carbon],[0.611,0.659,black],[0.659,1.627,glass],[1.627,1.77,carbon]],depth=>0.206*hump((depth+1.096)*2.339)-0.11*hump((depth-1.478)*2.05),reach,0.054)
  const frames=roadWindow(config,sideUV,59,22)
  frames.frame(kit,pillar)
  const mesh=low?inlet:honeycomb(78)
  const center=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.394+0.159*ratio-0.038*ratio**7),0.184+0.224*ratio+0.031*wave(along),0.015+push)
  grid(mesh,49,16,center);border(midnight,0.009,center,46,14)
  trim(carbon,0.014,along=>center(along,0.754,0.021),39)
  trim(silver,0.005,along=>center(along,0.011,0.014),41)
  const bonnet=(along,ratio,lift=0)=>{
    const across=2*along-1,depth=-1.994+0.715*ratio+0.064*across**4
    return cap(across<0?-1:1,depth,Math.abs(across)*(0.261+0.154*ratio),0.005+lift)
  }
  grid(inlet,45,27,bonnet);border(midnight,0.005,bonnet,43,27)
  const bridge=(along,ratio)=>bonnet(along,0.177+0.823*ratio,0.063*(1-ratio)**2*wave(along)**0.615+0.004)
  grid(paint,53,29,bridge)
  grid(carbon,49,8,(along,ratio)=>blend(bridge(along,0),bonnet(along,0.034),ratio))
  trim(midnight,0.004,along=>bridge(along,0),41)
  neveraTail(config,kit,ruby)
  const tailgate=(along,ratio)=>{
    const across=2*along-1
    return cap(across<0?-1:1,mix(tail-0.388,tail-0.042,ratio),Math.abs(across)*(0.81+0.129*ratio),0.012+0.052*ratio+0.034*(1-across**2))
  }
  liftingWing(config,kit,tailgate,{rise:0.162,angle:0.221,start:91,spacing:0.232,edge:carbon,light:[0.008,0.314]})
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...sideUV(along,ratio),low?0.009:0)
    smokedPane(grid(glass,59,22,window),low,true);border(black,0.011,window,55,19)
    trim(paint,0.016,along=>roof(side,mix(-1.011,1.627,along),0.994,0.004),53)
    trim(black,0.007,along=>roof(side,mix(-1.016,-0.276,along),0.948,0.004),33)
    frames.post(kit,pillar,side,0.4085,0.6055,0.069)
    mirror(side,pillar(side,-0.639,0.941),[1.014*side,0.886,-0.592],0.942,midnight)
    trim(black,0.003,along=>cap(side,mix(nose,-1.052,along),0.363+0.197*along,0.004),41)
    const latch=(along,ratio,push=0)=>wall(side,0.211+0.128*along,0.679+0.032*ratio+0.004*wave(along),0.008+push)
    grid(carbon,12,4,latch).name='door-handle';border(grate,0.0025,latch,12,4)
    trim(silver,0.003,along=>latch(0.062+0.872*along,0.749,0.006),11)
    const tie=(along,ratio,push=0)=>{
      const depth=mix(-0.747-0.128*ratio,0.898+0.011*ratio,along)
      const level=0.277+0.048*along+0.209*along**4+ratio*(0.376+0.024*wave(along)-0.294*along**1.69)
      return wall(side,depth,level,0.009+push)
    }
    const sill=depth=>0.232+0.078*((depth+0.792)/1.009)**3
    const inset=(along,ratio,push=0)=>tie(mix(0.119-0.033*ratio,0.614+0.067*wave(ratio)+0.11*ratio,along),0.117+0.782*ratio,0.006+0.032*wave(along)*wave(ratio)+push)
    const lip=(material,width,path,depth)=>{
      let start=0,end=1
      for(let step=0;step<14;step++){
        const along=(start+end)/2
        if(path(along)[2]<depth)start=along
        else end=along
      }
      const gap=0.009/(path(1)[2]-path(0)[2])
      for(const [from,to] of [[0,start-gap],[end+gap,1]])trim(material,width,along=>path(mix(from,to,along)),Math.ceil((to-from)*48))
    }
    grid(inlet,53,26,tie)
    grid(paint,46,23,inset)
    const upper=inset(0.938,1),lower=inset(0.938,0)
    const transition=level=>mix(upper[2],0.488,(level-upper[1])/(kit.deck(0.488,1)-upper[1]))
    for(const edge of [0,1]){
      trim(midnight,0.008,ratio=>tie(edge,ratio),24)
      trim(carbon,0.008,ratio=>inset(edge,ratio),21)
      lip(midnight,0.008,along=>tie(along,edge),edge?transition(0.601):0.214)
      lip(carbon,0.008,along=>inset(along,edge),edge?upper[2]:lower[2])
    }
    if(!low)for(let slat=1;slat<=8;slat++)trim(grate,0.0027,ratio=>tie(0.01*slat,ratio,0.005),19)
    lip(carbon,0.009,along=>tie(along,0.989,0.028),transition(0.596))
    lip(silver,0.003,along=>tie(along,0.977,0.036),transition(0.593))
    const perimeter=along=>{
      if(along<0.121){
        const progress=along/0.121
        return wall(side,mix(0.217,lower[2],progress),mix(sill(0.217),lower[1],progress),0.015*ease(progress*2.3))
      }
      if(along<0.714)return inset(0.938,(along-0.121)/0.593)
      const progress=(along-0.714)/0.286
      return wall(side,mix(upper[2],0.488,progress),mix(upper[1],kit.deck(0.488,1),progress),0.015*(1-progress))
    }
    doorJoints(side,sill,[[-0.792,-0.909,-0.92,-0.004],[0.217,0.488,0.6055,0,perimeter]])
    const lamp=(along,ratio,lift=0)=>cap(side,nose+0.046+0.301*along**1.468+ratio*(0.071+0.104*wave(along)),0.403+0.47*along+0.034*ratio,0.009+lift)
    grid(lens,42,12,lamp);border(black,0.008,lamp,36,11)
    if(!low){
      const cover=(along,ratio)=>lamp(along,ratio,.003+.019*ease(ratio/.151)+.005*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-head',66,23,clear,cover,(along,ratio)=>lamp(along,ratio,-.026),{frame:grate,bead:.002})
    }
    trim(white,0.007,along=>lamp(0.036+0.938*along,0.771+0.082*wave(along),0.009),41)
    trim(white,0.006,along=>lamp(0.036+0.446*along,0.218,0.009),23)
    trim(white,0.006,ratio=>lamp(0.036-0.016*wave(ratio),0.218+0.551*ratio,0.009),11)
    for(let unit=0;unit<3;unit++){
      const cell=(along,ratio,depth=0)=>lamp(0.104+unit*0.273+0.163*along,0.311+ratio*0.317,0.004+depth)
      grid(midnight,11,5,cell).name='nevera-cell';border(silver,0.0025,cell,10,5)
      if(!low)for(const edge of [0,1]){
        grid(grate,11,3,(along,reach)=>cell(along,edge,-.008*reach)).name='nevera-cell-wall'
        grid(carbon,5,3,(along,reach)=>cell(edge,along,-.008*reach)).name='nevera-cell-wall'
      }
      const count=low?1:4
      for(let diode=0;diode<count;diode++){
        const optic=(along,ratio)=>cell((diode+0.081+0.838*along)/count,0.08+0.84*ratio,0.004+0.004*wave(along)*wave(ratio))
        grid(white,5,4,optic).name='nevera-pixel'
      }
    }
    const intake=(along,ratio,push=0)=>face(-1,side*mix(0.424+0.159*ratio+0.041*wave(ratio),0.967-0.021*ratio,along),0.131+0.029*along+ratio*(0.254+0.079*along),0.014+push)
    roadDuct(kit,mesh,intake,34,16,.021,.033,.045,carbon,grate)
    grid(carbon,23,21,(along,ratio)=>intake(0.548+0.336*along-0.096*ratio,ratio,0.011+0.031*wave(along)))
    trim(paint,0.009,along=>intake(along,1,0.015),34)
    const light=(along,ratio,push=0)=>{
      const across=.411+.551*along,base=.649+.037*(1-along)**4+.022*along**6
      const top=Math.min(base+.093+.079*along,kit.deck(tail,across)-.012)
      return face(1,side*across,mix(base,top,ratio),.036+push)
    }
    grid(lens,38,9,light);border(black,0.008,light,34,9)
    if(!low){
      const cover=(along,ratio)=>light(along,ratio,.021+.006*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-tail',60,19,garnet,cover,(along,ratio)=>light(along,ratio,-.049),{frame:grate,bead:.002})
    }
    const ribbon=(along,up,reach)=>{
      const turn=ease((along-.713)/.158)
      const sweep=mix(.023+.986*along,.838+.128*(along-.827)/.173,turn)
      const rise=.179+.718*ease((along-.762)/.286)
      return light(sweep-.013*turn*up,rise+(.094-.047*turn)*up,.011+.005*reach)
    }
    if(low)trim(red,.009,along=>ribbon(along,0,0),51)
    else lightPipe(grid,red,86,ribbon)
    trim(ruby,0.005,along=>light(0.846*along,0.367,0.008),27)
    if(!low)for(let diode=0;diode<26;diode++){
      const facet=(along,ratio)=>light(0.021+diode*0.03+0.024*along+0.022*ratio,0.211+0.114*ratio,0.004+0.005*wave(along))
      grid(ruby,5,4,facet);trim(red,0.0019,ratio=>facet(0.106,ratio),5)
    }
  }
  oval(silver,cap(1,-2.238,0,0.009),[0.028,0.009,0.035])
  oval(midnight,cap(1,-2.238,0,0.014),[0.023,0.008,0.03])
  if(!low)neveraCabin(kit,{silver,midnight,roof,pillar,black})
}

function neveraTail({black,silver,low},{grid,trim,border,face,wall,carbon,inlet,grate,lens,showPlate},ruby){
  const rear=(along,ratio,push=0)=>{
    const across=2*along-1
    return face(1,across*(0.952+0.031*ratio),0.583+0.046*across**2+ratio*(0.123+0.066*across**2),0.018+push)
  }
  grid(lens,69,16,rear);border(carbon,0.007,rear,57,16)
  trim(grate,0.003,along=>rear(along,0.144,0.004),47)
  const socket=(along,up,push=0)=>face(1,(2*along-1)*(.347+.016*(1-up)**5),.292+.299*up,.021+push)
  grid(carbon,42,16,socket)
  border(grate,.004,socket,42,16)
  if(!low){
    const led=steel(0xe3efff,.122,.158)
    for(const side of [-1,1]){
      const header=(along,up,lift=0)=>socket(.5+side*(.19+.123*along),.802+.047*up,.029+.016*wave(up)+lift)
      grid(grate,16,8,header)
      grid(led,18,4,(along,up)=>header(.071+.858*along,.211+.517*up,.002))
    }
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.522,0.387+0.123*ratio,0.069)
  showPlate(plate,grate,0.005)
  const diffuser=(along,ratio,push=0)=>{
    const across=2*along-1,arch=ease((Math.abs(across)-0.392)/0.217)
    return face(1,across,0.111+ratio*(0.189+0.143*arch+0.06*across**2),0.021+0.024*ratio+push)
  }
  grid(inlet,77,18,diffuser).name='tail-vane-bed'
  grid(carbon,89,13,(along,ratio)=>diffuser(along,0.882+0.118*ratio,0.064*wave(ratio)))
  trim(grate,0.005,along=>diffuser(along,0.938,0.067),77)
  grid(carbon,83,12,(along,ratio)=>diffuser(along,0.237*ratio,0.081*(1-ratio)))
  trim(grate,0.006,along=>diffuser(along,0,0.082),73)
  for(const side of [-1,1]){
    const reflector=(along,ratio,push=0)=>diffuser(0.5+side*(0.289+0.148*along),0.713+0.089*ratio+0.024*along,0.019+push)
    grid(ruby,26,7,reflector);border(carbon,0.005,reflector,21,6)
    const cheek=(along,ratio)=>wall(side,1.817+0.544*along,0.46+0.051*along+0.078*ratio,0.007)
    grid(carbon,29,9,cheek);border(grate,0.003,cheek)
    const edge=side<0?0:1
    const bumper=(along,ratio)=>wall(side,2.361-along*(0.151-0.074*ratio),0.114+0.387*ratio-0.103*ratio*along,0.008)
    grid(carbon,18,17,bumper)
    grid(carbon,11,19,(along,ratio)=>blend(bumper(0,ratio),diffuser(edge,ratio,0.016*wave(ratio)),along))
    grid(carbon,12,8,(along,ratio)=>blend(cheek(1,ratio),face(1,side*0.839,0.494+0.093*ratio,0.017),along))
    for(const position of [0.211,0.351,0.449]){
      const vane=(along,ratio)=>diffuser(.5+side*(position+.009*ratio),.047+ratio*(position>.3?.641:.892)-.031*along,-.012+.101*along+.009*along*wave(ratio))
      tailVane({grid,carbon,grate},vane,.009)
    }
  }
  if(!low)marking(grid,silver,'RIMAC',(along,ratio)=>rear(0.431+0.138*along,0.623-0.196*ratio,0.006))
}

function neveraCabin(kit,{silver,midnight,roof,pillar,black}){
  const {grid,border,trim,path,line,oval,block,lens,carbon,inlet,grate}=kit
  const suede=steel(0x262931,0.059,0.782),leather=steel(0x53555a,0.128,0.571),ice=steel(0x279fb7,0.197,0.324)
  const stations=[
    [0.271,0.243,0.131,0.17],[0.414,0.231,0.149,0.136],[0.561,0.224,0.183,0.119],
    [0.694,0.245,0.232,0.112],[0.768,0.236,0.257,0.083],[0.859,0.158,0.286,0.059],
    [0.966,0.137,0.319,0.043],[1.032,0.129,0.339,0.027],[1.059,0.063,0.351,0.014]
  ]
  block(inlet,[0,0.191,-0.132],[1.439,0.047,1.507])
  for(const side of [-1,1]){
    const lining=(along,ratio)=>{
      const depth=mix(cowl,divider,along)
      const point=blend([side*0.697,0.207,depth],pillar(side,depth,1,-0.007),ratio)
      point[0]-=side*(0.019*wave(ratio)+0.081*wave(along)*hump((ratio-0.673)*13));return point
    }
    grid(suede,39,24,lining)
    for(const edge of [0,1])grid(inlet,12,9,(along,ratio)=>{
      const point=lining(edge,ratio);point[0]*=along;return point
    })
    grid(leather,23,12,(along,ratio)=>{
      const point=pillar(side,divider,ratio);point[0]*=along;point[1]+=0.054*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    trim(leather,0.023,along=>lining(along,0.939),32)
    trim(ice,0.002,along=>lining(along,0.878),33)
    trim(carbon,0.021,along=>lining(0.237+0.529*along,0.669),24)
    trim(silver,0.0081,along=>lining(0.242+0.281*along,0.732+0.058*wave(along)),15)
    const center=side*0.351
    const seat=(along,ratio,lift=0)=>{
      const span=2*along-1,level=mix(0.271,1.059,ratio)
      return [center+span*at(stations,level,1),level,at(stations,level,2)-span**4*at(stations,level,3)-lift]
    }
    grid(carbon,26,42,seat);border(carbon,0.013,seat,21,35)
    const pad=(along,ratio)=>{
      const quilt=0.005*wave(4*along+7*ratio)**2*wave(4*along-7*ratio)**2
      return seat(0.187+0.626*along,0.063+0.551*ratio,0.031+0.021*wave(along)*wave(ratio)+quilt)
    }
    grid(suede,31,46,pad);border(leather,0.01,pad,21,31)
    const head=(along,ratio)=>seat(0.089+0.822*along,0.747+0.227*ratio,0.013+0.049*wave(along)*wave(ratio))
    grid(leather,17,14,head);border(suede,0.009,head,13,11)
    for(const edge of [-1,1]){
      const bolster=(along,ratio)=>seat(0.5+edge*(0.334+0.136*along),0.078+0.578*ratio,0.021+0.047*wave(along)*wave(ratio))
      grid(leather,9,21,bolster);border(leather,0.008,bolster,8,18)
      trim(ice,0.0018,ratio=>bolster(0.754,ratio),21)
      const slot=(along,ratio)=>seat(0.5+edge*(0.064+0.258*along),0.644+0.073*ratio+0.012*wave(along),0.011)
      grid(inlet,9,5,slot);border(grate,0.006,slot,9,4)
    }
    const base=(along,ratio)=>[center+(2*along-1)*0.239,0.273+0.062*ratio+0.132*(2*along-1)**4,0.145-0.453*ratio]
    grid(leather,26,15,base);border(carbon,0.013,base,19,12)
    trim(ice,0.002,along=>base(along,0.911),24)
    const belt=(along,ratio)=>[side*(0.608+0.052*along-0.522*ratio),0.896-0.563*ratio,0.332-0.394*ratio-0.121*wave(ratio)]
    grid(inlet,4,25,belt);trim(grate,0.002,ratio=>belt(0.148,ratio),18)
    block(silver,belt(0.5,1),[0.039,0.034,0.023])
    const cover=(along,ratio)=>roof(side,0.658+0.969*along,ratio,-0.078-0.109*(1-along)**2-0.023*wave(ratio))
    grid(carbon,43,21,cover);border(grate,0.011,cover,38,16)
    trim(midnight,0.018,along=>cover(along,0.786),29)
    for(let fin=0;fin<9;fin++)trim(grate,0.006,ratio=>cover(0.619+0.033*fin,0.058+0.573*ratio),14)
  }
  const dash=(along,ratio)=>{
    const span=2*along-1
    return [0.767*span,0.688+0.062*wave(ratio)+0.042*hump((span+0.47)*4.77),-0.813+0.381*ratio-0.113*span**6]
  }
  grid(suede,56,16,dash)
  grid(carbon,56,9,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.157*ratio;point[2]-=0.08*ratio;return point
  })
  trim(leather,0.013,along=>dash(along,1),45);trim(ice,0.002,along=>dash(along,0.938),42)
  block(carbon,[0,0.342,-0.066],[0.182,0.261,0.85]);block(leather,[0,0.476,0.113],[0.17,0.031,0.364])
  const screen=(center,width,height,tilt)=>{
    block(grate,center,[width+0.014,height+0.016,0.023]).rotation.x=-tilt
    const panel=(along,ratio,lift=0)=>{
      const level=height*(ratio-0.5)
      return [center[0]+width*(along-0.5),center[1]+level*Math.cos(tilt),center[2]+0.014+lift-level*Math.sin(tilt)]
    }
    grid(lens,9,6,panel);border(midnight,0.004,panel,8,5)
    trim(ice,0.0015,along=>panel(0.074+0.852*along,0.793,0.002),7)
    return panel
  }
  const display=screen([-0.351,0.717,-0.403],0.273,0.101,0.171)
  const consoleScreen=screen([0,0.589,-0.357],0.154,0.242,0.493)
  screen([0.362,0.671,-0.429],0.297,0.063,0.166)
  for(const side of [-1,1]){
    trim(ice,0.002,ratio=>display(0.5+side*0.237+0.099*Math.cos(ratio*4.9-0.9),0.448+0.258*Math.sin(ratio*4.9-0.9),0.003),23)
    trim(grate,0.002,along=>consoleScreen(0.082+0.831*along,0.532+0.083*side,0.002),8)
    oval(silver,[side*0.131,0.518,-0.304],[0.029,0.03,0.018]);oval(midnight,[side*0.131,0.519,-0.295],[0.023,0.024,0.014])
    block(grate,[side*0.635,0.662,-0.486],[0.104,0.058,0.037])
    for(let rib=0;rib<4;rib++)block(inlet,[side*0.635,0.641+0.014*rib,-0.466],[0.097,0.008,0.009])
  }
  const hub=[-0.351,0.634,-0.273]
  const wheel=around=>{
    const angle=2*Math.PI*around,level=Math.max(-0.854,Math.cos(angle))
    return [hub[0]+0.17*Math.sin(angle),hub[1]+0.162*level,hub[2]-0.042*level]
  }
  line(black,0.043,hub,[-0.351,0.568,-0.491])
  const finishWheel=kit.steering(hub,0.042/0.162)
  oval(suede,hub,[0.07,0.063,0.039])
  trim(carbon,0.016,wheel,58)
  for(const side of [-1,1]){
    trim(leather,0.019,ratio=>wheel(side*(0.137+0.191*ratio)),19)
    line(grate,0.022,hub,wheel(side*0.246));line(silver,0.011,hub,wheel(side*0.452))
    block(midnight,[-0.351+side*0.099,0.633,-0.251],[0.051,0.039,0.011])
    path(silver,0.011,[[-0.351+side*0.116,0.568,-0.309],[-0.351+side*0.141,0.637,-0.331],[-0.351+side*0.113,0.737,-0.355]],13)
  }
  finishWheel()
  line(black,0.009,roof(1,-0.281,0,-0.013),[0,1.041,-0.401]);oval(black,[0,1.041,-0.401],[0.115,0.033,0.015]);oval(silver,[0,1.041,-0.391],[0.107,0.026,0.009])
}
