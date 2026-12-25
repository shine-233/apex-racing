import {Vector3} from 'three'
import {coachkit,steel,mix,hump,wave,ease,at,blend,engineBank,marking,roadWindow,honeycomb,lampHousing,roundGrid,hingedWing,coveredProjector,roadShifter} from './coachkit.js'

const body=[
  [-2.138,0.741,0.377,0.414,0.043],[-2.052,0.795,0.443,0.516,0.058],[-1.853,0.849,0.565,0.679,0.067],
  [-1.629,0.891,0.623,0.778,0.065],[-1.356,0.901,0.659,0.812,0.065],[-1.067,0.884,0.682,0.764,0.062],
  [-0.691,0.842,0.688,0.711,0.061],[-0.21,0.812,0.695,0.717,0.063],[0.291,0.817,0.712,0.743,0.063],
  [0.712,0.849,0.753,0.789,0.064],[1.063,0.889,0.776,0.824,0.062],[1.348,0.91,0.784,0.856,0.057],
  [1.732,0.89,0.806,0.828,0.071],[1.972,0.855,0.813,0.805,0.059],[2.124,0.805,0.81,0.792,0.064]
]
const canopy=[
  [-1.201,0.644,0.685],[-0.983,0.758,0.663],[-0.782,0.878,0.609],[-0.539,1.002,0.556],[-0.351,1.07,0.523],
  [-0.109,1.108,0.493],[0.112,1.112,0.491],[0.388,1.089,0.504],[0.638,1.033,0.527],[0.91,0.962,0.549],
  [1.247,0.891,0.562],[1.498,0.828,0.578],[1.701,0.791,0.561]
]
const cowl=-0.847,bulkhead=0.624
const reach=depth=>0.891-0.166*ease((depth-0.537)/0.902)
const sideUV=(along,ratio)=>[mix(-0.184-0.811*ratio+0.059*ratio**7,0.366+0.656*ratio-0.122*ratio**6,along),mix(0.055,0.952-0.191*along**6,ratio)]
function bumperShape(point,depth,ratio){
  if(depth<-1.788){
    const bend=ease((-1.788-depth)/0.35)*ease((0.336-point[1])/0.227)
    point[1]+=bend**2*(0.044*ease((0.51-ratio)/0.187)+0.021*ratio**4)
    point[2]+=bend**2*(0.137-0.092*ratio**2)
    return point
  }
  if(depth<=1.778)return point
  const taper=ease((depth-1.778)/0.346)*ease((0.616-point[1])/0.512)
  point[1]+=taper**2*(0.048+0.055*ratio**2)
  point[2]-=0.119*taper**1.47*(1-0.593*ratio**3)
  return point
}
export function mclaren(config){
  const {paint,black,glass,silver,red,white,low}=config
  const kit=coachkit(config,{body,floor:0.109,front:0.234,back:0.105,
    opening:depth=>low?0:mix(reach(depth),0.626,ease((depth-bulkhead)/0.062))*ease((depth-cowl+0.075)/0.075)*ease((1.62-depth)/0.071),
    glazing:{windowUV:sideUV,columns:62,rows:21,road:true,sensors:false,engineCover:true,color:0x223747,opacity:0.37,metalness:0.339,roughness:0.082},
    crease:(depth,ratio)=>0.018*hump((ratio-0.311-0.108*(depth+2.066))*24)*hump((depth+1.559)/0.491),
    scallop:(depth,level)=>{
      const nose=-0.034*ease((-1.753-depth)/0.383)*ease((0.238-level)/0.141)
      const cut=0.087*hump((depth+0.217)/0.588)*hump((level-0.403-0.167*depth)*9.083)
      const crease=0.026*hump((depth+0.089)/0.737)*hump((level-0.567-0.153*depth)*29)
      return nose-cut+crease+0.012*hump((level-0.193)*27)*hump(depth/1.25)
    },
    bumperShape,
    fascia:(end,level,ratio)=>end<0?0.017*hump(ratio*2.983)-0.033*hump((level-0.231)*9.332):0.016*hump((level-0.479)*19)-0.024*hump((level-0.616)*11)-0.049*ease((0.347-level)/0.047)*ease((0.593-ratio)/0.081)
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,border,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const amber=steel(0xe67813,0.281,0.155),ruby=steel(0x7c0a13,0.489,0.136),foil=steel(0xac873f,0.727,0.225)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.201,-1.101,black],[-1.101,-0.289,glass],[-0.289,-0.25,black],[-0.25,0.529,paint],[0.529,1.553,glass],[1.553,1.701,carbon]],depth=>0.201*hump((depth+1.109)*2.25)-0.12*hump((depth-1.307)*2.221),reach,0.051)
  const frames=roadWindow(config,sideUV,62,21)
  frames.frame(kit,pillar)
  const glassCap=steel(0x52636e,0.439,0.059)
  glassCap.transparent=true;glassCap.opacity=0.216;glassCap.depthWrite=false;glassCap.forceSinglePass=true
  const hood=(along,ratio,rise=0)=>cap(along<0.5?-1:1,-1.784+0.593*ratio,Math.abs(2*along-1)*(0.099+0.117*ratio),0.004+rise)
  grid(carbon,32,8,(along,ratio)=>hood(along,0.834+0.166*ratio))
  grid(paint,35,16,(along,ratio)=>hood(along,ratio*0.848,0.012*ratio*(1-(2*along-1)**4)))
  trim(black,0.005,along=>hood(along,0.862,0.011),26)
  const badge=(along,ratio)=>cap(along<0.5?-1:1,-2.117+0.031*ratio,Math.abs(2*along-1)*0.092,0.004)
  grid(grate,13,4,badge);border(silver,0.0019,badge,12,5)
  if(!low)marking(grid,silver,'MCLAREN',(along,ratio)=>{
    const point=badge(0.924-0.848*along,0.78-0.571*ratio)
    point[1]+=0.002
    return point
  })
  const snorkel=(along,ratio,lift=0)=>{
    const across=along*2-1,depth=mix(-0.129,0.957,ratio)
    const arch=Math.sqrt(Math.max(0,1-across**4)),height=0.016+0.0179*wave(ratio)
    return roof(across<0?-1:1,depth,Math.abs(across)*(0.23+0.059*wave(ratio)),height*arch+lift)
  }
  grid(paint,37,43,snorkel)
  for(const edge of [0,1])grid(inlet,35,5,(along,ratio)=>{
    const point=snorkel(along,edge)
    point[1]-=0.016*ratio*Math.sqrt(Math.max(0,1-(2*along-1)**4));return point
  })
  trim(carbon,0.004,along=>snorkel(along,0),34)
  const panel=(along,ratio,push=0)=>{
    const spread=2*along-1
    return face(1,spread*(0.964-0.079*(2*ratio-1)**6),0.508+ratio*(0.237-0.022*spread**4),0.008+push)
  }
  grid(inlet,67,20,panel).name='f1-valance';border(carbon,0.006,panel,57,22)
  const slats=(along,ratio,push=0)=>panel(0.218+0.564*along,0.053+0.898*ratio,0.008+push)
  const perforated=low?inlet:honeycomb(121)
  perforated.userData.panelFollower=true
  grid(perforated,49,14,slats)
  for(let bar=0;bar<6;bar++){
    const blade=(along,ratio)=>slats(along,(bar+0.046+0.147*ratio)/5.233,0.006+ratio*0.014)
    grid(grate,37,4,blade).name='f1-tail-slat'
    trim(grate,0.005,along=>blade(along,1),34)
  }
  if(!low){
    for(let mount=0;mount<5;mount++)trim(black,0.006,ratio=>slats(mount/4,ratio,0.009),19)
    const scarlet=steel(0xed1725,.283,.231)
    const plaque=(along,ratio,lift=0)=>slats(.818+.166*along,.116+.277*ratio,.033+lift)
    grid(black,14,8,plaque);border(grate,.002,plaque,14,8)
    marking(grid,scarlet,'F1',(along,ratio)=>plaque(.293+.49*along-.091*ratio,.912-.548*ratio,.004),1.391)
    marking(grid,silver,'MCLAREN',(along,ratio)=>plaque(.104+.801*along-.021*ratio,.266-.181*ratio,.003),.856)
  }
  const recess=(along,ratio,push=0)=>face(1,(2*along-1)*(0.569-0.059*ratio-0.019*ratio**6),0.113+0.189*ratio,0.012+push)
  grid(carbon,62,16,recess);border(black,0.009,recess,51,16)
  const diffuser=(east,along)=>{
    const point=face(1,east,0.11,0.029)
    point[1]=mix(0.078,point[1]-0.009,along**2)
    point[2]-=0.392*(1-along)
    return point
  }
  grid(carbon,76,15,(along,ratio)=>diffuser(2*along-1,ratio))
  const lensCover=steel(0xe93531,0.117,0.071)
  lensCover.transparent=true;lensCover.opacity=0.221;lensCover.depthWrite=false;lensCover.forceSinglePass=true
  const foilSurface=(along,ratio,under=0)=>{
    const across=2*along-1,depth=1.949+(.152-.039*across**4)*ratio
    const point=cap(across<0?-1:1,depth,.713*Math.abs(across),.012)
    point[1]+=.004*wave(ratio)-under*(.005+.004*wave(ratio))
    return point
  }
  const balance=(trim,speed=0,brake=0)=>ease((speed*3.6-80)/34)*ease((brake-.34)/.43)
  const eye=foilSurface(.804,.761,1),foot=[eye[0],eye[1]-.079,eye[2]-.046]
  const pivot=foilSurface(.5,0,1)
  pivot[2]-=.022
  const moving=hingedWing(config,kit,pivot,-.491,foot,eye,balance)
  moving(()=>{
    grid(paint,64,15,foilSurface).name='f1-foil'
    grid(carbon,64,15,(along,ratio)=>foilSurface(along,ratio,1)).name='f1-underside'
    for(const edge of [0,1]){
      grid(carbon,64,3,(along,reach)=>foilSurface(along,edge,reach))
      grid(carbon,3,15,(reach,ratio)=>foilSurface(edge,ratio,reach))
    }
    border(black,.0026,foilSurface,64,15)
  })
  const pocket=(along,ratio)=>{
    const across=2*along-1
    return cap(across<0?-1:1,1.946+(.17-.039*across**4)*ratio,.714*Math.abs(across),.003)
  }
  grid(inlet,64,15,pocket).name='f1-pocket'
  if(!low)for(const side of [-1,1]){
    const slot=(around,reach)=>{
      const point=pocket(.5+side*(.304+.026*reach*Math.cos(2*Math.PI*around)),.644+.241*reach*Math.sin(2*Math.PI*around))
      point[1]+=.0008
      return point
    }
    grid(black,28,4,slot)
    trim(grate,.0024,around=>slot(around,1),28)
  }
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...sideUV(along,ratio),low?0.011:0)
    grid(glass,62,21,window);border(black,0.011,window,56,22)
    trim(paint,0.016,along=>roof(side,mix(-1.066,1.463,along),0.994,0.004),56)
    trim(black,0.006,along=>roof(side,mix(-1.023,-0.311,along),0.955,0.004),38)
    const pane=(along,ratio,push=0)=>pillar(side,mix(-0.343-0.237*ratio,0.218+0.068*ratio,along),0.498+0.387*ratio,(low?0.017:0.004)+push)
    border(black,0.006,pane,26,11)
    frames.post(kit,pillar,side,0.29,0.418,0.022)
    if(!low){
      border(grate,0.002,(along,ratio)=>pane(0.012+0.976*along,0.035+0.93*ratio,-0.001),29,13)
      border(carbon,0.005,(along,ratio)=>pane(along,ratio,-0.012),29,13)
      trim(black,0.0025,along=>roof(side,mix(-0.25,0.421,along),0.408+0.023*wave(along),0.002),27)
      trim(black,0.0025,along=>roof(side,0.421-0.131*ease(along),0.408+0.592*along,0.002),19)
      trim(black,0.0025,along=>roof(side,-0.25+0.066*ease(along),0.408+0.592*along,0.002),19)
    }
    mirror(side,pillar(side,-0.609,0.96),[0.939*side,0.809,-0.655],0.834)
    const cut=(along,ratio,push=0)=>{
      const depth=mix(-0.819+0.626*ratio,-0.682+0.531*ratio,along)
      return wall(side,depth,mix(0.446+0.014*along,0.177+0.021*along,ratio),0.005+push)
    }
    grid(inlet,10,31,cut)
    trim(paint,0.005,ratio=>cut(1,ratio,0.003),23)
    const leading=along=>{
      if(along<2/3){
        const progress=along*1.5
        return wall(side,mix(-0.214,-0.819,progress),mix(0.177,0.446,progress))
      }
      const progress=along*3-2
      return wall(side,-0.819-0.167*progress,mix(0.446,kit.deck(-0.986,1),progress))
    }
    const trailing=along=>wall(side,-0.173+0.593*along-0.084*along**6,mix(0.177,kit.deck(0.336,1),along))
    doorJoints(side,0.177,[[-0.214,-0.986,-0.936,0,leading],[-0.173,0.336,0.418,0,trailing]])
    const latch=(around,radius,push=0)=>wall(side,0.204+0.022*radius*Math.cos(2*Math.PI*around),0.605+0.022*radius*Math.sin(2*Math.PI*around),0.004+push)
    roundGrid(grid,black,26,6,latch,true).name='door-handle'
    trim(silver,0.002,around=>latch(around,0.811,0.001),25)
    roundGrid(grid,grate,26,6,(around,radius)=>latch(around,0.636*radius,0.002+0.002*radius**2),true)
    trim(black,0.0024,ratio=>wall(side,-0.193,0.179-0.071*ratio,0.004),12)
    trim(black,0.0023,along=>wall(side,mix(-0.819,-0.968,along),0.446-0.025*along,0.004),9)
    trim(black,0.0023,along=>wall(side,0.344+0.686*along,0.658+0.022*wave(along)-0.083*along**6,0.004),26)
    trim(black,0.0025,along=>wall(side,-0.193+1.178*along,0.177+0.289*along+0.084*along**9,0.004),38)
    trim(black,0.0022,along=>wall(side,1.648+0.476*along,0.595+0.128*along,0.004),27)
    const blade=(along,ratio)=>wall(side,-0.673+1.38*along,0.302+0.236*along+0.026*ratio,0.004+(0.027+0.025*wave(ratio))*ease((1-along)*2.71))
    const crossing=(edge,ratio)=>{
      let lower=0,upper=1
      for(let step=0;step<15;step++){
        const along=(upper+lower)/2,point=edge(along),depth=(point[2]+0.673)/1.38
        if(point[1]<0.302+0.236*depth+0.026*ratio)lower=along
        else upper=along
      }
      return (edge(upper)[2]+0.673)/1.38
    }
    const cuts=[()=>0]
    for(const edge of [leading,trailing]){
      const start=crossing(edge,0),end=crossing(edge,1)
      for(const gap of [-0.004,0.004])cuts.push(ratio=>mix(start,end,ratio)+gap)
    }
    cuts.push(()=>1)
    for(const index of [0,2,4]){
      const panel=(along,ratio)=>blade(mix(cuts[index](ratio),cuts[index+1](ratio),along),ratio)
      grid(paint,22,9,panel)
      trim(carbon,0.002,along=>panel(along,0),22)
      const inside=(along,ratio,amount)=>{
        const point=panel(along,ratio)
        return blend(point,wall(side,point[2],point[1]),amount)
      }
      for(const edge of [0,1]){
        grid(paint,22,3,(along,ratio)=>inside(along,edge,ratio))
        grid(carbon,9,3,(along,ratio)=>inside(edge,along,ratio))
      }
    }
    oval(grate,wall(side,-0.892,0.504,0.004),[0.003,0.022,0.022])
    oval(amber,wall(side,-0.892,0.504,0.007),[0.005,0.017,0.017])
    trim(black,0.002,along=>cap(side,mix(-2.022,-1.077,along),0.342+0.156*along,0.003),31)
    trim(black,0.002,along=>cap(side,-2.022,0.342*along,0.003),19)
    const head=(along,ratio,up=0)=>{
      const edge=0.953-0.038*(2*ratio-1)**4
      return cap(side,nose+0.111+0.037*along+ratio*(0.254-0.076*along),mix(0.539+ratio*0.059,edge,along),0.006+up)
    }
    grid(lens,42,24,head).name='covered-head-bed';border(black,0.005,head,42,24)
    const dome=(along,ratio)=>.084*Math.max(0,wave(along)*wave(ratio))**.457
    for(let unit=0;unit<2;unit++){
      const offset=unit?.683:.268,width=unit?.196:.153,height=unit?.21:.175
      const ring=(around,ratio,up=0)=>{
        const angle=around*Math.PI*2,reach=height*ratio
        const across=offset+width*ratio*Math.cos(angle)-.108*reach*Math.sin(angle)
        const depth=.485+reach*Math.sin(angle)+.031*ratio*Math.cos(angle)
        const rise=.433*dome(across,depth)+.007*ratio*Math.sin(angle)+up
        return head(across,depth,rise)
      }
      coveredProjector(config.parent,kit,carbon,white,ring,.049,true)
      if(!low){
        grid(grate,48,3,(around,ratio)=>ring(around,1.086-.079*ratio,-.015+.014*ratio))
        grid(silver,48,2,(around,ratio)=>ring(around,1.094-.024*ratio,-.015+.002*wave(ratio)))
      }
    }
    grid(glassCap,42,24,(along,ratio)=>head(along,ratio,dome(along,ratio))).name='covered-head-cover'
    const front=(along,ratio,push=0)=>{
      const round=(2*ratio-1)**4
      return face(-1,side*mix(0.409+0.064*round,0.959-0.056*round,along),0.187+0.116*ratio,0.009+push)
    }
    grid(inlet,34,14,front);border(carbon,0.004,front,31,14)
    for(const edge of [0,1])grid(paint,34,5,(along,ratio)=>front(along,edge+(2*edge-1)*0.17*ratio,0.013*wave(ratio)))
    trim(carbon,0.005,along=>front(along,0.454,0.008),34)
    trim(paint,0.013,ratio=>front(0.193,ratio,0.015),14)
    if(!low){
      for(const edge of [0,1]){
        grid(carbon,34,2,(along,ratio)=>front(along,edge+(1-2*edge)*.065*ratio,.002+.009*ratio*wave(along)))
        grid(grate,2,14,(along,ratio)=>front(edge+(1-2*edge)*.025*along,ratio,.003+.01*along*wave(ratio)))
      }
      for(let fin=1;fin<25;fin++){
        const center=.214+.764*fin/25
        const blade=(along,ratio)=>front(center+.004*along,.042+.916*ratio,.001+.006*along)
        grid(carbon,1,7,blade)
        grid(grate,1,7,(along,ratio)=>front(center+.004+.006*along,.042+.916*ratio,.007-.001*along))
      }
    }
    const indicator=(along,ratio,push=0)=>cap(side,nose+0.009+0.053*ratio,0.531+0.353*along+0.027*(1-2*along)*(2*ratio-1)**4,0.006+push)
    grid(carbon,27,9,indicator);border(black,0.003,indicator,26,9)
    grid(amber,12,6,(along,ratio)=>indicator(0.513+0.396*along,0.133+0.745*ratio,0.002))
    grid(silver,11,7,(along,ratio)=>indicator(0.121+0.391*along,0.133+0.745*ratio,0.002))
    if(!low)for(let rib=1;rib<21;rib++)trim(grate,0.0012,ratio=>indicator(0.121+0.787*rib/21,0.129+ratio*0.754,0.004),5)
    trim(carbon,0.007,along=>face(-1,side*(0.57+0.317*along),0.145,0.008),17)
    const bay=(along,ratio,rise=0)=>roof(side,0.67+0.851*along,0.339+0.524*ratio,(low?0.008:-0.073)+rise)
    grid(inlet,42,16,bay);border(carbon,0.009,bay,35,14)
    if(low)trim(grate,0.034,along=>bay(along,0.611),33)
    else engineBank(kit,bay,{cover:carbon,alloy:foil,wire:silver,lettering:'V12',side})
    if(!low){
      for(const edge of [0.277,0.935])trim(carbon,0.007,along=>roof(side,0.578+along*0.966,edge,0.006),32)
      for(let slat=0;slat<9;slat++){
        const vane=(along,ratio)=>roof(side,0.651+0.103*slat+0.037*along,0.273+ratio*0.659,0.008+0.021*along+0.007*wave(ratio))
        grid(carbon,5,21,vane);trim(grate,0.003,ratio=>vane(1,ratio),21)
      }
    }
    const deck=(along,ratio)=>cap(side,1.693+0.237*along,0.061+0.604*ratio,0.006)
    grid(carbon,24,14,deck)
    for(let slat=1;slat<12;slat++)trim(grate,0.007,along=>deck(along,slat/12),12)
    for(const across of [0.515,0.677]){
      const outside=across>0.6,color=outside?amber:ruby
      const lamp=(around,ratio,push=0)=>{
        const angle=around*Math.PI*2
        const center=face(1,side*across/.805,0.618,0.053)
        center[0]=side*(across+.067*ratio*Math.cos(angle))
        center[1]+=.067*ratio*Math.sin(angle)
        center[2]+=push-(outside?.023:.012)*ratio*Math.cos(angle)+.012*(1-ratio**2)
        return center
      }
      const seat=(around,ratio)=>{
        const point=lamp(around,ratio)
        const base=face(1,point[0]/.805,point[1],low?-.009:0)
        point[2]=base[2]
        return point
      }
      lampHousing(kit,'f1-tail',64,14,color,lamp,seat,{round:true,bead:.005,frame:black})
      if(low){
        if(!outside)trim(red,0.009,around=>lamp(around,0.657,0.002),37)
        continue
      }
      grid(color,108,21,(around,ratio)=>lamp(around,ratio,0.002+0.002*wave(around*36)**2+0.001*wave(10*ratio)**2))
      grid(carbon,64,2,(around,ratio)=>lamp(around,.967+.064*ratio,.005-.012*ratio))
      grid(grate,64,2,(around,ratio)=>lamp(around,.966+.029*ratio,.006+.001*wave(ratio)))
      grid(color,36,4,(around,ratio)=>lamp(around,.148*ratio,.008+.001*wave(around*12)**2*ratio))
      for(const radius of [0.151,0.241,0.358,0.516,0.681,0.826,0.924])trim(outside?amber:red,0.0018,around=>lamp(around,radius,0.0067),62)
      for(let rib=0;rib<36;rib++){
        grid(color,3,7,(across,ratio)=>lamp((rib+.26*(across-.5))/36,.113+.831*ratio,.005+.0024*wave(across)))
      }
      if(!outside)grid(lensCover,52,12,(around,ratio)=>lamp(around,ratio,0.009))
    }
    for(const column of [0,1])for(const row of [0,1]){
      const port=(along,ratio,push=0)=>{
        const width=.398-.054*(1-Math.sqrt(Math.max(0,1-(2*ratio-1)**2)))
        return face(1,side*(.249+.498*column+(along-.5)*width),.382+.061*row+.038*ratio,.009+push)
      }
      lampHousing(kit,'f1-port',25,10,perforated,port,(along,ratio)=>port(along,ratio,-.019),{bead:.003,frame:grate})
      if(column){
        const clear=side<0&&row===1,cover=clear?silver:ruby
        const strip=(along,ratio,push=0)=>port(.716+.275*along,.084+.832*ratio,.006+push)
        grid(cover,12,6,strip).name=clear?'f1-reverse':'f1-reflector'
        border(black,.002,strip,12,6)
        if(!low)for(let rib=1;rib<18;rib++)trim(cover,.0012,ratio=>strip(rib/18,ratio,.001),5)
      }
    }
    const surround=(along,ratio)=>recess(0.5+side*(0.057+0.262*along+0.019*(1-2*along)*(2*ratio-1)**4),0.112+0.809*ratio,0.005)
    grid(perforated,25,12,surround);border(grate,0.004,surround,22,11)
    for(const across of [.12,.219]){
      const center=face(1,side*across/.761,.227,.085)
      center[0]=side*across
      outlet(center,.036,.036,grate,[foil,grate],.143)
      if(!low){
        const throat=(around,radius,push)=>[center[0]+radius*Math.cos(2*Math.PI*around),center[1]+radius*Math.sin(2*Math.PI*around),center[2]+push]
        grid(silver,48,2,(around,ratio)=>throat(around,.0357-.0022*ratio,.0015+.002*wave(ratio)))
        grid(grate,48,3,(around,ratio)=>throat(around,.0303-.003*ratio,-.006-.012*ratio))
      }
    }
    for(const across of [0.425,0.672]){
      const blade=(along,ratio)=>{
        const point=diffuser(side*(across+0.057*along),along)
        point[1]=mix(point[1],0.069+0.011*along**3,ratio)
        point[2]-=0.042*ratio**3
        return point
      }
      grid(carbon,31,7,blade);trim(carbon,0.005,along=>blade(along,1),27)
    }
  }
  if(!low)f1Cabin(kit,{config,black,white,foil,silver,roof,pillar})
}

function f1Cabin(kit,{config,black,white,foil,silver,roof,pillar}){
  const {grid,trim,path,block,line,oval,grate,carbon,lens,inlet,border}=kit
  const suede=steel(0x252528,0.039,0.789),leather=steel(0x74221b,0.066,0.594),seam=steel(0xab9381,0.121,0.58)
  const stations=[
    [0,0.219,0.036,0.113],[0.245,0.216,0.058,0.116],[0.429,0.209,0.102,0.097],
    [0.621,0.232,0.141,0.083],[0.706,0.21,0.174,0.059],[0.806,0.129,0.192,0.033],
    [0.951,0.127,0.23,0.037],[1,0.081,0.251,0.019]
  ]
  block(inlet,[0,0.161,-0.112],[1.343,0.061,1.477])
  for(const side of [-1,1]){
    const lining=(along,ratio)=>{
      const depth=mix(cowl,bulkhead,along)
      const point=blend([side*0.661,0.186,depth],pillar(side,depth,1,-0.005),ratio)
      point[0]-=side*(0.011*wave(ratio)+0.031*wave(along)*hump((ratio-0.583)*11));return point
    }
    grid(suede,38,21,lining)
    trim(grate,0.017,along=>lining(along,0.926),34)
    trim(seam,0.002,along=>lining(along,0.878),34)
    trim(silver,0.008,along=>lining(0.204+0.211*along,0.739+0.047*wave(along)),15)
    for(const edge of [0,1])grid(inlet,14,5,(along,ratio)=>{
      const point=lining(edge,ratio);point[0]*=along;return point
    })
    grid(suede,21,11,(along,ratio)=>{
      const point=pillar(side,bulkhead,ratio);point[0]*=along;point[1]+=0.051*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    trim(suede,0.014,along=>pillar(side,-0.921+0.736*along,0.949-0.913*along,-0.016),24)
    const bay=(along,ratio)=>roof(side,0.658+0.874*along,0.337+0.529*ratio,-0.074)
    for(const edge of [0,1]){
      grid(foil,26,3,(along,ratio)=>blend(bay(along,edge),roof(side,0.658+0.874*along,0.337+0.529*edge,-0.007),ratio))
      grid(foil,14,3,(along,ratio)=>blend(bay(edge,along),roof(side,0.658+0.874*edge,0.337+0.529*along,-0.007),ratio))
    }
    const airbox=(along,ratio)=>roof(side,0.641+0.917*along,0.332*ratio,-0.021-0.014*ratio**2)
    grid(carbon,37,9,airbox);border(grate,0.005,airbox,27,8)
    for(let rib=1;rib<8;rib++)trim(grate,0.004,ratio=>airbox(0.067+rib*0.106,ratio),11)
    grid(carbon,27,4,(along,ratio)=>roof(side,0.637+0.923*along,0.862+0.138*ratio,-0.013))
  }
  for(const side of [-1,0,1]){
    const center=0.452*side,depth=side?0.259:0,scale=side?0.824:1,top=side?0.932:0.994
    const material=side?suede:leather
    const seat=(along,ratio,lift=0)=>{
      const span=2*along-1
      return [center+span*at(stations,ratio,1)*scale,mix(0.234,top,ratio),depth+at(stations,ratio,2)-span**4*at(stations,ratio,3)-lift]
    }
    grid(carbon,27,42,seat);border(carbon,0.011,seat,19,31)
    for(const [bottom,end,span] of [[0.061,0.358,0.321],[0.374,0.657,0.321],[0.788,0.973,0.431]]){
      const pad=(along,ratio)=>seat(0.5+span*(2*along-1),mix(bottom,end,ratio),0.017+0.038*wave(along)*wave(ratio)+0.004*wave(ratio*4)**2)
      grid(material,11,19,pad);border(material,0.008,pad,8,12)
      if(bottom<0.7)for(let rib=1;rib<4;rib++)trim(material,0.004,along=>pad(along,rib/4),11)
    }
    for(const edge of [-1,1]){
      const bolster=(along,ratio)=>seat(0.5+edge*(0.338+0.135*along),0.069+0.61*ratio,0.016+0.031*wave(along)*wave(ratio))
      grid(material,9,21,bolster);border(suede,0.007,bolster,8,16)
      trim(seam,0.0015,ratio=>bolster(0.761,ratio),19)
      const slot=(along,ratio)=>seat(0.5+edge*(0.086+0.214*along),0.698+0.049*ratio,0.008)
      grid(inlet,9,5,slot);border(grate,0.004,slot,8,4)
    }
    const base=(along,ratio)=>[center+(2*along-1)*0.219*scale,0.247+0.062*ratio+0.106*(2*along-1)**4,depth+0.048-0.431*ratio]
    grid(material,22,14,base);border(carbon,0.011,base,19,12)
    trim(seam,0.0017,along=>base(along,0.914),22)
    const harness=(along,ratio)=>[center+(side||1)*scale*(0.172+0.052*along-0.344*ratio),mix(top-0.148,0.294,ratio),depth+0.211-0.297*ratio-0.111*wave(ratio)]
    grid(inlet,4,24,harness);trim(grate,0.002,ratio=>harness(0.13,ratio),18)
    block(silver,harness(0.5,1),[0.034,0.032,0.024])
  }
  const dash=(along,ratio)=>{
    const span=along*2-1
    return [0.668*span,0.642+0.062*wave(ratio)+0.046*hump(span*3.518),-0.82+0.356*ratio-0.102*span**4]
  }
  grid(suede,49,16,dash)
  grid(carbon,49,7,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.156*ratio;point[2]-=0.078*ratio;return point
  })
  trim(grate,0.011,along=>dash(along,1),39)
  trim(seam,0.002,along=>dash(along,0.937),37)
  oval(suede,[0,0.702,-0.533],[0.206,0.089,0.111])
  for(const side of [-1,0,1]){
    const size=side?0.049:0.064
    const gauge=(around,ratio)=>[0.113*side+size*ratio*Math.sin(2*Math.PI*around),0.686+size*ratio*Math.cos(2*Math.PI*around),-0.411]
    oval(inlet,gauge(0,0),[size,size,0.008]);trim(silver,0.004,around=>gauge(around,1),33)
    for(let mark=-12;mark<=12;mark++){
      const start=gauge(mark/32,0.879),end=gauge(mark/32,mark%3===0?0.723:0.811)
      start[2]+=0.009;end[2]+=0.009;line(white,0.00089,start,end)
    }
    const axis=gauge(0,0),end=gauge(-0.353+0.095*side,0.801)
    axis[2]+=0.011;end[2]+=0.011
    if(side<0)line(leather,0.0021,axis,end)
    else kit.pointer(leather,axis,size*0.801,0.75,side?400:0)
  }
  const hub=[0,0.587,-0.311]
  const wheel=around=>[0.166*Math.sin(2*Math.PI*around),hub[1]+0.161*Math.cos(2*Math.PI*around),hub[2]-0.041*Math.cos(2*Math.PI*around)]
  line(black,0.038,hub,[0,0.559,-0.523])
  const finishWheel=kit.steering(hub,0.041/0.161)
  oval(suede,hub,[0.065,0.059,0.038])
  trim(suede,0.017,wheel,53);line(grate,0.018,hub,wheel(0.5))
  for(const side of [-1,1]){
    line(grate,0.019,hub,wheel(side*0.249))
    trim(leather,0.018,ratio=>wheel(side*(0.162+0.16*ratio)),17)
  }
  finishWheel()
  for(const side of [-1,1]){
    path(carbon,0.043,[[side*0.264,0.303,0.029],[side*0.264,0.383,-0.216],[side*0.254,0.521,-0.461]],19)
    for(let key=0;key<5;key++)block(grate,[side*0.264,0.436+key*0.016,-0.229-key*0.031],[0.028,0.011,0.019]).rotation.x=0.478
    line(grate,0.008,roof(side,-0.279,0.557,-0.013),[side*0.333,0.962,-0.378])
    oval(black,[side*0.333,0.962,-0.378],[0.083,0.031,0.019]);oval(silver,[side*0.333,0.962,-0.367],[0.078,0.026,0.011])
    oval(lens,[side*0.557,0.612,-0.512],[0.067,0.027,0.014])
  }
  block(carbon,[.263,.376,-.125],[.161,.068,.183])
  roadShifter(config,kit,{base:new Vector3(.263,.411,-.125),leather:suede,seam,finish:silver})
}
