import {coachkit,steel,mix,hump,wave,ease,roadInterior} from './coachkit.js'

const urus={
  body:[
    [-2.495,0.863,0.859,0.887,0.109],[-2.335,0.947,0.94,0.966,0.092],[-2.074,0.987,0.991,1.045,0.099],
    [-1.772,1.003,1.039,1.097,0.088],[-1.502,1.006,1.071,1.131,0.089],[-1.103,0.964,1.094,1.128,0.074],
    [-0.751,0.951,1.109,1.136,0.077],[-0.128,0.946,1.138,1.149,0.081],[0.546,0.952,1.153,1.171,0.084],
    [1.01,0.989,1.187,1.229,0.087],[1.507,1.008,1.226,1.275,0.095],[1.991,0.989,1.256,1.268,0.088],
    [2.307,0.955,1.252,1.239,0.089],[2.489,0.879,1.231,1.186,0.091]
  ],
  roof:[[-1.218,1.072,0.794],[-0.921,1.218,0.759],[-0.579,1.417,0.701],[-0.262,1.557,0.673],[0.021,1.614,0.654],[0.402,1.638,0.649],[0.858,1.619,0.655],[1.221,1.576,0.666],[1.517,1.507,0.691],[1.928,1.373,0.726],[2.279,1.238,0.752]],
  glass:[-1.113,-0.11,1.532,2.196],window:[-0.067,-0.918,1.223,2.002],spec:[0.196,0.215,0.147,1.079,1.246],doors:[-0.941,0.382,1.231]
}
const cayenne={
  body:[
    [-2.417,0.829,0.806,0.874,0.096],[-2.313,0.903,0.874,0.949,0.089],[-2.041,0.962,0.958,1.053,0.098],
    [-1.716,0.985,1.019,1.121,0.095],[-1.441,0.992,1.049,1.143,0.083],[-1.065,0.964,1.091,1.129,0.086],
    [-0.744,0.941,1.107,1.127,0.093],[-0.199,0.933,1.119,1.132,0.091],[0.562,0.947,1.133,1.162,0.098],
    [1.087,0.982,1.159,1.196,0.089],[1.448,0.997,1.194,1.243,0.101],[1.852,0.991,1.218,1.251,0.092],
    [2.219,0.949,1.224,1.227,0.087],[2.389,0.861,1.195,1.184,0.083]
  ],
  roof:[[-1.144,1.064,0.759],[-0.871,1.223,0.728],[-0.529,1.435,0.694],[-0.248,1.565,0.668],[0.034,1.621,0.648],[0.453,1.648,0.645],[0.831,1.632,0.656],[1.227,1.575,0.686],[1.558,1.49,0.697],[1.931,1.331,0.716],[2.207,1.199,0.721]],
  glass:[-1.051,-0.129,1.451,2.103],window:[-0.082,-0.918,1.135,1.846],spec:[0.187,0.236,0.164,1.045,1.218],doors:[-0.951,0.351,1.201]
}
const range={
  body:[
    [-2.431,0.916,1.056,1.062,0.091],[-2.291,0.966,1.101,1.105,0.089],[-2.026,1.003,1.147,1.159,0.088],
    [-1.719,1.016,1.167,1.194,0.086],[-1.482,1.022,1.183,1.217,0.089],[-1.122,0.999,1.202,1.227,0.091],
    [-0.717,0.984,1.222,1.239,0.088],[0.017,0.978,1.236,1.252,0.091],[0.579,0.989,1.244,1.272,0.092],
    [1.066,1.006,1.258,1.285,0.089],[1.497,1.023,1.274,1.314,0.093],[1.964,1.018,1.296,1.31,0.089],
    [2.219,0.99,1.295,1.294,0.087],[2.397,0.927,1.266,1.26,0.095]
  ],
  roof:[[-1.132,1.177,0.825],[-0.86,1.363,0.793],[-0.518,1.607,0.755],[-0.249,1.738,0.738],[0.035,1.793,0.724],[0.423,1.814,0.729],[0.882,1.799,0.747],[1.352,1.754,0.769],[1.843,1.687,0.799],[2.059,1.613,0.819],[2.293,1.259,0.83]],
  glass:[-1.015,-0.072,1.929,2.268],window:[-0.029,-0.861,1.838,2.239],spec:[0.222,0.146,0.113,1.098,1.362],doors:[-0.991,0.363,1.329]
}

export function suv(config){
  const {car,paint,silver,black,white,red,glass}=config
  const bull=car.id===52,rover=car.id===54,shape=bull?urus:rover?range:cayenne
  const [floor,front,back,reach,level]=shape.spec
  const [wind,header,visor,hatch]=shape.glass,[topFront,baseFront,topBack,baseBack]=shape.window
  const windowUV=(along,ratio)=>{
    const start=mix(topFront,baseFront,ratio)+0.047*ratio**6,end=mix(topBack,baseBack,ratio)-0.056*ratio**7
    return [mix(start,end,along),mix(0.061,0.941-(rover?0.031:0.204)*along**6,ratio)]
  }
  const interior=roadInterior(config,windowUV,82,29)
  const kit=coachkit(config,{body:shape.body,floor,front,back,
    ...interior,
    crease:(depth,ratio)=>hump((depth+1.793)/0.739)*(bull?0.024:0.014)*hump((ratio-0.289-0.167*(depth+2.443))*33)-0.012*hump((ratio-0.541)*14)*hump((depth+1.691)/0.781),
    scallop:(depth,up)=>hump(depth/1.69)*((bull?0.028:0.013)*hump((up-level+0.256-depth*0.047)*35)-(rover?0.02:0.044)*hump((up-0.568-depth*0.067)*5.122)+0.02*hump((up-0.313-depth*0.04)*24)),
    fascia:(end,up)=>end<0?0.031*hump((up-0.549)*9)-0.033*hump((up-0.354)*9):0.047*hump((up-0.532)*7)-0.036*hump((up-0.806)*6)
  })
  const {carbon,lens,grate,inlet,grid,trim,oval,block,border,duct,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const smoke=steel(0x272c34,0.645,0.174),ruby=steel(0x650715,0.526,0.173),gold=steel(0xaa7c41,0.774,0.216)
  const {roof,pillar}=cabin(shape.roof,[[shape.roof[0][0],wind,black],[wind,header,glass],[header,header+0.037,black],[header+0.037,visor,bull?paint:carbon],[visor,visor+0.034,black],[visor+0.034,hatch,glass],[hatch,shape.roof.at(-1)[0],paint]],depth=>0.207*hump((depth-wind)*2.535)-(rover?0.053:0.116)*hump((depth-hatch+0.182)*2.514),depth=>0.903-(rover?0.015:0.086)*ease((depth-1.229)/0.718),rover?0.043:0.062)
  interior.fit(kit,roof,pillar)
  const spoiler=(along,ratio)=>{
    const across=along*2-1,point=roof(across<0?-1:1,visor-0.083,Math.abs(across),0.014)
    point[1]-=ratio*(rover?0.028:0.04)+0.016*wave(ratio);point[2]+=ratio*(rover?0.323:0.235)
    return point
  }
  grid(carbon,57,14,spoiler);border(carbon,0.013,spoiler,54,12)
  trim(red,0.008,along=>{const point=spoiler(0.291+0.418*along,1);point[2]+=0.011;return point},31)
  const plate=(along,ratio)=>face(1,(along-0.5)*0.568,(rover?0.746:0.653)+0.154*ratio,0.029)
  grid(black,23,8,plate);border(carbon,0.009,plate,21,7)
  kit.showPlate(plate)
  const bumper=(along,ratio)=>face(1,2*along-1,floor+0.284*ratio+0.064*(2*along-1)**6,0.021+0.017*ratio)
  grid(carbon,61,11,bumper);border(carbon,0.012,bumper,56,10)
  const grille=(along,ratio,push=0)=>{
    const span=bull?0.547-0.157*ratio+0.054*wave(ratio):rover?0.579-0.026*ratio:0.507+0.067*ratio
    return face(-1,(2*along-1)*span,floor+0.046+ratio*(bull?0.394:rover?0.282:0.368),0.013+push)
  }
  duct(grille,32,11,carbon,0.014)
  for(const level of [0.201,0.48,0.761])trim(grate,0.016,along=>grille(along,level,0.014),38)
  const bridge=(along,ratio,push=0)=>face(1,(2*along-1)*0.986,(rover?1.047:bull?1.003:1.017)+(rover?0.119:0.077)*ratio+0.022*wave(along),0.014+push)
  grid(rover||bull?smoke:ruby,64,9,bridge);border(black,0.008,bridge,55,8)
  if(!rover&&!bull)trim(red,0.009,along=>bridge(along,0.711,0.007),55)
  if(rover){
    const upper=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.457+0.049*ratio),0.768+0.192*ratio,0.012+push)
    duct(upper,22,5,smoke,0.011)
    for(let row=1;row<5;row++)trim(grate,0.006,along=>upper(along,row/5,0.006),31)
    oval(smoke,upper(0.84,0.49,0.014),[0.063,0.034,0.019])
    if(config.low)trim(grate,0.011,along=>roof(-1,hatch-0.058-0.034*along,0.036+0.57*along,0.019),25)
  }else{
    const lip=(along,ratio)=>cap(along<0.5?-1:1,tail-0.101+0.101*ratio,Math.abs(2*along-1)*0.934,0.008+(bull?0.036:0.062)*ratio**1.56)
    grid(carbon,63,11,lip);border(carbon,0.009,lip,58,11)
    const mark=cap(1,nose+0.089,0,0.005)
    oval(gold,mark,[0.034,0.015,0.041]);oval(smoke,[0,mark[1]+0.011,mark[2]],[0.024,0.009,0.031])
  }
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(config.low?0.013:0)+push)
    grid(glass,82,29,window);border(black,0.012,window,68,23)
    trim(carbon,0.011,along=>window(along,0.978,0.007),52)
    trim(rover?carbon:paint,0.018,along=>roof(side,mix(wind,visor+0.082,along),0.992,0.002),51)
    for(const [index,depth] of shape.doors.slice(1).entries()){
      const post=(along,ratio)=>{
        const start=mix(topFront,baseFront,ratio)+0.047*ratio**6,end=mix(topBack,baseBack,ratio)-0.056*ratio**7
        const center=depth-(index?0.279:0.136)+(index?0.301:0.069)*ratio
        return window((center+(index?0.076:0.118)*along-start)/(end-start),ratio,0.008)
      }
      grid(carbon,9,24,post);border(carbon,0.006,post,9,21)
      const handle=(along,push)=>wall(side,depth-0.336+0.174*along,level-0.313+depth*0.049+0.009*wave(along),push)
      trim(black,0.017,along=>handle(along,0.009),14);trim(rover?black:paint,0.013,along=>handle(along,0.019),14)
    }
    for(const [index,depth] of shape.doors.entries()){
      const start=depth-(index===2?0.412:index?0.073:0.023)
      trim(black,0.003,ratio=>wall(side,mix(start,depth,ratio)+0.026*wave(ratio),mix(floor+0.126,level-0.191+0.043*depth,ratio),0.004),34)
      trim(black,0.003,ratio=>cap(side,depth,0.903+0.097*ratio,0.003),14)
    }
    mirror(side,pillar(side,-0.783,0.903),[side*reach,level,-0.656],1.04,carbon)
    trim(black,0.004,along=>cap(side,mix(nose,wind,along),0.476+0.219*along,0.004),38)
    const sill=(along,ratio)=>wall(side,mix(kit.startDoor,kit.endDoor,along),floor+0.116*ratio+0.051*along**3,0.008+0.041*wave(ratio))
    grid(carbon,49,10,sill);trim(grate,0.01,along=>sill(along,0.731),44)
    for(const end of [-1,1]){
      const radius=car.wheels?.[end===1?1:0]?.[2]??config.radius
      const arch=(along,ratio)=>wall(side,end*car.base/2-(radius+0.041+0.031*ratio)*Math.cos(along*Math.PI),radius+(radius+0.041+0.031*ratio)*wave(along),0.009+0.009*wave(ratio))
      grid(rover?paint:carbon,61,6,arch)
    }
    const port=(along,ratio,push=0)=>{
      const across=bull?0.54+along*0.391-0.113*ratio*(1-along):rover?0.672+0.223*along:0.626+0.307*along-0.044*ratio*(1-along)
      return face(-1,side*across,floor+0.061+ratio*(rover?0.347:0.378)+0.066*along,0.016+push)
    }
    duct(port,11,9,carbon,0.013)
    if(bull){
      trim(carbon,0.027,along=>port(along,0.319+0.194*along,0.023),23)
      trim(carbon,0.026,ratio=>port(0.472+0.203*ratio,0.392+ratio*0.608,0.024),19)
      trim(carbon,0.029,ratio=>port(0.472-0.247*ratio,0.392-0.392*ratio,0.024),13)
    }else for(const offset of [0.31,0.61])trim(carbon,0.018,along=>port(along,offset,0.016),22)
    if(rover||bull){
      const eye=(along,ratio,push=0)=>face(-1,side*((rover?0.497:0.436)+(rover?0.478:0.533)*along),(rover?0.837:0.685)+(bull?0.044:0.009)*along+(rover?0.102:0.083)*ratio,0.014+push)
      grid(lens,37,13,eye);border(black,0.007,eye,35,11)
      trim(white,0.009,along=>eye(along,0.777,0.009),29)
      if(bull)for(const edge of [0,1])trim(white,0.008,along=>eye(0.023+0.354*along,mix(edge,0.517,along),0.01),16)
      else trim(white,0.007,along=>eye(0.411+0.558*along,0.166,0.009),21)
      for(let index=0;index<4;index++)oval(white,eye(0.447+index*0.134,0.457,0.009),[0.027,0.014,0.009])
    }else{
      const light=(along,ratio,lift=0)=>cap(side,-2.369+0.274*along+0.124*ratio,0.557+0.063*along+0.321*ratio,0.011+lift)
      grid(lens,28,29,light);border(black,0.011,light,25,27)
      for(const row of [0.236,0.734])for(const col of [0.149,0.584])trim(white,0.012,along=>light(row,col+0.264*along,0.014),13)
      trim(white,0.008,along=>port(along,0.752,0.016),22)
    }
    if(rover){
      const gill=(along,ratio)=>wall(side,-1.043+0.144*along+0.021*ratio,0.756+0.302*ratio,0.011)
      grid(smoke,12,19,gill);border(black,0.01,gill,11,17)
      for(const offset of [0.24,0.46,0.68])trim(grate,0.009,along=>gill(along,offset),14)
    }
    const lamp=(along,ratio,push=0)=>bridge(0.5+side*(0.179+0.316*along),ratio,0.008+push)
    grid(ruby,32,9,lamp);trim(red,0.009,along=>lamp(along,0.785,0.008),27)
    if(bull)for(const edge of [0,1])trim(red,0.009,along=>lamp(0.113+0.37*along,mix(edge,0.451,along),0.009),15)
    else trim(red,0.008,along=>lamp(0.329+along*0.65,0.257,0.008),25)
    const corner=(along,ratio)=>wall(side,mix(tail-0.371,tail,along),(rover?1.047:bull?1.003:1.017)+0.039*(1-along)+(rover?0.117:0.078)*ratio,0.012)
    grid(ruby,27,9,corner);trim(red,0.009,along=>corner(along,0.767),21)
    trim(red,0.009,along=>face(1,side*(0.685+0.209*along),floor+0.407+0.032*along,0.014),17)
    for(const across of rover||bull?[0.609,0.781]:[0.126])outlet(face(1,side*across,floor+0.147,0.095),rover||bull?0.069:0.091,rover||bull?0.065:0.079)
    for(const across of [0.239,0.406])block(carbon,face(1,side*across,floor+0.13,-0.062),[0.018,0.192,0.268]).rotation.x=-0.208
  }
}
