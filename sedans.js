import {coachkit,steel,mix,hump,wave,ease,roadInterior} from './coachkit.js'

const blackwing={
  body:[
    [-2.419,0.837,0.769,0.781,0.088],[-2.316,0.892,0.822,0.843,0.088],[-2.061,0.927,0.859,0.902,0.082],
    [-1.779,0.939,0.888,0.929,0.084],[-1.474,0.941,0.917,0.957,0.084],[-1.106,0.922,0.939,0.961,0.081],
    [-0.641,0.909,0.955,0.97,0.075],[-0.065,0.908,0.964,0.982,0.077],[0.644,0.921,0.989,1.004,0.077],
    [1.047,0.937,1.022,1.053,0.082],[1.47,0.941,1.048,1.086,0.082],[1.858,0.935,1.067,1.087,0.079],
    [2.201,0.907,1.073,1.067,0.082],[2.406,0.838,1.059,1.033,0.084]
  ],
  roof:[[-1.015,0.921,0.731],[-0.768,1.062,0.691],[-0.461,1.248,0.649],[-0.17,1.371,0.627],[0.081,1.421,0.612],[0.386,1.435,0.603],[0.705,1.417,0.613],[0.976,1.366,0.622],[1.287,1.279,0.629],[1.636,1.151,0.648],[1.952,1.057,0.667]],
  bands:[-0.949,-0.129,0.939,1.864],window:[-0.069,-0.868,0.937,1.625],doors:[-0.925,0.377,1.164],floor:0.131,front:0.163,back:0.148
}
const ioniq={
  body:[
    [-2.286,0.862,0.867,0.868,0.093],[-2.178,0.911,0.899,0.911,0.089],[-1.981,0.948,0.932,0.961,0.092],
    [-1.752,0.963,0.966,1.006,0.09],[-1.501,0.967,0.985,1.035,0.084],[-1.164,0.948,1.014,1.045,0.086],
    [-0.733,0.935,1.025,1.052,0.082],[-0.125,0.932,1.043,1.062,0.085],[0.514,0.938,1.066,1.086,0.087],
    [1.048,0.964,1.095,1.117,0.092],[1.501,0.97,1.123,1.145,0.087],[1.883,0.958,1.141,1.151,0.091],
    [2.186,0.922,1.132,1.127,0.084],[2.302,0.857,1.118,1.096,0.088]
  ],
  roof:[[-1.219,0.99,0.739],[-0.948,1.137,0.713],[-0.603,1.347,0.682],[-0.296,1.499,0.666],[-0.041,1.562,0.657],[0.306,1.585,0.658],[0.738,1.575,0.663],[1.211,1.541,0.675],[1.58,1.497,0.688],[1.821,1.445,0.702],[2.177,1.104,0.714]],
  bands:[-1.137,-0.153,1.694,2.138],window:[-0.104,-0.993,1.44,1.931],doors:[-1.016,0.338,1.208],floor:0.145,front:0.137,back:0.118
}

export function sedan(config){
  const {car,paint,black,glass,silver,white,red,low}=config
  const electric=car.id===51,shape=electric?ioniq:blackwing
  const [wind,header,visor,hatch]=shape.bands,[topFront,baseFront,topBack,baseBack]=shape.window
  const windowUV=(along,ratio)=>[mix(mix(topFront,baseFront,ratio)+0.053*ratio**6,mix(topBack,baseBack,ratio)-0.083*ratio**7,along),mix(0.052,0.946-(electric?0.107:0.189)*along**6,ratio)]
  const interior=roadInterior(config,windowUV,79,24)
  const kit=coachkit(config,{...shape,
    ...interior,
    crease:(depth,ratio)=>0.018*hump((ratio-0.271-0.209*(depth+2.293))*29)*hump((depth+1.653)/0.638),
    scallop:(depth,up)=>hump(depth/1.678)*(0.017*hump((up-0.854-0.04*depth)*35)-0.033*hump((up-0.438-0.06*depth)*6.13)+0.014*hump((up-0.296)*27)+(electric?0.026*hump((up-0.578+0.319*depth)*29):0)),
    fascia:(end,up)=>end<0?0.034*hump((up-0.478)*8.29)-0.036*hump((up-0.276)*7.32):0.044*hump((up-0.477)*7.35)-0.023*hump((up-0.694)*6)
  })
  const {carbon,lens,inlet,grate,grid,trim,oval,block,border,duct,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const ruby=steel(0x6f0718,0.514,0.138),smoke=steel(0x2b3039,0.619,0.165),orange=steel(0xff4414,0.315,0.257)
  const {roof,pillar}=cabin(shape.roof,[[shape.roof[0][0],wind,black],[wind,header,glass],[header,header+0.034,black],[header+0.034,visor,electric?carbon:paint],[visor,visor+0.034,black],[visor+0.034,hatch,glass],[hatch,shape.roof.at(-1)[0],paint]],depth=>0.196*hump((depth-wind)*2.441)-0.093*hump((depth-hatch+0.167)*2.517),depth=>0.899-(electric?0.032:0.113)*ease((depth-1.196)/0.683),0.051)
  interior.fit(kit,roof,pillar)
  const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(electric?0.627-0.092*ratio:0.388+0.179*ratio),(electric?0.204:0.408)+(electric?0.241:0.281)*ratio+0.024*(1-wave(along)),0.016+push)
  duct(grille,43,11,carbon,0.015)
  const rear=(along,ratio)=>face(1,along*2-1,shape.floor+0.236*ratio+0.061*(2*along-1)**6,0.022)
  grid(carbon,61,12,rear);border(carbon,0.012,rear,56,11)
  const plate=(along,ratio)=>face(1,0.572*(along-0.5),(electric?0.511:0.639)+0.142*ratio,0.023)
  grid(black,25,7,plate);border(grate,0.009,plate)
  kit.showPlate(plate)
  if(electric){
    const spoiler=(along,ratio)=>{
      const across=along*2-1,point=roof(across<0?-1:1,1.636,Math.abs(across),0.019)
      point[1]-=0.011*ratio;point[2]+=0.348*ratio-0.036*across**4;return point
    }
    grid(carbon,61,13,spoiler);border(carbon,0.013,spoiler,54,12)
    grid(red,13,5,(along,ratio)=>{const point=spoiler(0.5+(along-0.5)*0.179*ratio,1);point[1]-=0.075*(1-ratio);point[2]+=0.012;return point})
    for(const end of [-1,1]){
      const panel=(along,ratio)=>face(end,(2*along-1)*0.976,(end<0?0.617:0.856)+0.147*ratio,0.013)
      grid(smoke,57,11,panel);border(black,0.008,panel,52,11)
      trim(orange,0.011,along=>face(end,2*along-1,0.169+0.039*(2*along-1)**6,0.042),57)
      const center=end<0?0.806:0.731
      trim(silver,0.005,around=>face(end,0.081*Math.cos(2*Math.PI*around),center+0.035*Math.sin(2*Math.PI*around),0.036),33)
      for(const side of [-1,1])trim(silver,0.005,ratio=>face(end,0.037*side+0.024*ratio-0.012,center-0.021+0.042*ratio,0.036),9)
    }
    if(low)trim(black,0.013,along=>roof(1,2.082-0.052*along,0.071+0.566*along,0.014),21)
  }else{
    const mouth=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.664-0.064*ratio),0.168+0.158*ratio,0.016+push)
    duct(mouth,39,7,black,0.011)
    const lip=(along,ratio)=>cap(along<0.5?-1:1,tail-0.137+0.137*ratio,Math.abs(2*along-1)*0.931,0.012+0.067*ratio**1.513)
    grid(carbon,62,12,lip);border(carbon,0.01,lip,56,11)
    for(const end of [-1,1]){
      const crest=(along,ratio)=>face(end,(along*2-1)*(0.065+0.037*ratio),(end<0?0.511:0.859)+0.064*ratio+0.034*(1-wave(along))*(1-ratio),0.046)
      grid(smoke,23,7,crest);border(silver,0.005,crest,22,7)
      for(const row of [0.343,0.672])trim(silver,0.003,along=>crest(along,row),15)
    }
    trim(red,0.009,along=>face(1,(along-0.5)*0.556,0.979,0.013),29)
  }
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.01:0)+push)
    grid(glass,79,24,window);border(black,0.013,window,61,21)
    trim(carbon,0.013,along=>roof(side,mix(wind,visor+0.264,along),0.989,0.004),54)
    trim(black,0.005,along=>roof(side,mix(wind,header,along),0.949,0.004),31)
    for(const [index,depth] of shape.doors.slice(1).entries()){
      const post=(along,ratio)=>{
        const start=mix(topFront,baseFront,ratio)+0.053*ratio**6,end=mix(topBack,baseBack,ratio)-0.083*ratio**7
        const center=depth-(index?0.358:0.147)+(index?0.311:0.064)*ratio
        return window((center+along*(index?0.068:0.112)-start)/(end-start),ratio,0.008)
      }
      grid(black,9,23,post);border(black,0.006,post,9,21)
      const handle=(along,push)=>wall(side,depth-0.319+0.173*along,(electric?0.868:0.823)+depth*0.046,0.009+push)
      trim(black,0.016,along=>handle(along,0),14);trim(paint,0.013,along=>handle(along,0.009),14)
    }
    for(const [index,depth] of shape.doors.entries()){
      const start=depth-(index===2?0.353:index===1?0.048:0.007)
      trim(black,0.003,ratio=>wall(side,mix(start,depth,ratio)+0.02*wave(ratio),0.234+(electric?0.711:0.654)*ratio+0.043*depth*ratio,0.004),33)
      trim(black,0.003,ratio=>cap(side,depth,0.899+0.101*ratio,0.003),15)
    }
    mirror(side,pillar(side,-0.713,0.878),[side*(electric?1.003:0.967),electric?1.132:1.046,-0.651],1.014,carbon)
    trim(black,0.004,along=>cap(side,mix(nose,wind,along),0.419+0.214*along,0.003),39)
    const port=(along,ratio,push=0)=>face(-1,side*(0.678+0.231*along+0.036*ratio),0.201+0.319*ratio+0.037*along,0.014+push)
    duct(port,8,9,carbon,0.012)
    if(electric){
      trim(orange,0.011,along=>wall(side,mix(kit.startDoor,kit.endDoor,along),0.189+0.041*along**5,0.046),46)
      for(const end of [-1,1]){
        const start=end<0?0.551:0.391,step=end<0?0.052:0.061
        for(let col=0;col<(end<0?8:9);col++)for(let row=0;row<3;row++){
          const cell=(along,ratio)=>face(end,side*(start+step*(col+0.78*along)),(end<0?0.643:0.883)+0.034*(row+0.776*ratio),0.027)
          const dark=row===1&&(end<0?col%4===1||col%4===2:col>1&&col<7)
          grid(dark?inlet:end<0?white:red,3,2,cell)
        }
      }
      for(const edge of [0.339,0.66])trim(carbon,0.014,along=>port(along,edge,0.014),16)
      trim(red,0.009,along=>face(1,side*(0.668+0.216*along),0.459,0.019),18)
      for(const across of [0.282,0.518])block(carbon,face(1,side*across,0.225,-0.061),[0.019,0.152,0.216]).rotation.x=-0.213
    }else{
      const eye=(along,ratio,push=0)=>face(-1,side*(0.484+0.467*along+0.027*ratio),0.578+0.037*along+0.109*ratio,0.014+push)
      grid(lens,32,11,eye);border(black,0.008,eye,29,11)
      trim(white,0.009,along=>eye(along,0.813,0.011),27)
      for(let lamp=0;lamp<5;lamp++)oval(white,eye(0.199+0.145*lamp,0.443,0.014),[0.022,0.017,0.012])
      const drl=(along,ratio,push=0)=>face(-1,side*(0.837+0.061*along+0.053*ratio),0.276+0.296*ratio,0.033+push)
      grid(black,9,19,drl);border(carbon,0.005,drl,8,17);trim(white,0.012,ratio=>drl(0.568,ratio,0.009),17)
      const lamp=(along,ratio,push=0)=>face(1,side*(0.683+0.236*along+0.041*ratio),0.594+0.277*ratio+0.082*along,0.014+push)
      grid(ruby,21,19,lamp);border(smoke,0.009,lamp,16,17)
      for(const col of [0.531,0.776])trim(red,0.011,ratio=>lamp(col,ratio,0.009),22)
      trim(red,0.012,along=>lamp(along,0.819,0.009),19)
      const gill=(along,ratio)=>wall(side,-1.036+0.081*along+0.108*ratio,0.283+0.472*ratio,0.008)
      grid(inlet,11,22,gill);border(carbon,0.009,gill,9,17)
      for(const across of [0.576,0.741])outlet(face(1,side*across,0.241,0.098),0.061,0.058)
    }
  }
}
