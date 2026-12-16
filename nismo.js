import {Vector3} from 'three'
import {carbonPanels,coachkit,steel,mix,hump,wave,ease,coupeCabin,marking,honeycomb,roadHandle,roadWindow,lampGlass,lampHousing,coveredProjector,roadDuct,coupeWing,wingEndplate,sideDuct} from './coachkit.js'
import {nismoDoor,nismoSill} from './panel-layers.js'

const body=[
  [-2.326,0.867,0.686,0.694,0.064],[-2.25,0.895,0.716,0.736,0.066],[-2.013,0.922,0.782,0.817,0.068],
  [-1.734,0.94,0.824,0.879,0.072],[-1.382,0.947,0.857,0.89,0.075],[-1.094,0.933,0.878,0.887,0.076],
  [-0.785,0.923,0.884,0.893,0.078],[-0.087,0.917,0.898,0.932,0.085],[0.469,0.92,0.941,0.966,0.087],
  [0.887,0.932,0.961,1.008,0.086],[1.401,0.946,1.003,1.066,0.081],[1.849,0.932,1.024,1.06,0.083],
  [2.087,0.917,1.031,1.042,0.078],[2.327,0.894,1.021,1.017,0.069]
]
const canopy=[
  [-1.032,0.86,0.728],[-0.901,0.941,0.702],[-0.479,1.183,0.636],[-0.229,1.299,0.605],[-0.02,1.346,0.594],
  [0.296,1.369,0.595],[0.523,1.362,0.592],[0.841,1.311,0.593],[1.192,1.218,0.587],[1.571,1.083,0.606],[1.873,1.003,0.635]
]
const windowUV=(along,ratio)=>[mix(-0.087-0.747*ratio+0.045*ratio**8,0.724+0.559*ratio-0.134*ratio**6,along),mix(0.061,0.942-0.264*along**5,ratio)]
const cowl=-0.657,divider=1.121

function fenderSlots({paint,low}){
  const screen=low?null:honeycomb(99,'xz')
  if(screen)screen.userData.panelFollower=true
  return (geometry,kit,side,cap)=>{
    const {position}=geometry.attributes,columns=geometry.userData.gridColumns
    const rows=position.count/columns,first=low?10:28,span=low?1:3,pitch=low?2:5
    const inner=low?10:28,outer=low?14:38
    const slotWidth=low?2:span,slotHeight=low?10:outer-inner
    const indices=[]
    for(let row=0;row<rows-1;row++)for(let col=0;col<columns-1;col++){
      const offset=col-first
      if(row>=inner&&row<outer&&offset>=0&&offset<4*pitch&&offset%pitch<span)continue
      const start=6*(row*(columns-1)+col)
      for(let corner=0;corner<6;corner++)indices.push(geometry.index.array[start+corner])
    }
    geometry.setIndex(indices)
    const across=row=>1-(1-row/(rows-1))**1.625
    for(let slot=0;slot<4;slot++){
      const start=first+slot*pitch
      const surface=(along,ratio,lift)=>{
        const depth=mix(body[0][0],body.at(-1)[0],(start+span*along)/(columns-1))
        return cap(side,depth,across(mix(inner,outer,ratio)),lift)
      }
      const mouth=(along,ratio,reach)=>{
        const inset=1-reach,round=(2*along-1)**6*(2*ratio-1)**6
        const length=.5+(along-.5)*(.853-.16*inset-.176*round)
        const width=.5+(ratio-.5)*(.924-.132*inset-.083*round)
        const lift=.004+.019*(1-along)**2*wave(ratio)**.61
        return surface(length,width,mix(-.024,lift,reach))
      }
      const shoulder=(rim,edge,vertical,along,reach)=>{
        const point=surface(vertical?edge:along,vertical?along:edge,0)
        return [mix(rim[0],point[0],reach),mix(rim[1],point[1],ease(reach)),mix(rim[2],point[2],reach)]
      }
      sideDuct(kit,'nismo-slot-',slotWidth,slotHeight,screen??kit.inlet,mouth,shoulder,()=>kit.carbon,kit.carbon)
      if(!low){
        for(const upper of [-1,1])kit.grid(upper>0?paint:kit.carbon,8,slotHeight,(chord,along)=>{
          const point=mouth(.295*chord,along,1-.12*chord)
          point[1]+=(.008+.003*upper)*wave(chord)*wave(along)
          return point
        }).name='nismo-slot-foil'
      }
    }
  }
}

export function nismo(config){
  const {paint,glass,black,silver,red,white,low}=config
  const kit=coachkit(config,{body,front:0.151,back:0.104,floor:0.123,deckVents:fenderSlots(config),
    opening:depth=>low?0:0.868*ease((depth-cowl+0.075)/0.075)*ease((divider-depth+0.081)/0.081),
    glazing:{windowUV,columns:63,rows:23,road:true,sensors:false,color:0x1d3444,opacity:0.373,metalness:0.356,roughness:0.091},
    crease:(depth,ratio)=>0.021*hump((ratio-0.499-0.082*depth)*34)*hump((depth+1.553)/0.732)+0.009*hump((ratio-0.81)*27),
    scallop:(depth,level)=>hump(depth/1.242)*(0.019*hump((level-0.766-0.058*depth)*33)-0.038*hump((level-0.356-0.039*depth)*5.56)),
    fascia:(end,level,across)=>end<0?0.022*hump((level-0.466)*10)-0.034*hump((level-0.287)*9)+0.026*ease((across-0.592)*9)*hump((level-0.526)*16):0.023*hump((level-0.514)*8)-0.044*hump((level-0.557)*12)*ease((0.493-across)*9)
  })
  const {carbon,inlet,lens,grate,grid,trim,line,oval,block,border,outlet,cap,wall,face,mirror,cabin,nose,startDoor,endDoor}=kit
  const mesh=low?inlet:honeycomb(46)
  const crimson=steel(0xf1111d,0.382,0.232),ruby=steel(0x700013,0.45,0.147)
  const titanium=low?null:[0xb99371,0x724d6a,0x434987,0x366aa4,0x79a0ad].map(tint=>steel(tint,0.787,0.219))
  const tailGlass=low?null:lampGlass(0xb10a15,.214)
  const frontGlass=low?null:lampGlass(0xc9e4f2,.129)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.032,-0.94,black],[-0.94,-0.127,glass],[-0.127,-0.089,black],[-0.089,0.853,carbon],[0.853,0.907,black],[0.907,1.738,glass],[1.738,1.873,paint]],
    depth=>0.191*hump((depth+0.976)*2.125)-0.128*hump((depth-1.59)*1.853),depth=>0.868-0.085*ease((depth-0.847)/0.885),0.051)
  const frames=roadWindow(config,windowUV,63,23)
  frames.frame(kit,pillar)
  if(!low)coupeCabin(kit,{roof,pillar,black,white,silver,cowl,divider,seatDepth:0.18,center:0.361,height:1.199,dashLevel:0.839,frontHeader:-0.122,rearHeader:0.919,rearEnd:1.681,rearSeats:true,heatedGlass:true,accent:crimson})
  const grille=(along,ratio,push=0)=>{
    const width=0.577-0.023*ratio-0.145*Math.max(0,(ratio-0.719)/0.281)
    return face(-1,(2*along-1)*width,0.15+ratio*0.47,0.007+push)
  }
  grid(carbon,72,36,grille);border(grate,0.005,grille,49,28)
  const upper=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.259+0.136*ratio+0.017*ratio**5),0.498+0.121*ratio,0.014+push)
  roadDuct(kit,mesh,upper,42,9,.014,.019,.051,carbon,grate)
  const lower=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.473-0.086*ratio),0.167+0.198*ratio,0.017+push)
  roadDuct(kit,mesh,lower,50,19,.019,.018,.064,carbon,black)
  trim(black,0.009,ratio=>lower(0.5,ratio,0.005),13)
  if(!low){
    marking(grid,silver,'GT',(along,ratio)=>upper(0.564-0.128*along,0.84-0.217*ratio,0.012),1.413)
    marking(grid,crimson,'R',(along,ratio)=>upper(0.549-0.098*along,0.511-0.371*ratio,0.012),1.624)
    marking(grid,silver,'NISM',(along,ratio)=>upper(0.218-0.119*along,0.733-0.123*ratio,0.011))
    marking(grid,crimson,'O',(along,ratio)=>upper(0.091-0.021*along,0.733-0.123*ratio,0.011))
    const frontPlate=(along,ratio)=>face(-1,(0.5-along)*0.519,0.363+0.118*ratio,0.024)
    grid(black,26,12,frontPlate);border(grate,0.004,frontPlate)
    marking(grid,kit.plateInk(),'GT-R',(along,ratio)=>face(-1,(0.5-along)*0.23,0.449-0.056*ratio,0.029))
    for(const side of [-1,1])oval(silver,face(-1,side*0.227,0.421,0.026),[0.006,0.006,0.003])
    oval(carbon,roof(1,0.732,0,0.012),[0.031,0.021,0.053])
  }
  const blade=(along,ratio)=>{
    const across=2*along-1
    return [0.792*across,1.158+0.024*across**4+0.034*ratio+0.012*wave(ratio),1.994+0.282*ratio-0.039*across**2]
  }
  coupeWing(kit,config,blade,{span:.792,tip:.01,camber:.021,post:.288,base:.271,chord:[.211,.827],depth:[2.022,2.273]})
  trim(grate,0.004,along=>{const point=blade(along,1);point[2]+=.002;return point},80)
  grid(carbon,42,7,(along,ratio)=>[0.558*(along-0.5),1.018+0.026*ratio,2.295-0.034*ratio])
  trim(red,0.006,along=>[0.469*(along-0.5),1.041,2.269],26)
  for(const side of [-1,1]){
    const sideglass=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,63,23,sideglass);border(black,0.012,sideglass,55,21)
    frames.post(kit,pillar,side,0.5925,0.6235,0.083)
    trim(black,0.013,along=>roof(side,mix(-0.989,0.784,along),0.984,0.004),47)
    trim(paint,0.014,along=>roof(side,mix(0.782,1.78,along),0.967,0.006),29)
    trim(black,0.006,along=>roof(side,mix(-0.962,-0.1,along),0.956,0.006),29)
    mirror(side,pillar(side,-0.579,0.929),[0.993*side,0.984,-0.542],0.982,carbon)
    trim(crimson,0.004,along=>[side*(0.891+0.198*along),0.984+0.02*along,-0.543-0.066*wave(along)**0.656],17)
    doorJoints(side,nismoSill,[nismoDoor,[0.601,0.598,0.6235,0.03]])
    roadHandle(config,kit,wall,side,0.36,0.801,0.167,silver,'flush')
    trim(crimson,0.006,along=>wall(side,mix(startDoor,endDoor,along),0.143+0.027*along**4,0.057),46)
    const slash=(along,ratio,push=0)=>wall(side,-0.799-0.255*ratio+along*(0.038+0.092*ratio),0.345+0.423*ratio,0.009+push)
    grid(inlet,8,21,slash);border(carbon,0.007,slash,8,18)
    grid(silver,7,20,(along,ratio)=>slash(0.623+0.387*along,ratio,0.006+0.006*wave(along)))
    grid(silver,12,4,(along,ratio)=>slash(along,0.943+0.064*ratio,0.013))
    const vent=(along,ratio)=>cap(side,-1.744+along*0.293,0.211+0.061*along+ratio*(0.021+0.112*along),0.005)
    grid(inlet,24,9,vent);border(carbon,0.005,vent,18,9)
    trim(grate,0.009,ratio=>vent(0.939,ratio),12)
    trim(black,0.0028,along=>cap(side,mix(nose,-0.89,along),0.54+0.117*along,0.004),42)
    const head=(along,ratio,lift=0)=>{
      const across=0.612+0.239*along+0.06*ratio+0.044*(1-ratio)**9*(1-along)**3-0.024*wave(ratio)*(1-along)
      const top=kit.deck(nose,across),push=0.007+lift
      return face(-1,side*across,mix(0.547+0.016*along,top,ratio),push)
    }
    const brow=(along,ratio,lift=0)=>{
      const across=mix(0.672+0.239*along,0.911+0.031*along,ratio)
      const point=cap(side,nose+ratio*(0.291+0.069*along),across,0.007*ease(ratio*7)+lift)
      point[2]-=0.007*(1-ratio);return point
    }
    grid(lens,34,18,head).name='nismo-head-bed'
    grid(lens,26,18,brow).name='nismo-brow-bed'
    for(const edge of [0,1]){
      trim(black,0.005,ratio=>head(edge,ratio),18)
      trim(black,0.005,ratio=>brow(edge,ratio),18)
    }
    trim(black,0.005,along=>head(along,0),25)
    trim(black,0.005,along=>brow(along,1),8)
    trim(white,0.007,along=>head(along,0.759+0.076*along,0.009),37)
    trim(white,0.007,ratio=>head(0.092*(1-ratio),0.179+0.587*ratio,0.009),14)
    trim(silver,0.005,ratio=>brow(0.867,ratio,0.006),17)
    const projector=(core,ring,axis)=>{
      const first=config.parent.children.length
      coveredProjector(config.parent,kit,grate,core,ring,.009)
      for(const part of config.parent.children.slice(first))part.userData.opticAxis=axis
    }
    if(!low){
      const cover=(along,reach)=>{
        const radius=.027+.007*wave(along)
        if(reach<=.4)return head(along,reach/.4,radius-.008*(1-reach/.4)**3)
        if(reach>=.52){
          const ratio=(reach-.52)/.48
          return brow(along,ratio,radius-.022*ease((ratio-.36)/.64))
        }
        const angle=Math.PI/2*(reach-.4)/.12
        const point=head(along,1,radius*Math.cos(angle))
        point[1]+=radius*Math.sin(angle)
        return point
      }
      const seat=(along,reach)=>{
        const point=reach<.4?head(along,reach/.4):brow(along,Math.max(0,reach-.52)/.48)
        point[1]-=.014*ease((reach-.34)/.06)
        point[2]+=.019*ease((.58-reach)/.06)
        return point
      }
      lampHousing(kit,'nismo-head',48,75,frontGlass,cover,seat,{bead:.003})
      const ring=(around,ratio,push=0)=>brow(.506+.186*ratio*Math.cos(around*2*Math.PI),.261+.121*ratio*Math.sin(around*2*Math.PI),.007+push)
      projector(lens,ring,'brow')
    }
    for(const center of [0.203,0.491,0.794]){
      const ring=(around,ratio,push=0)=>head(center+Math.cos(around*2*Math.PI)*ratio*.135,.381+Math.sin(around*2*Math.PI)*ratio*.209,.006+push)
      const core=center===.203?lens:white
      if(low)kit.headlamp(ring,core)
      else projector(core,ring,'head')
    }
    const intake=(along,ratio,push=0)=>face(-1,side*(0.683+0.265*along-0.018*ratio),0.169+ratio*(0.232+0.024*along),0.01+push)
    const intakeMouth=roadDuct(kit,mesh,intake,26,18,.022,.043,.051,carbon,black)
    for(const level of [0.184,0.408]){
      grid(grate,26,6,(along,reach)=>intakeMouth(along,level+.052*reach,.031+.894*reach))
      trim(grate,.004,along=>intakeMouth(along,level+.052,.925),26)
    }
    const stripe=(along,radius,push=0)=>intake(.5+.449*radius*Math.cos(2*Math.PI*along),.739+.142*radius*Math.sin(2*Math.PI*along),.012+push)
    grid(inlet,48,6,stripe)
    trim(carbon,.003,along=>stripe(along,1),48)
    for(let led=0;led<7;led++)oval(white,intake(0.155+0.115*led,0.739,0.024),[0.009,0.008,0.006])
    if(!low)grid(frontGlass,48,10,(along,radius)=>stripe(along,radius,.025-.004*radius**2))
    trim(grate,0.007,ratio=>lower((side+1)/2,ratio,0.017),17)
    const lip=(along,ratio)=>face(-1,side*along,0.123+0.037*ratio+0.031*(1-ease(along*2.21))+0.129*along**21*ratio,0.055-0.031*ratio)
    grid(carbon,51,7,lip);trim(crimson,0.005,along=>lip(along,0),51)
    grid(carbon,51,6,(along,ratio)=>face(-1,side*along,mix(0.104,lip(along,0)[1],ratio),0.049+0.006*ratio))
    grid(carbon,24,6,(along,ratio)=>wall(side,mix(nose,-1.815,along),0.113+0.015*ratio+0.137*ratio*(1-along)**5,0.008+0.013*(1-ratio)))
    for(const [across,level,size] of [[0.802,0.85,0.105],[0.554,0.824,0.084]]){
      const light=(around,ratio,push=0)=>face(1,side*(across+Math.cos(2*Math.PI*around)*size*ratio/0.865),level+Math.sin(2*Math.PI*around)*size*ratio,0.017+push)
      grid(ruby,46,5,light)
      for(const [material,diameter,gauge] of [[ruby,1,0.007],[red,0.815,0.011],[red,0.649,0.006],[silver,0.477,0.003]])trim(material,gauge,around=>light(around,diameter,0.009),49)
      grid(lens,29,4,(around,ratio)=>light(around,0.474*ratio,0.006))
      if(!low){
        grid(silver,96,5,(around,ratio)=>light(around,0.408*ratio,0.006+0.007*wave(around*32)**2*ratio))
        trim(grate,0.002,around=>light(around,0.273,0.014),36)
        for(let led=0;led<22;led++)oval(red,light(led/22,0.811,0.017),[0.005,0.005,0.004])
        const cover=(around,ratio)=>light(around,ratio,.021+.016*(1-ratio**2))
        lampHousing(kit,'nismo-ring',88,14,tailGlass,cover,(around,ratio)=>light(around,ratio,-.025),{round:true,bead:.0032})
        grid(ruby,176,6,(around,ratio)=>light(around,.539+.041*ratio,.006+.003*wave(88*around)**2+.002*wave(ratio)))
        trim(grate,.0015,around=>light(around,.948,.013),68)
      }
    }
    const lowerEdge=along=>0.277-0.157*ease((along-0.376)*4.67)
    const rear=(along,ratio,push=0)=>face(1,side*along,mix(lowerEdge(along),0.363+0.179*ease((along-0.398)*1.663),ratio),0.012+push)
    grid(carbon,55,17,rear);border(black,0.006,rear,55,17)
    grid(mesh,33,11,(along,ratio)=>face(1,side*along*0.581,mix(0.111,lowerEdge(along*0.581),ratio),0.014))
    for(const level of [0.504,0.742])trim(grate,0.009,along=>rear(0.636+0.361*along,level,0.012),23)
    for(const across of [0.673,0.878])outlet(face(1,side*across,0.228+0.098*(across-0.673),0.091),0.073,0.073,silver,titanium,.179)
    for(const across of [0.181,0.413])block(carbon,face(1,side*across,0.152,-0.071),[0.014,0.098,0.256]).rotation.x=-0.226
    trim(crimson,0.006,along=>rear(along,0.02,0.014),53)
    const sideVent=(along,ratio,push=0)=>wall(side,1.81+0.517*along,0.121+0.202*ratio,0.009+push)
    grid(carbon,28,9,sideVent)
    for(const along of [0.182,0.272,0.362])trim(grate,0.009,ratio=>sideVent(along,ratio,0.009),11)
    trim(crimson,0.006,along=>sideVent(along,0.021,0.013),32)
    trim(lens,0.011,ratio=>wall(side,2.089,0.631+0.191*ratio,0.002),11)
    trim(silver,0.004,ratio=>wall(side,2.091,0.637+0.179*ratio,0.013),11)
    trim(black,0.002,along=>face(1,side*along*0.446,0.787+0.019*along**2,0.004),31)
    trim(black,0.002,ratio=>face(1,side*(0.446-0.081*ratio),0.806+0.212*ratio,0.004),17)
    const endplate=(along,ratio)=>[side*0.791,1.091+0.114*ratio+0.021*along,1.971+along*.292-.065*ratio+.069*ratio*along]
    wingEndplate(kit,'nismo',side,endplate,carbon,grate,18,12,.007,low)
    trim(grate,0.004,along=>endplate(along,0.025),12)
  }
  trim(red,0.009,along=>face(1,(along-0.5)*0.246,0.154,0.022),27)
  const surround=(along,ratio)=>face(1,(along-0.5)*0.551,0.482+0.132*ratio,0.014)
  kit.showPlate(surround,carbon,0.007)
  if(!low){
    marking(grid,silver,'GT',(along,ratio)=>face(1,0.319+0.097*along,0.771-0.034*ratio,0.016),1.232)
    marking(grid,crimson,'R',(along,ratio)=>face(1,0.336+0.066*along,0.727-0.044*ratio,0.017),1.431)
    marking(grid,silver,'NISM',(along,ratio)=>face(1,-0.443+0.136*along,0.732-0.026*ratio,0.013))
    marking(grid,crimson,'O',(along,ratio)=>face(1,-0.294+0.027*along,0.732-0.026*ratio,0.013))
    trim(grate,0.002,around=>wall(1,1.618+0.078*Math.cos(around*2*Math.PI),0.893+0.075*Math.sin(around*2*Math.PI),0.004),42)
  }
  trim(silver,0.005,around=>face(1,0.055*Math.cos(around*2*Math.PI),0.889+0.046*Math.sin(around*2*Math.PI),0.021),31)
  line(silver,0.01,face(1,-0.056,0.889,0.022),face(1,0.056,0.889,0.022))
  const carbonPoint=new Vector3()
  for(const part of config.parent.children){
    if(part.material!==paint)continue
    part.updateMatrix()
    carbonPanels(part,carbonPoint,config.car.id)
  }
}
