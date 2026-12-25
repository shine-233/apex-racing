import {coachkit,steel,mix,hump,wave,ease,historicInterior,raceRoundel,intakeTrumpet,shoulderDuct,classicGrille,classicRearGrille,classicMarker,classicLouvers,classicSpoiler,hoodLouvers,lampGlass,coveredProjector,classicTail,gt40Filler,lampScrews} from './coachkit.js'

const body=[
  [-2.034,0.719,0.396,0.501,0.066],[-1.937,0.778,0.45,0.57,0.08],[-1.761,0.83,0.473,0.663,0.067],
  [-1.462,0.877,0.518,0.764,0.052],[-1.202,0.882,0.579,0.779,0.043],[-0.927,0.852,0.632,0.721,0.069],
  [-0.577,0.806,0.681,0.695,0.066],[-0.128,0.799,0.691,0.704,0.074],[0.348,0.809,0.718,0.735,0.069],
  [0.819,0.86,0.786,0.817,0.071],[1.205,0.889,0.819,0.862,0.078],[1.564,0.886,0.831,0.85,0.07],
  [1.863,0.858,0.825,0.838,0.068],[2.018,0.824,0.84,0.849,0.068]
]
const canopy=[
  [-1.02,0.596,0.645],[-0.874,0.693,0.618],[-0.614,0.868,0.56],[-0.383,0.979,0.518],[-0.206,1.017,0.505],
  [0.06,1.026,0.512],[0.374,1.002,0.523],[0.66,0.957,0.519],[0.951,0.9,0.514],[1.382,0.809,0.53]
]
export const gtfortyProfile={body,floor:0.106,front:0.169,back:0.093,tailRoll:.013,
  crease:(depth,ratio)=>0.013*hump((ratio-0.743)*13)*hump((depth+1.199)/0.586)
}

export function gtforty(config){
  const {paint,black,glass,silver,red,white,low}=config
  const windowUV=(along,ratio)=>{
    const start=-0.231-0.569*ratio+0.039*ratio**8,end=0.361+0.385*ratio-0.069*ratio**7
    return [mix(start,end,along),mix(0.071,0.923-0.151*along**5,ratio)]
  }
  const interior=historicInterior(config,windowUV,52,24)
  const kit=coachkit(config,{...gtfortyProfile,...interior,
    scallop:(depth,level)=>-0.037*hump((depth-0.019)/0.728)*hump((level-0.407)*6.218)+0.021*hump((level-0.216)*27),
    fascia:(end,level)=>end<0?0.012*hump((level-0.124)*9)-0.048*hump((level-0.252)*6):-0.026*hump((level-0.382)*5)
  })
  const {carbon,lens,grate,grid,trim,block,border,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  function fastener(finish,center,radius,axis,direction=1){
    const ring=(around,reach,rise)=>{
      const point=center.slice(),angle=2*Math.PI*around
      point[axis]+=direction*radius*rise
      point[(axis+1)%3]+=radius*reach*Math.cos(angle)
      point[(axis+2)%3]+=radius*reach*Math.sin(angle)
      return point
    }
    grid(grate,12,2,(around,ratio)=>ring(around,ratio===1?.76:1.13,ratio===0?-.57:.32))
    grid(finish,6,2,(around,ratio)=>ring(around,.93-.17*ratio**3,.31+.61*ratio))
    grid(finish,6,1,(around,ratio)=>ring(around,.76*ratio,.92))
  }
  const lampPane=lampGlass(0x7f8b91,.174)
  const ivory=steel(0xf9f5eb,0.138,0.284),gasket=steel(0x0f1012,0.073,0.547),amber=steel(0xec7217,0.403,0.147)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.02,-0.941,black],[-0.941,-0.332,glass],[-0.332,-0.287,black],[-0.287,0.414,paint],[0.414,0.482,black],[0.482,1.303,glass],[1.303,1.382,paint]],depth=>0.241*hump((depth+0.967)*2.445)-0.082*hump((depth-1.24)*2.353),depth=>0.841-0.127*ease((depth-0.562)/0.651),0.048)
  interior.fit(kit,roof,pillar)
  if(!low){
    const enamel=steel(0x1c4267,0.453,0.289),bronze=steel(0x9b7751,0.719,0.321)
    block(grate,[0,0.477,0.86],[0.501,0.319,0.703])
    const tray=(along,ratio)=>{
      const across=2*along-1
      return [0.206*across,0.757+0.018*across**6-0.043*ratio,0.539+0.518*ratio]
    }
    grid(silver,22,1,tray);border(grate,0.009,tray,20,1)
    block(bronze,[0,0.778,0.787],[0.196,0.086,0.23]).name='stack-seat'
    const distributor=(around,radius,height)=>[radius*Math.cos(2*Math.PI*around),height,.589+radius*Math.sin(2*Math.PI*around)]
    grid(grate,24,2,(around,ratio)=>distributor(around,.045+.004*wave(ratio),.742+.034*ratio))
    grid(black,24,2,(around,ratio)=>distributor(around,.045*ratio,.782-.006*ratio**2))
    fastener(silver,distributor(0,0,.782),.01,1)
    for(const side of [-1,1]){
      const valve=(along,ratio)=>[side*(0.193+0.149*along),0.721-0.036*along-0.015*ratio,0.548+0.532*ratio]
      grid(enamel,1,1,valve);border(black,0.008,valve,1,1)
      for(const edge of [0,1])for(const end of [false,true]){
        grid(enamel,2,3,(along,ratio)=>{
          const point=end?valve(along,edge):valve(edge,along)
          point[1]-=.109*ratio
          point[0]-=side*.014*ratio**2
          return point
        })
      }
      for(let rib=1;rib<6;rib++)trim(silver,0.004,ratio=>valve(rib/6,0.062+0.876*ratio),2)
      const fuelLine=[side*.113,.758,.787]
      kit.line(bronze,.006,fuelLine,[side*.113,.758,.568])
      kit.line(grate,.01,[side*.113,.758,.568],[side*.113,.617,.568])
      fastener(silver,[side*.113,.758,.568],.01,1)
      kit.line(silver,.008,fuelLine,[side*.088,.758,.787])
      for(const depth of [.592,.728,.787]){
        grid(bronze,6,4,(around,ratio)=>{
          const radius=.009+.002*wave(ratio)
          return [side*.113+radius*Math.cos(2*Math.PI*around),.758+radius*Math.sin(2*Math.PI*around),depth-.009+.018*ratio]
        })
      }
      for(const stop of [0.738,0.837]){
        const barrel=(around,ratio,lift)=>[side*.046+.041*ratio*Math.cos(2*Math.PI*around),lift,stop+.041*ratio*Math.sin(2*Math.PI*around)]
        intakeTrumpet(kit,config,barrel,.842,.819)
      }
      for(let pipe=0;pipe<4;pipe++){
        const depth=0.583+0.131*pipe,end=side*(0.047+0.044*(pipe%2))
        const bend=ratio=>{
          const across=mix(0.362*side,end,ease(ratio))+side*0.033*wave(ratio*2)
          return [across,0.516+0.117*wave(ratio)+0.024*pipe,mix(depth,1.298,ratio)]
        }
        trim(bronze,0.023,bend,26)
        const terminal=(side<0?.5:0)+side*(pipe-1.5)/8
        grid(grate,8,2,(around,ratio)=>{
          const point=distributor(terminal,.032,ratio===0?.772:.794)
          const radius=ratio===1?0:.01
          return [point[0]+radius*Math.cos(2*Math.PI*around),point[1],point[2]+radius*Math.sin(2*Math.PI*around)]
        })
        kit.path(black,.006,[valve(.871,.114+.237*pipe),[side*.24,.796,depth],[side*.147,.787,.6+.024*pipe],distributor(terminal,.032,.788)],17)
      }
      for(let stud=0;stud<5;stud++)fastener(silver,valve(.851,.077+.209*stud),.009,1)
      trim(grate,0.015,along=>roof(side,0.511+0.711*along,0.859,-0.041),23)
    }
  }
  const front=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.523+0.074*wave(ratio)),0.142+0.214*ratio+0.015*wave(along)*(2*ratio-1),0.012+push)
  classicGrille(kit,config,front,carbon,31,8,.022)
  const rear=(along,ratio,push=0)=>face(1,(along*2-1)*(.956-.038*(2*ratio-1)**10),.298+ratio*.441+.008*(1-2*ratio)*(2*along-1)**14,.011+push)
  classicRearGrille(kit,config,rear)
  for(const side of [-1,1]){
    classicLouvers(kit,config,side)
    gt40Filler(kit,side,low)
  }
  const wing=(along,ratio)=>{
    const across=2*along-1,point=cap(across<0?-1:1,tail-0.077+0.077*ratio,Math.abs(across)*0.947,ratio*0.052+0.004)
    return point
  }
  classicSpoiler(kit,config,wing,.052,62,9)
  raceRoundel(kit,config,ivory,gasket)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,52,24,window);border(gasket,0.011,window,47,22)
    trim(paint,0.016,along=>roof(side,mix(-0.892,1.231,along),0.991,0.003),51)
    trim(silver,0.004,along=>roof(side,mix(-0.867,-0.336,along),0.951,0.004),31)
    trim(black,0.003,along=>roof(side,mix(-0.279,0.337,along),0.576,0.003),28)
    trim(black,0.003,along=>roof(side,0.337,0.576+0.424*along,0.003),19)
    interior.post(kit,pillar,side,0.264,0.401,0.018,gasket)
    interior.slider(kit,(along,ratio,push=0)=>pillar(side,-0.198+0.368*along,0.37+0.414*ratio,(low?0.018:0.006)+push))
    if(!low)for(const edge of [0,1])for(let rivet=0;rivet<8;rivet++)fastener(silver,window(rivet/7,edge),.007,0,side)
    mirror(side,cap(side,-0.794,0.827),[0.848*side,0.797,-0.788],0.753,silver)
    doorJoints(side,0.232,[[-0.727,-0.672,-0.761,0.007],[0.361,0.231,0.401,0.006]])
    interior.latch(kit,side,0.145,0.563,0.102)
    grid(ivory,51,6,(along,ratio)=>wall(side,mix(kit.startDoor,kit.endDoor,along),0.161+0.063*ratio,0.006))
    trim(paint,0.004,along=>wall(side,mix(kit.startDoor,kit.endDoor,along),0.175,0.011),41)
    interior.intake(kit,side)
    shoulderDuct(kit,config,side)
    const lamp=(along,ratio,raise=0)=>cap(side,nose+0.032+ratio*0.424,0.591+along*0.342-0.014*ratio,0.011+raise+0.015*wave(along)*wave(ratio))
    grid(lens,32,36,lamp).name='covered-head-bed';border(gasket,0.007,lamp,32,36)
    grid(lampPane,32,36,(along,ratio)=>lamp(along,ratio,.061*(wave(along)*wave(ratio))**.407)).name='covered-head-cover'
    for(const [offset,level,size] of [[0.461,0.326,0.271],[0.522,0.699,0.314]]){
      const ring=(around,ratio,push=0)=>lamp(offset+Math.cos(around*2*Math.PI)*ratio*size,level+Math.sin(around*2*Math.PI)*ratio*size*0.568,0.017+push)
      coveredProjector(config.parent,kit,grate,white,ring,.027,true)
    }
    lampScrews(config,lamp)
    const fog=(around,ratio,push=0)=>face(-1,side*(0.769+0.11*ratio*Math.cos(around*2*Math.PI)),0.233+0.077*ratio*Math.sin(around*2*Math.PI),0.012+push)
    const first=config.parent.children.length
    kit.headlamp(fog,white,true,low?.024:.018)
    const [base,collar,...optics]=config.parent.children.slice(first)
    base.name='gt40-fog-base'
    collar.name='gt40-fog-collar'
    for(const optic of optics)optic.name='gt40-fog-optic'
    const windowCover=(around,ratio)=>fog(around,ratio*.935,.016+.014*(1-ratio**4))
    grid(lampPane,54,12,windowCover).name='gt40-fog-pane'
    grid(silver,54,5,(around,ratio)=>fog(around,.935+.065*ratio,.016*(1-ratio)+.003*wave(ratio))).name='gt40-fog-ring'
    if(!low){
      trim(gasket,.0038,around=>fog(around,1.083,-.007),50)
      for(let bolt=0;bolt<4;bolt++)fastener(grate,fog((bolt+.5)/4,.982,.007),.0032,2,-1)
    }
    classicMarker(kit,config,side,amber,.811,.379,.087,.019)
    const taillamp=(around,ratio,push=0)=>face(1,side*(0.772+0.12*ratio*Math.cos(2*Math.PI*around)),0.603+0.099*ratio*Math.sin(2*Math.PI*around),0.043+push)
    classicTail(kit,config,taillamp,black,amber,.043,.007)
    outlet(face(1,side*0.103,0.539,0.104),0.068,0.064,silver,null,.151,true)
    const deck=(along,ratio)=>cap(side,1.407+along*0.419,0.243+ratio*0.396,0.007)
    hoodLouvers(kit,{name:'engine',low,surface:deck,count:9,height:.015,finish:grate,frame:carbon,rim:silver,gauge:.007})
    const stripe=(along,ratio)=>cap(side,mix(nose,-0.964,along),0.024+ratio*0.153,0.003)
    grid(ivory,46,low?6:3,stripe)
    grid(ivory,29,low?5:3,(along,ratio)=>roof(side,mix(-0.281,0.411,along),0.034+ratio*0.248,0.003))
    grid(ivory,34,low?5:3,(along,ratio)=>cap(side,mix(1.331,tail-0.077,along),0.024+ratio*0.151,0.004))
    grid(ivory,11,low?5:3,(along,ratio)=>wing(0.5+side*(0.011+0.078*ratio),along).map((value,index)=>index===1?value+0.003:value))
    const bracket=(along,rise,offset=0)=>face(1,side*(.473+offset),.115+.172*rise,.006+along*(.047-.032*rise+.012*wave(rise)))
    for(const edge of [-1,1])grid(grate,7,14,(along,rise)=>bracket(along,rise,.007*edge)).name='ford-tail-bracket'
    for(const edge of [0,1]){
      grid(grate,4,14,(along,rise)=>bracket(edge,rise,.007*(2*along-1)))
      grid(grate,7,4,(along,rise)=>bracket(along,edge,.007*(2*rise-1)))
    }
    grid(carbon,6,18,(along,rise)=>bracket(0,rise,.032*(2*along-1)))
    for(const edge of [-1,1])grid(carbon,3,18,(along,rise)=>{
      const seat=bracket(0,rise,.032*edge)
      seat[2]-=.022*along
      return seat
    }).name='ford-tail-foot'
    if(!low)for(const rise of [.149,.831])for(const edge of [-1,1])fastener(silver,bracket(0,rise,.019*edge),.0045,2)
    raceRoundel(kit,config,ivory,gasket,side)
  }
  if(low)trim(black,0.008,along=>roof(1,mix(-0.909,-0.57,along),0.043+0.586*along,0.011),26)
}
