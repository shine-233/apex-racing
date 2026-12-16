import {coachkit,steel,mix,hump,wave,ease,blend,at,marking,liftingWing,honeycomb,roadHandle,roadWindow,lampGlass,lampHousing,tailVane,flankDuct,smokedPane,lightPipe,panelOutlets} from './coachkit.js'

const body=[
  [-2.47,0.812,0.447,0.517,0.061],[-2.35,0.878,0.518,0.592,0.069],[-2.074,0.947,0.579,0.718,0.068],
  [-1.754,0.998,0.623,0.819,0.073],[-1.365,1.006,0.699,0.858,0.078],[-1.066,0.989,0.724,0.816,0.08],
  [-0.725,0.948,0.736,0.786,0.086],[-0.201,0.936,0.752,0.789,0.074],[0.287,0.951,0.779,0.816,0.077],
  [0.692,0.991,0.81,0.899,0.096],[1.001,1.01,0.837,0.94,0.091],[1.396,1.016,0.854,0.962,0.091],
  [1.841,1.001,0.839,0.927,0.082],[2.185,0.963,0.829,0.891,0.071],[2.435,0.899,0.827,0.851,0.069]
]
const canopy=[
  [-1.445,0.675,0.704],[-1.181,0.803,0.679],[-0.719,1.009,0.612],[-0.41,1.119,0.566],[-0.188,1.153,0.551],
  [0.081,1.159,0.548],[0.345,1.138,0.562],[0.632,1.081,0.548],[1.056,0.997,0.534],[1.487,0.912,0.554],[1.856,0.819,0.595]
]
const cowl=-0.965,divider=0.542
const reach=depth=>0.888-0.135*ease((depth-0.363)/0.863)
const windowUV=(along,ratio)=>[mix(-0.266-0.968*ratio+0.063*ratio**11,0.398+0.48*ratio-0.112*ratio**7,along),mix(0.07,0.963-0.228*along**4,ratio)]
export function revuelto(config){
  const {paint,black,glass,silver,red,white,low}=config
  const kit=coachkit(config,{body,floor:0.107,front:0.334,back:0.186,tailRoll:.014,
    rearOutlets(panel,profile,tools){
      const screen=low?tools.inlet:honeycomb(106)
      screen.userData.panelFollower=true
      const holes=[-1,1].map(side=>{
        const shape=(along,up)=>{
          const span=side<0?1-along:along
          const across=mix(.391+.104*up,.913-.094*up,span)
          return tools.face(1,side*across,.493+.016*span+(.051-.017*span)*up,.008)
        }
        return {axis:2,depth:.051,shape,bounds:side<0?[.034,.32,.494,.602]:[.68,.966,.494,.602]}
      })
      panelOutlets(tools,panel,profile,holes,paint,screen,low)
    },
    opening:depth=>low?0:reach(depth)*ease((depth-cowl+0.076)/0.076)*ease((divider-depth+0.102)/0.102),
    glazing:{windowUV,columns:61,rows:23,road:true,tinted:true,color:0x1b3044,opacity:0.387,metalness:0.354,roughness:0.089},
    crease:(depth,ratio)=>0.031*hump((ratio-0.413-0.22*(depth+2.47))*42)*hump((depth+1.889)*1.74)-0.023*hump((ratio-0.661)*12)*hump((depth-0.899)*1.59),
    scallop:(depth,level)=>hump(depth*1.064)*(0.027*hump((level-0.316-depth*0.241)*20)-0.051*hump((level-0.412-depth*0.222)*9)),
    fascia:(end,level,ratio)=>end<0?0.056*hump(ratio*2.338)-0.053*hump((level-0.256)*8.143):-0.071*hump((level-0.455)*4.84)
  })
  const {carbon,inlet,lens,grate,grid,trim,line,oval,border,cap,wall,face,mirror,cabin,nose,tail}=kit
  const pane=low?null:lampGlass(0xdeeafb,.13),garnet=low?null:lampGlass(0xb51426,.149)
  const alloy=steel(0x8f7763,0.72,0.239),bronze=steel(0x9e541c,0.581,0.221),ruby=steel(0xa71821,0.38,0.233)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.445,-1.347,black],[-1.347,-0.327,glass],[-0.327,-0.268,carbon],[-0.268,0.542,paint],[0.542,1.856,inlet]],depth=>0.246*hump((depth+1.328)*1.73)-0.039*hump((depth-1.068)*2.43),reach,0.059)
  const frames=roadWindow(config,windowUV,61,23)
  frames.frame(kit,pillar)
  const wire=low?inlet:honeycomb(66)
  const tailpanel=(along,ratio,push=0)=>face(1,(along*2-1)*(0.274+0.144*ratio),0.567+ratio*0.247,0.013+push)
  grid(carbon,47,14,tailpanel);border(grate,0.005,tailpanel,38,14)
  const diffuser=(along,ratio,push=0)=>{
    const across=along*2-1,edge=Math.abs(across)
    return face(1,across*(0.801+0.181*ratio),0.108+ratio*(0.251+0.087*edge)+0.009*edge,0.013+0.036*ratio+push)
  }
  grid(inlet,72,19,diffuser).name='tail-vane-bed'
  grid(carbon,72,11,(along,ratio)=>diffuser(along,0.092*ratio,0.092*(1-ratio)))
  trim(grate,0.006,along=>diffuser(along,0,0.094),67)
  const platform=(along,ratio)=>diffuser(along,0.923+0.077*ratio,0.104*wave(ratio))
  grid(carbon,71,17,platform);trim(grate,0.005,along=>platform(along,0.538),64)
  const plate=(along,ratio)=>face(1,(along-0.5)*0.449,0.201+0.109*ratio,0.14)
  kit.showPlate(plate,grate,0.006)
  if(!low)marking(grid,silver,'LAMBORGHINI',(along,ratio)=>face(1,0.179*(along-0.5)-0.009*ratio,0.473-0.021*ratio,0.006))
  const lip=(along,ratio)=>{
    const across=along*2-1,edge=Math.abs(across)
    return cap(across<0?-1:1,mix(2.102+0.082*edge,tail-0.071*edge,ratio),edge*(0.807+0.173*ratio),0.007+ratio*0.023)
  }
  liftingWing(config,kit,lip,{rise:0.095,angle:0.269,start:95,spacing:0.243,edge:paint})
  const center=(along,ratio)=>face(-1,(2*along-1)*(0.392-0.212*ratio),0.112+0.298*ratio,0.022)
  grid(inlet,44,19,center);border(carbon,0.007,center,38,16)
  const emblem=(along,ratio)=>cap(along<0.5?1:-1,nose+0.087+ratio*0.055,Math.abs(2*along-1)*0.033*ratio**0.325,0.006)
  grid(black,15,13,emblem);border(bronze,0.0017,emblem,15,13)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.01:0)
    smokedPane(grid(glass,61,23,window),low,true);border(black,0.009,window,54,23)
    frames.post(kit,pillar,side,0.3565,0.4795,0.057,carbon)
    trim(paint,0.017,along=>roof(side,mix(-1.343,0.54,along),0.999,0.003),57)
    trim(black,0.005,along=>roof(side,mix(-1.347,-0.323,along),0.957,0.004),37)
    trim(black,0.0029,along=>roof(side,mix(-0.238,0.525,along),0.79,0.004),28)
    mirror(side,pillar(side,-0.754,0.928),[side*1.036,0.905,-0.633],0.966,carbon)
    doorJoints(side,depth=>0.244+0.063*(depth+0.814),[[-0.814,-0.673,-1.171,0.002],[0.174,0.231,0.4795,-0.083]])
    roadHandle(config,kit,wall,side,-0.049,0.667,0.163,carbon,'flush')
    const sidevent=(along,ratio,push=0)=>{
      const depth=mix(0.192+ratio*0.074-0.082*wave(ratio),0.577+0.127*ratio-0.259*wave(ratio),along)
      const upper=kit.deck(depth,1)-.027
      return wall(side,depth,mix(.302+.086*along,upper,ratio),.009+push)
    }
    const inletMouth=flankDuct(kit,sidevent,46,26,.032,paint,low)
    if(!low)for(let fin=1;fin<11;fin++)trim(grate,.0026,ratio=>inletMouth(fin/11,ratio*.612,.135),16)
    const spear=(along,ratio)=>blend(sidevent(1,ratio,0.052*wave(ratio)),wall(side,0.941,0.207+0.619*ratio,0.003),along)
    grid(paint,36,24,spear);trim(paint,0.007,ratio=>spear(0,ratio),27)
    grid(carbon,18,11,(along,ratio)=>blend(sidevent(1,along),spear(0,along),ratio))
    const sill=(along,ratio)=>wall(side,mix(-0.839,0.944,along),0.108+0.119*ratio+0.094*along**3,0.024+0.051*wave(ratio))
    grid(carbon,46,11,sill);trim(grate,0.006,along=>sill(along,0.561),42)
    const haunch=(along,ratio)=>cap(side,0.267+along*0.836,0.689+0.103*along+(0.252-0.213*along)*ratio,0.01)
    grid(inlet,34,16,haunch);border(carbon,0.008,haunch,33,14)
    trim(paint,0.009,along=>haunch(along,0.972),35)
    grid(carbon,29,13,(along,ratio)=>blend(sidevent(along,1),haunch(along*0.526,1),ratio))
    trim(black,0.003,along=>cap(side,mix(nose,-1.299,along),0.147+0.514*along,0.004),45)
    const lamps=(along,ratio,raise=0)=>cap(side,nose+0.016+0.287*along+ratio*(0.016+0.129*along),0.366+0.561*along+ratio*0.024,0.007+raise)
    grid(lens,46,12,lamps);border(black,0.007,lamps,38,11)
    if(!low){
      const cover=(along,ratio)=>lamps(along,ratio,.003+.024*ease(ratio/.279)+.006*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-head',64,24,pane,cover,(along,ratio)=>lamps(along,ratio,-.022),{frame:grate,bead:.002})
    }
    for(let unit=0;unit<3;unit++)kit.headlamp((around,extent,depth=0)=>lamps(0.529+unit*0.151+0.047*extent*Math.cos(2*Math.PI*around),0.52+0.226*extent*Math.sin(2*Math.PI*around),0.007+depth),white,false,low?0:.011)
    const front=(along,ratio,push=0)=>face(-1,side*mix(0.396-0.212*ratio,0.919-0.178*ratio,along),0.123+0.044*along+ratio*(0.286+0.024*along),0.016+push)
    grid(wire,42,16,front);border(carbon,0.009,front,39,14)
    const facet=(along,ratio)=>blend(front(along,0.852,0.034),cap(side,nose,0.367+0.423*along,0.012),ratio)
    grid(carbon,41,14,facet)
    const hood=(along,ratio,push=0)=>cap(side,nose+(0.016+0.287*along)*ratio,mix(0.367+0.423*along,0.366+0.561*along,ratio),0.008+push)
    grid(lens,37,26,hood)
    const lower=along=>front(1,0.852-0.746*along,0.034)
    const upper=along=>along<0.334?facet(1,along/0.334):hood(1,(along-0.334)/0.666,0.006)
    const across=along=>front(1-0.723*along,0.852,0.034)
    for(const bar of [lower,upper,across]){
      trim(black,0.017,bar,29)
      trim(white,0.008,along=>{const point=bar(along);point[2]-=0.024;point[1]+=0.011;return point},29)
    }
    trim(paint,0.019,along=>front(0.013,along,0.025),17)
    trim(paint,0.014,along=>front(along,0.019,0.022),37)
    const bay=(along,ratio,lift=0)=>roof(side,0.627+along*1.108,0.131+ratio*0.613,0.013+lift)
    grid(black,43,17,bay);border(carbon,0.019,bay,38,14)
    for(let pipe=0;pipe<6;pipe++){
      const along=0.181+pipe*0.116
      const runner=(ratio,angle,offset=0)=>{
        const radius=0.037+offset+0.007*ease((ratio-0.573)/0.161)
        return bay(along+radius*Math.cos(2*Math.PI*angle)/1.108+0.019*wave(ratio),ratio,0.057*wave(ratio)+radius*Math.sin(2*Math.PI*angle))
      }
      grid(alloy,21,17,(ratio,angle)=>runner(ratio,angle))
      oval(grate,bay(along,0.939),[0.052,0.055,0.056])
      if(!low){
        for(const station of [0.341,0.822])trim(silver,0.0035,angle=>runner(station,angle,0.001),23)
        trim(carbon,0.006,angle=>runner(0.786,angle,0.002),22)
        trim(grate,0.002,ratio=>runner(ratio,0.25,0.001),14)
        oval(silver,bay(along,0.939,0.054),[0.008,0.004,0.008])
        kit.path(black,0.005,[bay(along,1,0.044),bay(along+0.016,1.083,0.039),bay(along+0.022,1.121,0.012)],12)
      }
    }
    trim(bronze,0.024,along=>bay(along,0.239,0.045),32)
    trim(carbon,0.021,along=>bay(along,0.819,0.019),32)
    if(!low){
      const spine=(along,ratio,lift=0)=>bay(0.084+0.833*along,0.039+0.228*ratio,0.079+0.004*wave(ratio)+lift)
      grid(carbon,38,6,spine);border(bronze,0.0032,spine,36,5)
      for(const edge of [0,1]){
        grid(grate,37,4,(along,ratio)=>spine(along,edge,-0.081*ratio))
        grid(grate,4,6,(along,ratio)=>spine(edge,ratio,-0.081*along))
        for(const station of [0.062,0.938])oval(silver,spine(station,0.154+0.692*edge),[0.006,0.005,0.006])
      }
      marking(grid,silver,'LAMBORGHINI',(along,ratio)=>spine(0.5+side*(along-0.5)*0.624,0.791-0.582*ratio,0.002),0.939)
      trim(black,0.009,along=>bay(0.113+0.788*along,1.121,0.012),31)
      for(const along of [0.091,0.902]){
        const frame=(ratio,reach)=>bay(along+(along<0.5?-1:1)*0.053*ratio+0.012*reach,0.774*ratio+0.283,0.021+0.034*wave(ratio))
        grid(grate,16,4,frame);border(carbon,0.004,frame,14,4)
        for(const station of [0.025,0.958])oval(silver,frame(station,0.5),[0.005,0.004,0.005])
      }
    }
    const buttress=(along,ratio)=>roof(side,mix(0.564,1.814,along),0.798+ratio*0.198,0.012+0.056*wave(ratio)*wave(along))
    grid(paint,42,11,buttress);trim(paint,0.01,along=>buttress(along,0),37)
    const rear=(along,ratio,push=0)=>face(1,side*(0.323+along*0.668),0.603-0.023*along+ratio*(0.109+0.074*along),0.039+push)
    grid(lens,39,14,rear);border(carbon,0.008,rear,37,14)
    if(!low){
      const cover=(along,ratio)=>rear(along,ratio,.051+.007*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-tail',64,24,garnet,cover,(along,ratio)=>rear(along,ratio,-.055),{frame:grate,bead:.0023})
    }
    for(const [finish,level] of [[0.031,0.626],[0.919,0.149],[0.963,0.869]]){
      const branch=(along,push)=>rear(mix(0.633,finish,along),mix(0.541,level,along),push)
      trim(inlet,0.018,along=>branch(along,0.018),21)
      if(low)trim(red,.009,along=>branch(along,.036),21)
      else{
        const normal=level<.5?1:finish<.5?0:-1
        lightPipe(grid,red,32,(along,up,reach)=>{
          const width=1-.26*along**3
          const across=mix(.633,finish,along)+normal*.006*up*width
          const rise=mix(.541,level,along)+.009*up*width/(.109+.074*across)
          return rear(across,rise,.036+.006*reach)
        })
        for(let step=0;step<14;step++){
          const flute=(along,ratio)=>{
            const point=branch((step+.146+.725*along)/14,.042+.004*wave(ratio))
            point[1]+=.009*(ratio-.5)
            return point
          }
          grid(red,4,6,flute).name='revuelto-prism'
        }
      }
    }
    const exhaust=(index,ratio,offset=0)=>{
      const angle=index*Math.PI/3
      return face(1,side*(0.157+0.151*ratio*Math.cos(angle)),0.686+0.094*ratio*Math.sin(angle),0.097+offset)
    }
    for(let index=0;index<6;index++){
      grid(carbon,4,3,(along,ratio)=>blend(exhaust(index,1,-0.116*ratio),exhaust(index+1,1,-0.116*ratio),along))
      grid(inlet,5,4,(along,ratio)=>blend(exhaust(index,ratio,-0.027),exhaust(index+1,ratio,-0.027),along))
      line(grate,0.009,exhaust(index,1),exhaust(index+1,1))
      line(grate,0.008,exhaust(index,0.76,-0.011),exhaust(index+1,0.76,-0.011))
      if(!low){
        const wall=(along,ratio,offset=0)=>{
          const span=mix(0.984,0.762,ratio),depth=-0.011*ratio+offset
          return blend(exhaust(index,span,depth),exhaust(index+1,span,depth),along)
        }
        grid(alloy,14,5,wall)
        grid(grate,9,3,(along,ratio)=>wall(along,1,-0.016*ratio))
        for(let slot=0;slot<5;slot++)trim(carbon,0.003,ratio=>wall(0.113+slot*0.194,0.191+0.566*ratio,0.001),4)
      }
    }
    for(const station of [0.163,0.356,0.462]){
      const blade=(along,ratio)=>diffuser(.5+side*(station+.019*ratio),.021+ratio*(.961-.032*along),-.012+.148*along+.016*wave(ratio)*along)
      tailVane(kit,blade,.011)
    }
    const reflector=(along,ratio)=>diffuser(0.5+side*(0.212+0.118*along),0.611+0.092*ratio,0.046)
    grid(ruby,21,7,reflector);border(grate,0.004,reflector,19,6)
    if(!low)for(let rib=1;rib<17;rib++)trim(ruby,0.0017,ratio=>reflector(rib/17,ratio),4)
    const corner=(along,ratio)=>face(1,side*mix(0.785,0.992,along),0.112+0.347*ratio,0.017)
    grid(carbon,12,24,corner)
    grid(carbon,22,11,(along,ratio)=>wall(side,1.856+0.579*along,0.108+ratio*(0.158+0.187*along),0.007))
  }
  trim(carbon,0.035,along=>roof(1,mix(0.645,1.788,along),0,0.006),42)
  if(!low)marking(grid,bronze,'V12',(along,ratio)=>roof(1,1.429+0.169*along,0.053-0.106*ratio,0.041),1.042)
  if(!low)revueltoCabin(kit,{black,white,silver,roof,pillar})
}

function revueltoCabin(kit,{black,white,silver,roof,pillar}){
  const {carbon,inlet,lens,grate,grid,trim,border,line,path,oval,block}=kit
  const orange=steel(0xe26617,0.063,0.59),leather=steel(0x424448,0.084,0.624),suede=steel(0x24242a,0.034,0.842)
  const seatProfile=[
    [0.247,0.233,0.132,0.144],[0.391,0.232,0.145,0.148],[0.556,0.222,0.182,0.13],
    [0.708,0.245,0.231,0.104],[0.765,0.229,0.245,0.078],[0.828,0.143,0.281,0.056],
    [0.951,0.133,0.318,0.047],[1.012,0.108,0.337,0.023],[1.033,0.066,0.348,0.017]
  ]
  block(inlet,[0,0.171,-0.199],[1.388,0.046,1.534])
  for(const side of [-1,1]){
    const lining=(along,ratio)=>{
      const depth=mix(cowl,divider,along)
      const point=blend([side*0.667,0.191,depth],pillar(side,depth,1,-0.008),ratio)
      point[0]-=side*(0.029*wave(ratio)+0.083*wave(along)*hump((ratio-0.616)*12));return point
    }
    grid(suede,36,23,lining)
    for(const edge of [0,1])grid(inlet,12,7,(along,ratio)=>{
      const point=lining(edge,ratio);point[0]*=along;return point
    })
    grid(carbon,24,12,(along,ratio)=>{
      const point=pillar(side,divider,ratio);point[0]*=along;point[1]+=0.059*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    trim(leather,0.022,along=>lining(along,0.941),33)
    trim(orange,0.003,along=>lining(along,0.873-0.173*wave(along)),29)
    trim(carbon,0.021,along=>lining(0.277+0.551*along,0.619),21)
    trim(silver,0.009,along=>lining(0.291+0.254*along,0.643+0.157*along),14)
    const center=0.353*side
    const seat=(along,ratio,lift=0)=>{
      const span=2*along-1,level=mix(0.247,1.033,ratio)
      return [center+span*at(seatProfile,level,1),level,at(seatProfile,level,2)-span**4*at(seatProfile,level,3)-lift]
    }
    grid(carbon,27,42,seat);border(carbon,0.012,seat,19,34)
    for(const [bottom,top,width] of [[0.062,0.249,0.317],[0.269,0.443,0.291],[0.462,0.617,0.297],[0.789,0.975,0.407]]){
      const pad=(along,ratio)=>seat(0.5+width*(2*along-1),mix(bottom,top,ratio)+0.042*Math.abs(along*2-1)*(top>0.78?0:1),0.017+0.041*wave(along)*wave(ratio))
      grid(suede,14,11,pad);border(leather,0.008,pad,12,8)
      if(top<0.76)trim(orange,0.003,along=>pad(along,0.92),14)
    }
    for(const edge of [-1,1]){
      const bolster=(along,ratio)=>seat(0.5+edge*(0.336+0.135*along),0.072+0.588*ratio,0.014+0.038*wave(along)*wave(ratio))
      grid(leather,9,19,bolster);border(leather,0.008,bolster,7,14)
      trim(orange,0.004,ratio=>bolster(0.746,ratio),21)
      const port=(along,ratio)=>seat(0.5+edge*(0.082+0.243*along),0.678+0.063*ratio+0.021*along,0.011)
      grid(inlet,9,5,port);border(grate,0.005,port,9,4)
    }
    const base=(along,ratio)=>[center+(2*along-1)*0.237,0.255+0.073*ratio+0.138*(2*along-1)**4,0.135-0.442*ratio]
    grid(leather,25,14,base);border(carbon,0.013,base,22,12)
    trim(orange,0.003,along=>base(along,0.92),24)
    const belt=(along,ratio)=>[side*(0.626+0.052*along-0.536*ratio),0.89-0.547*ratio,0.317-0.384*ratio-0.115*wave(ratio)]
    grid(inlet,4,24,belt);trim(grate,0.002,ratio=>belt(0.16,ratio),19)
    block(silver,belt(0.5,1),[0.041,0.038,0.024])
    const dash=(along,ratio)=>[side*0.783*along,0.697+0.061*wave(ratio)-0.039*along**4,-0.946+0.513*ratio-0.101*along**4]
    grid(suede,29,17,dash)
    grid(carbon,29,9,(along,ratio)=>{
      const point=dash(along,1);point[1]-=0.157*ratio;point[2]-=0.073*ratio;return point
    })
    trim(grate,0.014,along=>dash(along,1),26)
    trim(orange,0.0026,along=>dash(along,0.934),24)
    const vent=(index,ratio)=>[side*(0.638+0.079*ratio*Math.cos(index*Math.PI/3)),0.652+0.041*ratio*Math.sin(index*Math.PI/3),-0.472]
    for(let index=0;index<6;index++){
      grid(inlet,4,2,(along,ratio)=>blend(vent(index,ratio),vent(index+1,ratio),along))
      line(silver,0.004,vent(index,1),vent(index+1,1))
    }
    for(let slat=-1;slat<=1;slat++)block(grate,[0.638*side,0.652+0.016*slat,-0.467],[0.117,0.006,0.006])
  }
  block(carbon,[0,0.327,-0.031],[0.178,0.262,0.882])
  block(leather,[0,0.453,0.127],[0.154,0.039,0.301])
  block(grate,[0,0.567,-0.353],[0.177,0.268,0.041]).rotation.x=-0.491
  block(lens,[0,0.578,-0.331],[0.158,0.237,0.009]).rotation.x=-0.491
  block(orange,[0,0.466,-0.16],[0.061,0.021,0.083]).rotation.x=-0.351
  for(const [center,width,height] of [[-0.353,0.312,0.112],[0.363,0.289,0.061]]){
    block(grate,[center,0.697,-0.417],[width,height,0.038])
    block(lens,[center,0.697,-0.394],[width-0.012,height-0.012,0.008])
    block(orange,[center,0.697+height*0.247,-0.388],[width*0.807,0.003,0.003])
  }
  const hub=[-0.353,0.622,-0.273]
  const wheel=around=>{
    const angle=2*Math.PI*around,level=Math.max(-0.803,Math.min(0.937,Math.cos(angle)))
    return [hub[0]+0.172*Math.sin(angle),hub[1]+0.167*level,hub[2]-0.043*level]
  }
  line(black,0.041,hub,[-0.353,0.567,-0.498])
  for(const side of [-1,1])path(grate,0.011,[[-0.353+side*0.128,0.543,-0.304],[-0.353+side*0.141,0.626,-0.33],[-0.353+side*0.098,0.748,-0.362]],15)
  const finishWheel=kit.steering(hub,0.043/0.167)
  oval(carbon,hub,[0.069,0.057,0.038])
  trim(carbon,0.017,wheel,56);trim(orange,0.018,along=>wheel(0.021*along-0.01),5)
  for(const side of [-1,1]){
    trim(suede,0.019,ratio=>wheel(side*(0.142+0.183*ratio)),17)
    line(grate,0.019,hub,wheel(side*0.252));line(silver,0.012,hub,wheel(side*0.447))
    for(const level of [0.58,0.647]){
      const offset=-0.353+0.103*side
      oval(silver,[offset,level,-0.251],[0.021,0.022,0.011]);oval(black,[offset,level,-0.242],[0.017,0.017,0.007])
      block(white,[offset,level+0.01,-0.234],[0.002,0.007,0.002])
    }
  }
  finishWheel()
  line(black,0.008,roof(1,-0.306,0,-0.01),[0,1.027,-0.429]);oval(black,[0,1.027,-0.429],[0.12,0.033,0.014]);oval(silver,[0,1.027,-0.42],[0.114,0.026,0.009])
}
