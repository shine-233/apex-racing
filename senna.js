import {coachkit,steel,mix,hump,wave,ease,at,blend,aperture,hingedWing,honeycomb,marking,roadWindow,lampHousing,lampGlass,tailVane,wingShell,roofScoop,flankDuct,lightPipe} from './coachkit.js'

const body=[
  [-2.31,0.861,0.469,0.505,0.081],[-2.198,0.898,0.497,0.596,0.085],[-2.012,0.947,0.533,0.697,0.086],
  [-1.733,0.962,0.576,0.786,0.074],[-1.342,0.969,0.635,0.833,0.073],[-1.126,0.947,0.654,0.794,0.074],
  [-0.873,0.909,0.682,0.709,0.078],[-0.621,0.881,0.711,0.711,0.072],[-0.135,0.885,0.752,0.75,0.066],
  [0.394,0.917,0.782,0.796,0.064],[0.728,0.955,0.819,0.872,0.067],[1.041,0.973,0.841,0.927,0.074],
  [1.341,0.979,0.867,0.954,0.089],[1.754,0.968,0.862,0.93,0.078],[2.025,0.935,0.844,0.896,0.084],
  [2.221,0.863,0.813,0.847,0.082]
]
const canopy=[
  [-1.268,0.637,0.663],[-1.049,0.776,0.646],[-0.764,0.958,0.607],[-0.518,1.068,0.572],[-0.351,1.117,0.551],
  [-0.127,1.15,0.536],[0.068,1.153,0.539],[0.286,1.13,0.536],[0.558,1.081,0.539],[0.831,1.024,0.511],
  [1.199,0.968,0.463],[1.528,0.896,0.429],[1.779,0.858,0.405]
]

const doorUV=(along,ratio)=>[mix(-0.615-0.148*ratio+0.027*ratio**8,0.061+0.288*ratio+0.049*wave(ratio),along),0.354+0.285*ratio+0.031*along+0.021*along**4]
const windowUV=(along,ratio)=>[mix(-0.289-0.789*ratio+0.074*ratio**7,0.227+0.457*ratio-0.075*ratio**6,along),mix(0.064,0.952-0.196*along**5,ratio)]
const skylightUV=(along,ratio)=>[-0.259+0.539*along+0.073*ratio,0.452+0.471*ratio]
const cowl=-0.898,bulkhead=0.644

function sidePanes(kit,window,glass,black,low){
  const {grid,trim,border,inlet}=kit
  const divider=ratio=>.816-.151*ratio
  const leading=ratio=>.236+.053*ratio
  const header=along=>.622-.057*wave(along)
  const fixed=(along,ratio)=>window(along*divider(ratio),ratio)
  const slider=(along,ratio,offset=0)=>{
    const height=mix(header(along),1,ratio)
    return window(mix(leading(ratio),divider(height),along),height,offset)
  }
  border(black,.012,window,54,24)
  if(low){
    grid(glass,62,24,window)
    trim(black,.011,ratio=>window(divider(ratio),ratio,.006),25)
    trim(black,.007,along=>slider(along,0,.006),23)
    trim(black,.008,ratio=>slider(0,ratio,.006),14)
    return
  }
  const split=leading(0)/divider(header(0))
  grid(glass,16,16,(along,ratio)=>fixed(split*along,.622*ratio)).name='senna-fixed'
  grid(glass,32,16,(along,ratio)=>{
    const height=header(along)
    return window(mix(leading(0),divider(height),along)*divider(height*ratio)/divider(height),height*ratio)
  }).name='senna-fixed'
  grid(glass,16,12,(along,ratio)=>window(leading(ratio)*along,mix(.622,1,ratio))).name='senna-fixed'
  grid(glass,32,12,(along,ratio)=>slider(along,ratio,-.005)).name='senna-slider'
  grid(glass,18,28,(along,ratio)=>window(mix(divider(ratio),1,along),ratio)).name='senna-quarter'
  const gasket=(path,segments,width)=>{
    const rim=(along,around)=>{
      const angle=Math.PI*2*around,cosine=Math.cos(angle),sine=Math.sin(angle)
      const edge=Math.sign(cosine)*Math.abs(cosine)**.51
      return path(along,width*edge,-.003+.012*Math.sign(sine)*Math.abs(sine)**.51)
    }
    grid(black,segments,16,rim).name='senna-seal'
    for(const slot of [.092,.408])trim(inlet,.0017,along=>rim(along,slot),segments)
  }
  gasket((ratio,delta,push)=>window(divider(ratio)+delta,ratio,push),36,.01)
  gasket((along,delta,push)=>window(mix(leading(0),divider(header(along)),along),header(along)+delta,push),32,.021)
  gasket((ratio,delta,push)=>window(leading(ratio)+delta,mix(.622,1,ratio),push),14,.006)
  trim(inlet,.006,along=>slider(along,1,-.005),32)
}

export function senna(config){
  const {paint,black,glass,white,silver,low}=config
  const kit=coachkit(config,{body,floor:0.104,front:0.163,back:0.191,
    opening:depth=>low?0:0.888*ease((depth-cowl+0.081)/0.081)*ease((bulkhead-depth+0.083)/0.083),
    doorPanel:low?null:({side,start,end,deck,wall,floor,grid})=>{
      const boundary=(along,ratio)=>{
        const depth=mix(start,end,along)
        return [depth,mix(floor,deck(depth,1),ratio)]
      }
      const shell=(...args)=>{
        const panel=grid(...args)
        panel.name='flank-mount'
        return panel
      }
      aperture(shell,paint,boundary,doorUV,(depth,level)=>wall(side,depth,Math.min(level,deck(depth,1))),48,21)
    },
    glazing:{windowUV,columns:62,rows:24,road:true,sensors:false,color:0x1d3347,opacity:0.408,metalness:0.408,roughness:0.087,
      skylight:{start:-0.319,end:0.453,project:skylightUV,columns:26,rows:19}
    },
    crease:(depth,ratio)=>hump((depth+1.567)/0.604)*(-0.039*hump((ratio-0.516)*8.9)+0.021*hump((ratio-0.329+0.085*(depth+1.72))*32))-0.042*hump((depth-1.423)/0.529)*hump((ratio-0.571)*12),
    scallop:(depth,level)=>hump((depth-0.097)/0.798)*(-0.095*hump((level-0.437-0.156*depth)/0.212)+0.021*hump((level-0.229-0.098*depth)/0.056)),
    fascia:(end,level,ratio)=>end<0?0.047*hump(ratio*3.87)-0.072*hump((level-0.251)*8.44):-0.1*hump((level-0.412)*5.397)
  })
  const {carbon,grate,inlet,lens,grid,trim,line,oval,border,cap,wall,face,cabin,mirror,nose,tail}=kit
  const clear=low?null:lampGlass(0xddebf4,.145)
  const kingfisher=steel(0x08a1c5,0.54,0.223),ruby=steel(0x710916,0.476,0.187),titanium=steel(0x897c69,0.69,0.26)
  const bands=[[-1.268,-1.162,black],[-1.162,-0.319,glass],[0.453,0.61,glass],[0.61,1.779,carbon]]
  if(low)bands.push([-0.319,0.453,carbon])
  const {roof,pillar,doorJoints}=cabin(canopy,bands,depth=>0.221*hump((depth+1.157)*2.5)-0.115*hump((depth-1.396)*2.632),depth=>0.888-0.209*ease((depth-0.689)/0.81),0.052)
  roadWindow(config,windowUV,62,24).frame(kit,pillar)
  const scoop=(along,ratio,rise=1)=>{
    const across=2*along-1,arch=Math.sqrt(Math.max(0,1-across**6))
    return roof(across<0?-1:1,-0.128+1.574*ratio,Math.abs(across)*(0.315+0.161*wave(ratio)),mix(.001,.004+arch*(.03+.021*wave(ratio)),rise))
  }
  roofScoop(kit,scoop,grate,low)
  const mesh=low?inlet:honeycomb(61)
  const opening=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.477-0.05*ratio),0.108+0.344*ratio-0.013*wave(along),0.023+push)
  grid(mesh,57,16,opening);border(carbon,0.014,opening,48,16)
  trim(grate,0.006,along=>opening(along,0.272,0.024),39)
  trim(carbon,0.017,along=>opening(along,0.861,0.019),42)
  const bridge=(along,ratio)=>cap(along<0.5?-1:1,-1.083-0.525*ratio+0.027*(2*along-1)**2,Math.abs(2*along-1)*(0.434-0.273*ratio**0.622),0.007+0.038*wave(along)*ratio)
  grid(carbon,42,29,bridge);border(grate,0.005,bridge,42,29)
  grid(inlet,36,7,(along,ratio)=>blend(bridge(along,1),cap(along<0.5?-1:1,-1.639,Math.abs(2*along-1)*0.161),ratio))
  if(!low)marking(grid,silver,'MCLAREN',(along,ratio)=>cap(along<0.5?1:-1,-2.079-0.029*ratio,Math.abs(2*along-1)*0.089,0.005))
  const splitter=(along,ratio)=>{
    const across=along*2-1,point=face(-1,across,0.086+0.013*wave(ratio)+0.026*across**6,0.149-0.202*ratio)
    point[0]+=0.11*across;return point
  }
  grid(carbon,71,8,splitter);border(carbon,0.01,splitter,64,8)
  sennaTail(config,kit,mesh,ruby,titanium)
  const airfoil=(along,ratio,second,under=0)=>{
    const across=along*2-1,chord=second?0.095:0.272
    const section=0.2969*Math.sqrt(ratio)-0.126*ratio-0.3516*ratio**2+0.2843*ratio**3-0.1015*ratio**4
    const thickness=0.003+chord*1.29*section
    const height=(second?1.139+ratio*0.032:1.085+ratio*0.064)+0.014*across**4-0.084*chord*wave(ratio)-under*thickness+0.021*hump(across*5.697)
    return [across*0.933,height,(second?2.221+0.095*ratio:1.933+0.272*ratio)-0.078*across**2+0.039*across**8]
  }
  const spine=(side,along,ratio,push=0)=>[side*(0.355+0.026*ratio+push),0.811+0.304*ratio+0.024*along,1.673+0.309*ratio+along*(0.226-0.126*ratio)]
  const axis=spine(1,0.582,0.927)
  const moving=hingedWing(config,kit,axis,0.184,spine(1,0.97,0.514,0.019),airfoil(0.714,0.782,false,1))
  for(const second of [false,true])moving(()=>{
    wingShell(grid,carbon,'pivot-foil',69,21,(along,ratio,reach)=>airfoil(along,ratio,second,reach))
    for(const edge of [0,1]){
      trim(edge?grate:carbon,edge?0.002:0.003,along=>airfoil(along,edge,second,0.5),65)
    }
  })
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.01:0)+push)
    sidePanes(kit,window,glass,black,low)
    trim(black,0.016,along=>roof(side,mix(-1.193,0.531,along),0.987,0.004),49)
    const skylight=(along,ratio)=>roof(side,...skylightUV(along,ratio),low?0.005:0)
    grid(glass,26,19,skylight);border(black,0.007,skylight)
    mirror(side,cap(side,-.753,.933),[.97345*side,.914,-.714],.912,carbon)
    const door=(along,ratio,push=0)=>wall(side,...doorUV(along,ratio),(low?0.012:0)+push)
    grid(glass,48,21,door);border(carbon,0.021,door,41,16)
    trim(grate,0.005,along=>door(along,0.048,0.005),28)
    if(!low){
      border(carbon,0.009,(along,ratio)=>roof(side,...skylightUV(along,ratio),-0.009),26,19)
      border(inlet,0.008,(along,ratio)=>door(along,ratio,-0.022),48,21)
      for(const edge of [0,1]){
        grid(carbon,48,4,(along,ratio)=>door(along,edge,-0.022*ratio))
        grid(carbon,21,4,(along,ratio)=>door(edge,along,-0.022*ratio))
        grid(carbon,26,4,(along,ratio)=>roof(side,...skylightUV(along,edge),-0.009*ratio))
        grid(carbon,19,4,(along,ratio)=>roof(side,...skylightUV(edge,along),-0.009*ratio))
      }
      trim(black,0.0026,along=>roof(side,-0.306+0.677*along,0.391,0.002),25)
      trim(black,0.0026,along=>roof(side,0.371+0.054*along,0.391+0.609*along,0.002),17)
    }
    const sill=depth=>0.336+0.067*Math.max(0,(depth+0.552)/1.049)**5
    doorJoints(side,sill,[[-0.661,-0.831,-1.004,-0.009],[0.442,0.516,0.609,-0.055]])
    const release=(along,ratio,lift=0)=>wall(side,0.247+0.109*along+0.013*ratio,0.429+0.113*along+0.044*ratio,0.005+lift)
    grid(carbon,20,7,release).name='door-handle'
    border(inlet,0.003,release,20,7)
    grid(paint,16,6,(along,ratio)=>release(0.081+0.838*along,0.474+0.469*ratio,0.004+0.008*wave(along)))
    const intake=(along,ratio,push=0)=>wall(side,mix(.464+.09*ratio-.072*wave(ratio),.535+.266*ratio+.121*wave(ratio),along),.359+.375*ratio+.028*along,.013+push)
    flankDuct(kit,intake,36,22,.031,carbon,low)
    grid(paint,27,29,(along,ratio)=>blend(intake(1,ratio,0.027*wave(ratio)),wall(side,0.912,0.382+0.379*ratio,0.003),along))
    const skirt=(along,ratio,push=0)=>wall(side,mix(-0.603+0.051*ratio,0.616-0.119*ratio,along),0.169+0.157*ratio+0.067*along**5,0.003+push+0.047*wave(ratio)*wave(along))
    grid(paint,57,16,skirt);trim(paint,0.006,along=>skirt(along,1),52)
    trim(black,0.003,ratio=>skirt(0,ratio,0.004),21)
    trim(black,0.003,along=>skirt(0.857*along,0,0.004),47)
    trim(black,0.003,ratio=>skirt(0.857+ratio*0.089,ratio,0.004),27)
    trim(carbon,0.007,along=>wall(side,mix(-0.904,0.882,along),0.106,0.058),54)
    const corner=(along,ratio,push=0)=>face(-1,side*mix(0.483-0.059*ratio,0.972-0.016*ratio,along),0.118+0.336*ratio+0.008*along,0.024+push)
    grid(inlet,33,13,corner);border(carbon,0.012,corner,29,13)
    for(const level of [0.153,0.352]){
      const blade=(along,ratio)=>corner(0.051+0.718*along,level+0.057*ratio-0.047*wave(along),0.026+0.058*ratio)
      grid(paint,22,6,blade);trim(paint,0.008,along=>blade(along,1),24)
    }
    const cheek=(along,ratio,push=0)=>wall(side,mix(nose,-1.784-0.033*ratio,along),0.113+ratio*(0.31+0.079*along),0.006+0.021*wave(ratio)+push)
    grid(carbon,24,12,cheek);border(carbon,0.008,cheek)
    grid(carbon,14,27,(along,ratio)=>blend(corner(1,ratio),cheek(0,ratio),along))
    grid(paint,22,21,(along,ratio)=>cheek(0.07+0.493*along+0.354*(1-ratio),ratio,0.006))
    const eye=(along,ratio,lift=0)=>cap(side,-2.305+0.367*along+ratio*0.033,0.423+0.278*along+ratio*(0.533-0.299*along),0.009+lift)
    grid(lens,33,21,eye);border(carbon,0.011,eye,29,22)
    if(!low){
      const cover=(along,ratio)=>eye(along,ratio,.004+.024*ease(along/.52)+.006*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-head',56,32,clear,cover,(along,ratio)=>eye(along,ratio,-.024),{frame:grate,bead:.0024})
    }
    trim(white,0.007,ratio=>corner(0.067+0.851*ratio,0.932-0.043*wave(ratio),0.019),31)
    trim(grate,0.006,ratio=>eye(0.691+0.047*wave(ratio),0.081+0.842*ratio,0.011),24)
    grid(carbon,34,12,(along,ratio)=>{
      const point=blend(corner(along,1),eye(0,along),ratio)
      point[2]-=0.017*wave(ratio)
      point[1]+=0.012*wave(ratio)
      return point
    })
    for(let unit=0;unit<4;unit++){
      const projector=(around,extent,lift=0)=>eye(0.754+0.041*unit+0.069*extent*Math.cos(Math.PI*2*around),0.177+0.197*unit+0.087*extent*Math.sin(Math.PI*2*around),0.005+lift)
      kit.headlamp(projector,white,false,low?0:.009)
    }
    trim(black,0.003,along=>cap(side,mix(nose,-1.194,along),0.423+0.057*along,0.004),41)
    trim(black,0.003,along=>cap(side,-1.195+0.152*along,0.481+0.514*along,0.004),21)
    const inletTop=(along,ratio)=>roof(side,0.615+0.923*along,0.493+0.421*ratio,0.008)
    grid(inlet,43,15,inletTop);border(grate,0.007,inletTop)
    for(let slat=0;slat<9;slat++)trim(grate,0.012,ratio=>inletTop(0.075+0.104*slat,ratio),14)
    const bay=(along,ratio)=>cap(side,1.664+0.462*along,0.388+0.433*ratio,0.006)
    grid(inlet,31,19,bay);border(carbon,0.008,bay)
    for(let slat=0;slat<5;slat++)trim(carbon,0.013,ratio=>bay(0.101+0.197*slat,ratio),24)
    const endplate=(along,ratio,push=0)=>[side*(0.932+0.006*wave(ratio)+push),mix(0.967+0.041*along,1.127+0.061*along,ratio)+0.014*wave(along)*ratio,1.989+0.302*along-0.121*(1-along)*ratio+0.014*ratio*along]
    for(const edge of [0,1]){
      grid(carbon,15,21,(along,ratio)=>spine(side,along,ratio,0.024*edge-0.012))
      grid(carbon,21,3,(along,ratio)=>spine(side,edge,along,0.024*ratio-0.012))
      grid(carbon,15,3,(along,ratio)=>spine(side,along,edge,0.024*ratio-0.012))
      trim(carbon,0.012,ratio=>spine(side,edge,ratio),21)
    }
    if(!low){
      const pivot=spine(side,0.582,0.927)
      const lug=(extend)=>[pivot[0]+side*extend,pivot[1],pivot[2]]
      line(grate,0.027,lug(-0.022),lug(0.022))
      for(const edge of [-1,1]){
        oval(titanium,lug(0.022*edge),[0.004,0.017,0.017])
        oval(black,lug(0.026*edge),[0.002,0.007,0.007])
        for(const level of [0.29,0.52,0.8])oval(titanium,spine(side,0.542,level,0.012*edge),[0.002,0.004,0.004])
      }
    }
    moving(()=>{
      for(const edge of [0,1]){
        grid(edge?paint:carbon,21,12,(along,ratio)=>endplate(along,ratio,0.014*edge-0.007))
        grid(carbon,21,2,(along,ratio)=>endplate(along,edge,0.014*ratio-0.007))
        grid(carbon,12,2,(along,ratio)=>endplate(edge,along,0.014*ratio-0.007))
      }
      border(carbon,0.007,endplate,21,11)
      trim(paint,0.006,along=>endplate(along,0.028,0.006),19)
      if(low)return
      const hinge=(along,ratio)=>blend(airfoil(0.5+side*(0.207+0.018*along),0.916,false,0.644),airfoil(0.5+side*(0.207+0.018*along),0.245,true,0.632),ratio)
      grid(grate,3,8,hinge);border(carbon,0.005,hinge,3,7)
      for(const [along,ratio] of [[0.054,0.792],[0.623,0.821],[0.871,0.896],[0.976,0.932]]){
        oval(titanium,endplate(along,ratio,0.007),[0.002,0.006,0.006])
      }
    })
    trim(black,0.004,ratio=>cap(side,tail-0.073,0.266+0.674*ratio,0.005),28)
  }
  if(!low)sennaCabin(kit,{black,silver,kingfisher,roof,pillar})
}

function sennaTail({red,silver,black,low},{grid,trim,border,wall,face,carbon,inlet,outlet,grate,showPlate},mesh,ruby,titanium){
  const garnet=low?null:lampGlass(0xba1424,.153)
  const rear=(along,ratio,push=0)=>face(1,(along*2-1)*(0.961+0.029*ratio),0.384+0.39*ratio-0.027*wave(along),0.019+push)
  grid(mesh,72,24,rear);border(carbon,0.014,rear,72,24)
  const underside=(along,ratio,push=0)=>face(1,2*along-1,0.102+0.359*ratio+0.095*(2*along-1)**8*(1-ratio),0.043+push)
  grid(inlet,79,27,underside).name='tail-vane-bed';border(carbon,0.008,underside,71,26)
  const splitter=(along,ratio)=>underside(along,0.695+0.072*wave(ratio)+0.263*ratio,0.118*wave(ratio))
  grid(carbon,79,23,splitter)
  trim(grate,0.007,along=>splitter(along,0.521),69)
  const ramp=(along,ratio)=>underside(along,0.041+0.329*ratio+0.037*wave(along),0.087*(1-ratio))
  grid(carbon,72,19,ramp);trim(grate,0.007,along=>ramp(along,0),69)
  const muffler=(along,ratio,push=0)=>face(1,(2*along-1)*(0.14+0.169*ratio),0.564+0.241*ratio,0.048+push)
  grid(carbon,34,12,muffler);border(grate,0.008,muffler)
  for(const [across,level,size] of [[-.111,.728,.077],[.111,.728,.077],[0,.629,.052]]){
    outlet(face(1,across,level,.127),size,size*.862,titanium,[grate,titanium,silver],.196)
  }
  for(const side of [-1,1]){
    const lamp=(along,ratio,push=0)=>face(1,side*(0.311+0.665*along),0.673+0.016*along+0.036*ratio+0.013*wave(along),0.069+push)
    grid(ruby,41,7,lamp);border(carbon,0.009,lamp,39,7)
    if(!low){
      const cover=(along,ratio)=>lamp(along,ratio,.019+.004*wave(along)*wave(ratio))
      lampHousing({grid,trim,carbon},'hyper-tail',67,12,garnet,cover,(along,ratio)=>lamp(along,ratio,-.085),{frame:grate,bead:.0019})
    }
    if(low)trim(red,0.008,along=>lamp(0.017+0.971*along,0.462,0.009),43)
    else lightPipe(grid,red,67,(along,up,reach)=>lamp(.017+.971*along,.448+.216*up,.009+.005*reach))
    if(!low)for(let point=0;point<24;point++)trim(red,0.0023,along=>lamp((point+0.25+0.565*along)/24,0.709,0.006),4)
    const lip=(along,ratio)=>face(1,side*mix(0.251,0.998,along),0.641+0.043*ratio+0.013*wave(along),0.035+0.062*wave(ratio))
    grid(carbon,41,12,lip);trim(grate,0.003,along=>lip(along,0.398),35)
    trim(ruby,0.016,along=>splitter(0.5+side*(0.317+0.111*along),0.519),21)
    const bumper=(along,ratio,push=0)=>wall(side,mix(1.763,2.221,along),0.106+ratio*(0.22+0.364*along)+0.05*(1-along)**5,0.008+push)
    grid(carbon,33,18,bumper);trim(grate,0.006,along=>bumper(along,1),29)
    grid(carbon,17,29,(along,ratio)=>{
      const lateral=0.5+side*0.5
      const point=ratio<0.6?underside(lateral,ratio/0.6):rear(lateral,(ratio-0.6)*1.947)
      return blend(bumper(1,ratio),point,along)
    })
    grid(carbon,16,32,(along,ratio)=>blend(underside(0.5+side*0.5,ratio),blend(ramp(0.5+side*0.5,0),splitter(0.5+side*0.5,0.5),ratio),along))
    for(const station of [0.157,0.281,0.413]){
      const vane=(along,ratio)=>underside(.5+side*(station+.008*along),.021+ratio*(.692-.068*along),-.012+along*(.116+ratio*.029))
      tailVane({grid,carbon,grate},vane,.012)
    }
  }
  const plate=(along,ratio)=>face(1,0.54*(along-0.5),0.321+0.132*ratio,0.178)
  showPlate(plate,grate,0.007)
}

function sennaCabin(kit,{black,silver,kingfisher,roof,pillar}){
  const {grid,line,path,trim,block,oval,carbon,grate,inlet,lens,wall,border,deck}=kit
  const suede=steel(0x202328,0.04,0.91),belt=steel(0x0e1117,0.03,0.78)
  const seatProfile=[
    [0.303,0.227,0.107,0.154],[0.419,0.224,0.126,0.134],[0.572,0.217,0.184,0.115],
    [0.694,0.241,0.218,0.081],[0.771,0.218,0.239,0.063],[0.835,0.129,0.273,0.035],
    [0.945,0.113,0.323,0.041],[1.004,0.09,0.34,0.03],[1.021,0.038,0.345,0.009]
  ]
  block(inlet,[0,0.19,-0.132],[1.402,0.031,1.548])
  for(const side of [-1,1]){
    const sill=(along,ratio)=>{
      const depth=mix(cowl,bulkhead,along),outside=wall(side,depth,0.293+0.106*along,-0.003)
      return blend([side*0.601,0.201,depth],outside,ratio**2)
    }
    grid(carbon,40,6,sill)
    trim(grate,0.014,along=>sill(along,0.837),38)
    for(const depth of [cowl,bulkhead]){
      grid(inlet,24,6,(across,ratio)=>[side*across*0.74,mix(0.194,deck(depth,across*0.85),ratio),depth])
      grid(carbon,12,12,(across,ratio)=>blend([side*0.74,mix(0.198,deck(depth,0.85),ratio),depth],wall(side,depth,mix(0.197,deck(depth,1),ratio),-0.004),across))
    }
    grid(suede,24,10,(across,ratio)=>blend([0,at(canopy,bulkhead,1),bulkhead],pillar(side,bulkhead,ratio),across))
    grid(carbon,24,10,(across,ratio)=>blend([side*across*0.793,deck(bulkhead,across*0.87),bulkhead],roof(side,bulkhead,across),ratio))
    trim(grate,0.019,ratio=>pillar(side,-1.049+0.752*ratio,1-ratio,-0.018),28)
    trim(carbon,0.024,along=>pillar(side,mix(-0.954,0.592,along),0.995,-0.034),36)
    trim(kingfisher,0.002,along=>pillar(side,mix(-0.516,0.195,along),0.99,-0.056),25)
    const center=side*0.336
    const back=(across,level,lift=0)=>[center+across*at(seatProfile,level,1),level,at(seatProfile,level,2)-across**4*at(seatProfile,level,3)-lift]
    const shell=(along,ratio)=>back(2*along-1,0.303+0.718*ratio)
    grid(carbon,24,47,shell);border(grate,0.009,shell,21,42)
    for(const [bottom,top,span] of [[0.329,0.472,0.628],[0.48,0.633,0.642],[0.641,0.746,0.61],[0.846,0.996,0.89]]){
      const insert=(along,ratio)=>back((2*along-1)*span*(0.876+0.124*wave(ratio)),mix(bottom,top,ratio),0.012+0.032*wave(ratio)*wave(along))
      grid(suede,13,11,insert);border(suede,0.008,insert,11,7)
    }
    const base=(along,ratio)=>[center+0.225*(2*along-1),0.281+0.043*ratio+0.119*(2*along-1)**4*(1-0.672*ratio**3),0.148-0.441*ratio]
    grid(carbon,25,18,base);border(carbon,0.011,base,22,14)
    for(const edge of [-1,1]){
      for(const [bottom,top] of [[0.358,0.568],[0.579,0.742]]){
        const rib=(along,ratio)=>back(edge*(0.691+0.262*along),mix(bottom,top,ratio),0.009+0.033*wave(along)*wave(ratio))
        grid(suede,8,12,rib);trim(kingfisher,0.0021,ratio=>rib(0.804,ratio),14)
      }
      const slot=(along,ratio)=>back(edge*(0.167+0.402*along),0.763+0.049*ratio,0.008)
      grid(inlet,8,5,slot);border(grate,0.004,slot,9,5)
      const strap=(along,ratio)=>back(edge*(0.164+0.28*along+0.24*wave(ratio)),0.784-0.41*ratio,0.017+0.052*ease(6*ratio))
      grid(belt,5,24,strap);trim(grate,0.0017,ratio=>strap(0.843,ratio),23)
      const cushion=(along,ratio)=>{
        const point=base(0.5+edge*(0.011+0.327*along),0.086+0.886*ratio)
        point[1]+=0.019+0.024*wave(ratio)*wave(along)
        return point
      }
      grid(suede,10,14,cushion);border(suede,0.008,cushion,9,11)
    }
    line(grate,0.021,[center,0.233,-0.244],[center,0.233,0.151])
    block(silver,[center,0.37,0.039],[0.072,0.042,0.022])
    block(black,[center,0.372,0.022],[0.038,0.035,0.017])
  }
  const dash=(along,ratio)=>{
    const span=2*along-1
    return [0.719*span,0.658+0.06*wave(ratio)+0.044*hump((span+0.47)*4.6),-0.878+0.429*ratio-0.074*span**4]
  }
  grid(suede,58,16,dash)
  grid(carbon,58,8,(along,ratio)=>{
    const point=dash(along,1);point[1]-=ratio*0.141;point[2]-=ratio*0.086;return point
  })
  trim(grate,0.014,along=>dash(along,1),45)
  trim(kingfisher,0.002,along=>dash(along,0.941),41)
  const hub=[-0.336,0.636,-0.301]
  const grip=around=>{
    const angle=2*Math.PI*around,level=Math.max(-0.831,Math.cos(angle))
    return [hub[0]+0.167*Math.sin(angle),hub[1]+0.158*level,hub[2]-0.037*level]
  }
  line(black,0.044,hub,[-0.336,0.597,-0.55])
  const finishWheel=kit.steering(hub,0.037/0.158)
  oval(carbon,hub,[0.073,0.067,0.042])
  trim(suede,0.017,grip,58);trim(kingfisher,0.018,along=>grip(-0.01+0.02*along),5)
  for(const side of [-1,1]){
    path(carbon,0.019,[hub,[hub[0]+side*0.088,0.629,-0.309],grip(0.24*side)],12)
    path(grate,0.012,[[hub[0]+side*0.123,0.566,-0.342],[hub[0]+side*0.14,0.642,-0.361],[hub[0]+side*0.091,0.747,-0.38]],15)
  }
  line(carbon,0.016,hub,grip(0.5))
  finishWheel()
  for(const side of [-1,1]){
    block(grate,[side*0.639,0.646,-0.522],[0.108,0.067,0.04])
    for(let slat=0;slat<4;slat++)block(inlet,[side*0.639,0.623+0.015*slat,-0.501],[0.096,0.007,0.005])
  }
  oval(grate,[-0.336,0.727,-0.483],[0.184,0.069,0.063])
  block(lens,[-0.336,0.714,-0.431],[0.264,0.068,0.027])
  block(kingfisher,[-0.336,0.735,-0.416],[0.183,0.003,0.002])
  block(carbon,[0,0.319,-0.074],[0.138,0.226,0.783])
  block(grate,[0,0.546,-0.381],[0.158,0.263,0.057]).rotation.x=-0.218
  block(lens,[0,0.553,-0.35],[0.136,0.225,0.009]).rotation.x=-0.218
  for(let index=0;index<3;index++)block(silver,[-0.039+index*0.039,0.436,-0.168],[0.03,0.013,0.027])
  block(grate,[0,1.102,-0.116],[0.109,0.038,0.315])
  for(let index=0;index<4;index++)block(index===2?kingfisher:silver,[0,1.079,-0.204+0.056*index],[0.043,0.013,0.022])
}
