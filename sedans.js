import {coachkit,steel,mix,hump,wave,ease,roadHandle,roadInterior,honeycomb,marking,roadDuct,lampGlass,lampHousing,roofSpoiler,roadDiffuser,serviceCover,lightPipe,flankDuct} from './coachkit.js'

function airflowBlade(kit,mouth,station,span,rise,finish){
  const {grid,grate}=kit
  const profile=(along,chord,upper)=>{
    const thickness=.014*wave(chord)**.58*(1-.32*chord)
    return mouth(along,station+rise*(chord-.5)+.006*wave(chord)+upper*thickness,.171+span*chord)
  }
  for(const upper of [-1,1])grid(upper<0?grate:finish,38,10,(along,chord)=>profile(along,chord,upper)).name='airflow-blade'
  for(const edge of [0,1])grid(grate,3,10,(through,chord)=>profile(edge,chord,2*through-1)).name='airflow-end'
}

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
  const rearFloor=across=>shape.floor+.061*across**6+(electric?.043:.031)*(1-ease((Math.abs(across)-(electric?.54:.381))/.109))
  const kit=coachkit(config,{...shape,
    rearFloor,
    ...interior,
    crease:(depth,ratio)=>0.018*hump((ratio-0.271-0.209*(depth+2.293))*29)*hump((depth+1.653)/0.638),
    scallop:(depth,up)=>hump(depth/1.678)*(0.017*hump((up-0.854-0.04*depth)*35)-0.033*hump((up-0.438-0.06*depth)*6.13)+0.014*hump((up-0.296)*27)+(electric?0.026*hump((up-0.578+0.319*depth)*29):0)),
    fascia:(end,up)=>end<0?0.034*hump((up-0.478)*8.29)-0.036*hump((up-0.276)*7.32):0.044*hump((up-0.477)*7.35)-0.023*hump((up-0.694)*6),
    bumperShape(point,depth,ratio){
      const rear=depth>0
      const corner=ease((Math.abs(depth)-(electric?1.965:2.067))/0.313)*ease((ratio-0.74)/0.26)*ease(((rear?0.927:0.681)-point[1])/0.132)
      const taper=ease((depth-(electric?1.95:2.036))/0.32)*ease((0.501-point[1])/0.338)
      point[0]*=1-0.058*corner-0.026*taper
      point[1]+=taper**2*(0.023+0.032*ratio**2)
      point[2]-=taper*(0.083+0.047*ratio**2)+corner*(rear?0.041:-0.053)
      return point
    }
  })
  const {carbon,lens,inlet,grate,grid,trim,oval,border,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const ruby=steel(0x6f0718,0.514,0.138),smoke=steel(0x2b3039,0.619,0.165),orange=steel(0xff4414,0.315,0.257)
  const screen=low?inlet:honeycomb(electric?49:42)
  const clear=low?null:lampGlass(0xe1f2fb,.137),garnet=low?null:lampGlass(0xb8263a,.152)
  const azure=steel(0x24599b,0.348,0.311),gold=steel(0xdca63f,0.501,0.237)
  const {roof,pillar,doorJoints}=cabin(shape.roof,[[shape.roof[0][0],wind,black],[wind,header,glass],[header,header+0.034,black],[header+0.034,visor,electric?carbon:paint],[visor,visor+0.034,black],[visor+0.034,hatch,glass],[hatch,shape.roof.at(-1)[0],paint]],depth=>0.196*hump((depth-wind)*2.441)-0.093*hump((depth-hatch+0.167)*2.517),depth=>0.899-(electric?0.032:0.113)*ease((depth-1.196)/0.683),0.051)
  interior.fit(kit,roof,pillar)
  const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(electric?0.61-0.136*ratio:0.415+0.166*ratio),(electric?0.214:0.408)+(electric?0.202:0.281)*ratio+(electric?0.002:0.031)*(1-wave(along)),0.016+push)
  const grilleMouth=roadDuct(kit,screen,grille,52,18,electric?.024:.027,.026,.052,carbon,grate)
  if(electric){
    grid(carbon,54,9,(along,ratio)=>face(-1,(along*2-1)*(0.837-0.131*ratio),0.431+0.174*ratio,0.012))
    for(let slat=1;slat<7;slat++){
      if(low)trim(grate,.005,along=>grilleMouth(along,slat/7,.45),32)
      else airflowBlade(kit,grilleMouth,slat/7,.694,-.053,carbon)
    }
    for(const station of [.121,.344,.656,.879]){
      trim(black,.006,ratio=>grilleMouth(station,ratio,.785),20)
      if(!low)grid(grate,5,18,(along,ratio)=>grilleMouth(station,ratio,.078+.707*along)).name='flap-hinge'
    }
    const splitter=(along,reach,edge=0)=>{
      const across=along*2-1
      return face(-1,across*.984,.154+.039*across**6+.005*reach+.015*edge,-.011+.066*reach*(1-.241*across**8))
    }
    for(const edge of [0,1])grid(carbon,84,6,(along,reach)=>splitter(along,reach,edge)).name='ioniq-lip'
    grid(orange,84,4,(along,up)=>splitter(along,1,up)).name='ioniq-lip-edge'
    for(const edge of [0,1])grid(carbon,6,4,(reach,up)=>splitter(edge,reach,up))
  }else if(!low){
    for(let index=1;index<18;index++){
      const foil=(up,reach)=>grilleMouth(index/18+.005*wave(up)*reach,up,.093+.497*reach)
      grid(grate,20,5,foil).name='blackwing-reed'
      trim(smoke,.0018,up=>foil(up,1),20)
    }
  }
  const rear=(across,ratio,push=0)=>face(1,across,mix(rearFloor(across),shape.floor+.236+.061*across**6,ratio),.022+push)
  roadDiffuser(kit,low,rear,{
    stations:electric?[.282,.518]:[.128,.328],depth:electric?.032:.028,thickness:electric?.013:.009,accent:electric?orange:null
  })
  const plate=(along,ratio)=>[0.46*(along-0.5),(electric?0.531:0.642)+0.129*ratio,tail+(electric?0.058:0.016)-0.017*ratio]
  kit.showPlate(plate,grate,0.009)
  if(!low){
    const shelf=(along,ratio)=>face(1,(along*2-1)*(0.397+0.062*ratio),(electric?0.497:0.61)+0.188*ratio,0.005)
    border(smoke,0.003,shelf,29,11)
    oval(lens,face(1,0,electric?0.687:0.799,0.007),[0.014,0.009,0.009])
  }
  if(electric){
    const spoiler=(along,ratio)=>{
      const across=along*2-1,point=roof(across<0?-1:1,1.636,Math.abs(across),0.013)
      point[1]+=.006*wave(ratio)-.005*ratio;point[2]+=(.348-.036*across**4)*ratio;return point
    }
    roofSpoiler(kit,config,spoiler,carbon,.179)
    for(const end of [-1,1]){
      const panel=(along,ratio)=>face(end,(2*along-1)*0.976,(end<0?0.617:0.856)+0.147*ratio,0.013)
      grid(smoke,57,11,panel);border(black,0.008,panel,52,11)
      const center=end<0?0.806:0.731
      trim(silver,0.005,around=>face(end,0.081*Math.cos(2*Math.PI*around),center+0.035*Math.sin(2*Math.PI*around),0.036),33)
      for(const side of [-1,1])trim(silver,0.005,ratio=>face(end,0.037*side+0.024*ratio-0.012,center-0.021+0.042*ratio,0.036),9)
      trim(silver,0.005,along=>face(end,0.042*(2*along-1),center+0.006*(2*along-1),0.036),11)
      if(!low){
        const motif=(along,ratio,push=0)=>face(end,(end<0?0.459:0.539)+end*0.103*(along-0.5-0.204*ratio),(end<0?0.719:0.779)-0.043*ratio,0.024+push)
        marking(grid,silver,'N',(along,ratio)=>motif(0.761*along,ratio,0.002),1.21)
        grid(orange,4,6,(along,ratio)=>motif(0.834+0.184*along,0.611*ratio))
        if(end<0){
          const slot=(along,ratio)=>face(-1,(along*2-1)*0.532,0.562+0.039*ratio,0.029)
          grid(screen,39,6,slot);border(grate,0.003,slot)
          for(const offset of [0.463,0.508])grid(offset>0.5?orange:smoke,3,5,(along,ratio)=>slot(offset+0.022*along+0.019*ratio,ratio))
        }else marking(grid,silver,'IONIQ 5',(along,ratio)=>face(1,0.456*(along-0.5),0.949-0.041*ratio,0.029))
      }
    }
    if(low)trim(black,0.013,along=>roof(1,2.082-0.052*along,0.071+0.566*along,0.014),21)
  }else{
    const mouth=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.407+0.056*ratio),0.168+0.158*ratio,0.016+push)
    roadDuct(kit,screen,mouth,39,12,.021,.024,.061,carbon,grate)
    const lip=(along,ratio)=>cap(along<0.5?-1:1,tail-0.137+0.137*ratio,Math.abs(2*along-1)*0.931,0.012+0.067*ratio**1.513)
    grid(carbon,62,12,lip);border(carbon,0.01,lip,56,11)
    for(const end of [-1,1]){
      const crest=(along,ratio,push=0)=>face(end,(along*2-1)*(0.065+0.037*ratio),(end<0?0.526:0.859)+0.074*ratio+0.028*(1-wave(along))*(1-ratio),0.046+push)
      grid(smoke,23,7,crest);border(silver,0.005,crest,22,7)
      if(!low){
        for(const [column,row,shade] of [[0,0,gold],[0,1,azure],[0,2,gold],[1,0,ruby],[1,1,gold],[1,2,ruby]]){
          grid(shade,8,3,(along,ratio)=>crest(0.04+column*0.501+0.413*along,0.057+0.317*row+0.22*ratio,0.002))
        }
        trim(silver,0.002,ratio=>crest(0.5,ratio,0.004),9)
        for(const row of [0.318,0.638])trim(silver,0.002,along=>crest(along,row,0.004),15)
        if(end>0){
          marking(grid,silver,'CT5',(along,ratio)=>face(1,-0.673+0.201*along,0.793-0.044*ratio,0.013))
          marking(grid,silver,'V',(along,ratio)=>face(1,0.508+0.111*along,0.802-0.059*ratio,0.013),1.187)
        }
      }
    }
    trim(red,0.009,along=>face(1,(along-0.5)*0.556,0.979,0.013),29)
  }
  for(const side of [-1,1]){
    if(!low&&side===1){
      if(electric)serviceCover(kit,paint,side,2.003,.749,.114,.086,.388,-.027)
      else serviceCover(kit,paint,side,1.973,.826,.089,.086,.952)
    }
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.01:0)+push)
    grid(glass,79,24,window);border(black,0.013,window,61,21)
    trim(carbon,0.013,along=>roof(side,mix(wind,visor+0.264,along),0.989,0.004),54)
    trim(black,0.005,along=>roof(side,mix(wind,header,along),0.949,0.004),31)
    for(const [index,depth] of shape.doors.slice(1).entries()){
      if(index)interior.post(kit,pillar,side,depth-0.324,depth-0.013,0.068)
      else interior.post(kit,pillar,side,depth-0.091,depth-0.027,0.112)
      roadHandle(config,kit,wall,side,depth-0.319,(electric?0.868:0.823)+depth*0.046,0.173,paint,electric?'flush':'pull')
    }
    const [frontDoor,centerDoor,rearDoor]=shape.doors
    const hinge=electric?[frontDoor-0.007,frontDoor,baseFront]:[-0.936,-0.806,baseFront,0.014]
    doorJoints(side,0.234,[hinge,[centerDoor-0.048,centerDoor,centerDoor-0.027],[rearDoor-0.353,rearDoor,rearDoor-0.013,0.056]])
    mirror(side,pillar(side,-0.713,0.878),[side*(electric?1.003:0.967),electric?1.132:1.046,-0.651],1.014,carbon)
    trim(black,0.004,along=>cap(side,mix(nose,wind,along),0.419+0.214*along,0.003),39)
    const port=(along,ratio,push=0)=>{
      const inside=electric?0.668-0.19*ratio:0.788-0.139*wave(ratio)+0.041*ratio
      const outside=electric?0.934-0.144*ratio:0.916+0.028*ratio
      return face(-1,side*mix(inside,outside,along),0.204+(electric?0.224:0.327)*ratio+0.019*along,0.017+push)
    }
    const sideMouth=roadDuct(kit,screen,port,18,22,.018,.051,.042,carbon,grate)
    if(electric){
      trim(orange,0.011,along=>wall(side,mix(kit.startDoor,kit.endDoor,along),0.189+0.041*along**5,0.046),46)
      for(const offset of [0.534,0.782]){
        const eye=(along,ratio,push=0)=>face(-1,side*(offset+0.162*along+0.009*ratio),0.633+0.117*ratio,0.022+push)
        grid(lens,16,9,eye);border(grate,0.005,eye)
        trim(white,0.007,along=>eye(along,0.131,0.008),14)
        for(const edge of [0.044,0.956])trim(white,0.007,ratio=>eye(edge,0.139+0.721*ratio,0.008),8)
        if(!low){
          const cover=(along,ratio)=>eye(along,ratio,.018+.004*wave(along)+.004*wave(ratio))
          lampHousing(kit,'ioniq-head',28,14,clear,cover,(along,ratio)=>eye(along,ratio,-.036),{frame:grate,bead:.002})
          const projector=(along,ratio,push=0)=>eye(0.244+0.512*along,0.448+0.411*ratio,0.009+push)
          grid(smoke,8,4,projector).name='ioniq-cell'
          border(silver,0.002,projector,9,5)
          for(const edge of [0,1]){
            grid(smoke,8,3,(along,reach)=>projector(along,edge,-.011*reach)).name='ioniq-cell-wall'
            grid(carbon,4,3,(along,reach)=>projector(edge,along,-.011*reach)).name='ioniq-cell-wall'
          }
          for(let rib=1;rib<5;rib++)trim(grate,0.002,ratio=>projector(rib/5,ratio),6)
        }
      }
      grid(gold,8,4,(along,ratio)=>face(-1,side*(0.714+0.054*along),0.675+0.044*ratio,0.024))
      if(!low){
        const panel=(along,ratio,push)=>face(1,side*(.377+.564*along),.872+.117*ratio,push)
        lampHousing(kit,'ioniq-tail',68,16,garnet,(along,ratio)=>panel(along,ratio,.037+.004*wave(along)*wave(ratio)),(along,ratio)=>panel(along,ratio,-.013),{frame:grate,bead:.002})
      }
      for(let col=0;col<9;col++)for(let row=0;row<3;row++){
        const cell=(along,ratio,push=0)=>face(1,side*(0.391+0.061*(col+0.78*along)),0.883+0.034*(row+0.776*ratio),0.027+push)
        const off=row===1&&col>1&&col<7
        grid(off?inlet:red,3,2,cell).name='ioniq-pixel'
        if(!low&&!off){
          const inset=(along,ratio)=>cell(.093+.814*along,.127+.746*ratio,.001+.0028*wave(along)*wave(ratio))
          grid(red,7,5,inset).name='ioniq-prism'
          for(const fold of [.29,.5,.71])trim(ruby,.00062,ratio=>inset(fold,ratio),6)
        }
        if(!low)for(const edge of [0,1]){
          grid(ruby,3,1,(along,reach)=>cell(along,edge,-.016*reach)).name='ioniq-pixel-wall'
          grid(ruby,2,1,(along,reach)=>cell(edge,along,-.016*reach)).name='ioniq-pixel-wall'
        }
      }
      for(const edge of [.339,.66]){
        if(low)trim(carbon,.009,along=>sideMouth(along,edge,.744),16)
        else airflowBlade(kit,sideMouth,edge,.789,.048,smoke)
      }
      kit.reflector(along=>face(1,side*(0.668+0.216*along),0.459,0.019),0.009)
    }else{
      const eye=(along,ratio,push=0)=>{
        const across=.536+.412*along+.035*ratio,base=.609+.027*along+.049*along**7
        return face(-1,side*across,mix(base,Math.min(base+.071+.012*along,kit.deck(nose,across)-.011),ratio),.014+push)
      }
      grid(lens,32,11,eye);border(black,0.008,eye,29,11)
      if(!low){
        const cover=(along,ratio)=>eye(along,ratio,.023+.007*wave(along)+.005*wave(ratio))
        lampHousing(kit,'blackwing-head',58,16,clear,cover,(along,ratio)=>eye(along,ratio,-.027),{frame:smoke,bead:.0027})
      }
      trim(white,0.009,ratio=>eye(0.818+0.128*ratio**3,0.086+0.776*ratio,0.011),16)
      for(let lamp=0;lamp<3;lamp++){
        const offset=0.164+lamp*0.213
        const optic=(angle,radius,lift=0)=>eye(offset+0.073*radius*Math.cos(2*Math.PI*angle),0.488+0.341*radius*Math.sin(2*Math.PI*angle),0.009+lift)
        kit.headlamp(optic,white,false,low?0:.012)
      }
      const brake=(along,ratio,push=0)=>face(-1,side*mix(.468+.029*ratio,.716-.104*ratio,along),.177+.148*ratio,.016+push)
      const brakeMouth=roadDuct(kit,screen,brake,27,14,.021,.057,.073,carbon,grate)
      for(const level of [.253,.539,.794]){
        if(low)trim(grate,.005,along=>brakeMouth(along,level,.571),14)
        else airflowBlade(kit,brakeMouth,level,.703,-.071,grate)
      }
      const drl=(along,ratio,push=0)=>face(-1,side*(0.823+0.061*along+0.053*ratio),0.249+0.313*ratio,0.033+push)
      grid(black,9,19,drl);border(carbon,0.005,drl,8,17)
      if(low)trim(white,.012,ratio=>drl(.568,ratio,.009),17)
      else{
        lampHousing(kit,'blackwing-drl',18,39,clear,(along,ratio)=>drl(along,ratio,.023+.005*wave(along)),(along,ratio)=>drl(along,ratio,-.023),{frame:smoke,bead:.002})
        for(let cell=0;cell<17;cell++){
          const diode=(along,ratio)=>drl(.296+.471*along,.032+.055*(cell+.916*ratio),.013+.004*wave(along)+.002*wave(ratio))
          grid(white,7,6,diode).name='blackwing-daylight'
        }
      }
      const lamp=(along,ratio,push=0)=>face(1,side*(0.683+0.236*along+0.041*ratio),0.594+0.277*ratio+0.082*along,0.014+push)
      grid(ruby,21,19,lamp);border(smoke,0.009,lamp,16,17)
      if(!low){
        const cover=(along,ratio)=>lamp(along,ratio,.026+.005*wave(along)+.004*wave(ratio))
        lampHousing(kit,'blackwing-tail',32,42,garnet,cover,(along,ratio)=>lamp(along,ratio,-.026),{frame:smoke,bead:.003})
      }
      for(const col of [.531,.776]){
        if(low)trim(red,.011,ratio=>lamp(col,ratio,.009),22)
        else lightPipe(grid,red,52,(along,up,reach)=>lamp(col+.074*up,.063+.729*along,.012+.006*reach))
      }
      if(low)trim(red,.012,along=>lamp(along,.819,.009),19)
      else lightPipe(grid,red,48,(along,up,reach)=>lamp(.061+.877*along,.819+.043*up,.013+.007*reach))
      const gill=(along,ratio,push=0)=>wall(side,-1.038+.079*along+.104*ratio,.284+.471*ratio,.009+push)
      const flank=flankDuct(kit,gill,14,33,.011,carbon,low)
      if(!low)for(const station of [.32,.68])grid(grate,28,5,(along,reach)=>flank(station-.107*reach,along,.146+.738*reach)).name='blackwing-gill'
      for(const across of [.576,.741])outlet(face(1,side*across,.241,.098),.061,.058,silver,null,.182)
    }
  }
}
