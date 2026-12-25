import * as T from 'three'
import {coachkit,steel,mix,hump,wave,ease,blend,at,liftingWing,engineBank,marking,honeycomb,roadWindow,lampGlass,lampHousing,roundGrid,tailVane,flankDuct,lightPipe} from './coachkit.js'

const body=[
  [-2.346,0.912,0.588,0.688,0.061],[-2.264,0.943,0.621,0.706,0.072],[-2.041,0.984,0.659,0.758,0.071],
  [-1.752,1.009,0.69,0.82,0.067],[-1.36,1.017,0.733,0.865,0.072],[-1.124,1.001,0.747,0.824,0.068],
  [-0.797,0.967,0.742,0.764,0.071],[-0.465,0.944,0.747,0.749,0.077],[0.032,0.943,0.751,0.759,0.078],
  [0.371,0.96,0.752,0.782,0.079],[0.707,0.989,0.782,0.853,0.097],[1.011,1.013,0.815,0.921,0.101],
  [1.372,1.019,0.851,0.951,0.105],[1.785,1.012,0.867,0.932,0.106],[2.108,0.991,0.869,0.898,0.082],
  [2.376,0.951,0.862,0.866,0.069],[2.507,0.919,0.84,0.837,0.062]
]
const canopy=[
  [-1.242,0.719,0.693],[-1.04,0.819,0.678],[-0.682,1.02,0.622],[-0.451,1.129,0.592],[-0.204,1.188,0.571],
  [0.081,1.203,0.568],[0.361,1.181,0.573],[0.619,1.114,0.578],[0.908,1.014,0.586],[1.313,0.891,0.609],[1.62,0.841,0.637]
]
const cowl=-0.879,rearWall=0.593
function windowUV(along,ratio){
  const start=-0.297-ratio*0.708+0.031*ratio**9,end=0.371+0.365*Math.sin(ratio*1.728)-0.085*ratio**10
  return [mix(start,end,along),mix(0.065,0.946-0.091*along**5,ratio)]
}
export function chiron(config){
  const {paint,glass,black,silver,red,white,low}=config
  const kit=coachkit(config,{body,floor:0.106,front:0.315,back:0.187,
    opening:depth=>low?0:0.867*ease((depth-cowl+0.067)/0.067)*ease((rearWall-depth+0.072)/0.072),
    glazing:{windowUV,columns:62,rows:23,road:true,color:0x1b3040,opacity:0.437,metalness:0.318,roughness:0.088},
    crease:(depth,ratio)=>0.018*hump(ratio*23)*hump((depth+1.683)*2.33)-0.016*hump((ratio-0.423)*11)*hump((depth+1.689)/0.69)+0.043*hump(ratio*19)*hump((depth-1.684)/0.539)-0.031*hump((ratio-0.472)*6)*hump((depth-1.989)/0.546),
    scallop:(depth,level)=>-0.054*hump((depth-0.332)/0.41)*hump((level-0.449)/0.184)+0.023*hump((level-0.193-depth*0.031)*15)*hump(depth/0.914)-0.043*hump((depth+0.986)*12)*hump((level-0.599)*8),
    fascia:(end,level,ratio)=>end<0?0.038*hump(ratio*4.15)-0.076*hump((level-0.347)*8.6)*hump((ratio-0.527)*3.48)-0.067*hump((level-0.51-0.1*ratio)*23)*hump((ratio-0.701)*3.5)+0.031*hump((level-0.407-0.069*ratio)*22):-0.081*hump((level-0.522)*5.8)-0.053*ease((0.402-level)/0.261),
    bumperShape(point,depth,ratio){
      if(depth<1.84)return point
      const curve=ease((depth-1.84)/0.667)*ease((0.583-point[1])/0.461)
      point[0]*=1-0.071*curve**2
      point[1]+=0.065*curve**2*ratio**5
      point[2]-=0.099*curve**2
      return point
    }
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,border,duct,outlet,cap,wall,face,mirror,cabin,nose}=kit
  const clear=steel(0xbcc7cd,0.72,0.162),enamel=steel(0xd80828,0.31,0.227),netting=honeycomb(71)
  const archFinish=low?carbon:steel(0x677381,.852,.153)
  const pane=low?null:lampGlass(0xe1effa,.13),garnet=low?null:lampGlass(0xba182d,.159)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.242,-1.12,black],[-1.12,-0.355,glass],[-0.355,-0.309,black],[-0.309,0.681,paint],[0.681,1.62,paint]],
    depth=>0.179*hump((depth+1.22)*2.22)-0.081*hump((depth-1.152)*1.941),depth=>0.867-0.054*ease((depth-0.631)/0.719),0.048)
  roadWindow(config,windowUV,62,23).frame(kit,pillar)
  const horseshoe=(along,ratio,push=0)=>{
    const across=2*along-1
    return face(-1,across*(0.168+0.065*ratio+0.021*wave(ratio)),mix(0.117,0.561-0.187*(1-Math.sqrt(1-across**2)),ratio),0.015+push)
  }
  if(low)duct(horseshoe,23,16,carbon,0.011)
  else{
    grid(inlet,52,24,horseshoe)
    border(carbon,0.013,(along,ratio)=>horseshoe(along,ratio,0.012),72,26)
    border(grate,0.003,(along,ratio)=>horseshoe(along,ratio,0.025),72,26)
    grilleCells(config.parent,carbon,horseshoe,26,29)
  }
  const badge=face(-1,0,0.456,0.046)
  oval(silver,badge,[0.061,0.03,0.013]);oval(enamel,[badge[0],badge[1],badge[2]-0.008],[0.055,0.026,0.012])
  if(!low)ovalBadge(kit,white,badge)
  trim(paint,0.009,ratio=>roof(1,mix(-0.29,0.622,ratio),0),41)
  const spine=(depth,across)=>{
    const half=0.039+0.103*ease((depth-1.367)/0.395)
    const ridge=0.071*hump((depth-1.234)*1.71)*(1-Math.abs(across))
    const near=roof(1,depth,0,0.005)[1],far=cap(1,depth,0,0.005)[1]
    return [half*across,mix(near,far,ease((depth-1.233)/0.436))+ridge-0.027*across**2,depth]
  }
  grid(paint,54,21,(along,ratio)=>spine(0.622+1.181*along,ratio*2-1))
  const smoky=steel(0x6f0409,0.467,0.123)
  const pipeMetal=steel(0x807569,0.771,0.227)
  const rearDeck=(along,ratio)=>{
    const across=along*2-1
    return cap(across<0?-1:1,2.104+0.313*ratio,0.779*Math.abs(across),0.006+0.002*ratio+0.007*wave(ratio))
  }
  liftingWing(config,kit,rearDeck,{rise:0.185,angle:0.227,start:108,spacing:0.192,edge:paint})
  for(const side of [-1,1]){
    const sideglass=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,62,23,sideglass);border(black,0.009,sideglass,54,24)
    trim(paint,0.018,along=>roof(side,mix(-1.11,0.115,along),0.997,0.003),48)
    trim(black,0.005,along=>roof(side,mix(-1.093,-0.338,along),0.948,0.004),38)
    mirror(side,pillar(side,-0.701,0.973,0.005),[1.036*side,0.862,-0.695],1.101)
    const arc=(along,ratio,push=0)=>{
      const outer=0.243+0.627*Math.sin(along*1.668),inner=outer-(0.033+0.095*along+0.038*wave(along))
      const depth=mix(inner,outer,ratio)
      return wall(side,depth,0.173+along*0.531,0.012+push)
    }
    const depth=along=>.009+.013*ease(along/.67)
    if(low){
      grid(inlet,42,22,arc)
      grid(carbon,43,7,(along,ratio)=>arc(along,.023+.19*ratio,.011+.022*wave(ratio)))
    }else{
      const intake=(along,ratio,push)=>arc(along,ratio,push<0?push:push*depth(along)/.022)
      flankDuct(kit,intake,62,18,.022,carbon,false)
      for(const ratio of [.27,.52,.77]){
        const rib=(along,around)=>{
          const angle=around*Math.PI*2,station=.091+.824*along
          return arc(station,ratio+.019*Math.cos(angle),.004+.005*Math.sin(angle))
        }
        grid(grate,46,8,rib).name='chiron-rib'
      }
    }
    trim(archFinish,.011,along=>arc(along,1,depth(along)),56)
    trim(carbon,0.012,along=>wall(side,mix(-0.92,0.243,along),0.173,0.021),39)
    const lower=arc(1,1,depth(1)),upper=roof(side,0.373,1,0.006)
    const curve=(along,ratio)=>{
      const point=blend(lower,upper,along),bow=wave(along)**0.841
      point[0]+=side*(0.033*bow+0.005*ratio+0.054*hump((along-0.105)*10)*ease(along/.081));point[1]+=0.098*bow-0.035*ratio*bow;point[2]+=0.127*bow-0.091*ratio*bow
      return point
    }
    grid(carbon,49,11,curve);trim(archFinish,.011,along=>curve(along,0),47)
    grid(paint,49,23,(along,ratio)=>{
      const edge=curve(along,0),point=pillar(side,edge[2]+0.398*wave(along),1-along)
      const result=blend(edge,point,ratio)
      result[1]+=0.026*wave(ratio)*wave(along)
      return result
    })
    grid(carbon,49,10,(along,ratio)=>{
      const point=curve(along,1)
      return blend(point,sideglass(1,1-along),ratio)
    })
    trim(archFinish,0.011,along=>roof(side,mix(-0.286,0.373,along),1,0.006),25)
    doorJoints(side,0.201,[[-0.876,-0.891,-0.974,0.003],[0.145,0.462,windowUV(1,1)[0],0.018]])
    const recess=(around,reach)=>wall(side,0.207+Math.cos(around*2*Math.PI)*0.083*reach,0.583+Math.sin(around*2*Math.PI)*0.047*reach,0.005+0.008*reach**2)
    roundGrid(grid,carbon,36,7,recess,true)
    trim(paint,0.009,ratio=>recess(ratio,1),36)
    const handle=(around,along)=>{
      const theta=around*2*Math.PI,arch=wave(along)
      const width=.005+.009*arch,height=.008+.007*Math.sqrt(arch)
      return wall(side,.104+along*.215,.583+height*Math.sin(theta),.008+.031*arch**.75+width*Math.cos(theta))
    }
    roundGrid(grid,paint,18,32,handle).name='door-handle'
    for(const end of [0,1])roundGrid(grid,paint,18,5,(around,reach)=>{
      const angle=2*Math.PI*around
      const depth=.104+end*.215+(2*end-1)*.008*Math.cos(angle)
      return blend(handle(around,end),wall(side,depth,.583+.01*Math.sin(angle),-.003),reach)
    }).name='door-handle-collar'
    trim(clear,0.0024,along=>handle(0.017,along),23)
    const light=(along,ratio,push=0)=>{
      const across=0.281+0.691*along-0.059*along**6*(1-ratio)**2-0.018*along**9*ratio**7
      const high=0.557+0.074*along-0.006*along**8
      const lowEdge=high-(0.109+0.005*wave(along))*ease(along*3.228)+0.007*along**7
      return face(-1,side*across,mix(lowEdge,high,ratio),0.006+push)
    }
    grid(lens,59,18,light)
    if(!low){
      const cover=(along,ratio)=>light(along,ratio,.03+.006*wave(along)*wave(ratio))
      lampHousing(kit,'chiron-head',76,26,pane,cover,(along,ratio)=>light(along,ratio,-.021),{frame:grate,bead:.0019})
    }
    trim(carbon,0.0038,along=>light(along,1,0.003),49)
    trim(paint,0.0044,along=>light(along,0,0.003),49)
    grid(inlet,38,14,(along,ratio)=>light(0.221+0.761*along+0.031*(1-ratio),0.226+0.762*ratio,0.004))
    for(let unit=0;unit<4;unit++){
      const center=0.451+unit*0.144
      const radius=axis=>Math.sign(axis)*Math.abs(axis)**0.453
      const projector=(around,reach,lift=0)=>{
        const angle=2*Math.PI*around,up=radius(Math.sin(angle))*reach
        return light(center+radius(Math.cos(angle))*0.054*reach-0.004*up,0.636+up*0.281,0.012+lift*0.744)
      }
      if(low)grid(white,18,3,projector)
      else{
        kit.headlamp(projector,white,false,.018)
        trim(white,0.0046,around=>projector(around,1.051,0.009),32)
        trim(clear,0.0014,around=>light(center+0.046*radius(Math.cos(around*2*Math.PI)),0.117+0.048*radius(Math.sin(around*2*Math.PI)),0.005),24)
      }
    }
    const scoop=(along,ratio,push=0)=>{
      const inner=0.321+ratio*0.086+0.052*ratio**8,outer=0.959-0.142*ratio-0.059*ratio**7
      return face(-1,side*mix(inner,outer,along),mix(0.113+0.037*along**4,0.366+0.057*along,ratio),0.009+push)
    }
    grid(low?inlet:netting,43,19,scoop)
    for(const edge of [0,1])grid(carbon,18,4,(along,ratio)=>scoop(edge,along,0.003+0.026*ratio))
    grid(carbon,34,7,(along,ratio)=>scoop(along,1-0.146*ratio,0.007+0.027*(1-ratio)))
    grid(paint,37,8,(along,ratio)=>{
      const point=scoop(along,1,0.032*wave(along))
      return blend(point,face(-1,side*(0.459+0.3*along),point[1]+0.018,0.001),ratio)
    })
    const chin=(along,ratio)=>face(-1,side*along,0.106+ratio*(0.024+0.073*along**3),0.019+0.045*(1-ratio)**2)
    grid(carbon,52,9,chin);trim(grate,0.007,along=>chin(along,0),49)
    grid(carbon,32,9,(along,ratio)=>wall(side,mix(nose,-1.753,along),0.106+ratio*(0.097-0.029*along),0.005+0.026*(1-ratio)))
    const notch=(along,ratio)=>wall(side,-2.158+0.154*along+0.037*ratio**5,0.204+ratio*(0.233+0.014*along)-0.039*(1-along)**6,0.004+0.001*ratio)
    grid(paint,19,19,(along,ratio)=>wall(side,-2.214+0.199*along+0.037*ratio**5,0.204+ratio*(0.233+0.014*along)-0.039*(1-along)**6,0.005+0.027*wave(along)*wave(ratio)))
    trim(carbon,0.004,along=>notch(along,1),16)
    trim(black,0.0024,along=>cap(side,mix(nose,-1.034,along),0.188+0.441*along**0.877,0.003),52)
    trim(black,0.0024,along=>face(-1,side*mix(0.188,0.142,along),mix(0.59,0.521,along),0.004),11)
    const archVent=(along,ratio)=>{
      const depth=mix(-1.293,-0.941,along)
      const level=0.745-0.253*along**3
      return wall(side,depth+ratio*(0.323-0.289*along),level+ratio*(0.023+0.221*along**3),0.003+0.015*wave(along)*(1-ratio))
    }
    grid(lens,33,8,archVent)
    grid(paint,33,11,(along,ratio)=>{
      const point=archVent(along,1)
      point[1]-=ratio*0.271*along**2;point[0]+=side*0.009*wave(ratio);return point
    })
    trim(paint,0.007,along=>archVent(along,0),27)
    for(let hole=0;hole<9;hole++){
      const row=hole%3,col=Math.floor(hole/3),depth=-1.321+row*0.082+col*0.016
      const circle=(around,ratio,rise=0)=>cap(side,depth+Math.sin(around*2*Math.PI)*0.027*ratio,0.738+col*0.063+Math.cos(around*2*Math.PI)*0.023*ratio,0.001+rise)
      grid(inlet,24,2,circle)
      if(!low){
        grid(grate,24,3,(around,ratio)=>circle(around,0.813+0.187*ratio,0.003*ratio))
        for(const blade of [-1,0,1]){
          const angle=Math.asin(blade*0.521)/(2*Math.PI)
          const start=circle(angle,0.839,0.002),end=circle(0.5-angle,0.839,0.002)
          grid(carbon,5,2,(along,ratio)=>{
            const point=blend(start,end,along);point[1]+=0.003*ratio;point[2]+=0.004*ratio;return point
          })
        }
      }
      trim(carbon,0.0024,around=>circle(around,1,low?0:0.003),24)
    }
    const engine=(along,ratio,rise=0)=>{
      const arc=0.107*(2*ratio-1)**8
      return roof(side,mix(0.791+arc,1.349-arc,along),0.064+ratio*(0.698-0.047*along),0.006+rise)
    }
    grid(inlet,39,14,engine);border(carbon,0.009,engine)
    if(low)trim(carbon,0.031,along=>engine(along,0.481),36)
    else engineBank(kit,engine,{count:8,cover:carbon,alloy:grate,wire:carbon,lettering:'W16',side})
    const bank=(along,ratio)=>{
      const outer=roof(side,0.641+0.964*along,0.994,0.006)
      const inner=engine(along,1,0.047)
      const point=blend(inner,outer,ratio)
      point[1]+=0.029*wave(ratio)
      return point
    }
    grid(paint,41,13,bank)
    grid(carbon,41,7,(along,ratio)=>engine(along,1,0.047*ratio))
    for(const edge of [0,1]){
      const cover=(along,ratio)=>{
        const depth=edge?1.612:0.645
        const point=blend(engine(edge,along,0.047),roof(side,depth,0.994*along,0.006),ratio)
        point[1]+=0.011*wave(ratio)
        return point
      }
      grid(paint,39,14,cover)
      grid(carbon,39,6,(along,ratio)=>engine(edge,along,0.047*ratio))
      trim(paint,0.005,along=>cover(along,0),34)
    }
    trim(paint,0.005,along=>bank(along,0),31)
    trim(black,0.0026,along=>cap(side,1.625+0.469*along,0.511-0.094*along,0.003),18)
    trim(black,0.0038,along=>cap(side,2.104+0.313*along,0.779,0.002),18)
    trim(black,0.0038,along=>cap(side,2.102,0.78*along,0.002),24)
    const rear=(along,ratio,push=0)=>{
      const width=0.983-0.067*(2*ratio-1)**6
      const top=0.774+0.04*ease((along-0.411)/0.484)-0.039*along**14
      return face(1,side*along*width,mix(0.369+0.028*along**4,top,ratio),0.011+push)
    }
    if(low)duct(rear,32,13,carbon,0.009)
    else{
      grid(inlet,54,21,rear);border(carbon,0.009,(along,ratio)=>rear(along,ratio,0.009),54,21)
      grilleCells(config.parent,grate,rear,31,17)
    }
    const deckPanel=(along,ratio)=>face(1,side*along*(0.561+0.043*ratio-0.027*ratio**8),0.658+0.122*ratio,0.046+0.011*wave(ratio))
    grid(paint,42,13,deckPanel)
    trim(black,0.004,along=>deckPanel(along,1),41)
    const tailLight=(across,offset=0,push=0)=>face(1,side*across,0.635+0.036*ease((across-0.531)/0.423)+offset,0.062+push)
    trim(carbon,0.031,along=>tailLight(0.926*along),51)
    if(low)trim(red,0.0076,along=>tailLight(0.935*along,0,0.033),58)
    else lightPipe(grid,red,84,(along,up,reach)=>tailLight(.935*along,.0076*up,.034+.0051*reach),{joined:true})
    if(!low){
      const strip=(along,ratio,push)=>tailLight(.948*along,(ratio-.5)*.041,push)
      lampHousing(kit,'chiron-tail',84,13,garnet,(along,ratio)=>strip(along,ratio,.041+.004*wave(ratio)),(along,ratio)=>strip(along,ratio,-.077),{joined:true,frame:smoky,bead:.0016})
    }
    for(const edge of [-1,1]){
      trim(smoky,0.008,along=>tailLight(0.577+0.346*along,edge*0.032,0.028),31)
      trim(enamel,0.0024,along=>tailLight(0.577+0.346*along,edge*0.032,0.036),31)
    }
    trim(smoky,0.008,ratio=>tailLight(0.923+0.032*wave(ratio),0.032*Math.cos(Math.PI*ratio),0.028),26)
    if(!low)for(let prism=0;prism<13;prism++){
      const edge=0.599+0.025*prism
      grid(smoky,5,6,(along,ratio)=>tailLight(edge+0.023*along,0.034+0.043*ratio*(0.422+0.56*wave(along)),0.009+0.018*(1-ratio)))
    }
    const rib=(along,ratio)=>{
      const across=0.447-0.095*ratio+along*(0.107+0.036*wave(ratio))
      return face(1,side*across,0.372+0.244*ratio,0.027+0.036*wave(along)+0.041*ratio)
    }
    grid(carbon,16,23,rib);border(grate,0.004,rib,16,21)
    const surround=(angle,ratio,push=0)=>{
      const radians=angle*Math.PI*2,vertical=Math.sin(radians)
      const height=0.251+0.136*ratio*Math.sign(vertical)*Math.abs(vertical)**0.692
      const across=0.519+0.102*Math.cos(radians)*ratio
      return face(1,side*across,height,0.044+push)
    }
    grid(inlet,74,11,surround)
    trim(carbon,0.009,angle=>surround(angle,1),59)
    trim(grate,0.003,angle=>surround(angle,0.938,0.007),59)
    for(const level of [0.187,0.311]){
      const point=face(1,0.519*side,level,0.112)
      outlet(point,.056,.054,clear,[pipeMetal,clear],.214)
      if(!low){
        const shell=(around,ratio)=>{
          const theta=around*2*Math.PI,radius=1.061+0.057*ratio
          return [point[0]+0.056*radius*Math.cos(theta),point[1]+0.054*radius*Math.sin(theta),point[2]-0.008-0.075*ratio]
        }
        grid(grate,44,4,shell)
        trim(carbon,0.005,around=>shell(around,0.423),43)
        trim(clear,0.002,around=>[point[0]+0.044*Math.cos(around*2*Math.PI),point[1]+0.041*Math.sin(around*2*Math.PI),point[2]-0.006],43)
      }
    }
    const diffuser=(along,ratio,push=0)=>face(1,side*along,mix(0.106,0.364+0.061*along**4,ratio),0.019+0.006*wave(ratio)+push)
    grid(carbon,51,13,diffuser).name='tail-vane-bed'
    trim(grate,0.009,along=>diffuser(along,1),49)
    const fairing=(along,ratio,push=0)=>{
      const depth=mix(1.789+.094*ratio**3,2.507,along)
      const shoulder=.387+.282*ease(along)+.048*wave(along)
      return wall(side,depth,mix(.107,shoulder,ratio),.004+push)
    }
    grid(carbon,41,17,fairing)
    if(!low){
      const edge=(along,ratio)=>{
        const point=fairing(along,1,.008*wave(ratio)-.011*ratio)
        point[1]+=.024*ratio
        return point
      }
      grid(paint,41,8,edge)
      trim(inlet,.0026,along=>fairing(along,1,.001),41)
      const vent=(along,ratio,push=0)=>fairing(.187+.111*ratio+.659*along,.468+.431*ratio-.038*wave(along),.004+push)
      grid(honeycomb(92,'zy'),35,11,vent)
      border(carbon,.004,vent,35,11)
      for(const level of [.12,.36,.6,.84]){
        const blade=(along,reach)=>vent(.016+.968*along,level-.09*reach,.002+.014*reach*wave(along))
        grid(carbon,35,4,blade)
        trim(grate,.0021,along=>blade(along,1),35)
      }
    }
    const flank=(along,ratio)=>{
      const depth=0.231+0.718*along
      const upper=Math.min(0.622,0.178+0.531*Math.asin(Math.min(1,(depth-0.231)/0.627))/1.668)
      return wall(side,depth,mix(0.107,upper,ratio),0.004)
    }
    grid(carbon,41,17,flank)
    grid(carbon,42,11,(along,ratio)=>fairing(along,.053+.391*ratio,.002+.036*wave(along)*wave(ratio)))
    for(const across of [0,.329,.725,.963]){
      if(!across&&side<0)continue
      const vane=(along,ratio)=>diffuser(across,.021+.943*ratio-.161*along*(1-ratio)**2,-.012+along*(.084-.034*(1-ratio)**5))
      tailVane(kit,vane,across?.012:.014)
    }
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.622,0.445+ratio*0.124,0.041)
  grid(black,31,8,plate);border(carbon,0.007,plate)
  if(!low){
    const script=(along,ratio)=>face(1,(along-0.5)*0.451-0.015*ratio,0.487-0.022*ratio,0.044)
    marking(grid,clear,'SUPER SPORT',script,0.921)
    marking(grid,clear,'CHIRON',(along,ratio)=>face(1,(along-0.5)*0.248-0.018*ratio,0.545-0.031*ratio,0.044))
    marking(grid,clear,'EB',(along,ratio)=>face(1,(along-0.5)*0.093,0.741-0.052*ratio,0.061),1.133)
  }
  if(!low)chironCabin(kit,{black,clear,white,roof,pillar})
}

function grilleCells(parent,material,surface,columns,rows){
  const vertices=[],indices=[]
  for(let row=0;row<rows;row++)for(let col=0;col<columns-row%2;col++){
    const base=vertices.length/3
    for(let corner=0;corner<6;corner++){
      const angle=(corner+0.5)*Math.PI/3
      for(const [size,push] of [[1,0.006],[0.851,0.0068],[0.851,0.001]]){
        const along=(col+0.5+(row%2)*0.5+Math.cos(angle)*size/Math.sqrt(3))/columns
        const ratio=(row+(1+Math.sin(angle)*size)/1.5)/(rows+1/3)
        vertices.push(...surface(Math.max(0,Math.min(1,along)),ratio,push))
      }
      for(let layer=0;layer<2;layer++){
        const current=base+3*corner+layer,next=base+3*((corner+1)%6)+layer
        indices.push(current,next,current+1,current+1,next,next+1)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals()
  parent.add(new T.Mesh(geometry,material))
}

function ovalBadge({line,trim},white,badge){
  const letters={
    B:[[0,0,0,1,0.78,1,1,0.78,0.78,0.5,0,0.5],[0.78,0.5,1,0.25,0.78,0,0,0]],
    U:[[0,1,0,0.2,0.2,0,0.8,0,1,0.2,1,1]],
    G:[[1,0.85,0.8,1,0.2,1,0,0.8,0,0.2,0.2,0,1,0,1,0.5,0.55,0.5]],
    A:[[0,0,0.5,1,1,0],[0.22,0.42,0.78,0.42]],
    T:[[0,1,1,1],[0.5,1,0.5,0]],I:[[0.5,1,0.5,0]]
  }
  const lettering='BUGATTI'
  for(let index=0;index<lettering.length;index++){
    const point=(across,level)=>{
      const offset=(3-index)*0.011+0.007*(0.5-across)
      return [offset,badge[1]-0.005+level*0.01,badge[2]-0.021+offset**2*2.017]
    }
    for(const path of letters[lettering[index]])for(let vertex=2;vertex<path.length;vertex+=2){
      line(white,0.00081,point(path[vertex-2],path[vertex-1]),point(path[vertex],path[vertex+1]))
    }
  }
  trim(white,0.00081,around=>[0.049*Math.cos(2*Math.PI*around),badge[1]+0.022*Math.sin(2*Math.PI*around),badge[2]-0.015],44)
}

function chironCabin(kit,{black,clear,white,roof,pillar}){
  const {grid,trim,path,line,oval,block,border,carbon,grate,inlet,lens}=kit
  const leather=steel(0x986341,0.053,0.603),stitch=steel(0xddbb86,0.091,0.492),graphite=steel(0x27262b,0.08,0.686)
  const section=[
    [0.261,0.246,0.135,0.176],[0.415,0.238,0.142,0.166],[0.545,0.224,0.171,0.108],
    [0.716,0.248,0.211,0.092],[0.793,0.218,0.237,0.068],[0.863,0.145,0.268,0.031],
    [0.956,0.142,0.301,0.042],[1.024,0.129,0.329,0.036],[1.061,0.09,0.341,0.024],[1.073,0.045,0.347,0.012]
  ]
  block(inlet,[0,0.182,-0.135],[1.439,0.048,1.525])
  for(const side of [-1,1]){
    const lining=(along,ratio)=>{
      const depth=mix(cowl,rearWall,along)
      const point=blend([side*0.678,0.203,depth],pillar(side,depth,1,-0.008),ratio)
      point[0]-=side*(0.041*wave(ratio)+0.081*wave(along)*hump((ratio-0.64)*12))
      return point
    }
    grid(graphite,34,23,lining)
    for(const edge of [0,1])grid(graphite,12,11,(along,ratio)=>{
      const point=lining(edge,ratio);point[0]*=along;return point
    })
    grid(graphite,22,12,(along,ratio)=>{
      const point=pillar(side,rearWall,ratio);point[0]*=along
      point[1]+=0.048*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    trim(leather,0.022,along=>lining(along,0.935),34)
    trim(clear,0.004,along=>lining(along,0.886),31)
    trim(leather,0.024,along=>lining(0.138+0.714*along,0.641),23)
    trim(clear,0.008,along=>lining(0.272+0.198*along,0.731+0.064*wave(along)),16)
    const center=side*0.354
    const seat=(along,ratio,lift=0)=>{
      const across=2*along-1,level=0.261+0.812*ratio
      const thickness=0.039*hump((Math.abs(across)-0.836)*8)+0.014*wave(along)
      return [center+across*at(section,level,1),level,at(section,level,2)-across**4*at(section,level,3)-thickness-lift]
    }
    grid(leather,34,49,seat);border(graphite,0.012,seat,24,38)
    const pad=(along,ratio)=>seat(0.202+0.596*along,0.082+0.563*ratio,0.013+0.023*wave(along)*wave(ratio)+0.004*wave(along*8)**2)
    grid(graphite,48,21,pad);border(leather,0.007,pad,23,16)
    for(const edge of [-1,1]){
      for(const offset of [0.392,0.413])trim(stitch,0.0015,ratio=>seat(0.5+offset*edge,0.11+0.848*ratio,0.003),34)
      trim(leather,0.009,ratio=>seat(0.5+0.316*edge,0.088+0.583*ratio,0.007),28)
    }
    const head=(along,ratio)=>seat(0.098+0.804*along,0.749+0.216*ratio,0.021+0.028*wave(along)*wave(ratio))
    grid(leather,19,16,head);border(stitch,0.002,head,16,12)
    const cushion=(along,ratio)=>[center+0.245*(2*along-1),0.271+0.073*ratio+0.116*(2*along-1)**4+0.014*wave(along),0.155-0.458*ratio]
    grid(leather,24,15,cushion);border(graphite,0.011,cushion,19,13)
    trim(stitch,0.002,along=>cushion(along,0.94),19)
    const strap=(along,ratio)=>[side*(0.631+0.051*along-0.519*ratio),0.883-0.541*ratio,0.351-0.402*ratio-0.138*wave(ratio)]
    grid(inlet,4,24,strap);trim(grate,0.0018,ratio=>strap(0.075,ratio),22)
    block(clear,strap(0.5,1),[0.042,0.037,0.022])
    const dash=(along,ratio)=>[side*0.755*along,0.684+0.056*wave(ratio)-0.036*along**4+0.041*hump((along-0.469)*4.618),-0.861+0.427*ratio-0.071*along**4]
    grid(graphite,29,18,dash)
    grid(leather,29,12,(along,ratio)=>{
      const point=dash(along,1);point[1]-=0.183*ratio;point[2]-=0.078*ratio**2;return point
    })
    trim(clear,0.005,along=>dash(along,1),28)
    trim(stitch,0.002,along=>dash(along,0.942),29)
    const vent=around=>[0.637*side+0.061*Math.cos(around*Math.PI*2),0.662+0.047*Math.sin(around*Math.PI*2),-0.456]
    trim(clear,0.005,vent,24)
    oval(inlet,[0.637*side,0.662,-0.459],[0.061,0.047,0.009])
    for(let wing=-2;wing<=2;wing++)block(grate,[0.637*side,0.662+0.014*wing,-0.45],[0.114-0.007*wing**2,0.005,0.008])
  }
  const arch=[[0,0.439,-0.244],[0,0.454,0.232],[0,0.538,0.432],[0,0.772,0.518],[0,1.017,0.401],[0,1.139,0.183],roof(1,-0.194,0,-0.025)]
  path(graphite,0.031,arch,55)
  for(const side of [-1,1])path(clear,0.006,arch.map(([,height,depth])=>[0.029*side,height,depth]),54)
  block(graphite,[0,0.314,-0.033],[0.169,0.24,0.861])
  block(leather,[0,0.429,0.111],[0.151,0.047,0.414])
  block(carbon,[0,0.561,-0.355],[0.112,0.317,0.053]).rotation.x=-0.306
  for(let index=0;index<4;index++){
    const height=0.663-0.061*index,depth=-0.349+0.019*index
    oval(clear,[0,height,depth],[0.027,0.027,0.016]);oval(inlet,[0,height,depth+0.008],[0.022,0.022,0.012])
    block(white,[0,height+0.016,depth+0.018],[0.003,0.007,0.002])
  }
  line(clear,0.014,[0,0.427,-0.199],[0,0.547,-0.179]);oval(leather,[0,0.553,-0.178],[0.032,0.041,0.043])
  const hub=[-0.354,0.649,-0.279]
  const rim=around=>{
    const angle=2*Math.PI*around,vertical=Math.max(-0.878,Math.cos(angle))
    return [hub[0]+0.174*Math.sin(angle),hub[1]+0.169*vertical,hub[2]-0.043*vertical]
  }
  line(black,0.042,hub,[-0.354,0.604,-0.525])
  const finishWheel=kit.steering(hub,0.043/0.169)
  oval(graphite,hub,[0.072,0.068,0.044])
  trim(leather,0.018,rim,56)
  for(const side of [-1,1]){
    line(carbon,0.021,hub,rim(0.258*side))
    line(clear,0.009,hub,rim(0.452*side))
    trim(graphite,0.019,along=>rim(side*(0.144+0.21*along)),18)
    oval(clear,[-0.354+side*0.113,0.645,-0.254],[0.021,0.019,0.009])
    path(clear,0.009,[[-0.354+0.128*side,0.57,-0.313],[-0.354+0.146*side,0.654,-0.327],[-0.354+0.106*side,0.767,-0.354]],15)
  }
  finishWheel()
  oval(graphite,[-0.354,0.721,-0.467],[0.212,0.093,0.096])
  oval(lens,[-0.354,0.709,-0.388],[0.177,0.069,0.034])
  oval(inlet,[-0.354,0.708,-0.369],[0.065,0.065,0.02])
  const gauge=(around,size)=>[-0.354+size*Math.sin(around*2*Math.PI),0.709+size*Math.cos(around*2*Math.PI),-0.348]
  trim(clear,0.004,along=>gauge(along,0.065),39)
  for(let mark=-12;mark<=12;mark++)line(white,0.001,gauge(mark/32,0.058),gauge(mark/32,mark%3===0?0.047:0.053))
  kit.pointer(steel(0xe92526,0.182,0.336),gauge(0,0),0.047,0.75,500)
  line(black,0.007,roof(1,-0.311,0,-0.01),[0,1.056,-0.438]);oval(black,[0,1.056,-0.437],[0.123,0.037,0.014]);oval(clear,[0,1.056,-0.429],[0.116,0.031,0.009])
}
