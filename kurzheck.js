import {Group} from 'three'
import {coachkit,steel,mix,blend,hump,wave,ease,historicInterior,raceRoundel,intakeTrumpet,shoulderDuct,classicGrille,classicMarker,classicLouvers,classicSpoiler,ovalMirror,lampGlass,coveredProjector,lampHousing,lampScrews} from './coachkit.js'

const body=[
  [-2.035,0.808,0.315,0.366,0.071],[-1.969,0.881,0.367,0.43,0.072],[-1.817,0.925,0.414,0.536,0.069],
  [-1.596,0.943,0.446,0.717,0.064],[-1.321,0.955,0.477,0.812,0.069],[-1.148,0.954,0.491,0.823,0.071],
  [-0.918,0.924,0.49,0.784,0.069],[-0.672,0.901,0.498,0.676,0.082],[-0.259,0.89,0.51,0.537,0.074],
  [0.153,0.895,0.538,0.557,0.073],[0.486,0.92,0.551,0.603,0.071],[0.749,0.961,0.561,0.743,0.061],
  [1.142,0.99,0.546,0.834,0.066],[1.519,0.985,0.529,0.794,0.053],[1.816,0.953,0.572,0.792,0.054],
  [2.013,0.93,0.627,0.837,0.054]
]
const canopy=[
  [-1.419,0.467,0.498],[-1.216,0.579,0.519],[-0.979,0.728,0.499],[-0.727,0.852,0.468],[-0.463,0.919,0.462],
  [-0.213,0.937,0.462],[0.093,0.918,0.467],[0.294,0.87,0.454],[0.478,0.782,0.428],[0.609,0.645,0.393],[0.658,0.549,0.364]
]

export const kurzheckProfile={body,floor:0.096,front:0.137,back:0.044,tailRoll:.008,
  crease:(depth,ratio)=>-0.026*hump((ratio-0.45)*12.81)*hump((depth+1.151)/0.629)+0.052*hump((ratio-0.565)*12)*hump((depth-1.594)/0.737)
}

export function kurzheckMirror(side,cap){
  return {anchor:cap(side,-0.909,0.932),center:[side*0.944,0.822,-0.865],lens:[side*0.944,0.822,-0.781],radiusX:0.059,radiusY:0.041,exponent:1,size:1}
}

export function kurzheck(config){
  const {paint,glass,black,red,white,silver,low}=config
  const windowUV=(along,ratio)=>[mix(-0.387-0.729*ratio+0.065*ratio**6,0.187+0.303*ratio-0.031*ratio**6,along),mix(0.043,0.931-0.199*along**7,ratio)]
  const interior=historicInterior(config,windowUV,56,22)
  const kit=coachkit(config,{...kurzheckProfile,...interior,
    scallop:(depth,level)=>-0.038*hump(depth/0.767)*hump((level-0.204)*13.657),
    fascia:(end,level)=>end<0?0.031*hump((level-0.227)*12.383):-0.073*hump((level-0.291)*8.863)
  })
  const {inlet,lens,grate,grid,trim,line,oval,border,outlet,cap,face,cabin,nose,tail}=kit
  const lampPane=lampGlass(0x70808a,.167)
  const bronze=low?null:steel(0xad8455,.766,.324)
  const orange=steel(0xf9680b,0.19,0.277),enamel=steel(0xf8f5ea,0.136,0.291),gasket=steel(0x111319,0.11,0.56),amber=steel(0xf1801c,0.431,0.177)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.419,-1.304,gasket],[-1.304,-0.449,glass],[-0.449,-0.414,gasket],[-0.414,0.279,paint],[0.279,0.579,glass],[0.579,0.658,paint]],depth=>0.328*hump((depth+1.306)*2.082)-0.07*hump((depth-0.643)*3.64),depth=>0.828-0.187*ease((depth-0.272)/0.384),0.064)
  interior.fit(kit,roof,pillar)
  const band=(project,start,end,span)=>{
    const surface=(along,ratio)=>project(along<0.5?-1:1,mix(start,end,ratio),Math.abs(2*along-1)*span,0.003)
    grid(orange,22,46,surface)
    for(const edge of [0,1])trim(gasket,0.0035,ratio=>surface(edge,ratio),39)
  }
  band(cap,nose,-1.382,0.171);band(roof,-0.411,0.278,0.343);band(cap,0.667,tail,0.156)
  raceRoundel(kit,config,enamel,gasket)
  const intake=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.493+0.044*wave(ratio)),0.141+ratio*0.124+0.012*wave(along),0.014+push)
  classicGrille(kit,config,intake,gasket,24,6,.017)
  const rear=(along,ratio,push=0)=>{
    const across=2*along-1,top=cap(across>0?1:-1,tail,Math.abs(across))[1]
    return face(1,across*0.986,mix(0.103,top-0.066,ratio),0.014+push)
  }
  grid(inlet,64,26,rear);border(gasket,0.012,rear,57,24)
  const housing=(around,ratio,lift=0)=>{
    const angle=around*2*Math.PI,span=1-ratio*0.461
    return [Math.cos(angle)*span*0.154,0.317+Math.sin(angle)*span*0.152,tail-0.063+ratio*0.152+lift]
  }
  const upper=[0,.512,tail+.058],lower=[0,.162,tail+.029]
  function bolt(center,radius,vertical=false){
    const ring=(around,reach,lift)=>{
      const east=radius*reach*Math.cos(around*2*Math.PI),rise=radius*reach*Math.sin(around*2*Math.PI)
      return [center[0]+east,center[1]+(vertical?lift*radius:rise),center[2]+(vertical?rise:lift*radius)]
    }
    grid(grate,12,2,(around,ratio)=>ring(around,ratio===1?.84:1.17,ratio===0?-1.48:-.41))
    grid(silver,6,3,(around,ratio)=>ring(around,1-.14*ratio**4,-.45+1.04*ratio))
    grid(silver,6,1,(around,ratio)=>ring(around,.86-.45*ratio,.59))
    grid(grate,6,1,(around,ratio)=>ring(around,.41*ratio,.39+.2*ratio))
  }
  for(const point of [upper,lower]){
    line(grate,.018,point,[point[0],point[1],tail-.085])
    oval(grate,point,[.021,.021,.021]).name='truss-joint'
  }
  grid(grate,48,16,housing).name='gearbox-housing';oval(grate,[0,0.317,tail+0.091],[0.082,0.082,0.036])
  if(!low){
    const casting=steel(0x726c63,.596,.46)
    for(let index=0;index<16;index++){
      const rib=(along,up)=>{
        const around=index/16+.005*(2*up-1),ratio=.327+.616*along
        const point=housing(around,ratio),radius=.009*wave(up)*wave(along)**.4
        point[0]+=radius*Math.cos(2*Math.PI*around)
        point[1]+=radius*Math.sin(2*Math.PI*around)
        return point
      }
      grid(casting,14,6,rib).name='gearbox-rib'
    }
    const plug=(around,along)=>{
      const radius=along<.62?.023:.021
      return [radius*Math.cos(2*Math.PI*around),.317+radius*Math.sin(2*Math.PI*around),tail+.122+.012*along]
    }
    grid(casting,6,4,plug)
    grid(casting,6,1,(around,radius)=>blend([0,.317,tail+.134],plug(around,1),radius))
  }
  for(const ratio of [0.188,0.472,0.816,0.984])trim(silver,0.005,around=>housing(around,ratio,0.006),38)
  for(let stud=0;stud<8;stud++){
    const center=housing(stud/8,1,.012)
    if(low)oval(silver,center,[.009,.009,.011])
    else bolt(center,.009)
  }
  const fan=(around,ratio,lift=0)=>{
    const angle=around*2*Math.PI
    return [0.233*ratio*Math.cos(angle),0.603+lift,1.123+0.233*ratio*Math.sin(angle)]
  }
  grid(inlet,72,9,fan).name='fan-seat'
  trim(grate,.021,around=>fan(around,1),72)
  trim(silver,.007,around=>fan(around,.903,.009),72).name='fan-rim'
  grid(grate,72,7,(around,ratio)=>fan(around,1,ratio*-.081))
  if(!low){
    grid(grate,72,5,(around,ratio)=>fan(around,.897,.011-.013*ratio)).name='fan-shroud'
    for(let rib=0;rib<8;rib++)trim(silver,.002,along=>fan(rib/8,.252+.645*along,.001),10)
  }
  const first=config.parent.children.length
  for(let index=0;index<19;index++){
    const vane=(along,ratio,under=0)=>{
      const camber=.013*wave(along)+.004*(1-along)+.006*along*ratio
      const gauge=.0024+.0019*(1-ratio)+.0011*wave(along)
      return fan((index+.811*along+1.207*ratio)/19,.217+ratio*.628,.009+camber-gauge*under)
    }
    grid(silver,9,11,vane).name='fan-blade'
    if(!low){
      grid(grate,9,11,(along,ratio)=>vane(along,ratio,1)).name='fan-bottom'
      for(const edge of [0,1]){
        grid(silver,2,11,(under,ratio)=>vane(edge,ratio,under)).name='fan-wall'
        grid(grate,9,2,(along,under)=>vane(along,edge,under)).name='fan-tip'
      }
    }
  }
  oval(grate,[0,.622,1.123],[.064,.027,.065]).name='fan-hub'
  oval(silver,[0,.644,1.123],[.029,.016,.029])
  if(!low){
    trim(silver,.0024,around=>fan(around,.194,.038),40)
    for(let index=0;index<6;index++)bolt(fan(index/6,.192,.041),.005,true)
    const rotor=new Group()
    rotor.position.set(0,0.603,1.123)
    for(const part of config.parent.children.slice(first)){
      part.position.sub(rotor.position)
      rotor.add(part)
    }
    config.parent.add(rotor)
    let previous=0
    config.parent.userData.coolingFan={rotor,update(rev,clock){
      const step=Math.max(0,Math.min(0.1,clock-previous))
      previous=clock
      if(clock===0)rotor.rotation.y=0
      else rotor.rotation.y=(rotor.rotation.y+step*rev*config.car.rpm*0.69*Math.PI/30)%(2*Math.PI)
    }}
  }
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.011:0)+push)
    grid(glass,56,22,window);border(black,0.009,window,47,21)
    interior.slider(kit,(along,ratio,push=0)=>window(0.369+along*0.392,0.28+ratio*0.573,0.006+push))
    if(!low)for(let stud=1;stud<16;stud++)oval(silver,window(stud/16,0.978,0.009),[0.004,0.005,0.005])
    trim(paint,0.015,along=>roof(side,mix(-1.284,0.497,along),0.997,0.004),43)
    trim(black,0.003,along=>roof(side,mix(-0.418,0.261,along),0.429,0.002),21)
    trim(black,0.003,ratio=>roof(side,0.261,0.429+ratio*0.569,0.002),17)
    const threshold=depth=>0.184+0.027*((depth-kit.startDoor)/(kit.endDoor-kit.startDoor))**4
    doorJoints(side,threshold,[[-0.681,-0.504,-1.051,0.017],[0.171,0.337,0.459,-0.006]])
    interior.latch(kit,side,0.173,0.424,0.082)
    const mirror=kurzheckMirror(side,cap)
    ovalMirror(kit,config,side,orange,mirror.anchor,mirror.center,mirror.lens,[0.068,0.046,0.094],[mirror.radiusX,mirror.radiusY],{sweep:0.276})
    line(silver,0.011,mirror.anchor,mirror.center)
    const lensCover=(along,ratio,lift=0)=>cap(side,-1.995+0.347*along+0.026*ratio,0.569+0.033*along+(0.361-0.035*along)*ratio,0.011+lift)
    grid(lens,36,28,lensCover).name='covered-head-bed';border(silver,0.007,lensCover,36,28)
    grid(lampPane,36,28,(along,ratio)=>lensCover(along,ratio,.066*(wave(along)*wave(ratio))**.337)).name='covered-head-cover'
    for(const across of [0.281,0.719]){
      const headlamp=(around,ratio,lift=0)=>lensCover(0.43+0.213*ratio*Math.cos(2*Math.PI*around),across+0.185*ratio*Math.sin(2*Math.PI*around),0.017+lift)
      coveredProjector(config.parent,kit,grate,white,headlamp,.027,true)
    }
    lampScrews(config,lensCover)
    classicLouvers(kit,config,side)
    trim(black,0.003,along=>cap(side,mix(nose,-1.218,along),0.482,0.003),25)
    const ductSide=(along,ratio,push=0)=>face(-1,side*(0.625+0.276*along),0.134+0.083*ratio+0.024*along,0.013+push)
    classicGrille(kit,config,ductSide,paint,7,4,.014)
    classicMarker(kit,config,side,amber,.814,.282,.056,.021)
    shoulderDuct(kit,config,side)
    interior.intake(kit,side)
    const bay=(along,ratio)=>cap(side,0.768+0.661*along,0.273+ratio*0.151,0.015)
    grid(inlet,38,12,bay).name='stack-seat';border(grate,0.007,bay,33,12)
    const pipe=(along,ratio,lift)=>{
      const point=bay(along,ratio)
      point[1]+=lift
      return point
    }
    const rail=(around,along,radius=.006)=>pipe(along,.931+radius*Math.cos(around*2*Math.PI)/.144,.013+radius*Math.sin(around*2*Math.PI))
    if(!low){
      grid(silver,16,42,rail).name='stack-rail'
      for(const edge of [0,1])grid(bronze,16,2,(around,ratio)=>rail(around,edge,.006*ratio))
    }
    for(let unit=0;unit<6;unit++){
      const mouth=(around,ratio,lift=0)=>{const point=bay(0.083+0.165*unit+0.069*ratio*Math.cos(2*Math.PI*around),0.5+0.312*ratio*Math.sin(2*Math.PI*around));point[1]+=lift;return point}
      if(low){
        grid(inlet,21,4,(around,ratio)=>mouth(around,ratio,0.015));trim(silver,0.006,around=>mouth(around,1,0.017),25)
      }else{
        intakeTrumpet(kit,config,mouth,.057,-.002)
        trim(silver,.0034,around=>mouth(around,.773,.008),28)
        const along=.083+unit*.165
        const ferrule=(around,ratio)=>{
          const angle=around*2*Math.PI,radius=.0089-.0013*Math.cos(ratio*Math.PI*4)
          return pipe(along+(.034*ratio-.017)/.661,.931+radius*Math.cos(angle)/.144,.013+radius*Math.sin(angle))
        }
        grid(bronze,6,8,ferrule).name='stack-coupling'
        for(const edge of [0,1])grid(bronze,12,1,(around,ratio)=>blend(ferrule(around,edge),rail(around,along+(.034*edge-.017)/.661),ratio))
        const tube=(around,ratio)=>{
          const angle=around*2*Math.PI
          return pipe(along+.0052*Math.cos(angle),.931-.196*ratio,.013+.015*ratio+.006*wave(ratio)+.0035*Math.sin(angle))
        }
        grid(grate,12,12,tube).name='stack-line'
        grid(bronze,6,4,(around,ratio)=>{
          const angle=around*2*Math.PI,radius=.006-.001*Math.cos(2*Math.PI*ratio)
          return pipe(along+radius*Math.cos(angle)/.661,.713+.086*ratio,.028+radius*Math.sin(angle))
        })
        line(grate,.005,pipe(along,.931,0),pipe(along,.931,.013))
      }
    }
    const ramp=(along,ratio)=>cap(side,1.689+0.324*along,0.557+0.408*ratio,0.005+0.054*along**2)
    classicSpoiler(kit,config,(across,along)=>ramp(along,across),.054,25,23)
    for(const edge of [0,1])trim(paint,.008,along=>ramp(along,edge),23)
    const node=(across,up,reach)=>{
      const center=[side*across,up,tail+reach]
      oval(grate,center,[.018,.018,.018]).name='truss-joint'
      return center
    }
    const strutMount=node(.558,.513,.034),heel=node(.552,.168,.029),elbow=node(.321,.141,.033)
    const anchor=node(.673,.531,.014),cross=node(.183,.301,.054)
    const mid=node(.126,.368,.055),tie=node(.433,.442,.041)
    for(const [first,second] of [[upper,mid],[mid,cross],[cross,elbow],[elbow,heel],[lower,cross],[cross,tie],[tie,strutMount],[strutMount,anchor]]){
      line(grate,.016,first,second).name='truss-brace'
    }
    line(grate,.011,mid,tie).name='truss-brace'
    line(silver,.009,heel,anchor).name='truss-brace'
    for(const point of [heel,strutMount,anchor]){
      line(grate,.014,point,[point[0],point[1],tail-.12])
      if(!low)bolt([point[0],point[1],point[2]+.016],.008)
    }
    if(!low){
      const support=(along,rise)=>face(1,side*(.637+.294*along),.509+.163*rise,.019+.006*wave(along))
      grid(grate,22,9,support);border(gasket,.004,support)
      for(const station of [.056,.944])bolt(support(station,.164),.006)
      const cooler=(along,rise,reach=0)=>face(1,side*(.729+.175*along),.213+.224*rise,.021+reach)
      grid(inlet,18,22,cooler).name='transaxle-cooler'
      border(grate,.007,cooler,18,22)
      for(let row=1;row<17;row++)grid(grate,18,3,(along,across)=>cooler(along,(row+.297*(across-.5))/17,.002+.003*wave(across)))
      for(const station of [.148,.852])trim(grate,.003,along=>cooler(station,along,.005),24)
      kit.path(grate,.008,[cooler(.158,.986),face(1,side*.639,.46,.032),tie,[side*.227,.407,tail-.069]],20)
    }
    outlet(face(1,side*0.414,0.266,0.119),0.069,0.069,silver,null,.172,true)
    const lamp=(along,ratio,push=0)=>face(1,side*(0.677+0.231*along),0.568+0.095*ratio,0.043+push)
    lampHousing(kit,'classic-tail',24,8,gasket,lamp,(along,ratio)=>lamp(along,ratio,low?-.057:-.049),{frame:silver,bead:.005})
    const cell=(along,ratio)=>lamp(along,0.073+0.854*ratio,0.004+0.004*wave(ratio))
    grid(red,18,9,(along,ratio)=>cell(0.043+0.606*along,ratio)).name='classic-lamp-guide'
    grid(amber,8,9,(along,ratio)=>cell(0.685+0.272*along,ratio)).name='classic-lamp-core'
    trim(silver,0.0021,ratio=>cell(0.667,ratio),12)
    if(!low)for(let rib=1;rib<13;rib++)trim(gasket,0.0006,ratio=>cell(0.052+0.069*rib,ratio),8)
    raceRoundel(kit,config,enamel,gasket,side)
  }
}
