import {coachkit,steel,mix,hump,wave,ease,roadHandle,roadInterior,honeycomb,marking,liftingWing,roadDuct,lampGlass,lampHousing,roofSpoiler,wrappedTail,roadDiffuser,serviceCover} from './coachkit.js'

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
  const rearFloor=across=>{
    const span=Math.abs(across)
    const lift=bull||rover?(bull?.033:.022)*(1-ease((span-.35)/.15)):.028*ease((span-.23)/.12)*(1-ease((span-.56)/.23))
    return floor+.064*across**6+lift
  }
  const kit=coachkit(config,{body:shape.body,floor,front,back,
    rearFloor,
    ...interior,
    crease:(depth,ratio)=>hump((depth+1.793)/0.739)*(bull?0.024:0.014)*hump((ratio-0.289-0.167*(depth+2.443))*33)-0.012*hump((ratio-0.541)*14)*hump((depth+1.691)/0.781),
    scallop:(depth,up)=>hump(depth/1.69)*((bull?0.014:0.013)*hump((up-level+0.256-depth*0.047)*35)-(rover?0.02:0.044)*hump((up-0.568-depth*0.067)*5.122)+0.02*hump((up-0.313-depth*0.04)*24)),
    fascia:(end,up)=>end<0?0.031*hump((up-0.549)*9)-0.033*hump((up-0.354)*9):0.047*hump((up-0.532)*7)-0.036*hump((up-0.806)*6),
    bumperShape(point,depth,ratio){
      const rear=depth>0
      const corner=ease((Math.abs(depth)-2.082)/0.301)*ease((ratio-0.735)/0.265)*ease(((rear?1.064:rover?0.939:0.754)-point[1])/0.173)
      const taper=ease((depth-2.046)/0.31)*ease((0.547-point[1])/0.317)
      point[0]*=1-corner*(rover?0.031:0.055)-0.029*taper
      point[1]+=taper**2*(0.028+0.057*ratio**4)
      point[2]-=taper*(0.068+0.039*ratio**2)+corner*(rear?0.048:-0.051)
      return point
    }
  })
  const {carbon,lens,grate,inlet,grid,trim,oval,border,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const smoke=steel(0x272c34,0.645,0.174),ruby=steel(0x650715,0.526,0.173),gold=steel(0xaa7c41,0.774,0.216)
  const mesh=config.low?inlet:honeycomb(bull?19:rover?47:62)
  const clear=config.low?null:lampGlass(0xe1f0f9,.136),garnet=config.low?null:lampGlass(0xa31528,.172)
  const {roof,pillar,doorJoints}=cabin(shape.roof,[[shape.roof[0][0],wind,black],[wind,header,glass],[header,header+0.037,black],[header+0.037,visor,bull?paint:carbon],[visor,visor+0.034,black],[visor+0.034,hatch,glass],[hatch,shape.roof.at(-1)[0],paint]],depth=>0.207*hump((depth-wind)*2.535)-(rover?0.053:0.116)*hump((depth-hatch+0.182)*2.514),depth=>0.903-(rover?0.015:0.086)*ease((depth-1.229)/0.718),rover?0.043:0.062)
  interior.fit(kit,roof,pillar)
  const spoiler=(along,ratio)=>{
    const across=along*2-1,point=roof(across<0?-1:1,visor-0.083,Math.abs(across),0.014)
    point[1]-=ratio*(rover?0.028:0.04)+0.016*wave(ratio);point[2]+=ratio*(rover?0.323:0.235)
    return point
  }
  roofSpoiler(kit,config,spoiler,carbon,.418)
  const plate=(along,ratio)=>[0.489*(along-0.5),(rover?0.746:0.653)+0.137*ratio,tail+(rover?0.003:0.034)-0.011*ratio]
  kit.showPlate(plate,carbon,0.009)
  if(!config.low){
    const inset=(along,ratio)=>face(1,(along*2-1)*(0.359+0.064*ratio),(rover?0.717:0.623)+0.187*ratio,0.004)
    border(smoke,0.003,inset,33,12)
    oval(lens,face(1,0,rover?0.906:0.811,0.011),[0.019,0.011,0.009])
  }
  const bumper=(across,ratio)=>face(1,across,mix(rearFloor(across),floor+.284+.064*across**6,ratio),.021+.017*ratio)
  roadDiffuser(kit,config.low,bumper,{
    stations:bull?[.159,.391]:rover?[.139,.332]:[.326,.54],depth:bull?.055:.044,thickness:rover?.014:.011
  })
  const grille=(along,ratio,push=0)=>{
    const span=bull?0.588-0.169*ratio:rover?0.572-0.077*ratio:0.561+0.028*ratio
    return face(-1,(2*along-1)*span,floor+0.046+ratio*(bull?0.179:rover?0.168:0.368),0.013+push)
  }
  roadDuct(kit,mesh,grille,48,16,.027,.031,.049,carbon,grate)
  if(!bull&&!rover)for(const height of [0.201,0.48,0.761])trim(grate,0.012,along=>grille(along,height,0.014),38)
  const bridge=(along,ratio,push=0)=>face(1,(2*along-1)*0.986,(rover?1.047:bull?1.003:1.017)+(rover?0.119:0.077)*ratio+0.022*wave(along),0.014+push)
  grid(rover||bull?smoke:ruby,64,9,bridge);border(black,0.008,bridge,55,8)
  if(!rover&&!bull)trim(red,0.009,along=>bridge(along,0.711,0.007),55)
  if(!config.low){
    const name=bull?'LAMBORGHINI':rover?'RANGE ROVER':'PORSCHE'
    marking(grid,silver,name,(along,ratio)=>bridge(0.369+0.262*along,(bull||rover?0.687:0.505)-0.374*ratio,0.009),0.832)
    if(!rover)marking(grid,carbon,bull?'URUS':'TURBO GT',(along,ratio)=>face(1,(along-0.5+0.042*(1-ratio))*0.283,0.945-0.043*ratio,0.009))
  }
  if(rover){
    const upper=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.461+0.05*ratio),0.812+0.145*ratio,0.012+push)
    roadDuct(kit,mesh,upper,41,12,.019,.037,.044,smoke,grate)
    for(let row=1;row<4;row++)trim(grate,0.006,along=>upper(along,row/4,0.006),31)
    if(!config.low){
      for(let row=0;row<4;row++)for(let column=1;column<8;column++)trim(grate,0.003,ratio=>upper((column+0.389*(row%2))/8,(row+ratio)/4,0.006),5)
      marking(grid,carbon,'RANGE ROVER',(along,ratio)=>face(-1,(0.5-along)*0.786,1.031-0.037*ratio,0.007),0.974)
      marking(grid,smoke,'SV',(along,ratio)=>face(1,0.572+0.102*along,0.881-0.041*ratio,0.009))
    }
    const mid=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.517+0.047*ratio),0.576+0.111*ratio,0.014+push)
    roadDuct(kit,mesh,mid,45,8,.017,.028,.052,carbon,grate)
    oval(smoke,upper(0.84,0.49,0.014),[0.063,0.034,0.019])
    if(config.low)trim(grate,0.011,along=>roof(-1,hatch-0.058-0.034*along,0.036+0.57*along,0.019),25)
  }else{
    const lip=(along,ratio)=>cap(along<0.5?-1:1,tail-(bull?0.101:0.166)*(1-ratio),Math.abs(2*along-1)*0.934,0.008+(bull?0.036:0.015)*ratio**1.56)
    if(bull){
      grid(carbon,63,11,lip);border(carbon,0.009,lip,58,11)
      const mid=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.582-0.147*ratio),0.484+0.156*ratio,0.021+push)
      roadDuct(kit,mesh,mid,43,9,.017,.029,.047,carbon,grate)
      oval(smoke,face(-1,0,0.557,0.042),[0.067,0.054,0.022])
      oval(lens,face(-1,0,0.557,0.064),[0.041,0.032,0.009])
    }else{
      const moving=liftingWing({...config,paint:carbon},kit,lip,{rise:0.103,angle:0.194,start:78,spacing:0.218,edge:carbon})
      moving(()=>trim(grate,0.006,along=>lip(along,0.965),55))
    }
    const mark=cap(1,nose+0.089,0,0.005)
    oval(gold,mark,[0.034,0.015,0.041]);oval(smoke,[0,mark[1]+0.011,mark[2]],[0.024,0.009,0.031])
  }
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(config.low?0.013:0)+push)
    if(!config.low&&side===1){
      if(bull)serviceCover(kit,paint,side,1.86,.943,.1,.073,.573,-.015)
      else if(rover)serviceCover(kit,paint,side,1.779,1.011,.103,.079,.399)
      else serviceCover(kit,paint,side,1.843,.945,.097,.076,.491,-.006)
    }
    grid(glass,82,29,window);border(black,0.012,window,68,23)
    trim(carbon,0.011,along=>window(along,0.978,0.007),52)
    trim(rover?carbon:paint,0.018,along=>roof(side,mix(wind,visor+0.082,along),0.992,0.002),51)
    for(const [index,depth] of shape.doors.slice(1).entries()){
      if(index)interior.post(kit,pillar,side,depth-0.241,depth+0.06,0.076,carbon)
      else interior.post(kit,pillar,side,depth-0.077,depth-0.008,0.118,carbon)
      roadHandle(config,kit,wall,side,depth-0.336,level-0.313+depth*0.049,0.174,rover?black:paint,rover?'flush':'pull')
    }
    const [frontDoor,centerDoor,rearDoor]=shape.doors
    const bottom=depth=>floor+0.126+0.051*((depth-kit.startDoor)/(kit.endDoor-kit.startDoor))**3
    const hinge=bull?[-0.953,-0.778,baseFront,0.047]:rover?[-0.967,-0.848,baseFront,0.043]:[frontDoor-0.023,frontDoor,baseFront]
    doorJoints(side,bottom,[hinge,[centerDoor-0.073,centerDoor,centerDoor-0.008],[rearDoor-0.412,rearDoor,rearDoor+0.06,rover?-0.076:0.069]])
    mirror(side,pillar(side,-0.783,0.903),[side*reach,level,-0.656],1.04,carbon)
    trim(black,0.004,along=>cap(side,mix(nose,wind,along),0.476+0.219*along,0.004),38)
    const sill=(along,ratio)=>wall(side,mix(kit.startDoor,kit.endDoor,along),floor+0.116*ratio+0.051*along**3,0.008+0.041*wave(ratio))
    grid(carbon,49,10,sill);trim(grate,0.01,along=>sill(along,0.731),44)
    for(const end of [-1,1]){
      const {center,level,size,relief,spread}=kit.arches[end===1?1:0]
      const arch=(along,ratio)=>{
        const radius=size+.004+.031*ratio
        return wall(side,center-radius*Math.cos(along*Math.PI),level+radius*wave(along)+(bull?relief(along):0),.009+.009*wave(ratio)+(bull?spread(along):0))
      }
      const surround=grid(rover?paint:carbon,61,6,arch)
      if(bull)surround.name='urus-fender-trim'
    }
    const port=(along,ratio,push=0)=>{
      const start=bull?0.659-0.195*ease(ratio/0.578):rover?0.621+0.047*(1-ratio)**5:0.621
      const end=bull?0.958-0.029*ratio:rover?0.852-0.029*(1-ratio)**6:0.917
      return face(-1,side*mix(start,end,along),floor+0.061+ratio*(rover?0.407:0.366)+(bull?0.024:0.012)*along,0.016+push)
    }
    roadDuct(kit,mesh,port,27,19,.019,.036,.038,carbon,grate)
    if(bull){
      const blade=(along,ratio)=>port(along,0.767+0.111*ratio+0.037*along,0.013+0.017*ratio)
      grid(paint,26,6,blade);trim(carbon,0.008,along=>blade(along,0),25)
      for(const row of [0.216,0.418,0.614])trim(grate,0.007,along=>port(along,row+0.039*ease((along-0.403)*13),0.008),29)
      const cheek=(along,ratio)=>port(-0.027-0.126*ratio,along*0.583,0.014+0.017*wave(ratio))
      grid(paint,21,6,cheek);trim(grate,0.005,along=>cheek(along,1),19)
      if(!config.low){
        const vent=(along,ratio)=>wall(side,-0.974+0.143*along+0.117*ratio*(1-along),0.817+0.173*ratio,0.009)
        grid(inlet,17,13,vent);border(carbon,0.004,vent)
        for(const row of [0.187,0.362,0.537])trim(grate,0.003,along=>vent(along,row),8)
      }
    }else if(!rover)for(const offset of [0.31,0.61])trim(carbon,0.018,along=>port(along,offset,0.016),22)
    if(rover||bull){
      const eye=(along,ratio,push=0)=>{
        const east=rover?0.493+0.427*along+0.036*ratio:0.498+0.329*along+(-0.063+0.192*along)*ratio
        const base=rover?0.833+0.016*along:0.678+0.051*along-0.014*wave(along)
        return face(-1,side*east,base+(rover?0.099:0.076+0.024*wave(along))*ratio,0.014+push)
      }
      grid(lens,37,13,eye);border(black,0.007,eye,35,11)
      if(!config.low){
        const cover=(along,ratio)=>eye(along,ratio,.021+.007*wave(along)+.005*wave(ratio))
        lampHousing(kit,'suv-head',48,16,clear,cover,(along,ratio)=>eye(along,ratio,-.031),{frame:smoke,bead:.0027})
      }
      trim(white,0.007,along=>eye(0.026+0.924*along,0.156+0.597*along**9,0.011),36)
      if(rover)trim(white,0.006,ratio=>eye(0.373,0.171+0.517*ratio,0.009),9)
      for(let index=0;index<4;index++){
        const center=(bull?0.292:0.439)+index*(bull?0.151:0.122)
        const cell=(along,ratio,push=0)=>eye(center+0.106*along,0.331+0.503*ratio,0.01+push)
        grid(smoke,9,4,cell).name='suv-cell';border(grate,0.0019,cell,9,5)
        if(!config.low)for(const edge of [0,1]){
          grid(smoke,9,3,(along,reach)=>cell(along,edge,-.012*reach)).name='suv-cell-wall'
          grid(carbon,4,3,(along,reach)=>cell(edge,along,-.012*reach)).name='suv-cell-wall'
        }
        if(!config.low)for(let pixel=0;pixel<3;pixel++){
          grid(white,4,4,(along,ratio)=>eye(center+0.006+pixel*0.034+along*0.022,0.438+0.268*ratio,0.012+0.004*wave(along)))
        }
      }
      if(rover&&!config.low){
        const washer=(along,ratio)=>face(-1,side*(0.684+0.119*along),0.759+0.036*ratio,0.004)
        border(smoke,0.0017,washer,9,4)
      }
    }else{
      const light=(along,ratio,lift=0)=>cap(side,-2.369+0.274*along+0.124*ratio,0.557+0.063*along+0.321*ratio,0.011+lift)
      grid(lens,28,29,light);border(black,0.011,light,25,27)
      if(!config.low){
        const cover=(along,ratio)=>light(along,ratio,.029+.005*wave(along)+.004*wave(ratio))
        lampHousing(kit,'cayenne-head',42,26,clear,cover,(along,ratio)=>light(along,ratio,-.027),{frame:smoke,bead:.003})
      }
      for(const row of [0.236,0.734])for(const col of [0.149,0.584])trim(white,0.012,along=>light(row,col+0.264*along,0.014),13)
      if(!config.low)for(const offset of [0.334,0.663]){
        const projector=(angle,radius,lift=0)=>light(0.486+0.123*radius*Math.cos(2*Math.PI*angle),offset+0.107*radius*Math.sin(2*Math.PI*angle),0.008+lift)
        kit.headlamp(projector,white,false,.012)
      }
      trim(white,0.008,along=>port(along,0.752,0.016),22)
    }
    if(rover){
      const gill=(along,ratio)=>wall(side,-1.043+0.144*along+0.021*ratio,0.756+0.302*ratio,0.011)
      grid(smoke,12,19,gill);border(black,0.01,gill,11,17)
      for(const offset of [0.24,0.46,0.68])trim(grate,0.009,along=>gill(along,offset),14)
    }
    const lamp=(along,ratio,push=0)=>bridge(0.5+side*(0.179+0.316*along),ratio,0.008+push)
    if(bull)for(const edge of [0,1])trim(red,0.009,along=>lamp(0.113+0.37*along,mix(edge,0.451,along),0.009),15)
    else trim(red,0.008,along=>lamp(0.329+along*0.65,0.257,0.008),25)
    const corner=(along,ratio,push=0)=>wall(side,mix(tail-0.371,tail,along),(rover?1.047:bull?1.003:1.017)+0.039*(1-along)+(rover?0.117:0.078)*ratio+0.059*(1-ratio)*(1-along)**4,0.012+push)
    wrappedTail(kit,{lamp,sideLamp:corner,red,ruby,garnet,frame:smoke,inner:.785,outer:.767})
    if(!config.low){
      for(const edge of [0,1])trim(smoke,0.003,along=>corner(along,edge),29)
      const divider=ratio=>lamp(0.563+0.022*ratio,ratio,0.018)
      trim(black,0.003,divider,9)
      for(const offset of [0.286,0.847])trim(grate,0.002,angle=>face(1,side*offset+0.014*Math.cos(angle*2*Math.PI),floor+0.361+0.012*Math.sin(2*Math.PI*angle),0.006),14)
    }
    kit.reflector(along=>face(1,side*(0.685+0.209*along),floor+0.407+0.032*along,0.014),0.009)
    for(const across of rover||bull?[.609,.781]:[.126]){
      const depth=bull&&across>.7?.246:.213
      outlet(face(1,side*across,floor+.147,.113),rover||bull?.069:.091,rover||bull?.065:.079,silver,null,depth)
    }
  }
}
