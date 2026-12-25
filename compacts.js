import {coachkit,steel,mix,hump,wave,ease,roadHandle,roadInterior,honeycomb,marking,blend,roadDuct,coupeWing,wingEndplate,lampHousing,lampGlass,coveredProjector,roundGrid,diffuserBlade,wrappedTail,roofSpoiler,serviceCover,flankDuct,hoodLouvers} from './coachkit.js'

const civic={
  body:[
    [-2.247,0.817,0.792,0.789,0.092],[-2.174,0.873,0.827,0.837,0.086],[-1.982,0.919,0.853,0.878,0.083],
    [-1.673,0.941,0.871,0.927,0.079],[-1.368,0.945,0.895,0.953,0.079],[-1.084,0.923,0.917,0.941,0.074],
    [-0.749,0.893,0.931,0.938,0.066],[-0.046,0.887,0.947,0.952,0.069],[0.627,0.899,0.962,0.978,0.071],
    [1.032,0.933,0.995,1.034,0.086],[1.373,0.945,1.017,1.063,0.083],[1.743,0.937,1.036,1.072,0.074],
    [2.083,0.893,1.038,1.049,0.083],[2.224,0.843,1.027,1.018,0.085]
  ],
  roof:[[-0.966,0.897,0.736],[-0.738,1.032,0.702],[-0.405,1.255,0.653],[-0.167,1.346,0.634],[0.086,1.39,0.613],[0.368,1.405,0.609],[0.772,1.376,0.607],[1.088,1.314,0.609],[1.421,1.213,0.627],[1.766,1.101,0.648],[2.016,1.023,0.666]],
  glass:[-0.896,-0.129,0.902,1.949],side:[-0.087,-0.881,0.868,1.662],posts:[0.263,0.989],seams:[-0.932,0.376,1.063],width:0.999,
  floor:0.119,front:0.173,back:0.133
}
const fit={
  body:[
    [-2.008,0.706,0.688,0.716,0.077],[-1.912,0.769,0.751,0.788,0.096],[-1.697,0.814,0.809,0.86,0.098],
    [-1.421,0.835,0.869,0.92,0.087],[-1.252,0.841,0.905,0.941,0.077],[-0.941,0.827,0.926,0.938,0.069],
    [-0.521,0.817,0.931,0.943,0.074],[-0.067,0.821,0.953,0.957,0.076],[0.401,0.827,0.972,0.984,0.079],
    [0.891,0.84,1.002,1.022,0.083],[1.264,0.847,1.037,1.048,0.082],[1.667,0.834,1.058,1.062,0.085],
    [1.891,0.811,1.041,1.034,0.076],[1.999,0.754,1.016,1.004,0.072]
  ],
  roof:[[-1.359,0.851,0.673],[-1.147,1.012,0.657],[-0.866,1.199,0.632],[-0.552,1.381,0.602],[-0.312,1.471,0.583],[-0.064,1.514,0.574],[0.331,1.536,0.577],[0.891,1.525,0.593],[1.324,1.487,0.619],[1.617,1.442,0.633],[1.793,1.314,0.648],[1.952,1.024,0.673]],
  glass:[-1.243,-0.282,1.572,1.932],side:[-0.241,-1.061,1.381,1.784],posts:[0.239,1.017],seams:[-0.806,0.292,0.973],width:0.91,
  floor:0.144,front:0.181,back:0.123
}
const corolla={
  body:[
    [-2.272,0.757,0.719,0.743,0.081],[-2.178,0.818,0.764,0.793,0.079],[-1.932,0.866,0.812,0.859,0.082],
    [-1.638,0.886,0.841,0.91,0.084],[-1.344,0.888,0.872,0.941,0.074],[-1.035,0.872,0.912,0.948,0.076],
    [-0.732,0.858,0.932,0.952,0.083],[-0.152,0.854,0.951,0.969,0.071],[0.464,0.866,0.974,0.997,0.077],
    [1.056,0.885,1.008,1.037,0.079],[1.352,0.89,1.042,1.066,0.076],[1.748,0.883,1.067,1.069,0.078],
    [2.106,0.858,1.064,1.049,0.082],[2.257,0.809,1.059,1.028,0.091]
  ],
  roof:[[-1.083,0.896,0.688],[-0.821,1.054,0.668],[-0.519,1.242,0.638],[-0.281,1.346,0.623],[-0.04,1.407,0.606],[0.271,1.434,0.595],[0.568,1.422,0.607],[0.863,1.375,0.613],[1.173,1.286,0.623],[1.518,1.151,0.644],[1.829,1.037,0.657]],
  glass:[-1.004,-0.163,0.858,1.732],side:[-0.108,-0.927,0.819,1.489],posts:[0.221,0.942],seams:[-0.944,0.314,1.025],width:0.956,
  floor:0.143,front:0.183,back:0.125
}

function lowerGrille(kit,mesh,profile,levels,finish,frame,low){
  const {grid,carbon,grate}=kit
  const small=levels.length===2
  const mouth=roadDuct(kit,mesh,profile,small?44:56,small?12:24,small?.018:.023,.019,small?.091:.048,frame,carbon)
  for(const level of levels){
    const slat=(along,across,reach)=>{
      const rise=(small?.055:.019)*((across*2-1)*(.65+.35*reach)+.42*(1-reach))
      return mouth(along,level+rise,.11+.84*reach)
    }
    grid(finish,40,4,(along,across)=>slat(along,across,1)).name='compact-grille-slat'
    if(low)continue
    for(const edge of [0,1])grid(edge?grate:carbon,40,4,(along,reach)=>slat(along,edge,reach)).name='compact-grille-edge'
  }
}

export function compact(config){
  const {car,paint,glass,black,silver,red,white}=config
  const sport=car.id===55,city=car.id===58,spec=sport?civic:city?fit:corolla
  const [front,header,rear,base]=spec.glass,[upper,lower,upperTail,lowerTail]=spec.side
  const windowUV=(along,ratio)=>[mix(mix(upper,lower,ratio)+0.055*ratio**6,mix(upperTail,lowerTail,ratio)-0.061*ratio**7,along),mix(0.061,0.942-(city?0.07:0.174)*along**7,ratio)]
  const interior=roadInterior(config,windowUV,81,25)
  const kit=coachkit(config,{...spec,
    ...interior,
    crease:(depth,ratio)=>0.013*hump((ratio-0.281-0.178*(depth+2.093))*26)*hump((depth+1.584)/0.599),
    scallop:(depth,level)=>hump(depth/1.618)*(0.017*hump((level-0.824-0.039*depth)*36)-0.032*hump((level-0.459-0.041*depth)*6.2)+0.01*hump((level-0.276-0.038*depth)*24)),
    fascia:(end,level)=>end<0?0.018*hump((level-0.418)*9)-0.039*hump((level-0.27)*8):0.032*hump((level-0.446)*8.221)-0.028*hump((level-0.683)*7.218),
    bumperShape(point,depth,ratio){
      const rear=depth>0
      const corner=ease((Math.abs(depth)-(city?1.713:1.946))/0.253)*ease((ratio-0.718)/0.282)*ease(((rear?0.824:0.566)-point[1])/0.16)
      const tuck=ease((depth-(city?1.692:1.905))/0.298)*ease((0.417-point[1])/0.275)
      point[0]*=1-0.051*corner-0.027*tuck
      point[1]+=tuck**2*(0.012+0.048*ratio**4)
      point[2]-=tuck*(0.053+0.027*ratio**2)+corner*(rear?0.043:-0.056)
      return point
    }
  })
  const {carbon,grate,inlet,lens,grid,trim,oval,border,outlet,cap,wall,face,cabin,mirror,nose,tail}=kit
  const ruby=steel(0x7a0b16,0.491,0.173),smoke=steel(0x293038,0.68,0.143),amber=steel(0xd56d11,0.274,0.193)
  const clear=config.low?null:lampGlass(0xceedfd,.139),garnet=config.low?null:lampGlass(0xb82337,.18)
  const {roof,pillar,doorJoints}=cabin(spec.roof,[[spec.roof[0][0],front,black],[front,header,glass],[header,header+0.034,black],[header+0.034,rear,paint],[rear,rear+0.032,black],[rear+0.032,base,glass],[base,spec.roof.at(-1)[0],paint]],depth=>0.211*hump((depth-front)*2.543)-(city?0.086:0.119)*hump((depth-base+0.211)*2.353),depth=>0.889-(city?0.016:0.105)*ease((depth-1.139)/0.68),0.052)
  interior.fit(kit,roof,pillar)
  if(!config.low){
    if(sport)serviceCover(kit,paint,-1,1.624,.857,.097,.067,.452,-.004)
    else if(city)serviceCover(kit,paint,-1,1.477,.821,.079,.077,.986)
    else serviceCover(kit,paint,-1,1.677,.834,.09,.068,.502,-.006)
  }
  const mesh=config.low?inlet:honeycomb(sport?38:61)
  const plate=(along,ratio)=>[0.431*(along-0.5),(sport?0.446:0.584)+0.129*ratio,tail+(sport?0.043:0.007)-0.01*ratio]
  kit.showPlate(plate,smoke,0.009)
  if(!config.low){
    const pocket=(along,ratio)=>face(1,(2*along-1)*(0.367+0.064*ratio),(sport?0.418:0.558)+0.186*ratio,0.005)
    border(smoke,0.0026,pocket,39,12)
    marking(grid,silver,sport?'CIVIC':city?'FIT':'COROLLA',(along,ratio)=>face(1,-0.682+(city?0.148:0.232)*along,0.72-0.038*ratio,0.012))
    if(sport){
      marking(grid,carbon,'TYPE',(along,ratio)=>face(1,0.447+0.163*along,0.719-0.032*ratio,0.014))
      marking(grid,ruby,'R',(along,ratio)=>face(1,0.627+0.074*along-0.014*ratio,0.733-0.053*ratio,0.014),1.221)
    }
  }
  const wing=(along,ratio)=>{
    const across=2*along-1
    return [0.769*across,1.279+0.036*ratio+0.025*across**4-0.016*wave(ratio),2.015+0.224*ratio-0.067*across**2]
  }
  if(sport){
    const lowerGrille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.709-0.102*ratio),0.159+0.289*ratio,0.014+push)
    roadDuct(kit,mesh,lowerGrille,46,16,.024,.018,.057,paint,carbon)
    const upperGrille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.367+0.116*ratio),0.531+0.205*ratio,0.016+push)
    roadDuct(kit,mesh,upperGrille,39,13,.017,.023,.066,paint,black)
    if(!config.low){
      marking(grid,silver,'TYPE',(along,ratio)=>upperGrille(0.89-0.173*along,0.622-0.176*ratio,0.013))
      marking(grid,ruby,'R',(along,ratio)=>upperGrille(0.705-0.09*along+0.016*ratio,0.679-0.266*ratio,0.014))
    }
    const vent=(along,ratio)=>cap(ratio<.5?-1:1,-1.729+.253*along,Math.abs(2*ratio-1)*(.326-.062*along),.009)
    hoodLouvers(kit,{name:'civic',low:config.low,surface:vent,count:4,height:.014,finish:carbon,frame:carbon,rim:grate,gauge:.009})
    coupeWing(kit,config,wing,{span:.769,tip:.012,camber:.018,post:.481,base:.481,chord:[.289,.698],depth:[1.952,2.103]})
    const diffuser=(across,ratio)=>face(1,across,.121+.224*ratio+.079*across**4,.021)
    const divider=.31
    const center=(along,ratio)=>diffuser((along*2-1)*divider,ratio)
    grid(carbon,32,13,center)
    const start=kit.arches[1].center+kit.arches[1].size+.024
    const underside=(end,along)=>[end[0]*(.921+.079*along),mix(.113,end[1],along**1.73),mix(start,end[2],along)]
    grid(carbon,26,32,(along,across)=>underside(center(across,0),along))
    for(const side of [-1,1]){
      const fascia=(across,ratio)=>diffuser(side*mix(divider,1,across),ratio)
      grid(carbon,32,13,fascia).name='road-diffuser-face'
      const tray=(along,across)=>underside(fascia(across,0),along)
      const floor=grid(carbon,26,32,tray)
      floor.name='diffuser-floor'
      grid(carbon,26,6,(along,ratio)=>{
        const point=tray(along,1)
        return blend(point,wall(side,mix(start,tail,along),kit.floor+.135*along,.006),ratio)
      })
      for(const station of [.112,.428,.746]){
        const vane=(along,rise)=>{
          const point=tray(along*(1-.072*(1-rise)),station)
          point[0]+=side*.011*along*(1-rise)
          point[1]=mix(.101+.011*station*along-.013*wave(along),point[1],rise)
          return point
        }
        diffuserBlade(kit,vane,.011,config.low,floor)
      }
    }
    border(carbon,.009,(along,ratio)=>diffuser(along*2-1,ratio),88,13)
    for(const offset of [-.175,0,.175])outlet(face(1,offset,.236,.084),offset?.058:.07,offset?.058:.07,silver,null,.162)
  }else if(city){
    const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.572+0.044*wave(ratio)),0.219+0.144*ratio,0.01+push)
    lowerGrille(kit,mesh,grille,[.271,.623],smoke,black,config.low)
    const brow=(along,ratio)=>face(-1,0.569*(2*along-1),0.549+0.046*ratio+0.032*(2*along-1)**2,0.012)
    grid(black,49,6,brow);trim(smoke,0.006,along=>brow(along,1),43)
    const visor=(along,ratio)=>{
      const across=along*2-1,point=roof(across<0?-1:1,1.534,Math.abs(across),0.011)
      point[1]-=0.025*ratio;point[2]+=0.219*ratio;return point
    }
    roofSpoiler(kit,config,visor,paint,.374)
    if(config.low)trim(black,0.011,along=>roof(-1,1.891-0.032*along,0.017+0.621*along,0.018),22)
    outlet(face(1,-0.687,0.22,0.061),0.034,0.033,silver,null,.138)
  }else{
    const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.811-0.285*ratio+0.038*wave(ratio)),0.173+0.373*ratio,0.014+push)
    lowerGrille(kit,mesh,grille,[.125,.25,.375,.5,.625,.75,.875],smoke,black,config.low)
    const brow=(along,ratio)=>face(-1,(2*along-1)*0.539,0.581+0.056*ratio+0.039*(2*along-1)**2,0.015)
    grid(black,45,7,brow);trim(silver,0.007,along=>brow(along,0),41)
    trim(silver,0.008,along=>face(1,0.696*(2*along-1),0.863-0.023*wave(along),0.013),41)
    outlet(face(1,0.739,0.226,0.062),0.046,0.039,silver,null,.148)
  }
  for(const end of [-1,1]){
    const center=end<0?(sport?0.646:city?0.586:0.618):(sport?0.871:city?0.832:0.895)
    const badge=(across,level)=>face(end,across*0.073,center+level*0.056,0.039)
    if(sport||city){
      const badgeRing=(around,ratio)=>{
        const angle=around*2*Math.PI,shape=value=>Math.sign(value)*Math.abs(value)**0.518
        return badge(ratio*shape(Math.cos(angle)),ratio*shape(Math.sin(angle)))
      }
      grid(sport?ruby:smoke,39,8,badgeRing);trim(silver,0.005,around=>badgeRing(around,1),36)
      for(const side of [-1,1])trim(silver,0.008,ratio=>badge(side*(0.397+0.121*ratio),-0.711+1.412*ratio),11)
      trim(silver,0.006,along=>badge((2*along-1)*0.438,0.089*wave(along)),11)
    }else for(const [wide,high,offset] of [[1,0.854,0],[0.275,0.742,0],[0.826,0.367,0.284]])trim(silver,0.006,around=>badge(wide*Math.cos(around*2*Math.PI),offset+high*Math.sin(around*2*Math.PI)),33)
  }
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(config.low?0.009:0)+push)
    grid(glass,81,25,window);border(black,0.013,window,61,21)
    trim(sport?black:silver,0.005,along=>window(along,0.989,0.008),48)
    trim(paint,0.015,along=>roof(side,mix(front,upperTail+0.291,along),0.991,0.003),55)
    trim(black,0.006,along=>roof(side,mix(front,header,along),0.951,0.004),34)
    interior.post(kit,pillar,side,spec.posts[0]+0.0585,spec.posts[0]+0.1005,0.117)
    interior.post(kit,pillar,side,Math.min(upperTail-0.106,spec.posts[1])+0.0265,spec.posts[1]+0.2375,0.053)
    if(city)interior.post(kit,pillar,side,-0.227,-0.625,0.036)
    mirror(side,pillar(side,city?-0.603:-0.704,0.884),[side*spec.width,city?1.079:1.049,city?-0.551:-0.636],city?0.888:0.97,sport?carbon:paint)
    const [frontDoor,centerDoor,rearDoor]=spec.seams
    const sill=depth=>spec.floor+0.097+0.027*((depth-kit.startDoor)/(kit.endDoor-kit.startDoor))**4
    const hinge=sport?[-0.907,-0.844,lower,0.008]:[frontDoor-0.017,frontDoor,city?-0.625:lower]
    doorJoints(side,sill,[hinge,[centerDoor-0.071,centerDoor,spec.posts[0]+0.1005],[rearDoor-0.341,rearDoor,spec.posts[1]+0.2375,0.065]])
    for(const seam of spec.seams.slice(1))roadHandle(config,kit,wall,side,seam-0.303,0.791+0.049*seam,0.158,paint)
    if(city){
      const head=(around,ratio,lift=0)=>{
        const angle=around*2*Math.PI,span=ratio*Math.sin(angle)
        return cap(side,-1.812+.148*ratio*Math.cos(angle)+.049*span,.745+.168*span,.009+lift)
      }
      roundGrid(grid,lens,64,19,head,true).name='covered-head-bed'
      trim(black,0.009,around=>head(around,1),64)
      trim(white,.009,around=>head(.035+.789*around,.76,.016),48).name='covered-daylight'
      const projector=(around,ratio,lift=0)=>head(around,ratio*.465,.011+lift)
      if(config.low)kit.headlamp(projector,white)
      else{
        coveredProjector(config.parent,kit,grate,white,projector,.018)
        roundGrid(grid,clear,64,19,(around,ratio)=>head(around,ratio,.03+.025*(1-ratio**2)),true).name='covered-head-cover'
        roundGrid(grid,carbon,64,5,(around,ratio)=>head(around,1,.03-.045*ratio)).name='fit-head-wall'
        trim(smoke,.003,around=>head(around,1,.03),64)
        trim(grate,.002,around=>head(around,.691,.007),52)
      }
      oval(black,face(-1,side*0.779,0.294,0.016),[0.081,0.058,0.036]);oval(white,face(-1,side*0.779,0.294,0.048),[0.039,0.032,0.014])
    }else{
      const eye=(along,ratio,push=0)=>{
        const across=.427+.543*along+.014*ratio
        const level=.602+.048*along+(sport?.116:.091)*ratio-(sport?0:.054)*wave(along)
        const shoulder=kit.deck(nose,across)-.012
        const taper=.02*Math.log1p(Math.exp((level-shoulder)/.02))
        return face(-1,side*across,level-taper,.017+push)
      }
      grid(lens,38,13,eye);border(black,0.008,eye,31,12)
      if(!config.low){
        const cover=(along,ratio)=>eye(along,ratio,.021+.004*wave(along)+(sport?.005:.013)*wave(ratio))
        lampHousing(kit,'compact-head',68,16,clear,cover,(along,ratio)=>eye(along,ratio,-.026),{bead:.0026,frame:smoke})
      }
      trim(white,.008,along=>eye(.027+.942*along,.84,.013),36)
      trim(white,0.008,ratio=>eye(0.083+0.166*ratio,0.856-0.697*ratio,0.011),12)
      if(sport)for(let element=0;element<8;element++){
        const optic=(along,ratio,push=0)=>eye(0.271+element*0.084+0.066*along,0.203+0.462*ratio,0.009+push)
        grid(smoke,7,5,optic).name='civic-cell'
        border(grate,0.0016,optic,7,5)
        if(!config.low)for(const edge of [0,1]){
          grid(grate,7,3,(along,reach)=>optic(along,edge,-.012*reach)).name='civic-cell-wall'
          grid(silver,5,3,(along,reach)=>optic(edge,along,-.012*reach)).name='civic-cell-wall'
        }
        grid(white,5,6,(along,ratio)=>optic(0.21+0.613*along,0.124+0.726*ratio,0.004+0.004*wave(along)))
      }else for(const offset of [0.387,0.624,0.822]){
        const optic=(angle,radius,lift=0)=>eye(offset+0.079*radius*Math.cos(2*Math.PI*angle),0.445+0.317*radius*Math.sin(2*Math.PI*angle),0.012+lift)
        kit.headlamp(optic,white,false,config.low?0:.017)
      }
      const corner=(along,ratio,push=0)=>{
        const start=sport?.746-.073*ratio:.862-.155*ratio
        const end=sport?.947-.078*ratio:.953-.035*ratio
        return face(-1,side*mix(start,end,along),.194+.036*along+(sport?.279:.224)*ratio,.014+push)
      }
      const intake=roadDuct(kit,mesh,corner,24,26,.021,.068,.049,carbon,grate)
      if(sport){
        grid(grate,20,8,(along,reach)=>intake(along,.291+.037*reach,.067+.872*reach))
        trim(grate,.007,along=>intake(along,.328,.939),24)
      }else{
        const running=(along,up,reach=0)=>intake(.083+.831*along,.299+.081*up,.632+reach)
        grid(white,21,6,(along,up)=>running(along,up,.148*wave(up))).name='corolla-daylight'
        if(!config.low){
          const panel=(along,up,reach)=>intake(.046+.906*along,.263+.156*up,reach)
          lampHousing(kit,'corolla-day',24,8,clear,(along,up)=>panel(along,up,1.047+.062*wave(up)),(along,up)=>panel(along,up,-1.13),{frame:grate,bead:.0018})
        }
      }
    }
    trim(black,0.003,along=>cap(side,mix(nose,front,along),0.497+0.217*along,0.003),36)
    const lamp=(along,ratio,push=0)=>face(1,side*((sport?0.23:0.388)+(sport?0.744:0.586)*along),0.773+0.036*along+0.047*wave(along)+(sport?0.133:0.147)*ratio,0.015+push)
    border(black,0.007,lamp,34,14)
    trim(red,0.009,along=>lamp(0.199+0.746*along,0.173,0.011),26)
    trim(red,0.009,ratio=>lamp(0.943,0.173+0.664*ratio,0.011),12)
    trim(white,0.008,along=>lamp(0.283+0.403*along,0.517,0.01),17)
    oval(amber,lamp(0.84,0.493,0.011),[0.041,0.022,0.014])
    const sideLamp=(along,ratio,push=0)=>wall(side,mix(tail-(city?0.212:0.369),tail,along),0.809+0.043*(1-along)+(sport?0.133:0.147)*ratio+(city?0.021:0.084)*(1-ratio)*(1-along)**3,0.009+push)
    wrappedTail(kit,{lamp,sideLamp,ruby,red,garnet,frame:smoke})
    if(!config.low){
      grid(ruby,204,5,(along,ratio)=>lamp(.051+.887*along,.692+.05*ratio,.004+.002*wave(68*along)**2+.003*wave(ratio)))
      for(let rib=1;rib<16;rib++)trim(grate,0.0011,ratio=>lamp(0.281+0.026*rib,0.354+0.304*ratio,0.009),6)
      trim(smoke,0.003,ratio=>lamp(0.538+0.041*ratio,ratio,0.017),12)
    }
    kit.reflector(along=>face(1,side*(0.71+0.196*along),0.342+0.037*along,0.011),0.009)
    if(sport){
      const tab=(along,ratio)=>[side*.768,1.218+.109*ratio+.025*along,1.956+.235*along-.027*ratio*(1-along)]
      wingEndplate(kit,'civic',side,tab,carbon,grate,17,11,.008,config.low)
      const slat=(along,ratio,push=0)=>wall(side,-.973+.064*along+.038*ratio,.281+.394*ratio,.011+push)
      const vent=flankDuct(kit,slat,12,29,.014,carbon,config.low)
      grid(grate,28,5,(along,reach)=>vent(.573-.218*reach,along,.188+.756*reach))
    }
  }
}
