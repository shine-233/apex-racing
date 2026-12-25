import {BufferAttribute} from 'three'
import {coachkit,steel,mix,ease,hump,wave,at,blend,marking,wingLettering,wingEndplate,hoodCatch,hoodLouvers,towEye,roadWindow,roadHandle,honeycomb,intakeFlange,socketScrew,diffuserBlade,roofDuct,sideDuct,lampHousing,lampGlass,roundGrid} from './coachkit.js'
import {touringDriver,shoulderHarness} from './roadster.js'

const profiles={
  15:{front:0.496,deck:0.662,waist:0.819,back:0.871,hip:0.913,round:0.348,glass:[-1.054,-0.325,0.248,1.594],roof:0.549,flare:0.081,wing:0.962,leg:0.438},
  16:{front:0.605,deck:0.771,waist:0.811,back:0.828,hip:0.901,round:0.21,glass:[-0.561,0.126,0.67,1.693],roof:0.552,flare:0.114,wing:0.941,leg:0.318},
  17:{front:0.695,deck:0.79,waist:0.873,back:0.928,hip:0.926,round:0.14,glass:[-0.891,-0.163,0.553,1.574],roof:0.642,flare:0.091,wing:0.933,leg:0.364},
  18:{front:0.422,deck:0.653,waist:0.756,back:0.812,hip:0.911,round:0.266,glass:[-1.224,-0.477,0.3,1.537],roof:0.537,flare:0.117,wing:0.938,leg:0.307},
  19:{front:0.374,deck:0.599,waist:0.719,back:0.842,hip:0.889,round:0.233,glass:[-1.366,-0.421,0.231,1.307],roof:0.568,flare:0.083,wing:0.973,leg:0.291},
  20:{front:0.646,deck:0.812,waist:0.876,back:1.016,hip:0.993,round:0.164,glass:[-1.019,-0.234,0.551,1.643],roof:0.638,flare:0.074,wing:0.925,leg:0.398},
  21:{front:0.411,deck:0.631,waist:0.772,back:0.897,hip:0.913,round:0.173,glass:[-1.262,-0.37,0.362,1.553],roof:0.584,flare:0.089,wing:0.947,leg:0.346},
  22:{front:0.723,deck:0.846,waist:0.916,back:0.965,hip:0.974,round:0.127,glass:[-0.838,-0.167,0.491,1.519],roof:0.628,flare:0.083,wing:0.956,leg:0.406}
}

const optics={
  16:{start:0.434,end:0.895,lead:0.056,sweep:0.092,inner:0.073,outer:0.222,ribs:3,throat:0.236},
  17:{start:0.354,end:0.922,lead:0.012,sweep:0.061,inner:0.11,outer:0.154,ribs:4,throat:0.278},
  18:{start:0.531,end:0.92,lead:0.019,sweep:0.162,inner:0.086,outer:0.213,ribs:3,throat:0.232},
  19:{start:0.519,end:0.921,lead:0.016,sweep:0.253,inner:0.037,outer:0.233,ribs:4,throat:0.216},
  20:{start:0.609,end:0.896,lead:0.036,sweep:0.295,inner:0.174,outer:0.239,ribs:3,throat:0.282},
  21:{start:0.515,end:0.883,lead:0.072,sweep:0.316,inner:0.036,outer:0.197,ribs:4,throat:0.242},
  22:{start:0.534,end:0.961,lead:0.018,sweep:0.042,inner:0.069,outer:0.152,ribs:3,throat:0.271}
}

const fasciaProfiles={
  15:{chin:0.124,outer:0.947,splitter:0.142,corner:0.083},
  16:{chin:0.162,outer:0.902,splitter:0.113,corner:0.122},
  17:{chin:0.208,outer:0.883,splitter:0.106,corner:0.158},
  18:{chin:0.139,outer:0.928,splitter:0.151,corner:0.097},
  19:{chin:0.144,outer:0.947,splitter:0.162,corner:0.174},
  20:{chin:0.172,outer:0.911,splitter:0.103,corner:0.114},
  21:{chin:0.119,outer:0.968,splitter:0.171,corner:0.147},
  22:{chin:0.194,outer:0.897,splitter:0.117,corner:0.164}
}

const divePlanes={
  15:{start:.022,end:.037,rise:.089,base:.146,span:.068,step:.092,sweep:.048,camber:.014,tip:.019},
  16:{start:.046,end:.011,rise:.106,base:.181,span:.079,step:.105,sweep:.069,camber:.023,tip:.013},
  17:{start:.018,end:.008,rise:.117,base:.161,span:.072,step:.091,sweep:.046,camber:.017,tip:.028},
  18:{start:.029,end:.016,rise:.082,base:.148,span:.087,step:.071,sweep:.064,camber:.021,tip:.017},
  19:{start:.046,end:.009,rise:.079,base:.132,span:.083,step:.083,sweep:.071,camber:.013,tip:.032},
  20:{start:.037,end:.021,rise:.119,base:.174,span:.077,step:.119,sweep:.061,camber:.016,tip:.023},
  21:{start:.026,end:.034,rise:.093,base:.144,span:.067,step:.079,sweep:.051,camber:.024,tip:.026},
  22:{start:.058,end:.014,rise:.124,base:.187,span:.079,step:.116,sweep:.043,camber:.027,tip:.031}
}

function frontCanards(kit,id,axle,side,low){
  const {nose,wall,grid,carbon,grate}=kit
  const {start,end,rise,base,span,step,sweep,camber,tip}=divePlanes[id]
  for(const layer of [0,1]){
    const lead=nose+start+layer*.054,trail=-axle-.439-end-layer*.018
    const section=(along,across,under)=>{
      const width=span*(1-layer*.143)*(.522+.386*wave(along)+.272*along)
      const lift=rise*along-camber*wave(along)+tip*across**2*(.48+.52*along)
      const thickness=.0035+.007*wave(along)*(1-.71*across)
      const point=wall(side,mix(lead,trail,along),base+layer*step+lift-under*thickness,-.012+(.012+width)*across)
      point[2]+=across*(.018*along**4-sweep*(1-along)**2)
      return point
    }
    for(const edge of [0,1]){
      grid(carbon,24,8,(along,across)=>section(along,across,edge)).name=edge?'gt-dive-bottom':'gt-dive-top'
      grid(carbon,3,8,(under,across)=>section(edge,across,under)).name='gt-dive-end'
    }
    grid(grate,24,3,(along,under)=>section(along,1,under)).name='gt-dive-tip'
    if(!low)grid(grate,24,3,(along,under)=>section(along,0,under)).name='gt-dive-root'
  }
}

function closeLightGuide(grid,mesh){
  const {geometry,material}=mesh
  const {radialSegments,tubularSegments,path}=geometry.parameters
  const {position}=geometry.attributes
  for(const end of [0,1]){
    const center=path.getPointAt(end).toArray()
    const start=end*tubularSegments*(radialSegments+1)
    roundGrid(grid,material,radialSegments,1,(around,radius)=>{
      const index=start+Math.round(around*radialSegments)
      return radius?[position.getX(index),position.getY(index),position.getZ(index)]:center
    },true).name='gt-guide-cap'
  }
}

const rearFoils={
  15:{chord:0.328,sweep:0.022,tip:0.004,rise:0.063,camber:0.028,skirt:0.134,rake:0.032,swan:true},
  16:{chord:0.317,sweep:0.014,tip:0.011,rise:0.053,camber:0.024,skirt:0.098,rake:0.061},
  17:{chord:0.339,sweep:0.037,tip:0.008,rise:0.058,camber:0.031,skirt:0.148,rake:0.046},
  18:{chord:0.351,sweep:0.058,tip:0.013,rise:0.054,camber:0.026,skirt:0.117,rake:0.073,swan:true},
  19:{chord:0.304,sweep:0.047,tip:0.007,rise:0.059,camber:0.024,skirt:0.139,rake:0.019},
  20:{chord:0.363,sweep:0.009,tip:0.002,rise:0.066,camber:0.032,skirt:0.163,rake:0.026},
  21:{chord:0.321,sweep:0.063,tip:0.015,rise:0.051,camber:0.025,skirt:0.111,rake:0.057},
  22:{chord:0.347,sweep:0.029,tip:0.006,rise:0.062,camber:0.029,skirt:0.157,rake:0.082,swan:true}
}

export function gtclass(config){
  const {parent,car,paint,black,glass,white,silver,red,low}=config
  const {id,base,height,width,length}=car,axle=base/2,half=width/2,nose=-length/2+0.128,tail=length/2-0.094
  const {front,deck,waist,back,hip,round,glass:stages,roof:top,flare,wing,leg}=profiles[id]
  const [screen,header,corner,hatch]=stages,mid=[18,19,21].includes(id),fastback=[15,16,22].includes(id)
  const cowl=screen+0.257,firewall=corner+(mid?0.267:0.449)
  const reach=depth=>0.884-0.145*ease((depth-corner)/1.063)
  const windowUV=(along,ratio)=>[mix(header+0.028-(header-screen-0.181)*ratio+0.032*ratio**7,corner+0.411*ratio-0.028*ratio**5,along),0.057+0.907*ratio-0.121*along**6*ratio]
  const fasciaProfile=fasciaProfiles[id]
  const frontHalf=id===15?2.039/2:half,rearHalf=id===15?2.05/2:half
  const body=[
    [nose,half-0.082,front,front+0.032,0.051],[nose+0.15,half-0.047,mix(front,deck,0.325),mix(front,0.84,0.365),0.066],
    [-axle-0.423,frontHalf-0.014,mix(front,deck,0.732),Math.max(0.754,deck+0.04),0.087],[-axle,frontHalf,deck,Math.max(0.838,deck+0.074),0.065],
    [-axle+0.36,frontHalf-0.026,mix(deck,waist,0.44),Math.max(0.792,mix(deck,waist,0.64)),0.078],[-0.626,half-flare,mix(deck,waist,0.736),waist-0.019,0.079],
    [-0.179,half-flare-0.014,waist,waist,0.082],[0.442,half-flare+0.014,mix(waist,back,0.207),mix(waist,hip,0.256),0.083],
    [axle-0.399,rearHalf-0.037,mix(waist,back,0.482),mix(waist,hip,0.85),0.095],[axle,rearHalf,mix(waist,back,0.715),hip,0.074],
    [axle+0.39,rearHalf-0.014,mix(waist,back,0.962),mix(hip,back,0.315),0.086],[tail-0.119,half-0.072,back+0.009,back+0.014,0.079],
    [tail,half-0.096,back,back-0.015,0.052]
  ]
  const kit=coachkit(config,{body,floor:0.081,front:round,back:round*0.653,frontLip:false,
    opening:depth=>low?0:reach(depth)*ease((depth-cowl+0.093)/0.093)*ease((firewall-depth+0.102)/0.102),
    glazing:{windowUV,columns:53,rows:22,road:true,sensors:false,heatedRear:false,color:0x203744,opacity:0.389,metalness:0.35,roughness:0.098},
    crease:(depth,ratio)=>{
      const channel=hump((depth+axle)/(mid?0.586:0.733)),ridge=0.384+0.066*(depth+axle)
      const bonnet=channel*((mid?0.027:0.016)*hump((ratio-ridge)/0.046)-(mid?0.074:0.038)*hump((ratio-ridge-0.124)/0.119))
      const rise=0.018*hump((depth-axle)/0.576)*hump((ratio-0.762)/0.132)
      const lip=(id===15?0.036:id===22?0.057:0.021)*hump((depth-tail+0.062)/0.091)*(1-ratio**4)
      return bonnet+rise+lip+0.009*hump((ratio-0.797)/0.047)
    },
    scallop:(depth,level)=>{
      const doors=hump(depth/0.771),hipLine=waist-0.198+depth*(mid?0.092:0.053)
      const recess=-(mid?0.113:0.058)*hump((level-0.359-(mid?0.154:0.053)*depth)/0.186)
      const roll=0.026*hump((level-hipLine)/0.041)-0.024*hump((level-hipLine+0.079)/0.051)
      const rearCorner=hump((depth-tail)/0.492)*(-0.081*hump((level-0.234)/0.167)+0.025*hump((level-back+0.224)/0.061))
      const frontCorner=hump((depth-nose)/0.392)*(-0.048*hump((level-0.306)/0.128)+0.029*hump((level-0.153)/0.041))
      const archReturn=id===15?0.015*hump((Math.abs(depth)-axle)/0.308):0
      return doors*(recess+roll)+rearCorner+frontCorner-archReturn
    },
    fascia:(end,level,ratio)=>end<0
      ?-0.061*hump((level-(fasciaProfile.chin+0.079))/0.159)+fasciaProfile.corner*hump((ratio-0.58)/0.258)
      :-0.072*hump((level-(back-0.327))/0.189)
  })
  const {carbon,inlet,grate,lens,grid,line,path,trim,oval,block,border,duct,outlet,cap,wall,face,cabin,mirror}=kit
  const fastener=socketScrew(grid,silver,grate,inlet)
  const wrapsNose=[17,20,22].includes(id)
  const eyeCover=low?null:lampGlass(0xbad1df,.218)
  const projector=(surface,along,ratio,horizontal,vertical,lift=0.004)=>{
    kit.headlamp((around,reach,rise=0)=>{
      const angle=around*Math.PI*2
      return surface(along+horizontal*reach*Math.cos(angle),ratio+vertical*reach*Math.sin(angle),lift+rise)
    },white,false,eyeCover?lift+.001:0)
  }
  const amber=steel(0xfbd737,0.32,0.199),ruby=steel(0x6d0213,0.462,0.163),steelBlue=steel(0x215ac6),skyBlue=steel(0x31b6e8)
  const lowRoof=height-(id===19?0.053:0.002),span=corner-header
  const canopy=[
    [screen,kit.deck(screen,0)-0.019,top+0.108],[mix(screen,header,0.494),mix(kit.deck(screen,0),lowRoof,0.599),top+0.051],
    [header,lowRoof-0.055,top+0.006],[header+span*0.455,lowRoof,top],[corner,lowRoof-0.022,top-0.011],
    [mix(corner,hatch,0.393),mix(lowRoof,back,fastback?0.281:0.426),top-0.019],[hatch,kit.deck(hatch,0)-0.016,top+0.018]
  ]
  const {roof,pillar,doorJoints}=cabin(canopy,[[screen,screen+0.07,black],[screen+0.07,header,glass],[header,corner,paint],[corner,hatch,mid?carbon:glass]],depth=>0.177*hump((depth-screen)/0.519)-0.123*hump((depth-hatch)/0.491),reach,0.052)
  const frames=roadWindow(config,windowUV,53,22)
  frames.frame(kit,pillar)
  const upperPost=windowUV(mid?0.836:0.767,0)[0],lowerPost=windowUV(mid?0.803:0.693,1)[0]
  const sill=depth=>0.192+0.107*((depth+axle-0.405)/(base-0.812))**8
  const ductStart=ratio=>id===21?0.064+0.394*ratio:id===19?0.185+0.276*ratio:id===18?0.469+0.207*ratio**2:0.362+0.183*ratio
  const ventEnd=ratio=>-axle+(id===16?0.838:id===20?0.702:id===15?0.513:0.622)+(id===15?0.021:0.091)*ratio
  if(!low)gtCabin(kit,{parent,roof,pillar,black,silver,amber,ruby,skyBlue,mid,cowl,firewall,header,corner,hatch,lowRoof,waist,id})
  if(id===19)roofDuct(kit,roof,low,{start:header+.263,length:.738,width:.251,height:.05,power:2,taper:-.286,paint:carbon,accent:ruby,ribs:[.5]})
  const splitter=(along,ratio)=>{
    const across=2*along-1,point=face(-1,across,0.068+0.013*ratio+0.013*across**8,0.137-0.36*ratio)
    point[0]+=across*fasciaProfile.splitter
    point[1]-=fasciaProfile.chin*0.088*ratio**2
    return point
  }
  // Keep the mounting foot on a sampled row with matching columns at both detail levels.
  const splitterTop=grid(carbon,78,low?8:9,splitter)
  splitterTop.name='gt-splitter-top'
  const margin=(low?1:3)/(splitterTop.geometry.userData.gridColumns-1)
  grid(carbon,72,3,(along,ratio)=>{
    const foot=splitter(mix(margin,1-margin,along),1/3)
    const bumper=face(-1,2*along-1,.084,-.003)
    return blend(foot,bumper,ratio)
  }).name='gt-splitter-seat'
  if(low)border(carbon,.011,splitter,69,12)
  else{
    const underside=(along,ratio)=>{
      const point=splitter(along,ratio)
      point[1]-=.012+.004*wave(ratio)
      return point
    }
    const rim=(along,ratio,depth)=>{
      const point=blend(splitter(along,ratio),underside(along,ratio),depth)
      point[0]+=(2*along-1)*.004*wave(depth)*wave(ratio)
      point[2]+=mix(-.006,.002,ratio)*wave(depth)
      return point
    }
    grid(carbon,78,9,underside).name='gt-splitter-bottom'
    for(const edge of [0,1]){
      grid(carbon,78,4,(along,depth)=>rim(along,edge,depth)).name='gt-splitter-lip'
      grid(grate,4,9,(depth,ratio)=>rim(edge,ratio,depth)).name='gt-splitter-edge'
    }
  }
  const intake=(along,ratio,push=0)=>{
    const across=2*along-1
    const width=id===16?0.735-0.154*ratio:id===22?0.716-0.093*ratio:id===17?0.481+0.224*ratio:id===20?0.619+0.136*ratio:0.527+0.193*ratio
    const top=id===16||id===22?front-0.081:Math.min(0.386,front-0.073)
    return face(-1,across*(width-0.031*(1-wave(ratio))**4),mix(fasciaProfile.chin,top,ratio)+0.016*across**4,0.021+push)
  }
  const meshSize=[58,54,51,67,62,49,61,57][id-15]
  const netting=low?inlet:honeycomb(meshSize)
  netting.userData.panelFollower=true
  const sideNet=low?inlet:honeycomb(meshSize*1.19,'zy')
  sideNet.userData.panelFollower=true
  function sideVent(side,profile,rear,blades,tilt){
    const cols=rear?34:18,rows=rear?26:21
    const mouth=(along,ratio,reach)=>{
      const inset=.023*(1-reach),across=mix(inset,1-inset,along),up=mix(inset,1-inset,ratio)
      const [depth,height,flare]=profile(across,up)
      return wall(side,depth,height,mix(.017+flare*.076,.024+flare,reach)+.002*wave(reach))
    }
    const patch=(name,...args)=>{
      const mesh=grid(...args)
      mesh.name='gt-vent-'+name
    }
    const shoulder=(lip,edge,vertical,along,ratio)=>{
      const reach=rear&&vertical&&edge?.015+.053*wave(along):.015
      const taper=.015*(along**12-(1-along)**12)
      const base=wall(side,lip[2]+(vertical?reach*(2*edge-1):taper),lip[1]+(vertical?taper:reach*(2*edge-1)),-.004)
      const point=blend(lip,base,ease(ratio))
      point[0]+=side*.003*wave(ratio)
      return point
    }
    sideDuct(kit,'gt-vent-',cols,rows,sideNet,mouth,shoulder,edge=>rear&&id!==19&&edge?paint:carbon)
    for(const [index,level] of blades.entries()){
      const foil=(along,ratio,face=0)=>{
        const center=level+tilt*along
        const thickness=(rear?.018:.014)*(1-.731*ratio**3)
        const rise=center+thickness*(face+.83*wave(ratio)-.49*ratio)
        return mouth(along,rise,ratio)
      }
      const finish=rear&&id===21&&index===0?paint:carbon
      for(const face of low?[1]:[-1,1])patch('fin',finish,cols,5,(along,ratio)=>foil(along,ratio,face))
      if(!low){
        patch('edge',grate,cols,3,(along,ratio)=>foil(along,1,2*ratio-1))
        trim(grate,.0017,along=>foil(along,1),cols).name='gt-vent-bead'
      }
    }
  }
  function radiator(opening,cols,rows,depth,finish=carbon){
    const span=depth*0.49
    const channel=(across,up,reach)=>{
      const inset=0.013*(1-reach),push=mix(-span,depth,reach)+0.002*wave(reach)
      return opening(mix(inset,1-inset,across),mix(inset,1-inset,up),push)
    }
    const mesh=grid(netting,cols,rows,(along,ratio)=>channel(along,ratio,0))
    mesh.name='gt-radiator'
    for(const edge of [0,1]){
      for(const vertical of [false,true]){
        const lip=(along,ratio)=>vertical?channel(edge,along,ratio):channel(along,edge,ratio)
        const wall=vertical?grid(finish,4,rows,(ratio,along)=>lip(along,ratio)):grid(finish,cols,4,lip)
        wall.name='gt-duct-wall'
        trim(finish,0.005,along=>lip(along,1),vertical?rows:cols)
      }
    }
    if(low)return
    const lip=(along,up)=>channel(along,up,1)
    const seat=(along,up)=>{
      const across=along+(2*along-1)*.28/cols
      const height=up+(2*up-1)*.31/rows
      return opening(across,height,-.055)
    }
    const screw=intakeFlange(grid,finish,cols,rows,lip,seat,'gt-duct-flange')
    for(const corner of [.042,.958])for(const row of [0,1])screw(fastener,corner,row,.005)
  }
  radiator(intake,44,14,0.014)
  if(!low){
    const offset=[0.339,-0.368,0.417,-0.239,0.308,0.401,-0.337,0.381][id-15]
    towEye(kit,silver,face(-1,offset,fasciaProfile.chin+0.096,0.043),-1)
    towEye(kit,silver,face(1,-offset,back-0.329,0.044),1)
  }
  if(id===16){
    for(let bar=1;bar<=14;bar++){
      const strake=(along,ratio)=>intake(bar/15+(along-0.5)*0.018,ratio,0.008+0.014*wave(along))
      grid(grate,7,18,strake)
      if(!low)trim(silver,0.0019,ratio=>strake(0.365,ratio),18)
    }
    const hub=intake(0.5,0.536,0.031)
    oval(inlet,hub,[0.142,0.142,0.022])
    trim(silver,0.008,around=>[0.139*Math.sin(2*Math.PI*around),hub[1]+0.139*Math.cos(2*Math.PI*around),hub[2]-0.024],36)
    for(let spoke=0;spoke<3;spoke++){
      const angle=spoke*2*Math.PI/3
      line(silver,0.011,[0,hub[1],hub[2]-0.032],[0.139*Math.sin(angle),hub[1]+0.139*Math.cos(angle),hub[2]-0.024])
    }
  }
  const {ribs,throat}=optics[id]??{ribs:4,throat:0.254}
  const diffuser=(along,ratio,push=.027+.066*ratio)=>face(1,(2*along-1)*(.936-.188*ratio),.088+throat*ratio,push)
  grid(inlet,56,12,diffuser).name='diffuser-face';border(carbon,.017,diffuser,56,12)
  for(const edge of [0,1])for(const vertical of [false,true]){
    const lining=(along,reach)=>{
      const across=vertical?edge:along,up=vertical?along:edge
      const point=diffuser(across,up,mix(.027+.066*up,low?-.018:-.009,reach))
      if(vertical)point[0]+=(2*edge-1)*.004*wave(reach)*wave(along)
      else point[1]+=(2*edge-1)*.003*wave(reach)*wave(along)
      return point
    }
    const wall=vertical?grid(carbon,5,12,(reach,along)=>lining(along,reach)):grid(carbon,56,5,lining)
    wall.name='diffuser-lining'
  }
  const undertray=(along,ratio)=>{
    const end=diffuser(ratio,0.965),offset=2*ratio-1
    return [mix(offset*0.53,end[0],along),mix(0.056,end[1],along**2),mix(axle+0.065,end[2],along)]
  }
  const tray=grid(carbon,28,39,undertray)
  tray.name='diffuser-floor'
  for(let index=-ribs;index<=ribs;index++){
    const rib=(along,ratio)=>{
      const point=undertray(along,index*.489/ribs+0.5)
      point[1]=mix(0.054,point[1],ratio);point[2]+=0.037*(1-ratio)*along
      return point
    }
    diffuserBlade(kit,rib,Math.abs(index)===ribs?.009:.006,low,tray)
  }
  const grille=(along,ratio,push=0)=>{
    const across=2*along-1
    const width=id===17?0.881:id===20?0.954:id===22?0.908:0.929
    const lower=back-(id===19?0.233:id===21?0.279:0.259)
    return face(1,across*(width-0.063*ratio**5),mix(fasciaProfile.chin+0.049,lower,ratio)-0.034*across**4,0.019+push)
  }
  if(id===20){
    const upper=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.401+0.093*ratio),0.417+0.197*ratio,0.018+push)
    radiator(upper,32,9,0.016,grate)
    trim(grate,0.008,along=>upper(along,0.336,0.008),23)
  }else{
    if(low)duct(grille,42,10,carbon,0.012)
    else{
      const screen=(along,ratio)=>grille(.009+.982*along,.036+.928*ratio,-.009)
      grid(netting,54,16,screen).name='gt-rear-mesh'
      for(const edge of [0,1])for(const vertical of [false,true]){
        const span=vertical?16:54
        const lip=(along,push=0)=>vertical?grille(edge,along,push):grille(along,edge,push)
        const lining=(along,ratio)=>{
          const inner=vertical?screen(edge,along):screen(along,edge)
          const point=blend(inner,lip(along,.014),ratio)
          point[2]+=.003*wave(ratio)
          return point
        }
        grid(carbon,span,4,lining).name='gt-rear-lining'
        grid(carbon,span,2,(along,ratio)=>lip(along,mix(-.027,.014,ratio))).name='gt-rear-return'
        trim(grate,.003,along=>lip(along,.014),span)
      }
    }
  }
  const smallPlate=id===20
  const mountingHeight=smallPlate?.498:back-.259
  const mountingWidth=smallPlate?.156:.434
  const mountingSpan=smallPlate?.138:.121
  const center=face(1,0,mountingHeight,smallPlate?.018:.067)
  if(low)block(carbon,center,[mountingWidth,mountingSpan,smallPlate?.019:.036])
  else{
    const frontDepth=center[2]+(smallPlate?.0095:.018)
    const plate=(along,ratio)=>[mountingWidth*(along-.5),mountingHeight+mountingSpan*(ratio-.5),frontDepth]
    grid(carbon,12,6,plate).name='gt-panel-front'
    for(const edge of [0,1])for(const vertical of [false,true]){
      const span=vertical?6:12
      const rim=along=>vertical?plate(edge,along):plate(along,edge)
      grid(carbon,span,3,(along,reach)=>{
        const point=rim(along)
        const width=face(1,1,point[1])[0]
        const root=face(1,point[0]/width,point[1],-.008)
        return blend(point,root,reach)
      }).name='gt-panel-wall'
      trim(grate,.002,along=>rim(along),span)
    }
    for(const along of [.063,.937])for(const ratio of [.118,.882]){
      const point=plate(along,ratio)
      roundGrid(grid,grate,12,3,(around,reach)=>{
        const angle=around*2*Math.PI
        return [point[0]+.005*reach*Math.cos(angle),point[1]+.005*reach*Math.sin(angle),frontDepth+.002*(1-reach**4)]
      },true).name='gt-panel-stud'
      line(inlet,.0007,[point[0]-.003,point[1],frontDepth+.0019],[point[0]+.003,point[1],frontDepth+.0019])
    }
  }
  if(low)for(let row=0;row<3;row++)line(red,0.006,[-0.032,0.223+row*0.018,tail+0.071],[0.032,0.223+row*0.018,tail+0.071])
  else{
    const housing=tail+.072
    block(carbon,[0,0.241,housing-.043],[0.119,0.092,0.086])
    block(ruby,[0,0.241,housing+.001],[0.093,0.073,0.009])
    for(let row=-1;row<=1;row++)for(let col=-2;col<=2;col++){
      const offset=col*0.017,level=0.241+row*0.021
      const cell=(around,radius,depth)=>{
        const angle=2*Math.PI*around
        return [offset+.0084*radius*Math.cos(angle),level+.0097*radius*Math.sin(angle),housing+depth]
      }
      roundGrid(grid,ruby,18,4,(around,ratio)=>cell(around,.78+.22*ratio,.009-.0037*ratio**2)).name='gt-rain-reflector'
      roundGrid(grid,red,18,6,(around,ratio)=>{
        const angle=ratio*Math.PI*.5
        return cell(around,.78*Math.sin(angle),.009+.004*Math.cos(angle))
      },true).name='gt-rain-emitter'
    }
    for(const side of [-1,1])for(const edge of [-1,1])fastener([side*.052,.241+edge*.036,housing],[0,0,1],.003)
  }
  parent.userData.hasRearWing=true
  const wingLevel=height-0.089,aero=rearFoils[id]
  const flag=steel(0xf0f3ed,0.163,0.399)
  const foil=(along,ratio,under=0)=>{
    const across=2*along-1,curve=wave(ratio)
    const chord=aero.chord-0.021*across**4
    const thickness=0.004+0.033*Math.sqrt(Math.max(0,curve))*(1.23-0.67*ratio)
    const up=wingLevel+ratio*aero.rise-aero.camber*curve+aero.tip*across**4
    return [across*wing,up-under*thickness,tail+0.034-chord*(1-ratio)-aero.sweep*across**2]
  }
  for(const edge of [0,1]){
    grid(carbon,63,20,(along,ratio)=>foil(along,ratio,edge)).name=edge?'gt-foil-lower':'gt-foil-upper'
    grid(carbon,63,2,(along,ratio)=>foil(along,edge,ratio))
    trim(carbon,edge?0.0022:0.004,along=>foil(along,edge,0.5),59)
  }
  if(!low)wingLettering(kit,flag,['PORSCHE','AMG','BMW','FERRARI','LAMBORGHINI','NISSAN','CORVETTE','MUSTANG'][id-15],foil,wing)
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.008:0)+push)
    grid(glass,53,22,window);border(black,0.014,window,47,19)
    frames.post(kit,pillar,side,upperPost,lowerPost,mid?0.045:0.061,carbon)
    trim(black,0.017,along=>roof(side,mix(screen,corner,along),0.991,0.005),39)
    if(mid){
      if(low){
        for(let slat=0;slat<8;slat++)trim(grate,.017,ratio=>roof(side,mix(corner,hatch,.144+.107*slat),.136+.787*ratio,.014),19)
      }else{
        const surface=(along,ratio)=>{
          const depth=mix(corner,hatch,.823-.71*along)
          const inner=id===19?.119+.238*ease((.654-depth)/.242):.114
          const across=mix(inner,.908-.074*(1-along)**4,ratio)
          return roof(side,depth,across,.004)
        }
        hoodLouvers(kit,{name:'gt-hatch',low,surface,count:8,height:.026,finish:carbon,frame:carbon,rim:grate,gauge:.004})
      }
    }
    mirror(side,pillar(side,screen+0.318,0.891),[side*(half+0.068),waist+0.145,screen+0.393],0.924,carbon)
    const noseJoint=id===15?-0.586:ventEnd(0)+0.051
    const frontTop=id===15?-0.604:ventEnd(1)+0.074
    const frontJoint=[noseJoint,frontTop,windowUV(0,1)[0],id===15?0.006:0.014]
    const rearJoint=[0.412,0.566,lowerPost,-0.015]
    const doorDepth=along=>{
      if(mid||id===15){
        const bottom=ductStart(0)-0.028,top=ductStart(1)-0.028
        const level=mix(sill(bottom),kit.deck(top,1),along)
        const start=id===15?0.359:0.227
        const phase=Math.max(0,Math.min(1,(level-start)/(waist-0.091-start)))
        return [ductStart(phase)-0.028,level]
      }
      const depth=mix(rearJoint[0],rearJoint[1],along)+rearJoint[3]*wave(along)
      return [depth,mix(sill(rearJoint[0]),kit.deck(depth,1),along)]
    }
    if(mid||id===15){
      const bottom=ductStart(0)-0.028,top=ductStart(1)-0.028
      const edge=along=>wall(side,...doorDepth(along))
      doorJoints(side,sill,[frontJoint,[bottom,top,lowerPost,0,edge]])
    }else doorJoints(side,sill,[frontJoint,rearJoint])
    const pipe={16:[0.609,0.171,0.098,0.054],17:[0.677,0.177,0.102,0.049],20:[0.594,0.173,0.093,0.05],22:[0.643,0.175,0.109,0.048]}[id]
    const skirt=(along,ratio,reach=0)=>{
      const depth=mix(-axle+.405,axle-.407,along)
      const notch=pipe?ease((pipe[2]*2.37-Math.abs(depth-pipe[0]))/(pipe[2]*1.21)):0
      const top=mix(.176+.107*along**8,.106,notch)
      const bottom=.07+.107*along**8*(1-notch)
      const height=mix(mix(bottom,Math.max(kit.floor+.005,bottom),reach),top,ratio)
      return wall(side,depth,height,mix(.016+.089*(1-ratio),-.009,reach))
    }
    grid(carbon,52,9,skirt).name='gt-side-skirt'
    for(const edge of [0,1]){
      grid(carbon,52,4,(along,reach)=>skirt(along,edge,reach)).name='gt-side-return'
      grid(carbon,4,9,(reach,ratio)=>skirt(edge,ratio,reach)).name='gt-side-cap'
    }
    border(carbon,.007,skirt,52,9)
    trim(silver,.004,along=>skirt(along,.302),52).name='gt-side-bead'
    const opening=(along,ratio)=>{
      const start=-axle+0.427+(mid?0.063:0.017)*(1-ratio)**3
      const stop=ventEnd(ratio)
      if(id===15)return [mix(start,stop,along)+0.078*(1-ratio),0.497+0.203*ratio,.012+.015*(1-along)*wave(ratio)]
      const level=mix(0.228+0.071*along,waist-0.133-0.034*along,ratio)
      return [mix(start,stop,along),level,.008+(.021+flare*.121)*(1-along)*wave(ratio)]
    }
    const bladeCount=[2,3,4,2,3,3,2,4][id-15]
    sideVent(side,opening,false,Array.from({length:bladeCount},(_,index)=>(index+1)/(bladeCount+1)),mid?.052:-.041)
    if(mid||id===15){
      const [rise,lift,bow,reach,blades,tilt]={
        15:[.083,.004,.035,.052,[.334,.603],.014],
        18:[.095,.117,.061,.069,[],0],
        19:[.057,.095,.015,.076,[.284],.132],
        21:[.073,.123,.052,.082,[.191],.253]
      }[id]
      const sideInlet=(along,ratio)=>{
        const end=axle-.522+.049*ratio+bow*wave(ratio)
        const level=mix((id===15?.359:.227)+rise*along,waist-.091+lift*along,ratio)
        return [mix(ductStart(ratio),end,along),level,.008+reach*along*(.31+.69*wave(ratio))]
      }
      sideVent(side,sideInlet,true,blades,tilt)
    }
    const frontDuct=(along,ratio,push=0)=>face(-1,side*mix(0.643+0.137*ratio,fasciaProfile.outer-0.035*ratio,along),0.123+Math.min(0.224,front-0.163)*ratio,0.031+push)
    radiator(frontDuct,16,9,0.012)
    if(id===16||id===21){
      for(const [along,ratio] of [[0.243,0.227],[0.578,0.329],[0.586,0.581],[0.604,0.816]]){
        projector(frontDuct,along,ratio,0.091,0.102,0.022)
      }
    }
    if(id===20){
      const vent=(along,ratio,push=0)=>face(1,side*mix(0.548+0.062*ratio,0.984,along),0.154+0.209*ratio+0.073*along,0.025+push)
      duct(vent,9,4,carbon,0.017)
      for(const layer of [0.356,0.673])trim(grate,0.014,along=>vent(along,layer,0.016),21)
      trim(ruby,0.014,ratio=>vent(0.354,0.391+0.512*ratio,0.021),11)
      trim(ruby,0.012,ratio=>intake(0.5+0.483*side,ratio,0.031),14)
      trim(ruby,0.008,along=>skirt(along,0.112),35)
      const filler=wall(side,axle-0.561,0.77,0.011)
      oval(grate,filler,[0.023,0.077,0.079]);oval(inlet,[filler[0]+side*0.019,filler[1],filler[2]],[0.013,0.051,0.053])
    }
    if(id===17){
      const kidney=(along,ratio,push=0)=>face(-1,side*(0.024+along*(0.199+0.096*ratio+0.047*wave(ratio)-0.045*ratio**9)),0.102+ratio*0.552+0.019*wave(along)*(2*ratio-1),0.05+push)
      radiator(kidney,18,24,0.015,grate)
      for(const level of [0.173,0.308,0.671,0.812]){
        grid(carbon,16,4,(along,ratio)=>kidney(along,level+0.022*ratio,0.013-0.014*ratio))
        trim(grate,0.003,along=>kidney(along,level,0.013),16)
      }
      trim(carbon,0.026,along=>kidney(along,0.492,0.018),16)
      const drivingLight=(along,ratio,push=0)=>face(-1,side*(0.592+0.276*along+0.029*ratio),0.357+0.114*ratio+0.026*along,0.028+push)
      grid(lens,18,8,drivingLight);border(carbon,0.012,drivingLight,17,6)
      for(const center of [0.206,0.512,0.806])projector(drivingLight,center,0.507,0.119,0.29)
    }
    gtBonnet(kit,{id,side,axle,black,steelBlue,silver,low})
    frontCanards(kit,id,axle,side,low)
    if(id===15){
      const eye=(around,reach,lift=0)=>{const angle=2*Math.PI*around;return cap(side,nose+0.291+reach*0.222*Math.sin(angle),0.747+reach*0.139*Math.cos(angle),0.015+0.021*(1-reach**2)+lift)}
      if(low){
        roundGrid(grid,lens,41,12,eye,true)
        trim(white,.008,around=>eye(around,.932,.005),47)
      }else{
        roundGrid(grid,lens,64,14,eye,true).name='gt-head-bed'
        roundGrid(grid,carbon,64,3,(around,ratio)=>eye(around,1,mix(-.023,.002,ratio))).name='gt-head-wall'
        trim(carbon,.003,around=>eye(around,1,.002),64)
        roundGrid(grid,eyeCover,64,16,(around,reach)=>eye(around,reach,.002+.035*(1-reach**8)),true).name='gt-head-cover'
        roundGrid(grid,white,64,6,(around,ratio)=>eye(around,.83+.089*ratio,.006+.004*wave(ratio))).name='gt-head-ring'
        for(const radius of [.83,.919]){
          roundGrid(grid,grate,64,1,(around,reach)=>eye(around,radius,.006*reach)).name='gt-head-ring-seat'
        }
      }
      const optic=(across,depth,rise)=>eye(Math.atan2(depth,across)/(2*Math.PI),Math.hypot(across,depth),rise)
      for(const across of [-0.405,0.405])for(const depth of [-0.405,0.405])projector(optic,across,depth,0.243,0.161)
    }else{
      const {start,end,lead,sweep,inner,outer}=optics[id]
      const lamp=(along,ratio,lift=0)=>{
        const reach=mix(start,end,along)+0.018*ratio
        if(wrapsNose){
          const lower=id===20?0.133:id===22?0.096:0.117
          const depth=mix(-lower*(1-0.623*along),lead+sweep*along**2,ratio)+0.016*wave(along)
          if(!low){
            const radius=.028,turn=Math.min(1,Math.max(0,.5+depth/(2*radius)))
            const run=depth>radius?depth:radius*turn**2
            const join=cap(side,nose,reach)
            const fascia=face(-1,side*reach,join[1]+depth-run)
            const deck=cap(side,nose+run,reach)
            const offset=.012+lift,angle=Math.PI*.5*ease(turn)
            return [
              mix(fascia[0],deck[0],turn),
              deck[1]+depth-run+offset*Math.sin(angle),
              fascia[2]+deck[2]-join[2]-offset*Math.cos(angle)
            ]
          }
          if(depth<0)return face(-1,side*reach,kit.deck(nose,reach)+depth,0.012+lift)
          const point=cap(side,nose+depth,reach,0.012+lift)
          point[2]-=(0.012+lift)*hump(depth/0.028)
          return point
        }
        return cap(side,nose+lead+sweep*along+ratio*mix(inner,outer,along),reach,0.011+lift)
      }
      if(eyeCover){
        const seat=(along,ratio)=>lamp(along,ratio,-.017)
        const rows=wrapsNose?24:16
        const columns=wrapsNose?34:38
        grid(lens,columns,wrapsNose?rows:12,lamp).name='gt-head-bed'
        const cover=(along,ratio)=>{
          const crown=(1-(2*along-1)**14)*(1-(2*ratio-1)**14)
          return lamp(along,ratio,.003+.03*crown)
        }
        lampHousing(kit,'gt-head',columns,rows,eyeCover,cover,seat,{bead:.003})
        trim(grate,.0016,along=>lamp(along,0,.003),columns)
      }else{
        grid(lens,41,12,lamp);border(carbon,0.01,lamp,35,10)
      }
      const daylight=(name,count,profile)=>{
        const tube=(along,around)=>{
          const angle=Math.PI*around
          const width=.5-.5*Math.cos(angle)
          const rise=.004+.02*wave(around)**.52*(.62+.38*ease(Math.min(along,1-along)*11))
          return profile(along,width,rise)
        }
        grid(white,count,8,tube).name=name
        for(const edge of [0,1]){
          grid(grate,count,1,(along,ratio)=>profile(along,edge,.004*ratio)).name='gt-head-guide-seat'
          grid(white,1,8,(reach,around)=>{
            const width=.5-.5*Math.cos(Math.PI*around)
            return blend(profile(edge,width,0),tube(edge,around),reach)
          }).name='gt-head-guide-end'
        }
      }
      if(id===17){
        for(const start of [0.136,0.536]){
          if(low){
            trim(amber,0.013,ratio=>lamp(start+0.147+0.054*ratio,0.076+0.417*ratio,0.014),12)
            trim(amber,0.009,along=>lamp(start+0.118+0.083*along,0.493,0.014),8)
          }else{
            grid(amber,6,18,(across,ratio)=>lamp(start+.125+.054*ratio+.044*across,.092+.401*ratio,.01+.006*wave(across))).name='gt-head-hook'
            grid(amber,12,4,(along,ratio)=>lamp(start+.118+.061*along,.418+.075*ratio,.01+.006*wave(ratio))).name='gt-head-hook'
          }
          projector(lamp,start+0.043,0.292,0.063,0.224)
        }
      }else if(id===19){
        if(low){
          for(const edge of [0.152,0.849])trim(white,0.01,along=>lamp(0.412+0.477*along,mix(0.533,edge,along),0.01),18)
          trim(white,0.01,along=>lamp(0.046+0.366*along,0.533,0.01),16)
        }else{
          for(const edge of [.152,.849])daylight('gt-head-branch',20,(along,ratio,lift)=>{
            const across=.412+.477*along
            const span=.017/mix(inner,outer,across)
            return lamp(across,mix(.533,edge,along)+span*(ratio-.5),lift)
          })
          daylight('gt-head-stem',16,(along,ratio,lift)=>{
            const across=.046+.366*along
            const span=Math.min(.249,.017/mix(inner,outer,across))
            return lamp(across,.533+span*(ratio-.5),lift)
          })
        }
        projector(lamp,0.771,0.532,0.069,0.139)
      }else if(id===22){
        for(let bar=0;bar<3;bar++){
          const base=.137+bar*.295
          if(low)trim(white,.012,ratio=>lamp(base+.087*ratio,.125+ratio*.743,.011),13)
          else{
            const blade=(across,ratio,lift)=>lamp(base+.087*ratio+.059*(across-.5),.096+ratio*.79,lift)
            grid(white,6,28,(across,ratio)=>blade(across,ratio,.009+.009*wave(across))).name='gt-head-blade'
            for(const edge of [0,1]){
              grid(grate,1,28,(rise,ratio)=>blade(edge,ratio,.009*rise)).name='gt-head-blade-seat'
              grid(white,6,1,(across,rise)=>blade(across,edge,(.009+.009*wave(across))*rise)).name='gt-head-blade-end'
            }
          }
        }
        for(const center of [0.311,0.606])projector(lamp,center,low?.331:.304,.066,low?.173:.149)
      }else{
        if(eyeCover){
          const strip=(along,ratio,lift)=>{
            const across=mix(.039,id===21?.904:.961,along)
            const width=Math.min(.14,.014/mix(inner,outer,across))
            return lamp(across,.922-width*(1-ratio),lift)
          }
          grid(grate,42,4,(along,ratio)=>strip(along,mix(-.21,1.2,ratio),.004+.001*wave(along*14)**2)).name='gt-head-tray'
          daylight('gt-head-strip',42,strip)
          if(id===21)grid(amber,4,12,(along,ratio)=>lamp(.927+.026*along,.09+.81*ratio,.007+.003*wave(along))).name='gt-head-marker'
        }else{
          trim(white,0.008,along=>lamp(along,0.93,0.008),31)
          if(id===21)trim(amber,0.006,ratio=>lamp(0.935,ratio,0.008),13)
        }
        for(let unit=0;unit<3;unit++){
          const along=0.159+unit*0.324
          if(id===20)projector(lamp,along,[0.327,0.599,0.537][unit],0.089,0.092)
          else projector(lamp,along,0.471,0.076,Math.min(0.284,0.031/mix(inner,outer,along)))
        }
      }
    }
    const root=0.5+side*leg/(2*wing),tip=side>0?1:0
    const lead=foil(tip,0)[2],aft=foil(tip,1)[2]
    const endplate=(along,ratio)=>{
      const lower=-aero.skirt+aero.rake*(along**2+0.63*(1-along)**5)
      const upper=0.078-0.043*(1-along)**2
      const frontDepth=lead-0.031+0.056*(1-ratio)**4
      const rearDepth=aft+0.031+0.019*(1-ratio)-0.041*(1-ratio)**7
      return [side*wing,wingLevel+mix(lower,upper,ratio),mix(frontDepth,rearDepth,along)]
    }
    wingEndplate(kit,'gt',side,endplate,carbon,grate,21,18,.005,low)
    const anchor=(along,offset=0,lift=0)=>{
      const depth=tail-(id===22?0.764:id===15?0.542:0.49)+(id===15?0.097:0.136)*along
      return cap(side,depth,(leg+offset)/kit.widthAt(depth),lift)
    }
    const support=(along,ratio,offset=0)=>{
      const foot=anchor(along,offset,-0.006)
      const contact=foil(root,0.215+0.398*along,aero.swan?0:1)
      contact[0]+=side*offset
      contact[1]+=aero.swan?-0.003:0.003
      if(!aero.swan)return blend(foot,contact,ratio)
      const neck=[contact[0],wingLevel+0.016,foil(root,0)[2]-0.092+0.064*along]
      if(ratio<=0.625)return blend(foot,neck,ratio/0.625)
      const arch=(ratio-0.625)/0.375
      const point=blend(neck,contact,arch)
      point[1]+=0.057*wave(arch)**0.748
      return point
    }
    for(const offset of [-0.009,0.009])grid(carbon,12,32,(along,ratio)=>support(along,ratio,offset)).name='gt-wing-post'
    for(const edge of [0,1]){
      grid(carbon,2,32,(across,ratio)=>support(edge,ratio,0.018*across-0.009))
      trim(grate,0.003,ratio=>support(edge,ratio,0.008),32)
    }
    if(!low){
      const shoe=(along,ratio,lift=0.009)=>anchor(1.484*along-0.213,-0.045+0.09*ratio,lift)
      grid(carbon,13,8,shoe).name='gt-shoe'
      border(grate,0.004,shoe,12,8)
      for(const edge of [0,1]){
        grid(carbon,13,3,(along,level)=>shoe(along,edge,mix(-0.004,0.009,level))).name='gt-shoe-edge'
        grid(carbon,8,3,(along,level)=>shoe(edge,along,mix(-0.004,0.009,level))).name='gt-shoe-edge'
      }
      for(const along of [0.111,0.871])for(const ratio of [0.131,0.869]){
        fastener(shoe(along,ratio),[0,1,0],.006)
      }
      const strip=(along,ratio)=>{
        const point=endplate(0.191+0.714*along,0.594+0.196*ratio-0.111*along)
        point[0]+=side*.006
        return point
      }
      grid(grate,21,6,strip);border(grate,0.003,strip,21,5)
      for(const slot of [0.116,0.312,0.606,0.829]){
        const point=strip(slot,0.5)
        oval(inlet,point,[0.0021,0.008,0.008]);point[0]+=side*0.002
        fastener(point,[side,0,0],.0059)
      }
      for(const join of [0.195,0.805]){
        const boss=support(join,1)
        oval(grate,boss,[0.032,0.012,0.028])
        for(const edge of [-1,1]){
          const pin=foil(root+edge*0.021/(2*wing),0.215+0.398*join,aero.swan?0:1)
          pin[1]+=aero.swan?0.007:-0.007
          fastener(pin,[0,aero.swan?1:-1,0],.005)
        }
      }
    }
    const tailLamp=(along,ratio,lift=0)=>{
      const start=id===15?0:id===16?.267:id===18?.497:id===21?.385:.344
      const inner=id===16?.048:id===18?.031:id===17?.033:0
      const end=id===17?.948:id===18?.927:.906
      const drop=id===16?.021:id===17?-.031:id===18?-.009:.031
      const across=mix(start+inner*(1-ratio),end-.017*(1-ratio)**3,along)
      return face(1,side*across,back-.173+(id===15?.045:.084)*ratio-drop*along**2,.034+lift)
    }
    if(id===20){
      for(const [center,size] of [[0.421,0.081],[0.742,0.102]]){
        const ring=(around,reach,push=0)=>face(1,side*(center+size*reach*Math.cos(around*2*Math.PI)),back-0.157+size*reach*Math.sin(around*2*Math.PI),0.042+push)
        lampHousing(kit,'gt-tail',38,9,ruby,ring,(around,reach)=>ring(around,reach,low?-.056:-.049),{round:true,bead:.008})
        if(low)trim(red,0.014,around=>ring(around,0.738,0.008),48).name='gt-lamp-guide'
        else{
          roundGrid(grid,lens,72,5,(around,reach)=>ring(around,.437*reach,.002+.005*(1-reach**2)),true).name='gt-tail-center'
          roundGrid(grid,grate,72,4,(around,reach)=>ring(around,.437+.105*reach,.002+.011*reach**2)).name='gt-tail-recess'
          roundGrid(grid,ruby,72,3,(around,reach)=>ring(around,mix(.542,.593,reach),mix(.013,.017,reach))).name='gt-tail-rim'
          roundGrid(grid,ruby,72,4,(around,reach)=>ring(around,mix(.871,.949,reach),.017*(1-reach**2))).name='gt-tail-rim'
          roundGrid(grid,red,72,6,(around,reach)=>ring(around,.593+.278*reach,.017+.005*wave(reach))).name='gt-lamp-guide'
          for(let cell=0;cell<18;cell++)grid(ruby,3,6,(along,reach)=>{
            const around=(cell+.063*(along-.5))/18
            return ring(around,.593+.278*reach,.0167+.005*wave(reach)+.001*wave(along))
          }).name='gt-tail-divider'
          trim(grate,.002,around=>ring(around,.544,.013),54)
        }
      }
    }else{
      lampHousing(kit,'gt-tail',36,9,lens,tailLamp,(along,ratio)=>tailLamp(along,ratio,low?-.048:-.041),{joined:id===15,bead:.008})
      const guide=(project,gauge=.009,count=22)=>{
        const backing=trim(ruby,gauge*1.37,along=>{
          const point=project(along)
          point[2]-=gauge*.93
          return point
        },count)
        const emitter=trim(red,gauge,project,count)
        emitter.name='gt-lamp-guide'
        if(!low&&id!==18){
          closeLightGuide(grid,backing)
          closeLightGuide(grid,emitter)
        }
      }
      if(id===22){
        for(let segment=0;segment<3;segment++){
          const center=ratio=>.219+.298*segment-.061*ratio
          if(low){
            guide(ratio=>tailLamp(center(ratio),ratio,.039),.022,11)
            continue
          }
          const blade=(across,ratio,depth)=>{
            const level=mix(.063,.937,ratio)+.038*((2*ratio-1)*(1-across**4))
            const width=.056*(1-.18*(2*ratio-1)**6)
            return tailLamp(center(level)+width*across,level,depth)
          }
          for(const edge of [-1,1]){
            grid(ruby,4,12,(reach,ratio)=>blade(edge,ratio,.041*reach)).name='gt-tail-side'
            grid(ruby,8,4,(along,reach)=>blade(2*along-1,(edge+1)/2,.041*reach)).name='gt-tail-end'
          }
          for(const edge of [-1,1]){
            grid(ruby,3,12,(reach,ratio)=>blade(edge*(1-.29*reach),mix(.068*reach,1-.068*reach,ratio),.041+.006*reach)).name='gt-tail-bevel'
            grid(ruby,8,3,(along,reach)=>blade((2*along-1)*(1-.29*reach),.5+edge*(.5-.068*reach),.041+.006*reach)).name='gt-tail-bevel'
          }
          grid(red,8,12,(along,ratio)=>blade(1.42*(along-.5),.068+.864*ratio,.047+.006*wave(along)*wave(ratio))).name='gt-lamp-guide'
        }
      }else if(id===19){
        for(const split of [0,.48]){
          const joint=.184+split
          for(const branch of [-1,1])guide(along=>tailLamp(joint+.261*along,.5+branch*.303*along,.018),.008,13)
          guide(along=>tailLamp(joint-.141*along,.5,.018),.008,9)
        }
      }else if(id===21){
        for(const shift of [.041,.517]){
          const shape=[[.008,.714],[.062,.809],[.392,.752],[.412,.618],[.326,.232],[.094,.296],[.008,.714]]
          for(let index=1;index<shape.length;index++){
            const [left,base]=shape[index-1],[right,top]=shape[index]
            guide(along=>tailLamp(shift+mix(left,right,along),mix(base,top,along),.017),.007,7)
          }
        }
      }else if(id===16){
        for(const level of [.323,.697])guide(along=>tailLamp(.054+.887*along,level+.092*along**3-.036*wave(along),.017),.0075,36)
        guide(along=>tailLamp(.941+.018*wave(along),.415+.374*along,.017),.0075,8)
        if(!low)for(let cell=0;cell<21;cell++)trim(ruby,.0025,ratio=>tailLamp(.079+.041*cell+.018*ratio,.443+.115*ratio,.013),4)
      }else if(id===17){
        guide(along=>tailLamp(.052+.732*along,.733-.102*wave(along),.021),.01,28)
        guide(along=>tailLamp(.784+.148*along,.733-.522*along,.021),.01,13)
        guide(along=>tailLamp(.453+.479*along,.21+.033*wave(along),.021),.01,18)
      }else if(id===18){
        const loop=(around,scale,lift=0)=>{
          const shape=value=>Math.sign(value)*Math.abs(value)**.54
          const angle=2*Math.PI*around
          return tailLamp(.516+.409*scale*shape(Math.cos(angle)),.518+.269*scale*shape(Math.sin(angle)),.019+lift)
        }
        roundGrid(grid,ruby,46,6,loop,true)
        guide(along=>loop(along,1,.009),.008,54)
        if(!low){
          roundGrid(grid,inlet,36,6,(along,ratio)=>loop(along,.615*ratio,.003),true)
          trim(grate,.0025,along=>loop(along,.619,.005),38)
        }
      }else{
        guide(along=>tailLamp(along,.597,.023),.009,41)
        if(!low)for(let cell=0;cell<18;cell++)trim(ruby,.002,ratio=>tailLamp(.511+.026*cell,.24+.207*ratio,.012),4)
      }
    }
    if(pipe){
      const [station,level,width,height]=pipe
      const tangency=wall(side,station,level,0.093)
      const throat=(around,span,offset)=>{
        const angle=2*Math.PI*around,run=width*span*Math.cos(angle),rise=height*span*Math.sin(angle)
        return [tangency[0]+side*(offset-0.105*run),level+rise+0.034*run,station+run]
      }
      const guard=(around,ratio)=>{
        const lip=throat(around,1.082,-0.018),edge=throat(around,1.317,0)
        const point=blend(lip,wall(side,edge[2],edge[1],0.011),ratio)
        point[0]+=side*.004*wave(ratio)**2
        return point
      }
      const flange=(around,ratio)=>{
        const edge=throat(around,1.317+.119*ratio,0)
        return wall(side,edge[2],edge[1],.011-(low?.022:.016)*ease(ratio))
      }
      roundGrid(grid,carbon,48,5,guard).name='outlet-guard'
      roundGrid(grid,grate,48,5,flange).name='outlet-flange'
      roundGrid(grid,grate,48,4,(around,ratio)=>throat(around,1.082-0.082*ratio,-0.018+0.018*ratio)).name='outlet-neck'
      roundGrid(grid,silver,48,7,(around,ratio)=>throat(around,0.944+0.056*Math.cos(Math.PI*ratio),0.004*wave(ratio))).name='outlet-rim'
      roundGrid(grid,carbon,48,4,(around,ratio)=>throat(around,0.888-0.092*ratio,-0.021*ratio)).name='outlet-throat'
      roundGrid(grid,inlet,48,5,(around,ratio)=>throat(around,0.796*ratio,-0.029+0.008*ratio),true).name='outlet-bore'
      if(!low){
        trim(grate,0.0027,around=>guard(around,0.98),46)
        for(let index=0;index<8;index++){
          const angle=(index+0.5)/8
          const head=(around,ratio)=>{
            const phase=2*Math.PI*around
            const point=guard(angle+.009*ratio*Math.cos(phase),.709+.052*ratio*Math.sin(phase))
            point[0]+=side*.003*(1-ratio**5)
            return point
          }
          roundGrid(grid,silver,12,5,head,true).name='outlet-rivet'
          trim(grate,.0007,around=>head(around,.93),14)
        }
      }
    }else{
      const level=id===19?.541:Math.max(.38,.088+throat+.086)
      outlet(face(1,side*(id===15||id===18?.115:.497),level,.117),.073,.057,silver,null,.177)
    }
    if(!low){
      const boardCenter=Math.max(-0.188,frontTop+0.222)
      const board=(along,ratio,push=0)=>wall(side,boardCenter+side*(0.5-along)*0.394+0.048*(1-ratio),waist-0.138-0.318*ratio,0.009+push)
      grid(flag,19,13,board);border(carbon,0.005,board,16,13)
      grid(carbon,16,3,(along,ratio)=>board(along,0.193*ratio,0.004))
      marking(grid,flag,'GT3',(along,ratio)=>board(0.08+0.353*along,0.042+0.109*ratio,0.008))
      const number=['92','88','46','51','63','23','64','77'][id-15]
      marking(grid,inlet,number,(along,ratio)=>board(0.127+0.693*along+0.051*(1-ratio),0.282+0.593*ratio,0.007),1.328)
      grid(amber,4,2,(along,ratio)=>board(0.766+0.198*along,0.043+0.105*ratio,0.007))
      const grip=mid?(id===18?0.256:0.129):id===15?0.127:0.263
      roadHandle(config,kit,wall,side,grip,waist-0.158,mid?0.141:0.167,paint,mid||id===15?'flush':'pull')
      const slider=(along,ratio,push=0)=>{
        const height=0.316+ratio*(lowRoof?0.387:0.361)
        const start=windowUV(0,height)[0],end=windowUV(1,height)[0]
        const depth=mix(upperPost,lowerPost,height)-0.386+(mid?0.271:0.259)*along
        return window((depth-start)/(end-start),height,0.006+push)
      }
      border(inlet,0.0045,slider,22,13)
      border(carbon,0.0045,(along,ratio)=>slider(along,ratio,-0.014),22,13)
      for(const edge of [0,1]){
        grid(grate,24,4,(along,ratio)=>slider(-0.298+1.413*along,edge+0.044*(ratio-0.5),0.003+0.003*wave(ratio)))
        trim(silver,0.0015,along=>slider(-0.298+1.413*along,edge,0.006),23)
        for(const joint of [-0.263,0.059,0.938,1.085])oval(grate,slider(joint,edge,0.007),[0.002,0.004,0.004])
      }
      trim(carbon,0.005,ratio=>slider(0.622,ratio,0.005),14)
      trim(grate,0.007,ratio=>slider(0.532,0.292+0.416*ratio,0.009),11)
      if(id===17||id===18||id===22){
        const stripes=id===17?[skyBlue,steelBlue,ruby]:id===18?[amber,black]:[black,silver]
        stripes.forEach((material,index)=>{
          const stripe=(along,ratio)=>[0.022+0.619*along+0.066*index+0.063*ratio,0.206+along*(waist-0.283)]
          const breaks=Array.from({length:7},(_,row)=>{
            let start=0,end=1
            for(let step=0;step<16;step++){
              const progress=(start+end)/2,[depth,height]=doorDepth(progress)
              const along=(height-0.206)/(waist-0.283)
              if(stripe(along,row/6)[0]<depth)start=progress
              else end=progress
            }
            return Math.min(1,(doorDepth(end)[1]-0.206)/(waist-0.283))
          })
          for(const after of mid?[false]:[false,true])grid(material,26,6,(along,ratio)=>{
            const joint=breaks[Math.round(6*ratio)]
            const progress=after?mix(Math.min(1,joint+0.01),1,along):mix(0,joint-0.01,along)
            return wall(side,...stripe(progress,ratio),0.0031)
          })
        })
      }
    }
  }
  if(id===15){
    paint.userData.panelAramid=true
    for(const mesh of parent.children){
      if(mesh.material!==paint)continue
      const mask=new Uint8Array(mesh.geometry.attributes.position.count)
      if(mesh.name==='wheel-lip'||mesh.name==='wheel-fender')mask.fill(255)
      mesh.geometry.setAttribute('panelAramid',new BufferAttribute(mask,1,true))
    }
  }
}

const ducts={
  15:[.364,.084,.037,.214,.071,.309,.014,3,.032,5],
  16:[.531,.179,.036,.213,.093,.341,-.024,4,.023,4],
  17:[.648,.261,.053,.219,.136,.338,.041,5,.021,4],
  18:[.418,.015,.044,.259,.025,.323,-.032,2,.042,4],
  19:[.324,-.056,.118,.255,.042,.406,-.017,3,.035,5],
  20:[.613,.191,.049,.224,.148,.339,.024,4,.027,3],
  21:[.436,.073,.038,.226,.039,.358,-.034,3,.041,5],
  22:[.567,.297,.076,.231,.094,.349,.032,5,.034,4]
}

export function gtBonnet(kit,{id,side,axle,black,steelBlue,silver,low}){
  const {nose,cap,grid,carbon,grate}=kit
  const screen=profiles[id].glass[0]
  const [entry,exit,frontIn,frontOut,rearIn,rearOut,sweep,ribs,lift,slots]=ducts[id]
  const louvers=(surface,count,height)=>hoodLouvers(kit,{name:'gt',low,surface,count,height,finish:carbon,frame:carbon,rim:grate,gauge:.008})
  if([16,17,22].includes(id)){
    const blade=(along,ratio)=>cap(side,mix(nose+0.551,-0.882,along),0.298+0.022*ratio+along*0.093,0.005)
    grid(id===22?black:steelBlue,42,6,blade)
  }
  const slot=(along,ratio)=>cap(side,-axle-.169+.436*along+sweep*ratio,.676+.238*ratio+.018*wave(along),.008)
  louvers(slot,slots,lift*.85)
  const outlet=(id===19?screen:-axle)+exit
  const bonnet=(along,ratio)=>{
    const depth=mix(nose+entry,outlet,along)+sweep*(ratio-.5)
    const across=mix(mix(frontIn,rearIn,along),mix(frontOut,rearOut,along),ratio)
    return cap(side,depth,across+.012*wave(along)*(2*ratio-1),.007)
  }
  louvers(bonnet,ribs,lift)
  if(!low)for(const [depth,level] of [[nose+0.36,0.372],[-axle-0.21,0.582]]){
    hoodCatch(kit,silver,side,depth,level)
  }
}

function gtCabin(kit,options){
  const {parent,roof,pillar,black,silver,amber,ruby,skyBlue,mid,cowl,firewall,header,corner,hatch,lowRoof,waist,id}=options
  const {grid,trim,block,line,path,oval,border,carbon,inlet,lens,grate}=kit
  const cage=steel([15,17,20].includes(id)?0xe2e1dc:mid?0x787c82:0x494b51,0.521,0.321)
  const suede=steel(0x282932,0.031,0.794),belt=steel([16,17,21].includes(id)?0x1c7ec7:0xcc2b32,0.089,0.562)
  const exit=steel(0xc81622,0.318,0.249),dash=waist-0.056,center=-0.309
  const hoop=corner-0.042,seatDepth=hoop-(id===16?0.249:0.309),seatTop=lowRoof-0.136
  const front=header+0.081,baseHeight=mid?0.224:0.247,barHeight=waist-0.028
  block(inlet,[0,0.186,(cowl+firewall)/2],[1.401,0.033,firewall-cowl+0.057])
  block(carbon,[0,(dash+0.17)/2,cowl],[1.351,dash-0.17,0.032])
  for(const side of [-1,1]){
    const rearWall=(along,ratio)=>{
      const edge=pillar(side,firewall,1,-0.013)
      return [along*edge[0],mix(0.182,edge[1],ratio),edge[2]]
    }
    grid(black,16,8,rearWall)
    if(mid)grid(carbon,24,16,(along,ratio)=>blend(roof(side,firewall,along,-0.018),rearWall(along,1),ratio))
    else grid(suede,18,12,(along,ratio)=>{
      const point=pillar(side,mix(firewall,hatch,ratio),1,-0.016)
      point[0]*=along;point[1]+=0.011;return point
    })
    const door=(along,ratio)=>{
      const point=pillar(side,mix(cowl,firewall,along),1,-0.021)
      return [point[0]-side*0.042*wave(ratio),mix(0.189,point[1],ratio),point[2]]
    }
    grid(carbon,24,12,door);trim(grate,0.022,along=>door(along,0.963),26)
    trim(belt,0.009,along=>{const point=door(0.213+0.161*along,0.755);point[0]-=side*0.071*wave(along);return point},13)
    const crown=depth=>roof(side,depth,0.866,-0.063)
    const rear=crown(hoop),elbow=[side*0.586,barHeight,hoop]
    const foot=[side*0.613,0.229,cowl+0.113],frontElbow=pillar(side,cowl+0.097,0.778,-0.137)
    if(id===19)frontElbow[2]+=0.117
    path(cage,0.022,[foot,[side*0.607,barHeight-0.114,foot[2]],frontElbow,crown(front),crown(mix(front,hoop,0.47)),rear],36)
    path(cage,0.023,[[side*0.613,0.218,hoop],elbow,blend(elbow,rear,0.742),rear,roof(side,hoop,0.588,-0.051),roof(side,hoop,0,-0.053)],28)
    line(cage,0.019,crown(front),roof(side,front,0,-0.061))
    line(cage,0.021,rear,[-side*0.562,0.347,hoop+0.043])
    line(cage,0.019,rear,[side*0.491,barHeight,firewall-0.047])
    line(cage,0.018,[side*0.602,0.315,foot[2]],elbow)
    line(cage,0.018,[side*0.602,barHeight-0.034,foot[2]],[side*0.611,0.315,hoop])
    if(side===-1){
      const net=(along,ratio)=>[mix(-0.549,-0.607,ratio),mix(mix(waist+0.025,lowRoof-0.152,along),waist-0.024,ratio),mix(cowl+0.37,hoop,along)]
      for(let row=0;row<4;row++)grid(suede,11,2,(along,ratio)=>net(along,(row+ratio*0.253)/3.253))
      for(let strip=0;strip<6;strip++)grid(suede,2,9,(along,ratio)=>net(0.245+(strip+along*0.199)*0.143,ratio))
      block(exit,net(0.047,0.45),[0.023,0.046,0.068])
    }
  }
  line(cage,0.019,[-0.581,barHeight,hoop],[0.581,barHeight,hoop])
  const shell=[[0,0.214,0.028,0.15],[0.26,0.203,0.077,0.117],[0.492,0.206,0.111,0.083],[0.63,0.239,0.158,0.11],[0.748,0.149,0.19,0.042],[0.847,0.186,0.205,0.169],[0.958,0.162,0.227,0.146],[1,0.117,0.228,0.061]]
  const seat=(along,ratio,push=0)=>{
    const across=along*2-1
    return [center+across*at(shell,ratio,1),mix(baseHeight,seatTop,ratio),seatDepth+at(shell,ratio,2)-at(shell,ratio,3)*across**4-push]
  }
  grid(carbon,38,46,seat);border(grate,0.011,seat,33,37)
  for(const [start,end] of [[0,0.31],[0.329,0.643],[0.756,0.977]]){
    const pad=(along,ratio)=>seat(0.109+0.782*along,mix(start,end,ratio),0.024+0.014*wave(along)*wave(ratio))
    grid(suede,23,13,pad);border(suede,0.009,pad,20,11)
  }
  const cushion=(along,ratio)=>[center+0.414*(along-0.5),baseHeight+0.028+0.061*ratio+0.103*(along*2-1)**4,seatDepth+0.044-0.411*ratio]
  grid(suede,24,16,cushion);border(carbon,0.011,cushion,21,13)
  const shoulder=lowRoof-0.439,lap=baseHeight+0.127
  const buckle=[center,lap+0.098,seatDepth-0.141]
  for(const side of [-1,1]){
    const slot=(along,ratio)=>seat(0.5+side*(0.094+0.235*along),0.661+0.067*ratio,0.012)
    grid(inlet,9,4,slot);border(grate,0.004,slot,9,5)
    const strap=shoulderHarness(slot,center,side,shoulder,seatDepth,buckle)
    grid(belt,6,27,strap);trim(grate,0.0017,ratio=>strap(0.817,ratio),22)
    grid(belt,5,3,(along,ratio)=>blend(slot(along,0.5),[center+side*(0.032+0.058*along),barHeight,hoop],ratio))
    const latch=strap(0.5,0.295);latch[2]-=0.009
    block(silver,latch,[0.067,0.028,0.01])
    for(const lower of [false,true])grid(belt,4,9,(along,ratio)=>{
      const point=lower?cushion(0.5+side*(0.047+0.101*along),0.507):cushion(0.5+side*0.472,0.17+0.124*along)
      return blend(buckle,point,ratio)
    })
  }
  oval(silver,buckle,[0.039,0.039,0.019]);oval(ruby,[center,buckle[1],buckle[2]-0.009],[0.027,0.027,0.019])
  const consoleTop=(along,ratio)=>{
    const across=along*2-1
    return [0.648*across,dash+0.039*wave(ratio)+0.031*hump((across+0.461)*5),cowl+0.295*ratio-0.041*across**4]
  }
  grid(suede,44,14,consoleTop);trim(carbon,0.019,along=>consoleTop(along,1),37)
  grid(carbon,44,6,(along,ratio)=>{const point=consoleTop(along,1);point[1]-=0.177*ratio;point[2]-=0.047*ratio;return point})
  const wheelDepth=Math.min(cowl+0.471,seatDepth-0.287),screen=Math.min(mid?0.402:0.332,wheelDepth-cowl-0.057),level=dash-0.054
  block(grate,[center,dash+0.007,cowl+screen],[0.194,0.112,0.038])
  block(lens,[center,dash+0.01,cowl+screen+0.023],[0.176,0.082,0.013])
  kit.lights(id,index=>[center+index*0.009,dash+0.061,cowl+screen+0.021],0.0035)
  line(black,0.037,[center,level-0.071,cowl+0.171],[center,level,wheelDepth])
  const finishWheel=kit.steering([center,level,wheelDepth],0.043/0.186)
  block(carbon,[center,level-0.011,wheelDepth],[0.257,0.094,0.019])
  for(const side of [-1,1]){
    path(suede,0.019,[[center+side*0.057,level-0.09,wheelDepth+0.024],[center+side*0.129,level-0.068,wheelDepth+0.021],[center+side*0.14,level,wheelDepth],[center+side*0.13,level+0.082,wheelDepth-0.014],[center+side*0.088,level+0.096,wheelDepth-0.019]],25)
    block(silver,[center+side*0.112,level,wheelDepth-0.04],[0.033,0.111,0.009]).rotation.x=-0.19
    for(let row=0;row<3;row++)oval([ruby,amber,skyBlue][row],[center+side*0.099,level+0.021-0.031*row,wheelDepth+0.014],[0.01,0.01,0.009])
  }
  finishWheel()
  touringDriver(kit,{parent,black,silver,low:false},center,belt,{depth:seatDepth-0.013,level:shoulder+0.188,reach:0.14,tilt:0.043/0.186,lap})
  block(grate,[0.041,0.348,seatDepth-0.236],[0.178,0.264,0.581])
  const panel=(along,ratio)=>[0.049+0.163*(along-0.5),0.447+ratio*(dash-0.465),cowl+0.432-0.145*ratio]
  grid(carbon,12,9,panel);border(grate,0.006,panel,10,6)
  for(let row=0;row<4;row++)for(let column=0;column<3;column++){
    const point=panel(0.2+0.296*column,0.139+row*0.242)
    block(row===3?exit:column===2?skyBlue:grate,point,[0.026,0.023,0.018])
  }
  const cylinder=[0.323,0.297,seatDepth-0.172]
  line(exit,0.075,[...cylinder.slice(0,2),cylinder[2]-0.208],[...cylinder.slice(0,2),cylinder[2]+0.208])
  for(const side of [-1,1]){
    oval(exit,[cylinder[0],cylinder[1],cylinder[2]+side*0.208],[0.075,0.075,0.039])
    trim(silver,0.008,angle=>[cylinder[0]+0.077*Math.sin(2*Math.PI*angle),cylinder[1]+0.077*Math.cos(2*Math.PI*angle),cylinder[2]+side*0.109],23)
  }
  block(silver,[cylinder[0],cylinder[1],cylinder[2]-0.251],[0.048,0.049,0.042])
  path(black,0.01,[[cylinder[0],cylinder[1],cylinder[2]-0.263],[0.334,0.271,cowl+0.22],[0.529,0.306,cowl+0.142],[0.54,dash-0.133,cowl+0.109]],23)
}
