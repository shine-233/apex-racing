import {Group,Vector3} from 'three'
import {coachkit,steel,mix,hump,wave,ease,blend,at,mirrorMount,engineBank,marking,honeycomb,roadWindow,coveredProjector,lampGlass,lampHousing,roundGrid,tailVane} from './coachkit.js'

const body=[
  [-2.304,0.881,0.426,0.461,0.046],[-2.216,0.922,0.497,0.558,0.061],[-1.967,0.959,0.56,0.713,0.069],
  [-1.714,0.993,0.589,0.804,0.07],[-1.393,1.001,0.657,0.851,0.076],[-1.095,0.976,0.699,0.808,0.068],
  [-0.814,0.939,0.734,0.749,0.069],[-0.318,0.898,0.756,0.739,0.069],[0.186,0.902,0.748,0.738,0.071],
  [0.659,0.955,0.771,0.792,0.074],[1.043,1.003,0.789,0.869,0.069],[1.404,1.018,0.827,0.913,0.076],
  [1.773,0.998,0.842,0.91,0.088],[2.016,0.961,0.827,0.883,0.091],[2.283,0.878,0.803,0.852,0.077]
]
const canopy=[
  [-1.294,0.631,0.687],[-1.062,0.788,0.659],[-0.738,0.968,0.599],[-0.492,1.083,0.548],[-0.275,1.147,0.514],
  [-0.033,1.165,0.507],[0.245,1.15,0.518],[0.537,1.087,0.523],[0.897,1.007,0.509],[1.296,0.914,0.47],
  [1.651,0.852,0.449],[1.908,0.826,0.411]
]
const cowl=-0.883,divider=0.53
const reach=depth=>0.889-0.184*ease((depth-0.452)/0.91)
const sideUV=(along,ratio)=>[mix(-0.298-0.806*ratio+0.048*ratio**7,0.331+0.477*ratio-0.087*ratio**6,along),mix(0.068,0.963-0.126*along**6,ratio)]
function bindPanels(panels){
  return (speed,steer,brake,clock)=>{
    const load=ease((speed-11)/19),turn=Math.tanh(steer*speed*0.32)
    for(const panel of panels){
      const {hinge,side,front,axis}=panel
      const target=load*((front?0.056:0.081)+(brake?(front?0.246:0.282):0)+0.165*Math.max(0,turn*side))
      const elapsed=clock-panel.lastTime
      panel.lastTime=clock
      panel.angle=elapsed>0&&elapsed<0.23&&speed>1?mix(panel.angle,target,1-Math.exp(-elapsed*12)):target
      if(panel.angle!==panel.applied){
        hinge.quaternion.setFromAxisAngle(axis,-panel.angle)
        panel.applied=panel.angle
      }
    }
  }
}
function aeroPanels(parent,kit){
  const {grid,trim,border,carbon,grate}=kit
  const panels=[]
  parent.userData.cornerAero={
    panels,bind:bindPanels,update:bindPanels(panels),
    mount({fixed,forward,rear}){
      const adjust=point=>{
        const position=new Vector3(...point)
        if(position.z>fixed)position.z=fixed+(position.z-fixed)*rear
        if(position.z<-fixed)position.z=-fixed+(position.z+fixed)*forward
        return position
      }
      for(const panel of panels){
        const {hinge,parts,shape,side}=panel
        hinge.position.copy(adjust(shape(0,0)))
        panel.axis=adjust(shape(1,0)).sub(hinge.position).normalize().multiplyScalar(side)
        for(const part of parts){
          part.position.sub(hinge.position)
          hinge.add(part)
        }
        parent.add(hinge)
        delete panel.parts
        delete panel.shape
      }
    }
  }
  return (side,front,shape)=>{
    grid(grate,26,8,(along,ratio)=>shape(along,ratio,0.006))
    const first=parent.children.length
    grid(carbon,37,13,shape)
    border(carbon,0.004,shape,33,11)
    grid(grate,35,9,(along,ratio)=>shape(along,ratio,0.005))
    for(const edge of [0,1])grid(carbon,25,2,(along,ratio)=>shape(along,edge,ratio*0.005))
    trim(grate,0.0025,along=>shape(along,0.944),29)
    panels.push({hinge:new Group(),shape,parts:parent.children.slice(first),side,front,angle:0,lastTime:0})
  }
}
export function huayra(config){
  const {paint,black,glass,silver,red,white,low}=config
  const kit=coachkit(config,{body,floor:0.103,front:0.214,back:0.147,
    opening:depth=>low?0:mix(reach(depth),0.495,ease((depth-divider)/0.084))*ease((depth-cowl+0.081)/0.081)*ease((1.542-depth)/0.073),
    glazing:{windowUV:sideUV,columns:62,rows:24,road:true,sensors:false,engineCover:true,color:0x173340,opacity:0.39,metalness:0.36,roughness:0.083},
    crease:(depth,ratio)=>-0.026*hump((ratio-0.496)*11)*hump((depth+1.581)/0.611)+0.016*hump((ratio-0.881)*17)*hump((depth-1.253)/0.799),
    scallop:(depth,level)=>hump(depth/1.038)*(-0.048*hump((level-0.388-0.138*depth)*7.313)+0.029*hump((level-0.222-0.067*depth)*13.654)),
    fascia:(end,level,ratio)=>end<0?0.062*hump(ratio*5.16)-0.056*hump((level-0.255)*11):-0.067*hump((level-0.186)*7)-0.019*hump((level-0.642)*11),
    bumperShape(point,depth,ratio){
      const rear=depth>0
      const turn=rear?ease((depth-1.83)/0.453):ease((-depth-1.842)/0.462)
      const radius=turn*ease(((rear?0.494:0.376)-point[1])/(rear?0.391:0.273))
      point[0]*=1-0.042*radius**3
      point[1]+=0.031*ratio**5*radius**3
      point[2]+=radius**2*(rear?-0.074:0.064)
      return point
    }
  })
  const {carbon,inlet,grate,lens,grid,trim,path,oval,border,outlet,cap,wall,face,cabin,nose}=kit
  const garnet=low?null:lampGlass(0xb51227,.161)
  const addPanel=low?null:aeroPanels(config.parent,kit)
  const ruby=steel(0x760719,0.518,0.149),brass=steel(0xb88758,0.734,0.19),blue=steel(0x225d9a,0.462,0.196)
  const {pillar,roof,doorJoints}=cabin(canopy,[[-1.294,-1.147,black],[-1.147,-0.366,glass],[-0.366,-0.315,black],[-0.315,0.554,carbon],[0.554,1.483,glass],[1.483,1.908,carbon]],depth=>0.232*hump((depth+1.136)*2.32)-0.081*hump((depth-1.361)*2.088),reach,0.059)
  const frames=roadWindow(config,sideUV,62,24)
  frames.frame(kit,pillar)
  const amber=steel(0xd68227,0.237,0.138)
  const glassCap=steel(0x57788c,0.431,0.058)
  glassCap.transparent=true;glassCap.opacity=0.223;glassCap.depthWrite=false;glassCap.forceSinglePass=true
  const reflective=steel(0xabc4cc,0.955,0.071)
  const noseDuct=(along,ratio,push=0)=>{
    const across=2*along-1,reach=0.934-0.075*ratio**5
    return face(-1,across*reach,mix(0.115+0.041*across**6,0.349-0.025*across**6,ratio),0.012+push)
  }
  grid(inlet,83,19,noseDuct)
  border(carbon,0.005,noseDuct,73,14)
  trim(carbon,0.017,along=>noseDuct(along,0,0.037),56)
  const rear=(along,ratio,push=0)=>face(1,(2*along-1)*(0.791-0.023*ratio),0.308+0.404*ratio,0.011+push)
  grid(carbon,75,29,rear);border(carbon,0.008,rear,67,27)
  const hub=(along,ratio,push=0)=>face(1,(2*along-1)*(0.139+0.019*ratio),0.552+0.232*ratio,0.023+push)
  grid(inlet,27,13,hub);border(carbon,0.006,hub,26,12)
  const trimRing=(angle,ratio,push=0)=>face(1,0.149*ratio*Math.cos(angle*2*Math.PI),0.526+0.023*ratio*Math.sin(angle*2*Math.PI),0.028+push)
  grid(black,42,6,trimRing);trim(silver,0.002,angle=>trimRing(angle,1),42)
  if(!low)marking(grid,silver,'PAGANI',(along,ratio)=>face(1,0.201*(along-0.5),0.535-0.018*ratio,0.031))
  const netting=honeycomb()
  const spoiler=(along,ratio)=>{
    const across=2*along-1
    return [0.771*across,1.013+0.038*ratio+0.021*across**4-0.016*wave(ratio),1.994+0.231*ratio-0.078*across**2]
  }
  grid(carbon,59,13,spoiler);border(carbon,0.012,spoiler,57,11)
  grid(carbon,59,9,(along,ratio)=>{const point=spoiler(along,ratio);point[1]-=0.015+0.022*wave(ratio);return point})
  trim(red,0.006,along=>{const point=spoiler(0.391+0.218*along,1);point[2]+=0.011;return point},26)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...sideUV(along,ratio),low?0.011:0)
    grid(glass,62,24,window);border(black,0.012,window,54,22)
    frames.post(kit,pillar,side,0.259,0.461,0.024)
    trim(paint,0.016,along=>roof(side,mix(-1.133,0.58,along),0.996,0.004),45)
    trim(black,0.006,along=>roof(side,mix(-1.083,-0.371,along),0.952,0.003),24)
    trim(blue,0.007,along=>roof(side,mix(-0.293,1.747,along),0.417,0.004),54)
    if(!low){
      trim(black,0.003,along=>roof(side,mix(-0.315,0.342,along),0.441,0.002),29)
      trim(black,0.003,across=>roof(side,0.342-0.083*ease(across),0.441+0.559*across,0.002),22)
      trim(black,0.003,across=>roof(side,-0.315+0.017*across,0.441+0.559*across,0.002),22)
      for(const depth of [-0.185,0.199]){
        const hinge=(along,across)=>roof(side,depth+0.076*along,0.424+0.039*across,0.005+0.004*wave(across))
        grid(grate,14,8,hinge)
        for(const along of [0.23,0.77])trim(black,0.0012,across=>hinge(along,across),9)
      }
    }
    const mirrorBase=cap(side,-0.923,0.911,0.007)
    mirrorMount(config.parent,side,mirrorBase,[1.078*side,0.961,-0.934],[1.076*side,0.959,-0.824],0.069,0.049,{lean:-0.39,elbow:[1.049*side,0.882,-0.971],support:[1.079*side,0.933,-0.939]})
    path(paint,0.014,[mirrorBase,[0.966*side,0.779,-0.932],[1.049*side,0.882,-0.971],[1.079*side,0.933,-0.939]],21)
    const mirror=(angle,scale,depth)=>{
      const across=Math.cos(angle*2*Math.PI),rise=Math.sin(angle*2*Math.PI)
      const reach=0.082*across*scale
      return [side*(1.076+reach),0.959+0.057*rise*scale*(1-0.27*across)-0.39*reach,-0.824+depth+0.173*reach]
    }
    roundGrid(grid,paint,44,24,(angle,ratio)=>mirror(angle,Math.sin(ratio*1.81),-0.204+0.194*ratio**1.586),true).name='pod-shell'
    roundGrid(grid,carbon,44,9,(angle,ratio)=>mirror(angle,mix(Math.sin(1.81),0.843,ratio),-0.01+0.007*ratio+0.005*wave(ratio))).name='pod-seal'
    roundGrid(grid,reflective,44,9,(angle,ratio)=>mirror(angle,0.843*ratio,-0.003*ratio**2),true).name='pod-pane'
    trim(black,0.002,angle=>mirror(angle,0.845,-0.002),41).name='pod-trim'
    trim(blue,0.002,angle=>mirror(angle,0.982,-0.016),37)
    const threshold=depth=>0.198+0.166*ease(((depth+0.976)/1.931-0.226)/0.733)
    doorJoints(side,depth=>threshold(depth)+0.015,[[-0.7,-0.748,-1.056,-0.005],[0.212,0.399,0.461,0.039]])
    const latch=(around,radius,lift=0)=>wall(side,0.288+0.024*radius*Math.cos(2*Math.PI*around),0.529+0.034*radius*Math.sin(2*Math.PI*around),0.005+lift)
    roundGrid(grid,black,32,5,latch,true).name='door-handle'
    trim(silver,0.002,around=>latch(around,0.847,0.002),32)
    roundGrid(grid,silver,32,6,(around,radius)=>latch(around,0.672*radius,0.005-0.004*radius**2),true)
    if(!low)trim(grate,0.0015,along=>wall(side,0.288,0.522+0.014*along,0.01),8)
    const sill=(along,ratio,push=0)=>{
      const depth=-0.976+1.931*along
      return wall(side,depth,mix(0.115,threshold(depth),ratio),0.013+0.047*(1-ratio)**2+push)
    }
    grid(carbon,68,15,sill);border(carbon,0.007,sill,52,14)
    trim(grate,0.013,along=>sill(0.582+0.413*along,0.89-0.376*ease(along*3.3),0.007),29)
    const exit=(along,ratio,push=0)=>wall(side,-0.966+along*(0.239-0.117*ratio),0.246+0.347*ratio+0.018*along,0.008+push)
    grid(grate,12,23,exit)
    grid(paint,12,24,(along,ratio)=>exit(0.269+0.731*along,ratio,0.023*(1-along)*wave(ratio)))
    trim(carbon,0.011,along=>exit(0.742*along,0.64,0.015),12)
    const scoop=(along,ratio)=>pillar(side,0.591+0.154*along+0.114*ratio,0.344+0.611*ratio,0.011+0.023*wave(along))
    grid(inlet,15,22,scoop);border(carbon,0.005,scoop,13,20)
    trim(paint,0.011,ratio=>scoop(1,ratio),18)
    const bonnet=(along,ratio,lift=0)=>cap(side,-2.215+1.089*along,ratio*(0.534+0.065*wave(along)),0.005+lift)
    grid(carbon,54,27,bonnet)
    trim(blue,0.016,along=>bonnet(along,0.138,0.003),44)
    trim(silver,0.002,along=>bonnet(along,0.18,0.002),47)
    trim(black,0.003,along=>bonnet(along,1),42)
    if(addPanel)addPanel(side,true,(along,ratio,drop=0)=>cap(side,-2.137+0.346*ratio+0.047*along**4,0.119+0.237*along+0.073*ratio,0.014+0.004*wave(along)-drop))
    for(const outer of [false,true]){
      const head=(along,ratio,lift=0)=>{
        const width=(outer?0.061:0.058)*(0.044+0.956*wave(along)**0.614)
        return cap(side,-2.201+0.389*along+(outer?0.031:0),(outer?0.791:0.641)+0.029*along+(2*ratio-1)*width,0.009+lift)
      }
      grid(lens,36,18,head).name='covered-head-bed';border(black,0.004,head,31,10)
      const dome=(along,ratio)=>.063*(wave(along)*wave(ratio))**.483
      const ring=(around,ratio,push=0)=>{
        const east=Math.cos(2*Math.PI*around)*ratio,up=Math.sin(2*Math.PI*around)*ratio
        const along=.583+.123*up,across=.5+.32*east-.049*up
        return head(along,across,.398*dome(along,across)+.006*up+push)
      }
      coveredProjector(config.parent,kit,carbon,white,ring,.041)
      const marker=(around,ratio,rise=0)=>head(0.219+0.072*Math.sin(around*2*Math.PI)*ratio,0.5+0.29*Math.cos(around*2*Math.PI)*ratio,0.005+rise)
      roundGrid(grid,outer?amber:silver,28,8,marker,true).name='covered-marker'
      trim(grate,0.002,angle=>marker(angle,1),27)
      grid(glassCap,36,18,(along,ratio)=>head(along,ratio,dome(along,ratio))).name='covered-head-cover'
    }
    oval(black,cap(side,-2.153,0.923,0.005),[0.026,0.009,0.038])
    const bridge=(along,ratio)=>noseDuct(0.5+side*(0.064+0.025*(1-along)+0.021*ratio),along,0.021+0.018*wave(ratio))
    grid(paint,24,8,bridge);border(carbon,0.002,bridge,18,6)
    const canard=(along,ratio)=>{
      const point=noseDuct(0.5+side*(0.247+0.253*along),0.376+0.059*ratio,0.035+ratio*0.079)
      point[0]+=side*0.138*along**4
      point[1]+=0.097*along**7
      point[2]+=0.183*along**5
      return point
    }
    grid(carbon,33,8,canard);border(carbon,0.006,canard,32,8)
    if(!low)for(let light=0;light<8;light++){
      const point=canard(0.095+0.068*light,1)
      point[2]-=0.007
      grid(white,11,3,(angle,ratio)=>[point[0]+0.009*ratio*Math.cos(angle*2*Math.PI),point[1]+0.004*ratio*Math.sin(angle*2*Math.PI),point[2]-0.002*(1-ratio**2)])
    }
    const bay=(along,ratio,rise=0)=>roof(side,0.646+0.803*along,0.528+ratio*0.424,(low?0.006:-0.067)+rise)
    grid(inlet,37,12,bay);border(grate,0.009,bay)
    if(low)trim(brass,0.017,along=>bay(along,0.6),24)
    else engineBank(kit,bay,{cover:grate,alloy:brass,wire:blue,lettering:'V12',side})
    if(!low)for(let slat=0;slat<8;slat++)trim(black,0.009,ratio=>roof(side,0.69+0.105*slat,0.47+0.511*ratio,0.004+0.029*wave(ratio)**0.544),21)
    const vent=(along,ratio)=>cap(side,0.887+along*0.809,0.551+0.113*along+0.124*ratio,0.009)
    grid(inlet,35,13,vent);border(carbon,0.006,vent)
    for(let slat=1;slat<13;slat++)trim(grate,0.007,ratio=>vent(slat/13,ratio),13)
    const arm=(along,ratio,push=0)=>{
      const foot=cap(side,1.857+along*0.242,0.763)
      const point=blend(foot,spoiler(side>0?1:0,along),ratio)
      point[0]+=side*(push+0.031*ratio**4-0.012*wave(ratio))
      point[1]+=0.031*ratio**5*wave(along)
      point[2]+=0.027*wave(ratio)
      return point
    }
    for(const edge of [-1,1])grid(carbon,21,17,(along,ratio)=>arm(along,ratio,0.021*edge))
    for(const edge of [0,1]){
      grid(carbon,11,21,(along,ratio)=>arm(edge,ratio,0.042*(along-0.5)))
      grid(carbon,23,9,(along,ratio)=>arm(along,edge,0.042*(ratio-0.5)))
    }
    trim(grate,0.006,along=>arm(along,0.027,0.021),18)
    if(!low)for(const bolt of [0.235,0.693])oval(silver,arm(bolt,0.917,0.022),[0.004,0.006,0.006])
    const flap=(along,ratio,drop=0)=>cap(side,1.925+0.309*ratio,0.204+0.447*along-0.053*ratio,0.011+0.012*ratio+0.005*wave(along)-drop)
    if(addPanel)addPanel(side,false,flap)
    else grid(carbon,32,8,flap)
    const grille=(along,ratio,push=0)=>{
      const extent=0.739-0.045*(2*ratio-1)**4
      const channel=mix(0.163+0.024*ratio,extent,along)
      return face(1,side*channel,mix(0.552+0.087*along**1.637,0.723-0.044*along**2,ratio),0.026+push)
    }
    grid(netting,42,13,grille);border(grate,0.006,grille,36,12)
    trim(carbon,0.013,along=>grille(along,0,0.001),39)
    if(!low){
      for(const edge of [0.096,0.867])for(const height of [0.102,0.903])oval(silver,grille(edge,height,0.004),[0.003,0.003,0.002])
      if(side===1)marking(grid,silver,'HUAYRA BC',(along,ratio)=>face(1,0.413+0.26*along-0.014*ratio,0.471+0.032*along-0.021*ratio,0.024),0.748)
    }
    const cluster=(along,ratio,push=0)=>{
      const start=0.791-0.234*ease(ratio),end=0.941+0.056*wave(ratio)
      return face(1,side*mix(start,end,along),0.588+0.236*ratio+0.022*wave(along),0.019+push)
    }
    grid(carbon,32,14,cluster);border(carbon,0.007,cluster,28,13)
    const corners=[[0.678,0.769],[0.846,0.781],[0.846,0.653]]
    for(const [across,level] of corners){
      const origin=face(1,side*across,level,0.048)
      const lamp=(around,ratio,push=0)=>{
        const east=0.057*ratio*Math.cos(2*Math.PI*around)
        return [origin[0]+side*east,level+0.057*ratio*Math.sin(2*Math.PI*around),origin[2]+push-0.264*east+0.008*(1-ratio**2)]
      }
      if(low)grid(carbon,46,7,(around,ratio)=>lamp(around,1.087-0.087*ratio,-0.081*(1-ratio)))
      else{
        const cover=(around,ratio)=>lamp(around,1.036*ratio,.013+.006*(1-ratio**2))
        const seat=(around,ratio)=>face(1,side*(across+.059*ratio*Math.cos(2*Math.PI*around)),level+.055*ratio*Math.sin(2*Math.PI*around),-.012)
        lampHousing(kit,'huayra-tail',62,16,garnet,cover,seat,{round:true,frame:grate,bead:.0023})
      }
      grid(ruby,43,8,lamp);trim(black,0.005,around=>lamp(around,1),42)
      trim(red,0.007,around=>lamp(around,0.811,0.004),42)
      grid(silver,42,6,(around,ratio)=>lamp(around,ratio*0.671,0.004+0.002*wave(around*21)**2))
      if(!low){
        for(const [row,count] of [[0,1],[0.216,6],[0.452,12]])for(let cell=0;cell<count;cell++){
          const point=lamp(cell/count,row,0.007)
          const segment=(around,ratio,push=0)=>[point[0]+ratio*0.0062*Math.cos(around*Math.PI*2),point[1]+ratio*0.0062*Math.sin(around*Math.PI*2),point[2]+push+0.002*ratio]
          grid(grate,6,2,segment)
          grid(red,6,2,(around,ratio)=>segment(around,ratio*0.62,0.001))
        }
      }
    }
    for(const level of [0.606,0.719]){
      const point=face(1,side*0.066,level,0.082)
      outlet(point,.051,.051,brass,[grate,level>.7?blue:brass,silver],.153)
    }
    const inset=(along,ratio)=>face(1,side*(0.803+0.171*along),0.266+0.161*ratio,0.013)
    grid(netting,15,9,inset);border(carbon,0.012,inset,12,9)
    const bed=(along,ratio,push=0)=>face(1,side*along,.103+ratio*(.207-.049*along**6),.016+push)
    grid(carbon,49,18,bed).name='tail-vane-bed'
    const foil=(along,ratio)=>{
      const point=face(1,side*along,0.199+0.044*along**4,0.017+0.049*ratio)
      point[1]+=0.006*wave(ratio)
      return point
    }
    grid(carbon,43,6,foil);trim(grate,0.004,along=>foil(along,1),41)
    for(const across of [.113,.306,.538,.784,.969]){
      const vane=(along,ratio)=>{
        const sweep=.026*along*(1-ratio)**3
        const rise=.029+.932*ratio+along*(across>.7?.387:.038)*ratio-.153*along*(1-ratio)**3
        return bed(across+sweep,rise,-.012+along*(.082-.038*(1-ratio)**4))
      }
      tailVane({grid,carbon,grate},vane,.008)
    }
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.637,0.313+ratio*0.132,0.038)
  grid(black,26,8,plate);border(grate,0.007,plate)
  if(!low)marking(grid,silver,'PAGANI',(along,ratio)=>face(1,0.511*(along-0.5),0.402-0.044*ratio,0.041))
  const rainLight=face(1,0,0.172,0.089)
  oval(grate,rainLight,[0.044,0.044,0.017])
  oval(red,[0,rainLight[1],rainLight[2]+0.015],[0.032,0.032,0.009])
  if(!low)huayraCabin(kit,{silver,blue,brass,roof,pillar,black,white})
}

function huayraCabin(kit,{silver,blue,brass,roof,pillar,black,white}){
  const {grid,border,trim,line,path,oval,block,grate,lens,carbon,inlet}=kit
  const leather=steel(0x643e2c,0.087,0.579),hide=steel(0x313236,0.062,0.607),piping=steel(0xc9a680,0.091,0.557)
  const profile=[
    [0.256,0.231,0.14,0.178],[0.398,0.228,0.138,0.133],[0.556,0.218,0.177,0.114],
    [0.681,0.236,0.212,0.098],[0.766,0.217,0.231,0.086],[0.842,0.134,0.263,0.038],
    [0.976,0.129,0.31,0.041],[1.021,0.103,0.331,0.021],[1.042,0.032,0.336,0.013]
  ]
  block(inlet,[0,0.164,-0.177],[1.428,0.062,1.457])
  block(inlet,[0,0.611,1.015],[0.965,0.045,1.01])
  block(carbon,[0,0.717,1.021],[0.548,0.144,0.767])
  for(const side of [-1,1]){
    const inner=(along,ratio)=>{
      const depth=mix(cowl,divider,along),point=blend([0.653*side,0.194,depth],pillar(side,depth,1,-0.004),ratio)
      point[0]-=side*(0.023*wave(ratio)+0.084*wave(along)*hump((ratio-0.652)*13));return point
    }
    grid(hide,31,22,inner)
    for(const end of [0,1])grid(inlet,11,8,(along,ratio)=>{
      const point=inner(end,ratio);point[0]*=along;return point
    })
    grid(carbon,21,11,(along,ratio)=>{
      const point=pillar(side,divider,ratio);point[0]*=along;point[1]+=0.059*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    trim(leather,0.021,along=>inner(along,0.944),32)
    trim(piping,0.002,along=>inner(along,0.885),31)
    trim(leather,0.024,along=>inner(0.223+0.574*along,0.646),21)
    trim(silver,0.009,along=>inner(0.291+0.19*along,0.707+0.102*wave(along)),15)
    const center=0.337*side
    const seat=(across,level,lift=0)=>[center+across*at(profile,level,1),level,at(profile,level,2)-across**4*at(profile,level,3)-lift]
    const shell=(along,ratio)=>seat(2*along-1,mix(0.256,1.042,ratio))
    grid(carbon,27,42,shell);border(carbon,0.013,shell,24,37)
    for(const [bottom,top,width] of [[0.304,0.504,0.621],[0.511,0.712,0.605],[0.835,1.012,0.891]]){
      const insert=(along,ratio)=>seat((2*along-1)*width*(0.873+0.127*wave(ratio)),mix(bottom,top,ratio),0.029+0.022*wave(along)*wave(ratio)+0.006*wave(along*6)**2)
      grid(leather,27,13,insert);border(hide,0.007,insert,18,12)
      for(let seam=1;seam<6;seam++)trim(piping,0.0014,ratio=>insert(seam/6,ratio),13)
    }
    for(const edge of [-1,1]){
      const wing=(along,ratio)=>seat(edge*(0.673+0.267*along),mix(0.317,0.705,ratio),0.017+0.028*wave(ratio)*wave(along))
      grid(hide,9,22,wing);border(leather,0.007,wing,8,16)
      trim(piping,0.0021,ratio=>wing(0.774,ratio),21)
      const slot=(along,ratio)=>seat(edge*(0.18+0.461*along),0.744+0.046*ratio+0.021*wave(along),0.012)
      grid(inlet,9,5,slot);border(grate,0.005,slot,9,4)
    }
    const base=(along,ratio)=>[center+(2*along-1)*0.229,0.244+0.082*ratio+0.131*(2*along-1)**4,0.103-0.407*ratio]
    grid(leather,26,17,base);border(carbon,0.012,base,19,13)
    trim(piping,0.0024,along=>base(along,0.936),22)
    const band=(along,ratio)=>[side*(0.571+0.052*along-0.472*ratio),0.856-0.523*ratio,0.289-0.345*ratio-0.125*wave(ratio)]
    grid(inlet,4,25,band);trim(grate,0.002,ratio=>band(0.129,ratio),21)
    block(silver,band(0.5,1),[0.043,0.036,0.021])
    const motor=(along,ratio)=>roof(side,0.666+0.706*along,0.061+0.416*ratio,-0.056-0.038*along+0.007*wave(ratio))
    grid(grate,24,11,motor);border(carbon,0.009,motor,21,8)
    trim(blue,0.007,along=>motor(0.048+0.893*along,0.474),23)
    for(let runner=0;runner<6;runner++){
      const pathPoint=ratio=>{
        const point=motor(0.082+0.164*runner,ratio);point[1]+=0.017*wave(ratio);return point
      }
      trim(brass,0.015,pathPoint,13)
      for(const ratio of [0.153,0.841])oval(silver,pathPoint(ratio),[0.017,0.017,0.009])
    }
    trim(carbon,0.015,along=>roof(side,0.58+0.876*along,0.49,-0.019),29)
    line(grate,0.017,[side*0.225,0.883,0.579],[-side*0.213,0.847,1.298])
  }
  const dash=(along,ratio)=>{
    const span=2*along-1
    return [0.749*span,0.671+0.046*wave(ratio)+0.042*hump((span+0.454)*5.147),-0.863+0.416*ratio-0.089*span**4]
  }
  grid(hide,51,17,dash)
  grid(leather,51,8,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.177*ratio;point[2]-=0.052*ratio**2;return point
  })
  trim(silver,0.008,along=>dash(along,1),45)
  trim(piping,0.002,along=>dash(along,0.951),43)
  for(const side of [-1,1]){
    const ring=(around,radius)=>[-0.337+0.071*side+radius*Math.sin(2*Math.PI*around),0.712+radius*Math.cos(2*Math.PI*around),-0.361]
    oval(grate,[-0.337+0.071*side,0.712,-0.43],[0.083,0.082,0.078])
    oval(inlet,ring(0,0),[0.067,0.067,0.012]);trim(silver,0.006,around=>ring(around,0.066),33)
    for(let tick=-12;tick<=12;tick++){
      const start=ring(tick/32,0.059),end=ring(tick/32,tick%3===0?0.046:0.054)
      start[2]+=0.012;end[2]+=0.012;line(white,0.00098,start,end)
    }
    const axis=ring(0,0)
    axis[2]+=0.013;kit.pointer(brass,axis,0.048,0.75,side<0?400:0)
    for(const offset of [0.062,0.647]){
      const depth=offset>0.3?-0.487:-0.403
      const rim=(around,size)=>[offset*side+size*Math.sin(around*2*Math.PI),0.685+size*Math.cos(around*2*Math.PI),depth]
      oval(inlet,rim(0,0),[0.051,0.051,0.01]);trim(silver,0.006,around=>rim(around,0.052),28)
      for(let fin=0;fin<6;fin++){
        const start=rim(fin/6,0.009),end=rim(fin/6+0.059,0.046)
        start[2]+=0.011;end[2]+=0.011;line(grate,0.003,start,end)
      }
    }
  }
  const hub=[-0.337,0.621,-0.272]
  const wheel=around=>{
    const angle=2*Math.PI*around,level=Math.max(-0.872,Math.cos(angle))
    return [hub[0]+0.172*Math.sin(angle),hub[1]+0.161*level,hub[2]-0.041*level]
  }
  line(black,0.041,hub,[-0.337,0.583,-0.495])
  const finishWheel=kit.steering(hub,0.041/0.161)
  oval(carbon,hub,[0.067,0.063,0.039])
  trim(carbon,0.016,wheel,56)
  for(const side of [-1,1]){
    trim(leather,0.019,ratio=>wheel(side*(0.135+0.214*ratio)),17)
    line(grate,0.022,hub,wheel(side*0.254));line(silver,0.012,hub,wheel(side*0.448))
    oval(silver,[-0.337+0.109*side,0.621,-0.253],[0.024,0.023,0.011])
    path(silver,0.012,[[-0.337+side*0.12,0.558,-0.306],[-0.337+side*0.135,0.633,-0.326],[-0.337+side*0.104,0.741,-0.351]],13)
  }
  finishWheel()
  block(carbon,[0,0.297,-0.041],[0.157,0.192,0.769])
  block(silver,[0,0.52,-0.368],[0.181,0.236,0.038]).rotation.x=-0.382
  block(lens,[0,0.542,-0.353],[0.146,0.101,0.012]).rotation.x=-0.382
  for(let knob=-2;knob<=2;knob++)oval(grate,[0.031*knob,0.461,-0.318],[0.011,0.013,0.014])
  for(const side of [-1,1]){
    line(silver,0.008,[side*0.047,0.41,0.011],[side*0.047,0.455,-0.26])
    line(brass,0.007,[side*0.026,0.401,0.011],[side*0.026,0.438,-0.258])
    line(grate,0.008,[side*0.047,0.41,0.011],[side*0.037,0.481,-0.099])
    oval(silver,[side*0.037,0.481,-0.099],[0.008,0.017,0.017])
  }
  line(grate,0.015,[-0.044,0.481,-0.099],[0.044,0.481,-0.099])
  line(silver,0.011,[0,0.444,-0.091],[0,0.575,-0.126]);oval(leather,[0,0.585,-0.129],[0.028,0.041,0.031])
  line(black,0.007,roof(1,-0.311,0,-0.01),[0,1.019,-0.417]);oval(black,[0,1.019,-0.417],[0.119,0.031,0.013]);oval(silver,[0,1.019,-0.408],[0.111,0.026,0.01])
}
