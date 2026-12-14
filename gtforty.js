import {coachkit,steel,mix,hump,wave,ease,historicInterior} from './coachkit.js'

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
export const gtfortyProfile={body,floor:0.106,front:0.169,back:0.093,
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
  const {carbon,inlet,lens,grate,grid,trim,line,oval,block,border,duct,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const ivory=steel(0xf9f5eb,0.138,0.284),gasket=steel(0x0f1012,0.073,0.547),amber=steel(0xec7217,0.403,0.147)
  const {roof,pillar}=cabin(canopy,[[-1.02,-0.941,black],[-0.941,-0.332,glass],[-0.332,-0.287,black],[-0.287,0.414,paint],[0.414,0.482,black],[0.482,1.303,glass],[1.303,1.382,paint]],depth=>0.241*hump((depth+0.967)*2.445)-0.082*hump((depth-1.24)*2.353),depth=>0.841-0.127*ease((depth-0.562)/0.651),0.048)
  interior.fit(kit,roof,pillar)
  if(!low){
    const enamel=steel(0x1c4267,0.453,0.289),bronze=steel(0x9b7751,0.719,0.321)
    block(grate,[0,0.477,0.86],[0.501,0.319,0.703])
    const tray=(along,ratio)=>{
      const across=2*along-1
      return [0.206*across,0.757+0.018*across**6-0.043*ratio,0.539+0.518*ratio]
    }
    grid(silver,22,16,tray);border(grate,0.009,tray,20,13)
    block(bronze,[0,0.778,0.787],[0.196,0.086,0.23])
    for(const side of [-1,1]){
      const valve=(along,ratio)=>[side*(0.193+0.149*along),0.721-0.036*along-0.015*ratio,0.548+0.532*ratio]
      grid(enamel,16,27,valve);border(black,0.008,valve,13,21)
      for(let rib=1;rib<6;rib++)trim(silver,0.004,ratio=>valve(rib/6,0.062+0.876*ratio),14)
      for(const stop of [0.738,0.837]){
        const barrel=(angle,ratio)=>[side*0.046+(0.032+0.009*ratio**2)*Math.cos(2*Math.PI*angle),0.796+0.046*ratio,stop+(0.032+0.009*ratio**2)*Math.sin(2*Math.PI*angle)]
        grid(silver,21,6,barrel);trim(silver,0.004,angle=>barrel(angle,1),21)
        oval(inlet,[side*0.046,0.826,stop],[0.033,0.006,0.033])
      }
      for(let pipe=0;pipe<4;pipe++){
        const depth=0.583+0.131*pipe,end=side*(0.047+0.044*(pipe%2))
        const bend=ratio=>{
          const across=mix(0.362*side,end,ease(ratio))+side*0.033*wave(ratio*2)
          return [across,0.516+0.117*wave(ratio)+0.024*pipe,mix(depth,1.298,ratio)]
        }
        trim(bronze,0.023,bend,26)
        kit.path(black,0.006,[valve(0.871,0.114+0.237*pipe),[side*0.24,0.796,depth],[side*0.147,0.787,0.637],[side*0.041,0.77,0.563]],17)
      }
      for(let stud=0;stud<5;stud++)oval(silver,valve(0.851,0.077+0.209*stud),[0.008,0.009,0.009])
      trim(grate,0.015,along=>roof(side,0.511+0.711*along,0.859,-0.041),23)
    }
  }
  const front=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.523+0.074*wave(ratio)),0.142+0.214*ratio+0.015*wave(along)*(2*ratio-1),0.012+push)
  duct(front,31,8,carbon,0.01)
  const rear=(along,ratio,push=0)=>face(1,(along*2-1)*0.953,0.298+ratio*0.441,0.011+push)
  duct(rear,47,13,grate,0.012)
  trim(black,0.015,along=>rear(along,0.392,0.014),51)
  const hood=(along,ratio)=>cap(along<0.5?-1:1,-1.83+ratio*0.439,Math.abs(2*along-1)*(0.442-0.069*ratio),0.007)
  grid(inlet,47,16,hood);border(paint,0.008,hood,43,15)
  for(let fin=1;fin<7;fin++)trim(grate,0.008,along=>hood(along,fin/7),34)
  trim(paint,0.018,ratio=>hood(0.5,ratio),23)
  const wing=(along,ratio)=>{
    const across=2*along-1,point=cap(across<0?-1:1,tail-0.077+0.077*ratio,Math.abs(across)*0.947,ratio*0.052+0.004)
    return point
  }
  grid(paint,62,9,wing);trim(paint,0.009,along=>wing(along,1),58)
  const mark=(along,ratio)=>cap(Math.sign(Math.cos(2*Math.PI*along)),-1.223+Math.sin(2*Math.PI*along)*0.144*ratio,Math.abs(Math.cos(2*Math.PI*along))*0.177*ratio,0.014)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,52,24,window);border(gasket,0.011,window,47,22)
    trim(paint,0.016,along=>roof(side,mix(-0.892,1.231,along),0.991,0.003),51)
    trim(silver,0.004,along=>roof(side,mix(-0.867,-0.336,along),0.951,0.004),31)
    trim(black,0.003,along=>roof(side,mix(-0.279,0.337,along),0.576,0.003),28)
    trim(black,0.003,along=>roof(side,0.337,0.576+0.424*along,0.003),19)
    trim(black,0.009,ratio=>pillar(side,0.264+0.137*ratio,0.072+0.779*ratio,0.012),24)
    const slider=(along,ratio)=>pillar(side,-0.198+0.368*along,0.37+0.414*ratio,0.018)
    border(silver,0.003,slider,17,12)
    if(!low)for(const edge of [0,1])for(let rivet=0;rivet<8;rivet++)oval(silver,window(rivet/7,edge),[0.007,0.007,0.007])
    mirror(side,cap(side,-0.794,0.827),[0.848*side,0.797,-0.788],0.753,silver)
    trim(black,0.003,along=>wall(side,-0.727+0.055*along,0.225+0.366*along,0.004),24)
    trim(black,0.003,along=>wall(side,0.361+0.087*along,0.221+0.404*along,0.004),24)
    trim(black,0.003,along=>wall(side,mix(-0.728,0.361,along),0.222,0.004),29)
    grid(ivory,51,6,(along,ratio)=>wall(side,mix(kit.startDoor,kit.endDoor,along),0.161+0.063*ratio,0.006))
    trim(paint,0.004,along=>wall(side,mix(kit.startDoor,kit.endDoor,along),0.175,0.011),41)
    const scoop=(along,ratio,push=0)=>wall(side,0.462+0.356*along-0.176*ratio,0.302+ratio*0.26+0.043*along,0.012+push)
    grid(inlet,21,13,scoop);border(paint,0.019,scoop)
    for(let fin=1;fin<7;fin++)trim(grate,0.004,ratio=>scoop(fin/7,ratio,0.004),12)
    const mouth=(along,ratio)=>cap(side,0.614+along*0.297,0.679+0.216*ratio,0.134*(1-along)*wave(ratio)**0.514+0.009)
    grid(paint,25,26,mouth);trim(paint,0.009,ratio=>mouth(0,ratio),26)
    grid(inlet,22,6,(along,ratio)=>{const point=mouth(0,along);point[1]-=0.134*ratio*wave(along)**0.514;return point})
    const lamp=(along,ratio,raise=0)=>cap(side,nose+0.032+ratio*0.424,0.591+along*0.342-0.014*ratio,0.011+raise+0.015*wave(along)*wave(ratio))
    grid(lens,26,29,lamp);border(gasket,0.007,lamp,24,27)
    for(const [offset,level,size] of [[0.461,0.326,0.271],[0.522,0.719,0.348]]){
      const ring=(around,ratio,push=0)=>lamp(offset+Math.cos(around*2*Math.PI)*ratio*size,level+Math.sin(around*2*Math.PI)*ratio*size*0.568,0.009+push)
      kit.headlamp(ring,white,true)
    }
    if(!low)for(const edge of [0,1])for(let rivet=0;rivet<5;rivet++)oval(silver,lamp(edge,rivet/4,0.008),[0.005,0.005,0.005])
    const fog=(around,ratio,push=0)=>face(-1,side*(0.769+0.11*ratio*Math.cos(around*2*Math.PI)),0.233+0.077*ratio*Math.sin(around*2*Math.PI),0.012+push)
    kit.headlamp(fog,white,true)
    oval(amber,face(-1,side*0.811,0.379,0.023),[0.063,0.019,0.017])
    const taillamp=(around,ratio,push=0)=>face(1,side*(0.772+0.12*ratio*Math.cos(2*Math.PI*around)),0.603+0.099*ratio*Math.sin(2*Math.PI*around),0.043+push)
    grid(black,42,7,taillamp);trim(silver,0.007,around=>taillamp(around,1,0.005),42)
    trim(red,0.021,around=>taillamp(around,0.708,0.009),42);grid(amber,31,4,(around,ratio)=>taillamp(around,0.388*ratio,0.017))
    outlet(face(1,side*0.103,0.539,0.104),0.068,0.064)
    const deck=(along,ratio)=>cap(side,1.407+along*0.419,0.243+ratio*0.396,0.007)
    grid(inlet,27,12,deck);border(carbon,0.008,deck)
    for(let fin=1;fin<10;fin++)trim(grate,0.009,ratio=>deck(fin/10,ratio),19)
    const stripe=(along,ratio)=>cap(side,mix(nose,-0.964,along),0.024+ratio*0.153,0.003)
    grid(ivory,46,6,stripe)
    grid(ivory,29,5,(along,ratio)=>roof(side,mix(-0.281,0.411,along),0.034+ratio*0.248,0.003))
    grid(ivory,34,5,(along,ratio)=>cap(side,mix(1.331,tail-0.077,along),0.024+ratio*0.151,0.004))
    grid(ivory,11,5,(along,ratio)=>wing(0.5+side*(0.011+0.078*ratio),along).map((value,index)=>index===1?value+0.003:value))
    line(grate,0.018,face(1,side*0.227,0.143,-0.101),face(1,side*0.415,0.308,0.012))
    block(carbon,face(1,side*0.472,0.171,-0.062),[0.015,0.143,0.218]).rotation.x=-0.286
    const roundel=(around,ratio,push=0)=>wall(side,-0.096+0.188*Math.cos(around*2*Math.PI)*ratio,0.433+0.187*Math.sin(around*2*Math.PI)*ratio,0.009+push)
    grid(ivory,47,15,roundel)
    for(const [across,level,width,height] of [[-0.009,0.101,0.1,0.024],[0.056,0.049,0.025,0.072],[0,-0.004,0.099,0.024],[-0.06,-0.055,0.025,0.072],[0,-0.103,0.119,0.024]]){
      grid(gasket,7,5,(along,ratio)=>wall(side,-0.096-side*(across+width*(along-0.5)),0.433+level+height*(ratio-0.5),0.015))
    }
  }
  grid(ivory,44,10,mark)
  for(const [across,level,width,height] of [[0.004,0.082,0.082,0.018],[0.045,0.041,0.019,0.067],[0,0,0.089,0.019],[-0.043,-0.041,0.019,0.066],[0,-0.083,0.103,0.019]]){
    grid(gasket,7,5,(along,ratio)=>{
      const east=-across-width*(along-0.5)
      return cap(Math.sign(east),-1.223+level+height*(ratio-0.5),Math.abs(east),0.021)
    })
  }
  if(low)trim(black,0.008,along=>roof(1,mix(-0.909,-0.57,along),0.043+0.586*along,0.011),26)
}
