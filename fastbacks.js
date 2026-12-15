import {coachkit,steel,mix,hump,wave,ease,roadHandle,roadInterior,liftingWing,marking,honeycomb,roadDuct,roadDiffuser,lampGlass,lampHousing,wrappedTail,serviceCover} from './coachkit.js'

const taycan=[
  [-2.453,0.829,0.582,0.621,0.098],[-2.349,0.897,0.628,0.708,0.091],[-2.112,0.952,0.683,0.819,0.084],
  [-1.778,0.981,0.751,0.894,0.074],[-1.461,0.987,0.783,0.939,0.073],[-1.144,0.963,0.824,0.913,0.071],
  [-0.838,0.951,0.851,0.883,0.073],[-0.407,0.939,0.861,0.894,0.069],[0.116,0.932,0.874,0.905,0.071],
  [0.612,0.939,0.885,0.929,0.081],[1.116,0.973,0.907,0.995,0.089],[1.455,0.999,0.944,1.036,0.086],
  [1.789,0.986,0.964,1.019,0.086],[2.113,0.946,0.959,0.986,0.095],[2.328,0.894,0.938,0.945,0.093],[2.439,0.817,0.92,0.923,0.098]
]
const plaid=[
  [-2.474,0.852,0.638,0.658,0.106],[-2.336,0.919,0.689,0.733,0.091],[-2.105,0.959,0.747,0.832,0.093],
  [-1.788,0.977,0.808,0.889,0.085],[-1.492,0.979,0.844,0.924,0.078],[-1.128,0.968,0.872,0.932,0.079],
  [-0.779,0.945,0.897,0.927,0.079],[-0.382,0.934,0.928,0.934,0.076],[0.194,0.929,0.942,0.947,0.078],
  [0.661,0.944,0.962,0.974,0.077],[1.087,0.977,1.001,1.029,0.091],[1.479,0.993,1.034,1.048,0.086],
  [1.836,0.981,1.055,1.052,0.088],[2.153,0.945,1.052,1.041,0.091],[2.369,0.912,1.033,1.014,0.099],[2.461,0.861,1.009,0.988,0.101]
]
const taycanRoof=[
  [-1.168,0.797,0.715],[-0.887,0.973,0.696],[-0.531,1.191,0.645],[-0.249,1.302,0.619],[0.009,1.353,0.603],
  [0.329,1.378,0.6],[0.63,1.358,0.601],[0.934,1.308,0.596],[1.295,1.218,0.59],[1.614,1.108,0.592],
  [1.886,1.008,0.603],[2.114,0.949,0.615]
]
const plaidRoof=[
  [-1.106,0.846,0.739],[-0.871,0.997,0.697],[-0.543,1.216,0.649],[-0.259,1.339,0.623],[-0.012,1.4,0.612],
  [0.297,1.43,0.603],[0.59,1.423,0.604],[0.961,1.371,0.602],[1.308,1.294,0.603],[1.647,1.189,0.613],
  [1.949,1.087,0.628],[2.157,1.034,0.635]
]

export function fastback(config){
  const {car,paint,glass,black,white,red,silver,low}=config
  const turbo=car.id===48,top=turbo?taycanRoof:plaidRoof
  const windowUV=(along,ratio)=>{
    const start=-0.129-0.881*ratio+0.059*ratio**6,end=(turbo?0.912:0.989)+(turbo?0.812:0.743)*ratio-0.143*ratio**7
    return [mix(start,end,along),mix(0.06,0.94-0.237*along**6,ratio)]
  }
  const interior=roadInterior(config,windowUV,79,24)
  const rearFloor=across=>.126+.057*across**6+(turbo?.058:.031)*(1-ease((Math.abs(across)-(turbo?.546:.47))/.172))
  const kit=coachkit(config,{body:turbo?taycan:plaid,floor:turbo?0.122:0.136,front:turbo?0.249:0.182,back:turbo?0.213:0.175,
    rearFloor,
    ...interior,
    crease:(depth,ratio)=>hump((depth+1.694)/0.726)*(0.017*hump((ratio-0.245-0.173*(depth+2.354))*31)-(turbo?0.034:0.012)*hump((ratio-0.482)*10.317)),
    scallop:(depth,level)=>hump(depth/1.546)*(0.017*hump((level-0.789-depth*0.048)*37)-(turbo?0.057:0.035)*hump((level-0.418-0.042*depth)*6.2)+0.012*hump((level-0.266)*18)),
    fascia:(end,level,ratio)=>end<0?(turbo?0.039:0.054)*hump((level-0.429)*6.571)-0.028*hump((level-0.229)*8.743):0.039*hump((level-0.433)*8.029)-0.024*hump((level-0.611)*8.287)*(1-ratio),
    bumperShape(point,depth,ratio){
      const rear=depth>0
      const curl=ease((Math.abs(depth)-2.057)/0.336)*ease((ratio-0.733)/0.267)*ease(((rear?0.801:0.488)-point[1])/0.172)
      const taper=ease((depth-2.052)/0.353)*ease((0.434-point[1])/0.29)
      point[0]*=1-0.054*curl-0.032*taper
      point[1]+=taper**2*(0.023+0.051*ratio**4)
      point[2]-=curl*(rear?0.064:-0.049)+taper*(0.091+0.039*ratio**2)
      return point
    }
  })
  const {inlet,lens,grate,carbon,grid,trim,oval,border,cap,wall,face,cabin,mirror,nose,tail}=kit
  const ruby=steel(0x690610,0.497,0.142),smoke=steel(0x2a323f,0.714,0.139),brass=steel(0xb49a74,0.712,0.179)
  const clear=low?null:lampGlass(0xdaedf9,.133),garnet=low?null:lampGlass(0xb31127,.166)
  const bands=turbo?[[-1.168,-1.087,black],[-1.087,-0.178,glass],[-0.178,-0.153,black],[-0.153,0.907,paint],[0.907,0.939,black],[0.939,1.993,glass],[1.993,2.114,paint]]:[[-1.106,-1.046,black],[-1.046,-0.172,glass],[-0.172,-0.134,black],[-0.134,0.944,glass],[0.944,0.983,black],[0.983,2.087,glass],[2.087,2.157,paint]]
  const {roof,pillar,doorJoints}=cabin(top,bands,depth=>0.232*hump((depth+1.034)*2.45)-0.103*hump((depth-1.616)*2.153),depth=>0.889-0.127*ease((depth-1.179)/0.848),turbo?0.069:0.058)
  interior.fit(kit,roof,pillar)
  const opening=(along,ratio,push=0)=>face(-1,(along*2-1)*(turbo?0.584-0.079*ratio:0.678-0.127*ratio),0.158+ratio*(turbo?0.188:0.128)+0.012*wave(along),0.013+push)
  const screen=low?inlet:honeycomb(turbo?54:48)
  roadDuct(kit,screen,opening,46,13,.021,.028,.051,carbon,grate)
  for(const level of [0.333,0.667])trim(grate,0.009,along=>opening(along,level,0.008),39)
  const diffuser=(across,ratio)=>face(1,across,mix(rearFloor(across),(turbo?.352:.266)+.057*across**6,ratio),.019+.012*ratio)
  roadDiffuser(kit,low,diffuser,{stations:turbo?[.213,.404,.592]:[.162,.416],depth:turbo?.028:.024,thickness:turbo?.01:.008})
  const plate=(along,ratio)=>[0.471*(along-0.5),(turbo?0.497:0.594)+0.136*ratio,tail+(turbo?0.044:0.017)-0.009*ratio]
  kit.showPlate(plate,grate,0.009)
  if(!low){
    const pocket=(along,ratio)=>face(1,(along*2-1)*(0.376+0.071*ratio),(turbo?0.472:0.568)+0.187*ratio,0.003)
    border(grate,0.002,pocket,41,13)
    oval(lens,face(1,0,turbo?0.661:0.756,0.014),[0.016,0.011,0.009])
  }
  const lip=(along,ratio)=>{
    const across=along*2-1,point=cap(across<0?-1:1,tail-(turbo?0.176:0.092)*(1-ratio),Math.abs(across)*(turbo?0.867:0.919),0.011+(turbo?0.004:0.027)*ratio**1.45)
    point[2]+=ratio*0.018;return point
  }
  const bridge=(along,ratio,push=0)=>face(1,(2*along-1)*.989,0.788+0.073*ratio-0.027*(2*along-1)**6,0.014+push)
  if(turbo){
    const moving=liftingWing(config,kit,lip,{rise:0.088,angle:0.197,start:94,spacing:0.225,edge:carbon})
    moving(()=>{
      const gurney=(along,ratio)=>{const point=lip(along,1);point[1]+=ratio*0.018;return point}
      grid(carbon,57,4,gurney)
      trim(grate,0.0028,along=>gurney(along,1),55)
    })
    border(smoke,0.007,bridge,63,8)
    if(!low){
      marking(grid,silver,'PORSCHE',(along,ratio)=>bridge(0.357+0.286*along,0.524-0.359*ratio,0.009),0.839)
      marking(grid,smoke,'TURBO GT',(along,ratio)=>face(1,(along-0.5+0.043*(1-ratio))*0.256,0.742-0.038*ratio,0.009))
      for(let index=0;index<26;index++)for(const side of [-1,1]){
        const station=0.5+side*(0.181+index*0.012)
        trim(red,0.0017,ratio=>bridge(station+side*0.004*ratio,0.193+0.352*ratio,0.006),5)
      }
    }
    const badge=cap(1,nose+0.061,0,0.008)
    oval(brass,badge,[0.029,0.012,0.038]);oval(black,[0,badge[1]+0.007,badge[2]],[0.016,0.009,0.024])
  }else{
    grid(carbon,62,14,lip);border(carbon,0.008,lip,56,13)
    const rearStrip=(along,ratio)=>face(1,0.977*(along*2-1),0.829+0.04*ratio+0.024*wave(along),0.018)
    grid(smoke,54,6,rearStrip);border(black,0.004,rearStrip,47,5)
    const upper=(along,ratio)=>face(-1,(2*along-1)*0.544,0.548+0.038*ratio+0.025*(2*along-1)**2,0.013)
    grid(black,41,6,upper);trim(grate,0.005,along=>upper(along,1),41)
    for(const end of [-1,1]){
      const badge=(across,level)=>face(end,across*0.066,(end<0?0.492:0.842)+0.058*level,0.028)
      trim(silver,0.006,along=>badge(2*along-1,0.569+0.161*wave(along)),17)
      grid(silver,9,11,(along,ratio)=>badge((2*along-1)*(0.049+0.219*ratio),-0.677+1.268*ratio))
    }
    if(!low){
      const plaque=(along,ratio,push=0)=>face(1,0.524+0.174*along,0.712-0.052*ratio,0.013+push)
      grid(smoke,11,5,plaque);border(black,0.002,plaque,11,5)
      marking(grid,silver,'PLAID',(along,ratio)=>plaque(0.084+0.832*along,0.212+0.607*ratio,0.004))
    }
  }
  for(const side of [-1,1]){
    const panel=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.011:0)+push)
    grid(glass,79,24,panel);border(black,0.012,panel,65,24)
    trim(carbon,0.012,along=>roof(side,mix(turbo?-1.069:-1.024,1.443,along),0.989,0.003),59)
    trim(black,0.004,along=>roof(side,mix(-1.023,-0.186,along),0.944,0.003),29)
    interior.post(kit,pillar,side,0.2655,0.3295,0.117,carbon)
    interior.post(kit,pillar,side,0.787,1.075,0.026,carbon)
    trim(black,0.008,along=>panel(along,0.958,0.006),53)
    mirror(side,pillar(side,-0.781,0.882),[side*(turbo?1.013:1.006),turbo?0.998:1.04,-0.671],1.01,turbo?carbon:paint)
    const hinge=turbo?[-0.946,-0.877,-0.951,0.007]:[-0.968,-0.929,-0.951]
    doorJoints(side,0.218,[hinge,[0.224,0.349,0.3295],[0.721,1.094,1.075,0.056]])
    for(const depth of [0.037,0.877])roadHandle(config,kit,wall,side,depth,(turbo?0.777:0.823)+0.04*depth,0.153,turbo?paint:smoke,'flush')
    trim(black,0.003,along=>cap(side,mix(nose,-1.123,along),0.387+0.257*along+0.027*wave(along),0.003),47)
    const lamp=(along,ratio,push=0)=>turbo?bridge(.5+side*.5*along,ratio,push):face(1,side*(.337+.651*along),.761+.133*ratio+.031*wave(along),.017+push)
    const rearCorner=(along,ratio,push=0)=>{
      const taper=ease((0.406-along)/0.406)
      const level=0.761+(turbo?0.073:0.133)*ratio+0.033*(1-along)+taper*(turbo?0.047:0.082)*(1-ratio)
      return wall(side,mix(tail-0.366,tail,along),level,0.01+push)
    }
    const level=turbo?.789:.843
    wrappedTail(kit,{lamp,sideLamp:rearCorner,ruby,red,garnet,frame:smoke,inner:level,outer:level,secondary:turbo?null:.199})
    for(const edge of [0,1])trim(smoke,0.004,along=>rearCorner(along,edge),26)
    if(turbo){
      if(!low)serviceCover(kit,paint,side,-1.073,.743,.09,.076,.47,.004)
      const light=(along,ratio,lift=0)=>cap(side,-2.334+0.227*along+0.146*ratio,0.483+0.076*along+(0.401-0.069*along)*ratio,0.008+lift)
      grid(lens,28,32,light);border(smoke,0.009,light,24,28)
      if(!low)lampHousing(kit,'fastback-head',42,44,clear,(along,ratio)=>light(along,ratio,.004+.02*ease(along/.181)*ease(ratio/.093)+.005*wave(along)*wave(ratio)),(along,ratio)=>light(along,ratio,-.022),{frame:smoke,bead:.0027})
      for(const level of [0.239,0.759])for(const offset of [0.122,0.597]){
        trim(white,0.009,ratio=>light(level,offset+0.275*ratio,0.011),17)
        trim(silver,0.004,ratio=>light(level+0.077,offset+0.257*ratio,0.007),17)
      }
      for(let cell=0;cell<5;cell++){
        const matrix=(along,ratio,push=0)=>light(0.424+0.146*along,0.187+0.13*cell+0.106*ratio,0.009+push)
        grid(grate,6,5,matrix).name='taycan-cell';border(smoke,0.0015,matrix,6,5)
        if(!low)for(const edge of [0,1]){
          grid(carbon,6,3,(along,reach)=>matrix(along,edge,-.012*reach)).name='taycan-cell-wall'
          grid(smoke,5,3,(along,reach)=>matrix(edge,along,-.012*reach)).name='taycan-cell-wall'
        }
        if(!low)for(let segment=0;segment<3;segment++)grid(white,4,3,(along,ratio)=>matrix(0.119+0.762*along,0.043+0.316*segment+0.244*ratio,0.004))
      }
      const cheek=(along,ratio,push=0)=>face(-1,side*(0.604+0.361*along+0.177*ratio*(1-along)),0.173+0.274*ratio+0.089*along,0.011+push)
      roadDuct(kit,screen,cheek,28,16,.019,.034,.049,carbon,grate)
      trim(carbon,0.021,along=>cheek(along,0.37,0.019),25)
      trim(carbon,0.014,ratio=>cheek(0.789,ratio,0.019),17)
      const blade=(along,ratio)=>wall(side,mix(nose,-1.878,along),0.121+0.054*ratio+0.101*along**2,0.006+0.056*wave(ratio))
      grid(carbon,31,11,blade);trim(grate,0.008,along=>blade(along,0.457),29)
      const channel=(along,ratio)=>wall(side,-1.049+0.089*along+0.053*ratio,0.256+0.439*ratio,0.009)
      grid(inlet,12,25,channel);border(carbon,0.007,channel,9,19)
      kit.reflector(along=>face(1,side*(0.677+0.249*along),0.397+0.038*along,0.018),0.009)
    }else{
      const eye=(along,ratio,lift=0)=>cap(side,-2.446+0.19*along+0.358*ratio,0.417+0.015*along+(0.51-0.03*along)*ratio,0.012+lift)
      grid(lens,24,38,eye);border(black,0.007,eye,21,33)
      if(!low)lampHousing(kit,'fastback-head',32,52,clear,(along,ratio)=>eye(along,ratio,.004+.028*ease(along/.243)+.006*wave(along)*wave(ratio)),(along,ratio)=>eye(along,ratio,-.024),{frame:smoke,bead:.0027})
      trim(white,0.01,ratio=>eye(0.886-0.142*wave(ratio),ratio,0.012),36)
      trim(white,0.008,ratio=>eye(0.098+0.121*wave(ratio),ratio*0.643,0.01),24)
      for(let element=0;element<3;element++){
        const beam=(angle,radius,lift=0)=>eye(0.454+0.152*radius*Math.sin(2*Math.PI*angle),0.293+element*0.182+0.067*radius*Math.cos(2*Math.PI*angle),0.013+lift)
        kit.headlamp(beam,white,false,low?0:.016)
      }
      const port=(along,ratio,push=0)=>face(-1,side*(0.696+0.259*along+0.088*ratio*(1-along)),0.192+0.109*ratio+0.064*along,0.011+push)
      roadDuct(kit,screen,port,24,11,.015,.046,.053,black,grate)
      trim(white,0.007,along=>port(0.131+0.774*along,0.729,0.013),17)
      border(smoke,0.008,lamp,33,12)
      trim(red,0.011,ratio=>lamp(0.051,0.199+0.644*ratio,0.008),11)
      trim(white,0.008,along=>lamp(0.247+0.401*along,0.481,0.011),17)
      kit.reflector(along=>face(1,side*(0.686+0.207*along),0.315+0.011*along,0.013),0.008)
      const camera=wall(side,-0.996,0.742,0.01)
      oval(carbon,camera,[0.012,0.023,0.064]);oval(lens,[camera[0]+side*0.009,camera[1],camera[2]+0.026],[0.008,0.015,0.019])
    }
  }
}
