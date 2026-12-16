import {coachkit,steel,mix,ease,hump,wave,coupeCabin,hingedWing,roadWindow,roadHandle,lampHousing,lampGlass,tailVane,wingShell,roofScoop,socketScrew,flankDuct,lightPipe} from './coachkit.js'

const body=[
  [-2.27,0.854,0.425,0.447,0.073],[-2.179,0.922,0.484,0.563,0.084],[-1.954,0.96,0.549,0.674,0.096],
  [-1.735,0.983,0.588,0.767,0.083],[-1.36,0.991,0.657,0.839,0.081],[-1.13,0.969,0.706,0.807,0.078],
  [-0.869,0.932,0.751,0.772,0.083],[-0.417,0.922,0.79,0.769,0.082],[0.054,0.925,0.825,0.777,0.086],
  [0.477,0.944,0.86,0.827,0.088],[0.921,0.987,0.889,0.931,0.119],[1.36,1.005,0.908,0.97,0.102],
  [1.744,0.996,0.914,0.953,0.094],[2.049,0.968,0.885,0.9,0.077],[2.282,0.933,0.832,0.817,0.069]
]
const canopy=[
  [-1.208,0.681,0.682],[-1.021,0.815,0.651],[-0.822,0.966,0.613],[-0.568,1.098,0.569],
  [-0.389,1.155,0.537],[-0.159,1.183,0.528],[0.064,1.185,0.534],[0.281,1.176,0.547],
  [0.523,1.148,0.563],[0.812,1.093,0.556],[1.106,1.037,0.531],[1.406,0.974,0.497],
  [1.741,0.923,0.484],[1.922,0.884,0.479]
]

export function amgone(config){
  const {paint,black,white,silver,red,glass,low}=config
  const windowUV=(along,ratio)=>[mix(-0.369-0.614*ratio+0.102*ratio**8,0.452+0.438*ratio-0.091*ratio**7,along),mix(0.055+0.311*along**6,0.942-0.088*along**4,ratio)]
  const kit=coachkit(config,{body,floor:0.109,front:0.187,back:0.151,
    opening:depth=>low?0:0.827*ease((depth+0.909)/0.087)*ease((0.673-depth)/0.091),
    glazing:{windowUV,columns:53,rows:19,road:true,sensors:false,color:0x203844,opacity:0.381,metalness:0.325,roughness:0.094},
    crease:(depth,ratio)=>-0.062*hump((depth+1.423)/0.549)*hump((ratio-0.511)/0.132)+0.013*hump((depth+1.661)/0.62)*hump((ratio-0.601)/0.017)-0.017*hump((depth-1.142)/0.621)*hump((ratio-0.608)/0.071),
    scallop:(depth,level)=>hump((depth+0.253)/0.651)*(-0.082*hump((level-0.365)/0.18)+0.016*hump((level-0.564)/0.047)),
    fascia:(end,level,ratio)=>end<0?-0.099*hump((level-0.222)/0.148)+0.029*hump(ratio/0.325):-0.113*hump((level-0.434)/0.201)
  })
  const {carbon,inlet,grate,lens,grid,trim,oval,block,border,duct,outlet,cap,wall,face,cabin,mirror,tail}=kit
  const clear=low?null:lampGlass(0xe1ebf8,.147),garnet=low?null:lampGlass(0xb2162a,.166)
  const turquoise=steel(0x00b9bf,0.421,0.225),scarlet=steel(0xe3240a,0.381,0.216),ruby=steel(0x760b14,0.487,0.167)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.208,-1.108,black],[-1.108,-0.381,glass],[-0.381,0.594,paint],[0.594,1.922,carbon]],depth=>0.206*hump((depth+1.051)/0.548)-0.273*hump((depth-1.67)/0.628),depth=>0.837-0.224*ease((depth-0.663)/0.637),0.051)
  const frames=roadWindow(config,windowUV,53,19)
  frames.frame(kit,pillar)
  if(!low){
    coupeCabin(kit,{roof,pillar,black,white,silver,cowl:-0.822,divider:0.582,seatDepth:-0.223,center:0.315,height:1.012,dashLevel:0.721,frontHeader:-0.381,rearHeader:0.594,rearEnd:1.308,rearSeats:false,digital:true,midEngine:false,accent:turquoise,road:24,instrument:'wide'})
    grid(carbon,27,11,(along,ratio)=>{
      const point=pillar(1,0.581,ratio,-0.014);point[0]*=2*along-1;point[1]+=0.037*(1-ratio)*(1-(2*along-1)**2);return point
    })
    const finishWheel=kit.steering()
    block(carbon,[-0.315,0.822,-0.34],[0.125,0.025,0.022])
    kit.lights(24,index=>[-0.315+0.007*index,0.829,-0.328])
    for(const side of [-1,1]){
      for(let key=0;key<3;key++)oval([turquoise,scarlet,silver][key],[-0.315+0.099*side,0.683-0.021*key,-0.278],[0.009,0.009,0.007])
      oval(carbon,[-0.315+0.069*side,0.616,-0.285],[0.027,0.027,0.014])
    }
    finishWheel()
  }
  const mouth=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.631-0.192*ratio),0.126+0.232*ratio-0.018*wave(along),0.022+push)
  duct(mouth,39,9,carbon,0.014)
  const lip=(along,ratio)=>{
    const across=along*2-1,point=face(-1,across,0.086+ratio*0.019+0.023*hump((Math.abs(across)-0.474)/0.151),0.122-0.234*ratio)
    point[0]+=0.14*across;return point
  }
  grid(carbon,78,11,lip);border(carbon,0.011,lip,65,12)
  const nostril=(along,ratio)=>{
    const across=2*along-1
    return cap(across>0?1:-1,-1.813+ratio*0.614+across**2*0.074,Math.abs(across)*(0.384+0.094*ratio),0.007)
  }
  grid(carbon,43,29,nostril);border(carbon,0.009,nostril,39,24)
  for(const position of [0.193,0.635]){
    grid(inlet,34,8,(along,ratio)=>nostril(0.082+0.836*along,position+0.297*ratio))
    trim(grate,0.009,along=>nostril(0.063+0.874*along,position),34)
  }
  const ram=(along,ratio,rise)=>{
    const across=2*along-1,depth=-0.123+1.252*ratio
    const height=(.0562+.023*wave(ratio))*(1-.894*ratio**7)
    return roof(across<0?-1:1,depth,Math.abs(across)*(.219+.113*wave(ratio)),mix(.003,.007+Math.sqrt(1-across**4)*height,rise))
  }
  roofScoop(kit,ram,scarlet,low)
  const spine=(along,rise,reach)=>{
    const depth=.593+1.302*along+.029*rise
    const width=(.005+.016*(1-rise)**2)*(.69+.31*wave(along))
    const base=roof(1,depth,0,-.007)
    const crest=1.242-.063*along-.205*along**5+.003*wave(reach)**2
    return [(2*reach-1)*width,mix(base[1],crest,rise),depth]
  }
  wingShell(grid,carbon,'amg-spine',47,17,spine)
  trim(grate,.0025,along=>spine(along,1,.5),47)
  const bolt=socketScrew(grid,silver,inlet,grate)
  const tailBand=(along,ratio)=>face(1,2*along-1,0.755+0.067*ratio-0.083*(2*along-1)**4,0.017)
  grid(carbon,71,8,tailBand);border(carbon,0.009,tailBand,65,7)
  const slide=(along,ratio,push=0)=>face(1,(2*along-1)*(0.755-0.239*ratio),0.081+0.383*ratio,0.043+0.036*ratio+push)
  grid(inlet,61,16,slide).name='tail-vane-bed';border(carbon,0.019,slide,49,14)
  for(const offset of [-0.564,-0.397,-0.232,-0.106,0.106,0.232,0.397,0.564]){
    const vane=(along,ratio)=>{
      const span=offset*(.718+.034*along+.109*ratio)
      const height=Math.abs(offset)<.15?.178:.928
      return slide(.5+span,.034+ratio*(height-.127*along),-.012+along*(.097-.039*ratio+.012*wave(ratio)))
    }
    tailVane(kit,vane,.010)
  }
  block(carbon,[0,0.551,2.279],[0.566,0.155,0.076]);block(grate,[0,0.56,2.32],[0.46,0.104,0.009])
  const shield=(around,size,push=0)=>{
    const angle=Math.PI*2*around,span=Math.cos(angle),rise=Math.sin(angle)
    const point=face(1,.121*size*Math.sign(span)*Math.abs(span)**.782,.306+.137*size*Math.sign(rise)*Math.abs(rise)**.715,.067+push)
    point[2]=mix(2.272+push,point[2],size**4)
    return point
  }
  grid(carbon,64,14,shield)
  grid(grate,64,6,(around,reach)=>shield(around,1,-.079*reach))
  trim(black,.006,around=>shield(around,1),58)
  outlet([0,.338,2.356],.076,.076,silver,null,.223)
  const blade=(along,ratio,upper,under)=>{
    const across=2*along-1,span=upper?0.544:0.886
    const level=upper?1.126+0.056*ratio:1.051+0.047*ratio-0.063*across**6
    return [across*span,level-0.014*wave(ratio)-under*(0.008+0.017*wave(ratio)),(upper?2.151+0.167*ratio:1.97+0.249*ratio)-0.097*across**2]
  }
  const pivot=blade(0.851,0.738,true,0.581)
  const moving=hingedWing(config,kit,pivot,0.269,blade(0.696,0.73,false,0),blade(0.819,0.335,true,1))
  const foil=upper=>{
    wingShell(grid,carbon,'pivot-foil',64,19,(along,ratio,reach)=>blade(along,ratio,upper,reach))
    trim(grate,.0024,along=>blade(along,1,upper,.5),56)
  }
  foil(false)
  moving(()=>foil(true))
  for(const side of [-1,1]){
    const anchor=blade(0.5+0.351*side,0.738,true,0.581)
    const foot=blade(0.5+0.216*side,0.934,false,0.32)
    kit.line(grate,0.012,foot,anchor)
    kit.line(carbon,0.009,blade(0.5+0.216*side,0.69,false,0.38),anchor)
    oval(silver,anchor,[0.015,0.009,0.009])
  }
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.009:0)+push)
    grid(glass,53,19,window);border(black,0.014,window,47,18)
    frames.post(kit,pillar,side,windowUV(0.802,0)[0],windowUV(0.737,1)[0],0.024)
    trim(black,0.015,along=>roof(side,mix(-1.129,-0.368,along),0.989,0.006),31)
    trim(black,0.013,along=>roof(side,-0.378,along,0.004),26)
    mirror(side,cap(side,-0.718,0.869),[side*0.997,0.934,-0.634],0.931,carbon)
    const sill=depth=>0.263+0.016*wave((depth+0.616)/1.297)
    doorJoints(side,sill,[[-0.405,-0.742,-0.881,0.048],[0.243,0.438,windowUV(0.737,1)[0],-0.007]])
    roadHandle(config,kit,wall,side,0.187,0.659,0.133,carbon,'flush')
    if(!low){
      trim(black,0.0027,along=>roof(side,-0.378+0.767*along,0.515+0.104*wave(along),0.002),32)
      trim(black,0.0027,across=>roof(side,mix(0.389,windowUV(0.802,0)[0],ease(across)),0.515+0.485*across,0.002),21)
    }
    const sidePort=(along,ratio,push=0)=>wall(side,-.892+along*(.516-.219*ratio),.218+ratio*.347-.059*along,.015+push)
    flankDuct(kit,sidePort,28,15,.031,carbon,low)
    const sideVane=(along,ratio)=>wall(side,-0.939+0.332*along*(1-0.742*ratio),0.121+0.424*ratio,0.021+0.084*along*(1-ratio))
    grid(carbon,17,19,sideVane);border(carbon,0.009,sideVane)
    trim(turquoise,0.015,along=>wall(side,-0.616+1.297*along,0.235+0.016*wave(along),0.014),38)
    const splitter=(along,ratio)=>wall(side,-0.717+1.639*along,0.108+0.085*ratio+0.152*along**6,0.021+0.046*(1-ratio))
    grid(carbon,49,9,splitter);border(carbon,0.007,splitter,42,8)
    const corner=(along,ratio,push=0)=>face(-1,side*mix(0.646-0.224*ratio,0.976-0.088*ratio**4,along),0.124+0.231*ratio+0.023*wave(along)+0.009*along,0.034+push)
    duct(corner,12,6,carbon,0.015)
    for(const level of [0.357,0.62])trim(grate,0.011,along=>corner(along,level,0.017),19)
    trim(white,0.007,along=>corner(0.446+0.554*along,0.978-0.33*along**4,0.023),22)
    const lamp=(along,ratio,lift=0)=>cap(side,-2.162+0.131*along+ratio*(0.093+0.154*along),0.454+0.41*along+0.018*ratio,0.011+lift)
    grid(lens,41,19,lamp);border(carbon,0.012,lamp,35,15)
    if(!low){
      const cover=(along,ratio)=>lamp(along,ratio,.004+.025*ease(ratio/.168)+.006*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-head',62,28,clear,cover,(along,ratio)=>lamp(along,ratio,-.023),{frame:grate,bead:.0025})
    }
    trim(white,0.007,along=>lamp(.043+.923*along,0.865,0.008),28).name='daylight-guide'
    for(let element=0;element<4;element++){
      const base=0.077+element*0.227
      if(low)grid(silver,7,6,(along,ratio)=>lamp(base+0.159*along,0.264+ratio*0.437,0.005))
      else{
        const projector=(around,reach,lift=0)=>{
          const angle=2*Math.PI*around
          return lamp(base+0.081+0.056*reach*Math.cos(angle),0.486+0.155*reach*Math.sin(angle),0.007+lift)
        }
        kit.headlamp(projector,white,false,.011)
        for(let chip=0;chip<4;chip++)grid(silver,3,2,(along,ratio)=>lamp(base+0.037+0.026*chip+along*0.019,0.716+0.06*ratio,0.006))
      }
      trim(white,0.006,along=>lamp(base+0.163*along,0.756-0.591*wave(along)**0.43,0.013),17).name='daylight-guide'
    }
    const louver=(along,ratio,lift=0)=>cap(side,-1.603+along*0.489,0.665+0.243*ratio,0.009+lift)
    grid(inlet,29,15,louver);border(carbon,0.009,louver)
    for(let slat=0;slat<3;slat++){
      const panel=(along,ratio)=>louver(0.027+slat*0.327+0.244*along,ratio,0.063*(1-along)+0.012*wave(ratio))
      grid(carbon,13,16,panel);border(grate,0.005,panel,12,15)
    }
    for(const spread of [0.117,0.219])grid(grate,17,4,(along,ratio)=>{
      const point=nostril(0.5+side*spread*(0.858+0.274*along),along);point[1]+=0.034*ratio*wave(along);return point
    })
    const vents=(along,ratio)=>roof(side,0.799+0.947*along,0.361+0.552*ratio,0.008)
    grid(inlet,39,13,vents);border(carbon,0.009,vents)
    for(let slat=0;slat<8;slat++)trim(carbon,0.017,ratio=>vents(0.069+0.119*slat+0.032*ratio,ratio),18)
    const bracket=(along,ratio,reach)=>{
      const root=cap(side,1.941+along*.154,.372,-.006)
      const tip=blade(.5+side*.216,.466+.513*along,false,.43)
      const gauge=.008+.005*wave(along)+.008*(1-ratio)**5
      return [mix(root[0],tip[0],ratio)+side*(2*reach-1)*gauge,mix(root[1],tip[1],ratio),mix(root[2],tip[2],ratio)+.013*wave(ratio)]
    }
    wingShell(grid,carbon,'amg-bracket',21,17,bracket)
    if(!low)for(const position of [.275,.761])bolt(bracket(position,.716,1),[side,0,0],.009)
    const net=(along,ratio,push=0)=>face(1,side*mix(0.771-0.516*ratio,0.957-0.068*ratio**4,along),0.233+0.499*ratio-0.073*along**3*ratio,0.019+push)
    duct(net,29,16,carbon,0.012)
    const tailLamp=(along,ratio,lift=0)=>face(1,side*(0.314+0.534*along+0.057*(1-ratio)),0.659+0.067*ratio-0.043*along**2,0.051+lift)
    grid(lens,38,10,tailLamp);border(grate,0.007,tailLamp,31,8)
    if(!low){
      const cover=(along,ratio)=>tailLamp(along,ratio,.021+.006*wave(along)*wave(ratio))
      lampHousing(kit,'hyper-tail',61,14,garnet,cover,(along,ratio)=>tailLamp(along,ratio,-.067),{frame:grate,bead:.002})
    }
    for(let segment=0;segment<3;segment++){
      const start=0.053+segment*0.302
      grid(ruby,12,6,(along,ratio)=>tailLamp(start+along*0.266,0.183+0.669*ratio,0.005))
      if(low)trim(red,0.008,along=>tailLamp(start+along*0.266,0.674,0.012),13)
      else lightPipe(grid,red,18,(along,up,reach)=>tailLamp(start+along*.266,.674+.119*up,.012+.005*reach))
    }
    outlet([side*.049,.231,2.349],.027,.027,silver,null,.173)
    trim(black,0.005,ratio=>cap(side,tail-0.276,ratio,0.004),29)
  }
}
