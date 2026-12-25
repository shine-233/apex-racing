import {coachkit,steel,mix,hump,wave,ease,blend,roadHandle,roadInterior,honeycomb,marking,roadDuct,lampHousing,lampGlass,roundGrid,wrappedTail,roofSpoiler,serviceCover} from './coachkit.js'

const miniBody=[
  [-1.929,0.721,0.788,0.807,0.112],[-1.851,0.793,0.843,0.879,0.098],[-1.672,0.839,0.892,0.907,0.077],
  [-1.419,0.869,0.942,0.936,0.087],[-1.226,0.872,0.962,0.96,0.091],[-0.927,0.852,0.994,0.981,0.091],
  [-0.649,0.837,1.012,0.995,0.078],[-0.227,0.835,1.01,0.997,0.078],[0.391,0.839,1.018,1.011,0.084],
  [0.872,0.851,1.033,1.025,0.083],[1.25,0.872,1.042,1.042,0.078],[1.581,0.856,1.039,1.037,0.078],
  [1.809,0.813,1.031,1.024,0.084],[1.932,0.757,1.012,1.006,0.099]
]
const golfBody=[
  [-2.139,0.796,0.767,0.786,0.084],[-2.041,0.844,0.807,0.836,0.075],[-1.823,0.876,0.846,0.882,0.071],
  [-1.564,0.89,0.881,0.904,0.073],[-1.315,0.894,0.909,0.931,0.077],[-0.969,0.882,0.94,0.956,0.084],
  [-0.686,0.868,0.958,0.967,0.079],[-0.087,0.863,0.979,0.986,0.083],[0.528,0.865,0.993,1.009,0.082],
  [0.931,0.882,1.007,1.027,0.078],[1.314,0.894,1.021,1.041,0.079],[1.724,0.881,1.027,1.034,0.078],
  [1.983,0.855,1.023,1.026,0.074],[2.137,0.789,1.009,1.014,0.078]
]
const miniRoof=[
  [-0.743,0.987,0.718],[-0.561,1.224,0.695],[-0.317,1.408,0.667],[-0.194,1.438,0.673],[0.122,1.45,0.683],
  [0.605,1.452,0.688],[1.112,1.443,0.683],[1.482,1.428,0.676],[1.64,1.395,0.668],[1.776,1.193,0.674],[1.872,1.011,0.679]
]
const golfRoof=[
  [-0.994,0.915,0.691],[-0.731,1.107,0.678],[-0.415,1.323,0.641],[-0.213,1.407,0.625],[0.137,1.464,0.622],
  [0.54,1.478,0.619],[1.074,1.464,0.623],[1.544,1.423,0.631],[1.713,1.382,0.634],[1.882,1.182,0.654],[2.023,0.996,0.683]
]

function bonnetScoop(kit,paint){
  const {grid,cap,trim,carbon,inlet,grate}=kit
  const shape=(along,depth,rise)=>{
    const across=along*2-1
    const edge=.298+.054*depth-.069*depth**2
    const profile=(.037-.014*across**6)*(1-depth)**1.26
    return cap(Math.sign(across),-1.799+.212*depth+.018*across**4,edge*Math.abs(across),mix(-.004,profile,rise))
  }
  grid(paint,40,16,(along,depth)=>shape(along,depth,1)).name='mini-scoop-crown'
  for(const edge of [0,1])grid(paint,16,5,(depth,up)=>shape(edge,depth,up)).name='mini-scoop-side'
  const opening=(along,up)=>shape(along,.069*(1-up),up)
  grid(inlet,40,6,opening).name='mini-scoop-mouth'
  trim(carbon,.0037,along=>opening(along,1),40)
  for(let index=1;index<16;index++)trim(grate,.0015,up=>opening(index/16,up),5)
  trim(grate,.0018,along=>opening(along,.537),40)
}

function golfMatrix(kit,config,mouth,clear){
  const {grid,carbon,grate,trim}=kit
  const {white,silver,low}=config
  for(let row=0;row<5;row++)for(let column=-8;column<=8;column++){
    const offset=column+(row%2)*.5
    if(Math.abs(offset)>8)continue
    const lamp=row===2?Math.abs(offset)===7:row%2&&[6.5,7.5].includes(Math.abs(offset))
    if(low&&!lamp)continue
    const hex=(around,radius,reach)=>{
      const vertex=6*around,side=Math.floor(vertex),ratio=vertex-side
      const angle=Math.PI*(2*side+1)/6,next=angle+Math.PI/3
      const across=.5+(offset+radius*mix(Math.cos(angle),Math.cos(next),ratio)/Math.sqrt(3))/17.5
      const up=.5+.182*(row-2)+radius*.182*2/3*mix(Math.sin(angle),Math.sin(next),ratio)
      return mouth(across,up,reach)
    }
    if(!low){
      roundGrid(grid,carbon,12,3,(around,reach)=>hex(around,.842+.045*reach,.061+.621*reach)).name='golf-hex-wall'
      roundGrid(grid,grate,12,4,(around,radius)=>hex(around,.887+.113*radius,.682+.085*wave(radius))).name='golf-hex-lip'
    }
    if(!lamp)continue
    const light=(around,radius)=>hex(around,.674*radius,.539+.119*(1-radius**2))
    roundGrid(grid,white,low?34:24,7,light,true).name='golf-fog-emitter'
    if(low)continue
    roundGrid(grid,silver,24,4,(around,reach)=>hex(around,mix(.674,.856,reach),mix(.539,.627,reach))).name='golf-fog-cup'
    const lens=(around,radius)=>hex(around,.856*radius,.801+.136*(1-radius**2))
    roundGrid(grid,clear,24,8,lens,true).name='golf-fog-lens'
    roundGrid(grid,grate,24,2,(around,reach)=>hex(around,.856,mix(.627,.801,reach))).name='golf-fog-rim'
    for(const radius of [.28,.57,.806])trim(silver,.00051,around=>light(around,radius),24)
  }
}

export function hatch(config){
  const {car,paint,black,glass,silver,red,white,low}=config,mini=car.id===57
  const windowUV=(along,ratio)=>{
    const front=mini?-0.215-0.417*ratio+0.036*ratio**8:-0.096-0.664*ratio+0.022*ratio**7
    const back=mini?1.42+0.143*ratio-0.047*ratio**8:1.284+0.34*ratio-0.082*ratio**9
    return [mix(front,back,along),mix(0.062,0.948-0.037*along**6,ratio)]
  }
  const interior=roadInterior(config,windowUV,77,24)
  if(mini)interior.glazing.frame=black
  const kit=coachkit(config,{body:mini?miniBody:golfBody,floor:0.134,front:mini?0.196:0.139,back:mini?0.164:0.117,
    ...interior,tailRoll:mini?0:.014,joinCorners:true,wrapLip:true,
    crease:(depth,ratio)=>0.009*hump((ratio-0.571-0.209*(depth+1.766))*31)*hump((depth+1.375)/0.49),
    scallop:(depth,level)=>(mini?0.005:0.012)*hump((level-0.832-depth*0.043)*36)-0.027*hump((level-0.401)*6.662)*hump(depth/0.926),
    fascia:(end,level)=>end<0?0.02*hump((level-0.396)*7)-0.033*hump((level-0.271)*7):0.043*hump((level-0.497)*6),
    bumperShape(point,depth,ratio){
      const rear=depth>0,extent=ease((Math.abs(depth)-(mini?1.683:1.858))/0.249)
      const bend=extent*ease((ratio-0.652)/0.348)*ease(((rear?0.613:0.539)-point[1])/0.196)
      const skirt=extent*ease((0.431-point[1])/0.304)
      point[0]*=1-(mini?0.064:0.037)*bend-0.022*skirt
      point[2]+=(rear?-1:1)*(0.053*bend+(rear?0.086:0.014)*skirt)
      point[1]+=skirt**2*(0.012+0.039*ratio**4)
      return point
    }
  })
  const {carbon,inlet,lens,grate,grid,trim,line,oval,border,outlet,cap,wall,face,mirror,cabin,nose}=kit
  const ruby=steel(0x6b0716,0.432,0.128),stripe=steel(0xd0091b,0.313,0.186)
  const clear=low?null:lampGlass(0xe2f4ff,.13),garnet=low?null:lampGlass(0xb42339,.164)
  const mesh=low?inlet:honeycomb(mini?39:28)
  const bands=mini?[[-0.743,-0.687,black],[-0.687,-0.291,glass],[-0.291,1.614,carbon],[1.614,1.658,black],[1.658,1.841,glass],[1.841,1.872,black]]:[[-0.994,-0.901,black],[-0.901,-0.127,glass],[-0.127,-0.097,black],[-0.097,1.689,paint],[1.689,1.742,black],[1.742,1.982,glass],[1.982,2.023,paint]]
  const {roof,pillar,doorJoints}=cabin(mini?miniRoof:golfRoof,bands,depth=>(mini?0.142:0.187)*hump((depth+(mini?0.711:0.974))*2.416)-0.078*hump((depth-1.906)*2.267),()=>mini?0.908:0.881,mini?0.029:0.048)
  interior.fit(kit,roof,pillar)
  if(!low){
    if(mini)serviceCover(kit,silver,1,1.316,.841,.073,.073,1)
    else serviceCover(kit,paint,1,1.573,.823,.09,.067,.413,-.011)
  }
  const spoiler=(along,ratio)=>{
    const across=2*along-1,point=roof(across<0?-1:1,mini?1.544:1.626,Math.abs(across),mini?0.013:0.015)
    point[2]+=0.222*ratio;point[1]+=0.005*wave(ratio)-0.011*ratio;return point
  }
  roofSpoiler(kit,config,spoiler,carbon,mini?.312:.354)
  if(low)trim(black,0.012,along=>roof(1,mini?1.813:1.948,0.011+0.638*along,0.026),22)
  if(mini){
    const main=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.697-0.121*(2*ratio-1)**4),0.289+0.348*ratio+0.031*wave(along)*(2*ratio-1),0.013+push)
    roadDuct(kit,mesh,main,51,21,.026,.026,.051,silver,carbon)
    trim(grate,0.021,along=>main(along,0.379,0.018),37)
    if(!low){
      marking(grid,stripe,'S',(along,ratio)=>main(0.271-0.064*along+0.014*ratio,0.803-0.128*ratio,0.011),1.344)
      marking(grid,silver,'COOPER',(along,ratio)=>face(1,0.297+0.224*along,0.727-0.034*ratio,0.011))
      marking(grid,stripe,'S',(along,ratio)=>face(1,0.545+0.065*along-0.009*ratio,0.733-0.047*ratio,0.011),1.374)
    }
    const lower=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.661+0.031*ratio),0.163+0.079*ratio,0.011+push)
    roadDuct(kit,mesh,lower,39,6,.014,.018,.115,carbon,grate)
    if(low){
      const slit=(along,ratio)=>cap(along<0.5?-1:1,-1.789+0.077*ratio,Math.abs(along*2-1)*0.258,0.007)
      grid(inlet,26,6,slit);border(carbon,0.008,slit,24,6)
    }else bonnetScoop(kit,paint)
    for(const end of [-1,1]){
      const point=face(end,0,end<0?0.739:0.861,0.029)
      for(const side of [-1,1])for(let row=0;row<4;row++){
        const height=point[1]+0.021-row*0.013
        line(silver,0.004,[side*0.029,height,point[2]],[side*(0.12-0.013*row),height,point[2]])
      }
      oval(silver,point,[0.042,0.042,0.011]);oval(black,[0,point[1],point[2]+end*0.008],[0.036,0.036,0.008])
      if(!low)marking(grid,silver,'MINI',(along,ratio)=>[end*(along-0.5)*0.052,point[1]+0.015*(0.5-ratio),point[2]+0.017*end])
    }
  }else{
    const grille=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.881+0.029*ratio),0.162+0.052*(2*along-1)**6+0.309*ratio,0.013+push)
    if(!low)mesh.color.setHex(0x15191e)
    const mouth=roadDuct(kit,mesh,grille,61,24,.025,.019,.052,carbon,grate)
    golfMatrix(kit,config,mouth,clear)
    for(const side of [-1,1]){
      const wing=(along,up)=>{
        const amount=.003+.056*along*(1-up)**1.6
        return grille(.5+side*(.5+amount),up,.025+.009*wave(up)-.017*along)
      }
      grid(carbon,9,31,wing).name='golf-air-guide'
      border(grate,.003,wing,9,31)
    }
    const strip=(along,ratio,push=0)=>face(-1,(along*2-1)*(.431-.018*ratio),.559+.111*ratio,.019+push)
    grid(inlet,44,16,strip).name='golf-grille-band'
    trim(stripe,.007,along=>strip(along,.814,.011),44)
    for(const side of [-1,1])trim(white,.005,along=>strip(.5+side*mix(.103,.5,along),.471,.012),24)
    if(!low){
      marking(grid,stripe,'GTI',(along,ratio)=>strip(.306-.185*along+.012*ratio,.364-.278*ratio,.013),1.178)
      marking(grid,grate,'GTI',(along,ratio)=>face(1,-.088+.176*along-.009*ratio,.728-.033*ratio,.015),1.192)
    }
    for(const end of [-1,1]){
      const badge=face(end,0,end<0?.622:.808,.044)
      oval(black,badge,[0.072,0.072,0.012])
      const mark=(east,up)=>[east,badge[1]+up,badge[2]+end*0.012]
      trim(silver,0.004,around=>mark(0.066*Math.cos(Math.PI*2*around),0.066*Math.sin(Math.PI*2*around)),38)
      for(const side of [-1,1]){
        line(silver,0.005,mark(0,0.003),mark(side*0.024,0.057));line(silver,0.005,mark(0,-0.011),mark(side*0.021,-0.056))
        line(silver,0.005,mark(side*0.021,-0.056),mark(side*0.054,0.035))
      }
    }
  }
  for(const side of [-1,1]){
    if(mini){
      if(low)grid(black,91,18,(along,ratio)=>pillar(side,mix(-0.689,1.816,along),ratio,0.005))
      trim(carbon,0.025,along=>roof(side,mix(-0.283,1.647,along),1,0.004),53)
      trim(silver,0.007,along=>pillar(side,mix(-0.661,1.772,along),0.993,0.011),57)
    }
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?(mini?0.013:0.009):0)
    grid(glass,77,24,window);border(black,0.012,window,68,23)
    for(const edge of mini?[0.437]:[0.227,0.988])interior.post(kit,pillar,side,edge+0.049,edge+0.091,0.098)
    trim(mini?black:paint,0.016,along=>roof(side,mix(mini?-0.682:-0.912,mini?1.794:1.943,along),0.991,0.003),63)
    mirror(side,pillar(side,mini?-0.559:-0.627,0.921),[side*(mini?0.936:0.951),1.062,mini?-0.497:-0.551],0.94,mini?carbon:paint)
    const sill=depth=>0.225+0.027*((depth-kit.startDoor)/(kit.endDoor-kit.startDoor))**4
    doorJoints(side,sill,mini?[[-0.669,-0.669,-0.596],[0.541,0.541,0.528]]:[[-0.769,-0.769,-0.738],[0.321,0.321,0.318],[0.909,1.128,1.079,0.039]])
    for(const edge of mini?[0.288]:[0.073,0.844]){
      const level=kit.deck(edge,1)-0.062
      roadHandle(config,kit,wall,side,edge,level,0.152,mini?silver:paint)
    }
    if(mini){
      for(const end of [-1,1]){
        const level=car.wheels?.[end<0?0:1]?.[2]??config.radius,center=end*car.base/2
        const surround=(along,ratio)=>wall(side,center+(level+0.036+0.046*ratio)*Math.cos(along*Math.PI),level+(level+0.036+0.046*ratio)*wave(along),0.012+0.005*wave(ratio))
        grid(carbon,52,7,surround);border(carbon,0.006,surround,49,6)
        for(const edge of [0,1])grid(carbon,6,8,(along,ratio)=>wall(side,center+(edge*2-1)*(level+0.036+0.046*along),mix(0.142,level,ratio),0.011))
      }
      const head=(around,ratio,push=0)=>{
        const turn=around*2*Math.PI,east=side*(0.574+0.137*Math.cos(turn)*ratio),height=0.745+0.139*Math.sin(turn)*ratio
        return [east,height,-1.867+0.338*(height-0.745)+0.316*(Math.abs(east)-0.574)-push-0.037*(1-ratio**2)]
      }
      roundGrid(grid,lens,72,12,head,true).name='mini-head-bed'
      const shoulder=(around,reach)=>{
        const lip=head(around,1),phase=around*2*Math.PI
        const across=.782+.171*Math.cos(phase),level=kit.deck(nose,across)
        const crown=Math.max(0,lip[1]-level+.026)
        const depth=nose+Math.min(.272,crown*2.041)
        const seat=crown>0?cap(side,depth,across,-.014):face(-1,side*across,lip[1]+.012,-.008)
        if(crown>0)seat[2]+=.008*ease(1-crown/.031)
        const point=blend(lip,seat,reach)
        point[0]+=side*.009*Math.cos(phase)*wave(reach)
        point[1]+=.009*Math.sin(phase)*wave(reach)
        return point
      }
      roundGrid(grid,paint,72,12,shoulder).name='mini-head-fairing'
      for(const [material,size,gauge] of [[silver,1,0.012],[black,0.894,0.013],[white,0.764,0.011],[silver,0.423,0.006]]){
        if(low)trim(material,gauge,around=>head(around,size,.011),51)
        else roundGrid(grid,material,72,10,(around,section)=>{
          const phase=section*Math.PI*2
          return head(around,size+gauge*Math.cos(phase)/.138,.011+gauge*Math.sin(phase))
        }).name='mini-head-ring'
      }
      kit.headlamp((around,ratio,push=0)=>head(around,0.384*ratio,0.014+push),white,false,low?0:.018)
      if(!low){
        const cover=(around,ratio)=>head(around,ratio,.027+.014*(1-ratio**2))
        lampHousing(kit,'mini-head',72,21,clear,cover,head,{round:true,bead:.0037,frame:silver})
        for(let segment=0;segment<36;segment++)trim(grate,.0014,ratio=>head(segment/36,.854+.078*ratio,.023),4)
        const scuttle=(along,ratio,push=0)=>wall(side,-0.911+0.191*along,0.707+0.053*ratio+0.021*along,0.013+push)
        grid(black,19,6,scuttle);border(silver,0.005,scuttle,17,5)
        trim(white,0.006,along=>scuttle(0.441+0.492*along,0.493,0.007),13)
        marking(grid,stripe,'S',(along,ratio)=>scuttle(0.192+side*(0.219*along-0.109),0.776-0.529*ratio,0.007))
      }
      const fog=(around,ratio,push=0)=>face(-1,side*(0.811+0.089*ratio*Math.cos(around*Math.PI*2)),0.335+0.067*ratio*Math.sin(around*Math.PI*2),0.013+push)
      roundGrid(grid,inlet,31,5,fog,true).name='mini-fog-bed'
      trim(silver,0.006,around=>fog(around,1),31);trim(white,0.006,around=>fog(around,0.619,0.008),28)
      if(!low){
        const barrel=(around,radius,lift=0)=>fog(around,.437*radius,.004+lift)
        kit.headlamp(barrel,white)
        roundGrid(grid,carbon,38,4,(angle,reach)=>barrel(angle,1+.13*reach,-.004*reach)).name='mini-fog-collar'
        const cover=(around,radius)=>fog(around,radius,.014+.017*(1-radius**2))
        lampHousing(kit,'mini-fog',40,11,clear,cover,(angle,radius)=>fog(angle,radius,-.021),{round:true,bead:.0024,frame:grate})
      }
      const tail=(around,ratio,push=0)=>{
        const form=value=>Math.sign(value)*Math.abs(value)**0.59
        return face(1,side*(0.804+0.151*ratio*form(Math.cos(around*Math.PI*2))),0.766+0.16*ratio*form(Math.sin(around*Math.PI*2)),0.014+push)
      }
      roundGrid(grid,ruby,48,9,tail,true).name='mini-tail-bed'
      trim(black,0.011,around=>tail(around,1),48)
      if(!low){
        const cover=(around,ratio)=>tail(around,ratio,.032+.025*(1-ratio**3))
        lampHousing(kit,'mini-tail',96,19,garnet,cover,(around,ratio)=>tail(around,ratio,-.027),{round:true,bead:.0032,frame:grate})
      }
      for(const index of [0.125,0.375]){
        trim(stripe,0.012,along=>tail(index,along*1.643-0.821,0.008),21)
        trim(red,0.005,along=>tail(index,along*1.643-0.821,0.017),21)
      }
      for(const index of [0,0.25]){
        trim(black,0.02,along=>tail(index,along*1.684-0.842,0.019),21)
        trim(red,0.011,along=>tail(index,along*1.593-0.797,0.032),21)
        if(!low)for(let rib=-7;rib<=7;rib++)oval(ruby,tail(index,rib*0.104,0.042),[0.002,0.002,0.003])
      }
      trim(red,0.007,around=>tail(around,0.881,0.009),44)
      trim(silver,0.003,around=>tail(around,0.958,0.008),49)
      outlet(face(1,side*0.094,0.218,0.083),0.055,0.052,silver,null,.153)
    }else{
      const head=(along,ratio,push=0)=>{
        const across=.431+.544*along-.018*ratio
        const level=.559+.066*along+.111*ratio
        return face(-1,side*across,Math.min(level,kit.deck(nose,across)-.009),.019+push)
      }
      grid(lens,52,16,head).name='golf-lamp-bed'
      for(const edge of [0,1])trim(black,.005,along=>head(along,edge),52)
      trim(black,.005,up=>head(1,up),16)
      if(!low){
        const cover=(along,ratio)=>head(along,ratio,.026+.009*wave(along)+.006*wave(ratio))
        lampHousing(kit,'compact-head',52,16,clear,cover,(along,ratio)=>head(along,ratio,-.032),{bead:.0028,frame:grate})
      }
      trim(stripe,.007,along=>head(.967*along,.814,.011),44)
      trim(white,.005,along=>head(.127*along,.471-.308*ease(along),.012),14)
      for(const offset of [.279,.668]){
        const cup=(angle,radius,push=0)=>head(offset+.098*radius*Math.cos(2*Math.PI*angle),.486+.232*radius*Math.sin(2*Math.PI*angle),.011+push)
        kit.headlamp(cup,white,false,low?0:.017)
        const guide=(along,up=0,push=.012)=>head(offset-.156+.383*along,.163+.422*ease((along-.749)/.251)+up,push)
        if(!low){
          grid(grate,28,5,(along,ratio)=>guide(along,.163*(ratio-.5),.005)).name='golf-guide-seat'
          roundGrid(grid,carbon,42,6,(angle,ratio)=>cup(angle,1+.29*ratio,-.01*ratio)).name='golf-projector-shroud'
          for(const edge of [0,1])oval(white,guide(edge),[.0065,.0065,.0065])
        }
        trim(white,.0065,along=>guide(along),28)
      }
      const tail=(along,ratio,push=0)=>face(1,side*(0.216+0.722*along),0.716+0.054*along+ratio*0.126,0.014+push)
      border(black,0.007,tail,29,11)
      if(!low)for(let bar=0;bar<12;bar++)trim(red,0.006,ratio=>tail(0.159+bar*0.064+0.023*ratio,0.218+0.409*ratio,0.011),7)
      const sideLamp=(along,ratio,push=0)=>wall(side,kit.tail-.284*(1-along),.77+.126*ratio+.062*(1-along)+.077*(1-along)**3*(1-ratio),.008+push)
      wrappedTail(kit,{lamp:tail,sideLamp,ruby,red,garnet,frame:grate,inner:.798,outer:.798,start:.042})
      trim(white,0.005,along=>tail(0.087+0.427*along,0.168,0.009),17)
      trim(black,0.004,ratio=>tail(0.486+0.055*ratio,ratio,0.018),11)
      outlet(face(1,side*0.709,0.219,0.087),0.069,0.062,silver,null,.164)
    }
    trim(black,0.003,along=>cap(side,mix(nose+0.168,mini?-0.721:-0.911,along),0.557+0.216*along,0.003),37)
    grid(carbon,32,8,(along,ratio)=>face(1,side*along,0.137+ratio*0.142,0.013))
    kit.reflector(along=>face(1,side*(0.723+0.149*along),0.39,0.013),0.01)
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.56,0.553+ratio*0.119,0.013)
  kit.showPlate(plate,grate,0.008)
}
