import {at,coachkit,coachTools,steel,mix,hump,wave,ease,blend,roadEye,roadHandle,roadScreen,windscreenArms,marking} from './coachkit.js'
import {driverHead,drivingSuit} from './formula.js'

const body=[
  [-1.957,0.769,0.578,0.644,0.068],[-1.846,0.792,0.596,0.681,0.069],[-1.613,0.832,0.64,0.746,0.081],
  [-1.31,0.865,0.683,0.805,0.073],[-1.116,0.866,0.712,0.816,0.072],[-0.843,0.841,0.755,0.799,0.079],
  [-0.53,0.817,0.777,0.781,0.07],[-0.116,0.814,0.767,0.777,0.077],[0.379,0.82,0.769,0.782,0.073],
  [0.793,0.853,0.788,0.827,0.078],[1.162,0.867,0.841,0.892,0.087],[1.494,0.855,0.846,0.874,0.094],
  [1.755,0.824,0.849,0.837,0.074],[1.948,0.774,0.816,0.794,0.079]
]
const opening=depth=>0.851*ease((depth+0.517)/0.198)*ease((1.122-depth)/0.219)
export function roadster(config){
  const {paint,black,silver,red,white,low}=config
  const kit=coachkit(config,{body,opening,front:0.226,back:0.159,floor:0.136,
    crease:(depth,ratio)=>-0.019*hump((ratio-0.509)*11)*hump((depth+1.159)/0.727),
    scallop:(depth,level)=>hump(depth/0.761)*(0.022*hump((level-0.307+depth*0.097)*16)-0.042*hump((level-0.419+depth*0.047)*6.72)),
    fascia:(end,level,ratio)=>end<0?-0.054*hump((level-0.304)*7)+0.032*hump((level-0.475)*13)*ease((ratio-0.424)*5):0.036*hump((level-0.462)*11)-0.041*hump((level-0.328)*14)*ease((0.565-ratio)*7)-0.022*hump((level-0.649)*16)*hump(ratio/0.384)
  })
  const {carbon,inlet,lens,grate,grid,trim,line,oval,block,border,outlet,cap,wall,face,mirror,nose}=kit
  const ruby=steel(0x790717,0.442,0.172)
  const leather=steel(0x202025,0.014,0.639),padding=steel(0x33282d,0.01,0.745),seam=steel(0x8d1b27,0.041,0.47)
  const windscreen=config.glass
  windscreen.color.set(0x4c6774)
  Object.assign(windscreen,{metalness:0.56,roughness:0.151,transparent:true,opacity:0.389,depthWrite:false,forceSinglePass:true})
  const glass=(along,ratio)=>{
    const across=2*along-1
    return [(0.716-0.143*ratio)*across,0.768+ratio*0.438-0.044*ratio*across**2,-0.588+ratio*0.547+across**2*(0.149-0.087*ratio)-0.024*wave(ratio)]
  }
  grid(windscreen,55,26,glass);border(black,0.02,glass,51,22)
  if(!low){
    const pane=(side,depth,ratio)=>glass(0.5+side*ratio/2,depth)
    windscreenArms(config.parent,config.car,pane,0,1)
    roadScreen(kit,pane,0,1,false,false)
    const latch=(along,ratio)=>{
      const point=glass(0.459+0.082*along,0.986)
      point[1]+=0.009-0.007*wave(ratio)
      point[2]+=0.015+0.053*ratio
      return point
    }
    grid(grate,14,8,latch);border(carbon,0.004,latch,12,8)
    trim(black,0.008,along=>latch(0.127+0.746*along,0.944),11)
    for(const side of [-1,1]){
      const visor=(along,ratio)=>{
        const point=pane(side,0.988,0.182+0.722*along)
        point[1]-=0.005+0.066*ratio-0.006*wave(along)
        point[2]+=0.021+0.017*ratio+0.006*wave(ratio)
        return point
      }
      grid(leather,26,8,visor);border(black,0.005,visor,23,7)
      for(const pin of [0.074,0.926])line(grate,0.008,visor(pin,0.034),pane(side,0.988,0.182+0.722*pin))
      const runner=(along,ratio)=>{
        const point=pane(side,along,1)
        point[0]+=side*(0.012+0.014*wave(ratio))
        point[2]+=0.043*ratio
        return point
      }
      grid(carbon,26,7,runner);trim(black,0.008,along=>runner(along,1),24)
      trim(grate,0.0025,along=>runner(along,0.638),26)
    }
  }
  trim(carbon,0.024,along=>glass(along,1),56)
  trim(black,0.022,along=>glass(along,0),56)
  line(black,0.011,glass(0.5,0.954),[0,1.109,0.018])
  oval(black,[0,1.108,0.037],[0.111,0.036,0.023]);oval(lens,[0,1.107,0.052],[0.102,0.03,0.014])
  const dash=(along,ratio)=>{
    const across=2*along-1
    return [across*0.699,0.743+0.051*wave(ratio)-0.112*ratio**6,-0.527+ratio*0.435+0.052*across**2]
  }
  grid(leather,58,25,dash);trim(carbon,0.024,along=>dash(along,1),47)
  block(black,[0,0.443,-0.196],[1.294,0.401,0.113]);block(leather,[0,0.423,0.387],[0.223,0.297,0.913])
  oval(leather,[0,0.572,0.631],[0.119,0.047,0.247]);oval(carbon,[0,0.576,0.219],[0.097,0.022,0.113])
  line(silver,0.013,[0,0.584,0.228],[0,0.678,0.246]);oval(leather,[0,0.677,0.246],[0.04,0.04,0.039])
  block(black,[0,0.817,-0.275],[0.217,0.124,0.034]).rotation.x=-0.117
  block(lens,[0,0.817,-0.254],[0.194,0.102,0.008]).rotation.x=-0.117
  const driver=roadEye(config.car.id)
  const wheel=(around,ratio)=>{
    const east=0.167*Math.cos(2*Math.PI*around)*ratio,up=0.167*Math.sin(2*Math.PI*around)*ratio
    return [driver+east,0.719+up,0.099-0.349*up]
  }
  const finishWheel=kit.steering(wheel(0,0),0.349)
  trim(leather,0.016,around=>wheel(around,1),56);oval(black,wheel(0,0),[0.068,0.064,0.036])
  for(const angle of [0.019,0.481,0.75])line(grate,0.014,wheel(angle,0.293),wheel(angle,0.964))
  oval(silver,[driver,0.719,0.132],[0.019,0.013,0.004])
  finishWheel()
  oval(leather,[driver,0.769,-0.208],[0.181,0.081,0.144])
  if(!low)roadsterControls(kit,{black,silver,white,leather,seam,wheel,glass})
  touringDriver(kit,config,driver,seam)
  const intake=(along,ratio,push=0)=>{
    const across=along*2-1
    return face(-1,across*(0.493+0.163*ratio+0.016*wave(ratio)),0.184+0.038*across**6+ratio*(0.251-0.077*across**6),0.011+push)
  }
  grid(inlet,54,24,intake);border(black,0.007,intake,49,18)
  for(const level of [0.226,0.463,0.723])trim(carbon,0.008,along=>intake(along,level,0.012),51)
  if(!low){
    for(let fin=1;fin<10;fin++)trim(carbon,0.003,ratio=>intake(fin/10,ratio,0.006),19)
    const plate=(along,ratio)=>face(-1,(0.5-along)*0.653,0.289+ratio*0.12,0.039)
    grid(black,23,8,plate);border(grate,0.003,plate)
    marking(grid,white,'MX-5',(along,ratio)=>face(-1,(0.5-along)*0.284,0.374-0.051*ratio,0.045))
    marking(grid,silver,'MX-5',(along,ratio)=>face(1,-0.373+0.148*along,0.64-0.024*ratio,0.013))
    marking(grid,silver,'SKYACTIV',(along,ratio)=>face(1,0.197+0.163*along,0.64-0.014*ratio,0.013))
    const aerial=cap(1,1.366,0.724,0.005)
    oval(black,aerial,[0.022,0.027,0.036])
    line(black,0.003,aerial,[aerial[0],aerial[1]+0.327,aerial[2]+0.039])
    trim(grate,0.002,around=>cap(-1,1.244+0.081*Math.cos(2*Math.PI*around),0.879+0.091*Math.sin(2*Math.PI*around),0.005),37)
    const windBlock=(along,ratio)=>[0.313*(along-0.5),0.812+0.14*ratio,0.986+0.017*ratio]
    grid(windscreen,17,8,windBlock);border(carbon,0.008,windBlock)
    for(let slot=1;slot<15;slot++)trim(grate,0.002,ratio=>windBlock(slot/15,ratio),5)
  }
  for(const end of [-1,1]){
    const height=end<0?0.497:0.743
    trim(silver,0.004,around=>face(end,0.071*Math.cos(2*Math.PI*around),height+0.038*Math.sin(2*Math.PI*around),0.013),43)
    for(const side of [-1,1])trim(silver,0.004,along=>face(end,side*0.066*along,height-0.013+0.031*along**0.604,0.014),19)
  }
  for(const side of [-1,1]){
    const inner=(along,ratio)=>{
      const depth=mix(-0.523,1.128,along),top=cap(side,depth,opening(depth))
      return blend(top,[top[0]*0.892,0.217,depth],ratio)
    }
    grid(leather,113,13,inner);trim(leather,0.016,along=>inner(along,0),92)
    trim(carbon,0.023,along=>inner(mix(0.264,0.812,along),0.332),37)
    trim(silver,0.009,along=>inner(mix(0.357,0.473,along),0.179),14)
    grid(black,82,6,(along,ratio)=>blend(inner(along,1),[0,0.217,mix(-0.523,1.128,along)],ratio))
    const east=0.357*side
    oval(leather,[east,0.409,0.433],[0.269,0.081,0.33])
    oval(padding,[east,0.476,0.415],[0.183,0.037,0.278])
    const seat=(around,along)=>{
      const width=0.229-0.097*ease((along-0.501)/0.318)-0.053*ease((along-0.931)/0.069)
      const curve=value=>Math.sign(value)*Math.abs(value)**0.612
      return [east+width*curve(Math.sin(around*2*Math.PI)),0.398+0.656*along,0.579+0.16*along+0.076*curve(Math.cos(around*2*Math.PI))]
    }
    grid(leather,42,33,seat);oval(leather,[east,1.048,0.738],[0.088,0.029,0.079])
    for(const edge of [-1,1]){
      oval(leather,[east+edge*0.188,0.639,0.546],[0.061,0.205,0.1]).rotation.x=0.213
      trim(seam,0.0025,along=>seat(0.5+edge*0.122,along),25)
    }
    if(!low){
      const insert=(along,ratio)=>{
        const point=seat(0.398+0.204*along,0.106+0.449*ratio)
        point[2]-=0.014+0.023*wave(along)*wave(ratio)+0.004*wave(6*ratio)**2;return point
      }
      grid(padding,19,31,insert);border(leather,0.008,insert,16,22)
      for(let row=1;row<6;row++)trim(leather,0.0027,along=>insert(along,row/6),16)
      for(const edge of [0,1])trim(seam,0.002,ratio=>insert(0.037+edge*0.926,ratio),22)
      const belt=(along,ratio)=>[side*(0.551+0.048*along-0.428*ratio),0.894-0.393*ratio,0.792-0.351*ratio-(side<0?0.333:0.102)*wave(ratio)]
      grid(inlet,4,22,belt);trim(grate,0.0017,ratio=>belt(0.171,ratio),19)
      block(silver,belt(0.5,1),[0.04,0.033,0.023])
      block(black,[side*0.153,0.494,0.437],[0.039,0.064,0.046])
      block(seam,[side*0.153,0.527,0.437],[0.028,0.006,0.034])
      trim(seam,0.0022,along=>inner(mix(0.214,0.796,along),0.19),27)
      const speaker=(around,ratio,lift=0)=>{
        const angle=2*Math.PI*around,point=inner(0.342+0.057*ratio*Math.cos(angle),0.636+0.155*ratio*Math.sin(angle))
        point[0]-=side*(0.004+lift);return point
      }
      grid(inlet,28,5,speaker);trim(grate,0.005,around=>speaker(around,1),27)
      for(let slot=-4;slot<=4;slot++){
        const offset=Math.asin(0.19*slot)/(2*Math.PI)
        line(grate,0.0018,speaker(offset,0.946,0.004),speaker(0.5-offset,0.946,0.004))
      }
    }
    const hoop=along=>[east+0.194*Math.cos(Math.PI*along),0.782+0.279*wave(along)**0.687,0.902+0.057*wave(along)]
    trim(black,0.043,hoop,46)
    trim(grate,0.021,along=>{const point=hoop(along);point[2]+=0.027;return point},41)
    oval(black,[east,0.793,0.913],[0.324,0.041,0.135])
    mirror(side,wall(side,-0.204,0.706),[0.903*side,0.856,-0.219],0.904,black)
    const front=-0.579,rear=0.665,hinge=-0.439
    for(const edge of [front,rear]){
      const door=along=>{
        const depth=edge+0.051*wave(along)
        return wall(side,depth,mix(0.234,kit.deck(depth,1),along),0.002)
      }
      trim(black,0.00245,door,32).name='door-edge'
      const anchor=edge===front?hinge:edge
      const shoulder=along=>{
        const point=cap(side,mix(edge,anchor,ease(along)),mix(1,0.878,along**1.72),0.002*along)
        point[0]+=side*0.002*(1-along)
        return point
      }
      trim(black,0.00245,shoulder,21).name='door-shoulder'
    }
    const belt=along=>cap(side,mix(hinge,rear,along),0.878,0.002)
    trim(black,0.007,belt,43).name='door-belt'
    trim(black,0.00245,along=>wall(side,mix(front,rear,along),0.234,0.002),32).name='door-sill'
    roadHandle(config,kit,wall,side,0.418,0.658,0.161,paint)
    if(!low){
      const lining=(along,ratio)=>{
        const station=mix(hinge,rear,along)
        const point=cap(side,station,mix(0.878,0.851,ratio),0.003+0.004*wave(ratio))
        if(station< -0.319)point[1]-=0.005*ease((-0.319-station)/0.12)*ratio
        return point
      }
      grid(carbon,48,5,lining);trim(grate,0.002,along=>lining(along,0.628),42)
      const armrest=(along,ratio)=>{
        const point=inner(0.282+0.405*along,0.327+0.063*ratio)
        point[0]-=side*(0.024+0.051*wave(along)*wave(ratio))
        return point
      }
      grid(leather,27,12,armrest);border(padding,0.005,armrest,24,9)
      trim(seam,0.0016,along=>armrest(along,0.761),25)
      for(const switchAt of [0.179,0.268]){
        const point=armrest(switchAt,0.51)
        point[1]+=0.009
        block(grate,point,[0.024,0.013,0.041]).rotation.x=0.14
        point[1]+=0.008
        block(silver,point,[0.016,0.002,0.005])
      }
    }
    trim(black,0.0028,along=>cap(side,mix(nose,-0.522,along),0.49+0.29*along,0.003),46)
    trim(black,0.0024,along=>face(-1,side*0.49*along,0.536+0.058*along**4,0.004),29)
    const head=(along,ratio,lift=0)=>{
      const across=0.491+0.422*along+0.071*ratio*along**4
      const bottom=0.508+0.039*along**6-0.02*wave(along)
      return face(-1,side*across,bottom+ratio*(0.012+0.094*ease(along*1.314)-0.048*along**7),0.009+lift)
    }
    grid(lens,43,18,head);border(black,0.005,head,42,16)
    const jewel=(around,ratio,push=0)=>head(0.621+Math.cos(2*Math.PI*around)*ratio*0.131,0.507+Math.sin(2*Math.PI*around)*ratio*0.392,0.006+push)
    kit.headlamp(jewel,white)
    trim(white,0.006,along=>head(0.032+along*0.406,0.335+0.214*along-0.29*along**8,0.009),24)
    grid(white,9,12,(along,ratio)=>head(0.796+0.123*along+0.024*ratio,0.173+0.561*ratio,0.006))
    const fog=(along,ratio,push=0)=>face(-1,side*(0.667+0.256*along+0.092*ratio),0.321-0.159*along**1.6+ratio*(0.019+0.034*wave(along)),0.008+push)
    grid(inlet,25,9,fog);trim(grate,0.004,along=>fog(along,0.81,0.003),18)
    grid(paint,41,7,(along,ratio)=>{
      const point=face(-1,side*along,0.129+0.026*ratio,0.038-0.039*ratio)
      point[0]+=side*0.051*along*(1-ratio)
      return point
    })
    const tail=(along,ratio,push=0)=>face(1,side*(0.53+0.431*along),0.592+0.014*along+ratio*(0.093-0.074*along**2),0.013+push)
    grid(ruby,27,9,tail);border(black,0.004,tail,21,8)
    grid(lens,25,7,(along,ratio)=>tail(0.124+0.716*along,0.369+0.217*ratio,0.006))
    for(const level of [0.16,0.772])trim(red,0.005,along=>tail(0.116+0.808*along,level,0.009),26)
    trim(red,0.005,ratio=>tail(0.924,0.16+0.612*ratio,0.009),7)
    const ring=(around,ratio,push=0)=>face(1,side*(0.527+Math.cos(2*Math.PI*around)*ratio*0.125),0.638+Math.sin(2*Math.PI*around)*ratio*0.088,0.029+push)
    grid(ruby,52,6,ring);trim(black,0.006,around=>ring(around,1),52);trim(red,0.007,around=>ring(around,0.802,0.011),52)
    for(let sector=0;sector<8;sector++)grid(red,9,4,(along,ratio)=>ring((sector+0.096+0.808*along)/8,0.416+0.254*ratio,0.009))
    trim(grate,0.004,around=>ring(around,0.342,0.009),37);grid(lens,38,4,(around,ratio)=>ring(around,0.314*ratio,0.007+0.008*(1-ratio**2)))
    trim(black,0.0025,along=>face(1,side*0.406*along,0.679,0.005),23)
    const cut=(along,ratio)=>face(1,side*(0.713+0.191*along+0.034*ratio),0.286-0.085*along+ratio*0.061*wave(along),0.009)
    grid(carbon,23,7,cut);trim(ruby,0.009,along=>cut(0.147+0.626*along,0.513),18)
    grid(carbon,37,8,(along,ratio)=>face(1,side*along,0.126+ratio*(0.09-0.058*ease((along-0.44)*2)),0.009))
    trim(black,0.0032,along=>cap(side,1.272+0.452*along,0.684-0.058*along,0.003),23)
    trim(black,0.0032,along=>cap(side,1.271,0.684*along,0.003),24)
  }
  for(const across of [0.397,0.535])outlet(face(1,across,0.157,0.069),0.042,0.042)
  trim(red,0.009,along=>cap(1,1.195,0.236*(2*along-1),0.01),27)
  const plate=(along,ratio)=>face(1,(along-0.5)*0.666,0.253+ratio*0.125,0.015)
  grid(black,22,8,plate);border(carbon,0.008,plate)
  kit.showPlate(plate)
}

export function shoulderHarness(slot,center,edge,shoulder,depth,buckle){
  return (along,ratio)=>{
    const chest=[center+edge*(0.086+0.051*along),shoulder+0.049,depth-0.019]
    if(ratio<0.21)return blend(slot(along,0.5),chest,ratio/0.21)
    const descent=(ratio-0.21)/0.79
    const point=blend(chest,[center+edge*(0.009+0.053*along),buckle[1],buckle[2]],descent)
    point[2]-=0.052*wave(Math.sqrt(descent))
    return point
  }
}

const driverPosture={
  12:[-0.151,0.705,0.313,0.146],13:[0.047,0.796,0.319,0.146],14:[0.012,0.752,0.316,0.146],
  23:[0.087,0.793,0.397,0.133],25:[0.081,0.921,0.371,0.161],26:[0.058,0.921,0.362,0.163],
  27:[0.072,0.958,0.372,0.169],28:[0.069,0.873,0.351,0.164],29:[0.062,0.926,0.351,0.164],
  30:[0.064,0.907,0.352,0.161],31:[-0.014,0.894,0.344,0.161],32:[0.091,0.958,0.372,0.162],
  33:[0.134,1.007,0.432,0.173],34:[0.061,0.953,0.357,0.165],35:[0.083,0.912,0.357,0.167]
}

export function streetDriver(config){
  const {parent,car}=config
  const wheel=parent.userData.steeringWheel
  const {id}=car,{x:driver,y:hub,z:wheelDepth}=wheel.position
  const row=driverPosture[id===60||id===61?33:id]
  const seatTravel={0:0.305,36:0.341,37:0.274,38:0.388,51:0.313,52:0.311,58:0.344}
  const posture=[wheelDepth+(seatTravel[id]??0.317),Math.min(hub+0.341,car.height-0.25),hub-0.235,0.17]
  const [depth,level,lap,reach]=row??posture
  const seam=steel([0xd1432e,0x317cda,0xe8ac2d,0x269d94][id%4],0.267,0.231)
  touringDriver(coachTools(config),config,driver,seam,{depth,level,reach,lap,tilt:wheel.userData.tilt})
}

export function touringDriver(kit,{parent,low,silver,black},driver,seam,{depth=0.467,level=1.039,reach=0.167,tilt=0.349,fabric=0x272f3b,lap}={}){
  const shell=steel(0xf6f3e9,0.16,0.213)
  drivingSuit(parent,{road:true,shoulder:[level-0.188,depth+0.024,driver],reach,tilt,fabric,stitch:shell,low,lap})
  const helmet=touringHelmet(kit,{parent,low,silver,black},driver,seam,depth,level,shell)
  if(!low)parent.userData.driver.add(helmet)
}

export function touringHelmet(kit,{parent,low,silver,black},driver,seam,depth,level,shell,key){
  const {grid,oval,trim,lens,border,inlet}=kit
  const finish=driverHead(parent,[driver,level,depth],low,key)
  const sections=[
    [0,0.092,0.124,0.083],[0.083,0.107,0.182,0.104],[0.197,0.118,0.187,0.125],
    [0.376,0.132,0.163,0.139],[0.521,0.136,0.156,0.149],[0.667,0.127,0.143,0.143],
    [0.817,0.101,0.108,0.114],[0.916,0.074,0.082,0.082],[0.976,0.04,0.043,0.043],[1,0,0,0]
  ]
  const surface=(angle,ratio,rise=0)=>{
    if(angle===2*Math.PI)angle=0
    const cosine=Math.cos(angle)
    const length=at(sections,ratio,cosine>0?2:3)+rise
    const width=at(sections,ratio,1)+rise
    return [driver+Math.sin(angle)*width,level-0.151+ratio*0.297+rise*ratio**3,depth-cosine*length]
  }
  const visor=(along,ratio,rise=0)=>{
    const span=2*along-1
    return surface(1.396*span,0.343+0.261*ratio+0.044*span**4*(1-1.81*ratio)+0.023*(1-ratio)*hump(6*span),0.004+rise)
  }
  grid(shell,68,44,(along,ratio)=>surface(2*Math.PI*along,ratio))
  grid(lens,48,15,visor)
  border(inlet,0.004,visor,39,9)
  for(const [start,height,material] of [[0.633,0.062,seam],[0.708,0.017,inlet]])grid(material,74,6,(along,ratio)=>{
    const angle=2*Math.PI*along
    return surface(angle,start+ratio*height+0.052*Math.cos(angle*2),0.002)
  })
  if(!low){
    trim(black,0.006,along=>surface(2*Math.PI*along,0.017,0.003),54)
    for(const side of [-1,1]){
      const pin=surface(side*1.387,0.481,0.007)
      oval(inlet,pin,[0.009,0.016,0.016])
      oval(silver,[pin[0]+side*0.008,pin[1],pin[2]],[0.004,0.009,0.009])
      oval(black,[pin[0]+side*0.011,pin[1],pin[2]],[0.002,0.004,0.004])
      for(let index=0;index<4;index++)grid(inlet,4,8,(along,ratio)=>surface(side*(0.063+0.079*index+0.039*along+0.043*ratio),0.169+0.094*ratio,0.003))
      grid(seam,33,5,(along,ratio)=>surface(side*(0.444+2.698*along),0.138+0.059*ratio+0.279*along**2,0.002))
      grid(black,12,9,(along,ratio)=>surface(side*(0.334+0.298*along),0.715+0.112*ratio,0.003+0.008*wave(along)*(1-ratio)))
    }
  }
  return finish()
}

function roadsterControls(kit,{black,silver,white,leather,seam,wheel,glass}){
  const {line,path,trim,grid,border,oval,block,inlet,grate,carbon,lens}=kit
  const driver=wheel(0,0)[0]
  line(black,0.038,wheel(0,0),[driver,0.652,-0.121])
  const finishWheel=kit.steering(wheel(0,0),0.349)
  for(const side of [-1,1]){
    trim(leather,0.019,ratio=>wheel((side<0?0.5:0)+0.183*ratio-0.091,1),14)
    block(carbon,[driver+side*0.096,0.729,0.112],[0.053,0.032,0.012])
    for(let key=-1;key<=1;key++)block(grate,[driver+side*0.096+key*0.014,0.729,0.121],[0.009,0.012,0.006])
  }
  finishWheel()
  for(const side of [-1,1]){
    line(black,0.008,[driver,0.683,-0.011],[driver+side*0.156,0.702,0.01])
    block(grate,[driver+side*0.152,0.702,0.01],[0.036,0.025,0.023])
  }
  for(const offset of [-1,0,1]){
    const radius=offset?0.047:0.064
    const dial=(around,scale,push=0)=>[driver+0.112*offset+radius*scale*Math.sin(2*Math.PI*around),0.763+radius*scale*Math.cos(2*Math.PI*around),-0.046+push]
    oval(grate,dial(0,0,-0.035),[radius+0.006,radius+0.006,0.052])
    oval(inlet,dial(0,0,0.012),[radius,radius,0.011]);trim(silver,0.004,around=>dial(around,1,0.015),33)
    for(let mark=-11;mark<=11;mark++)line(white,0.00092,dial(mark/29,0.897,0.024),dial(mark/29,mark%3?0.813:0.719,0.024))
    if(offset<0)line(seam,0.0019,dial(0,0,0.026),dial(-0.422,0.754,0.026))
    else kit.pointer(seam,dial(0,0,0.026),0.754*radius,22/29,offset?240:0)
  }
  for(const center of [-0.611,-0.138,0.613]){
    const depth=-0.081+0.038*(center/0.613)**2
    const port=(around,radius)=>[center+radius*Math.cos(2*Math.PI*around),0.701+radius*Math.sin(2*Math.PI*around),depth]
    oval(inlet,port(0,0),[0.057,0.057,0.019]);trim(silver,0.004,around=>port(around,0.056),31)
    for(let slat=-2;slat<=2;slat++)block(grate,[center,0.701+0.016*slat,depth+0.02],[0.101-0.005*slat**2,0.005,0.007])
  }
  block(grate,[0.118,0.697,-0.081],[0.191,0.073,0.032])
  for(let slat=-2;slat<=2;slat++)block(inlet,[0.118,0.697+0.012*slat,-0.062],[0.173,0.006,0.005])
  for(let knob=-1;knob<=1;knob++){
    oval(silver,[knob*0.074,0.601,-0.063],[0.031,0.031,0.019]);oval(black,[knob*0.074,0.601,-0.052],[0.026,0.026,0.014])
    block(white,[knob*0.074,0.62,-0.04],[0.003,0.009,0.004])
  }
  const boot=(around,ratio)=>{
    const angle=around*2*Math.PI,radius=0.017+0.065*ratio+0.005*Math.cos(6*angle)*wave(ratio)
    return [radius*Math.cos(angle),0.654-0.069*ratio,0.24+1.12*radius*Math.sin(angle)]
  }
  grid(leather,38,11,boot);trim(silver,0.004,around=>boot(around,1),34)
  for(let seamIndex=0;seamIndex<3;seamIndex++)trim(seam,0.0016,ratio=>boot(seamIndex/3,ratio),11)
  oval(silver,[0,0.71,0.246],[0.023,0.009,0.024])
  for(let slot=-1;slot<=1;slot++)line(inlet,0.001,[slot*0.011,0.719,0.236],[slot*0.011,0.719,0.256])
  line(inlet,0.001,[-0.011,0.719,0.246],[0.011,0.719,0.246])
  path(black,0.015,[[-0.096,0.57,0.498],[-0.093,0.604,0.415],[-0.082,0.634,0.276]],14)
  line(leather,0.019,[-0.093,0.606,0.399],[-0.082,0.634,0.276])
  oval(silver,[-0.081,0.636,0.27],[0.009,0.009,0.014])
  const screen=(along,ratio)=>[(2*along-1)*(0.133-0.017*ratio),0.808+0.164*ratio,0.92+0.023*ratio]
  grid(lens,21,11,screen);border(carbon,0.007,screen,17,11)
  for(let rib=1;rib<14;rib++)trim(grate,0.002,ratio=>screen(rib/14,ratio),6)
}
