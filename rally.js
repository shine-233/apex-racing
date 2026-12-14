import {coachkit,steel,mix,wave,hump,ease,at,blend,marking,wingLettering,hoodCatch,towEye,honeycomb} from './coachkit.js'
import {articulatedSuspension} from './formula.js'
import {touringDriver,touringHelmet,shoulderHarness} from './roadster.js'
import {Group,Vector3} from 'three'

const cars={
  40:{floor:.142,front:.211,back:.174,body:[
    [-2.034,.857,.718,.778,.067],[-1.951,.887,.755,.817,.072],[-1.752,.919,.792,.86,.074],[-1.49,.931,.819,.891,.074],
    [-1.315,.93,.834,.928,.072],[-1.09,.914,.865,.936,.069],[-.75,.908,.883,.929,.071],[-.25,.91,.897,.931,.073],
    [.31,.919,.91,.945,.079],[.769,.946,.956,.986,.081],[1.107,.966,1.001,1.027,.083],[1.421,.95,1.014,1.022,.087],
    [1.743,.909,.984,.979,.091],[1.936,.838,.934,.917,.091]
  ]},
  41:{floor:.128,front:.194,back:.156,body:[
    [-2.124,.79,.648,.684,.094],[-2.022,.855,.693,.744,.087],[-1.789,.914,.738,.797,.08],[-1.523,.925,.777,.842,.069],
    [-1.275,.923,.814,.873,.069],[-.987,.909,.84,.876,.073],[-.517,.898,.854,.874,.075],[.078,.911,.87,.889,.08],
    [.582,.939,.903,.926,.085],[.983,.958,.946,.956,.087],[1.368,.95,.957,.97,.087],[1.745,.919,.956,.959,.087],
    [2.013,.862,.928,.917,.086],[2.124,.785,.899,.866,.081]
  ]},
  42:{floor:.125,front:.068,back:.061,body:[
    [-2.018,.83,.675,.708,.042],[-1.909,.902,.703,.736,.042],[-1.719,.939,.74,.791,.041],[-1.471,.934,.77,.828,.039],
    [-1.23,.931,.797,.847,.038],[-.939,.921,.817,.852,.038],[-.526,.917,.834,.864,.037],[.003,.928,.849,.877,.038],
    [.397,.958,.866,.896,.041],[.716,.968,.89,.937,.044],[.995,.946,.91,.961,.042],[1.316,.913,.921,.958,.041],
    [1.662,.89,.911,.919,.041],[1.888,.851,.861,.858,.039]
  ]},
  43:{floor:.119,front:.072,back:.061,body:[
    [-1.813,.786,.674,.71,.04],[-1.72,.851,.698,.733,.041],[-1.548,.891,.724,.776,.039],[-1.318,.891,.747,.817,.038],
    [-1.079,.89,.784,.833,.037],[-.818,.879,.803,.838,.036],[-.422,.877,.815,.843,.037],[.087,.888,.824,.851,.037],
    [.439,.909,.838,.862,.039],[.736,.925,.85,.884,.039],[.975,.925,.86,.892,.039],[1.256,.901,.862,.886,.039],
    [1.545,.85,.848,.852,.041],[1.813,.786,.763,.764,.038]
  ]}
}
const cabins={
  40:{roof:[[-1.19,.819,.732],[-.952,1.005,.692],[-.711,1.221,.651],[-.453,1.358,.62],[-.19,1.393,.609],[.305,1.398,.601],[.733,1.383,.599],[1.175,1.33,.592],[1.461,1.275,.593],[1.626,1.112,.633],[1.775,.94,.658]],bands:[-1.098,-.388,1.403,1.732],window:[-.354,-.971,1.067,1.443],post:.531},
  41:{roof:[[-1.111,.81,.685],[-.943,.946,.669],[-.68,1.16,.64],[-.449,1.313,.608],[-.195,1.36,.606],[.265,1.375,.602],[.741,1.361,.609],[.923,1.309,.608],[1.183,1.151,.62],[1.473,.983,.636]],bands:[-1.05,-.341,.918,1.402],window:[-.302,-.925,.847,1.232],post:.243},
  42:{roof:[[-.85,.807,.681],[-.744,.947,.661],[-.591,1.132,.648],[-.445,1.296,.627],[-.335,1.329,.627],[.243,1.341,.625],[.699,1.332,.619],[.875,1.305,.621],[1.109,1.18,.641],[1.479,.966,.673],[1.693,.873,.695]],bands:[-.789,-.414,.851,1.618],window:[-.351,-.714,.811,1.287],post:.465},
  43:{roof:[[-1.019,.774,.681],[-.875,.915,.669],[-.643,1.165,.636],[-.472,1.329,.629],[-.326,1.354,.63],[.277,1.365,.632],[.975,1.358,.631],[1.379,1.342,.632],[1.514,1.306,.628],[1.676,.995,.648],[1.787,.76,.678]],bands:[-.939,-.453,1.511,1.749],window:[-.381,-.86,1.362,1.552],post:.174}
}

export function rallyColors(id){
 const stripe=steel([0xd50822,0xedda24,0xeb3928,0x194693][id-40],.227,.31)
 const accent=steel([0x191d25,0xc5ef42,0xfef8f1,0xc43138][id-40],.217,.311)
 return {stripe,accent,blackSteel:steel(0x171a1e,.42,.31)}
}

export function rally(config){
 const {car,parent,paint,black,glass,silver,white,red,low}=config
 const {id}=car,shape=cars[id],profile=cabins[id],classic=id>=42
 const [screen,header,corner,hatch]=profile.bands
 const [frontTop,frontBase,rearTop,rearBase]=profile.window
 const cowl=frontBase+.093,bulkhead=Math.min(rearBase,hatch-.146)
 const windowUV=(along,ratio)=>[mix(mix(frontTop,frontBase,ratio),mix(rearTop,rearBase,ratio),along),mix(.074,.925-.07*along**5,ratio)]
 const {stripe,accent,blackSteel}=rallyColors(id),ruby=steel(0x8d1018,.38,.2),amber=steel(0xd28c24,.36,.24)
 const body=shape.body.map(([depth,width,top,shoulder,roll])=>{
   const arch=classic?ease((.606-Math.abs(Math.abs(depth)-car.base/2))/.276):hump((Math.abs(depth)-car.base/2)/.55)
   const edge=car.width/2-(1-arch)*(classic?.098:.063)
   return [depth,Math.min(width,edge)-.008,top,shoulder,roll]
 })
 parent.userData.hasRearWing=true
 const kit=coachkit(config,{body,floor:shape.floor,front:shape.front,back:shape.back,
  opening:depth=>low?0:.882*ease((depth-cowl+.069)/.069)*ease((bulkhead-depth+.081)/.081),
  glazing:{windowUV,columns:68,rows:21,reverseHeader:id===43,color:classic?0x26404a:0x1c3041,opacity:classic?.338:.377,metalness:.319,roughness:.093},
  crease:(depth,ratio)=>.016*hump((ratio-.29-.17*(depth+2.03))*29)*hump((depth+1.54)/.68),
  scallop:(depth,level)=>-.024*hump(depth/.66)*hump((level-.51)/.19)+.014*hump((level-.25)*22),
  fascia:(end,level)=>end<0?.052*hump((level-.29)/.16)-.034*hump((level-.16)/.13):.035*hump((level-.43)/.15)-.02*hump((level-.23)/.12)
 })
 const {carbon,inlet,lens,grate,grid,trim,oval,border,duct,outlet,cap,wall,face,cabin,mirror,nose,tail}=kit
 if(!low)rallySuspension(config,kit,shape.floor)
 const ivory=steel(classic?0xf8f4e6:0xf5f7f8,.107,.323),number=['69','05','04','06'][id-40]
 const bands=[[profile.roof[0][0],screen,black],[screen,header,glass],[header,header+.02,black],[header+.02,corner,paint],[corner,corner+.021,black],[corner+.021,hatch,glass],[hatch,profile.roof.at(-1)[0],paint]]
 const {roof,pillar}=cabin(profile.roof,bands,depth=>(classic?.092:.177)*hump((depth-screen)/.52)-.061*hump((depth-hatch)/.37),depth=>.882-.046*ease((depth-corner)/.68),classic?.029:.046)
 if(!low)rallyCabin(kit,{parent,id,classic,cowl,bulkhead,roof,pillar,black,white,silver,stripe,profile,header,corner,hatch})
 if(!low){
   const plate=(along,ratio,lift=0)=>roof(along<.5?-1:1,(classic?.016:.254)+.591*ratio,Math.abs(2*along-1)*.616,.006+lift)
   grid(ivory,38,24,plate)
   marking(grid,inlet,number,(along,ratio)=>plate(.122+.681*along+.071*(1-ratio),.184+.632*ratio,.003),1.411)
 }
 const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(id===40?.679+.078*ratio:id===41?.535:.58),.167+(id===40?.295:.178)*ratio+.011*wave(along),.018+push)
 if(id===40){
   grid(low?inlet:honeycomb(68),54,21,grille);border(blackSteel,.012,grille,49,18)
   for(const height of [.117,.416,.852])trim(grate,.006,along=>grille(along,height,.012),46)
   if(!low)for(let bar=1;bar<19;bar++)trim(grate,.002,ratio=>grille(bar/19,ratio,.008),11)
   const mask=(along,ratio)=>face(-1,(2*along-1)*.461,.621+.053*ratio+.032*(2*along-1)**2,.018)
   grid(carbon,38,9,mask);border(blackSteel,.004,mask)
   for(const end of [-1,1]){
     const badge=(around,wide,high,rise,push=0)=>face(end,wide*Math.cos(2*Math.PI*around),(end<0?.648:.754)+rise+high*Math.sin(2*Math.PI*around),.038+push)
     grid(inlet,42,6,(around,ratio)=>badge(around,.083*ratio,.048*ratio,0))
     for(const [wide,high,rise] of [[.081,.047,0],[.021,.041,0],[.067,.019,.017]])trim(silver,.004,around=>badge(around,wide,high,rise,.005),41)
   }
   for(const side of [-1,1]){
     grid(stripe,24,17,(along,ratio)=>{
       const across=along*(.192+.124*ratio)
       return face(-1,side*across,mix(.483,kit.deck(nose,across),ratio),.006)
     })
     const plate=(along,ratio,push=0)=>face(-1,side*.492+.236*(.5-along),.497+.084*ratio,.012+push)
     grid(blackSteel,21,7,plate)
     if(!low)marking(grid,ivory,'GR',(along,ratio)=>plate(.238+.524*along,.77-.541*ratio,.004))
   }
   if(!low)for(const [east,depth,height] of [[-.126,.911,.127],[.109,.902,.087]]){
     const anchor=roof(Math.sign(east),depth,Math.abs(east),.012)
     oval(carbon,anchor,[.019,.013,.027])
     kit.line(blackSteel,.003,anchor,[anchor[0],anchor[1]+height,anchor[2]+.014])
   }
 }else duct(grille,36,9,carbon,.014)
 if(!low){
   const offset=[-.408,.381,-.414,.412][id-40]
   towEye(kit,silver,face(-1,offset,.291,.032),-1)
   towEye(kit,silver,face(1,.451,.319,.032),1)
 }
 if(id!==40){
   const upper=(along,ratio,push=0)=>face(-1,(2*along-1)*(id===42?.571:id===43?.392:.387),.437+.161*ratio,.018+push)
   duct(upper,27,5,blackSteel,.009)
   for(let slat=1;slat<5;slat++)trim(grate,.006,along=>upper(along,slat/5,.009),28)
   if(id===42)for(let ring=0;ring<4;ring++)trim(silver,.005,angle=>face(-1,(ring-1.5)*.086+.055*Math.cos(angle*2*Math.PI),.521+.042*Math.sin(angle*2*Math.PI),.048),28)
   if(id===43)trim(silver,.008,ratio=>upper(.5,ratio,.019),14)
 }
 const rear=(along,ratio)=>face(1,2*along-1,shape.floor+.15*ratio+.042*(2*along-1)**6,.017)
 grid(carbon,54,9,rear);border(blackSteel,.009,rear,52,9)
 const guard=steel(classic?0x898983:0x525760,.65,.43)
 for(const end of [-1,1]){
   const wheel=car.wheels?.[end<0?0:1]
   const inside=wheel?(wheel[0]-wheel[1])/2:car.width/2-.293
   const breadth=inside-(end<0?.156:.054),axis=end*car.base/2
   const panel=(along,ratio)=>{
     const across=along*2-1,depth=mix(axis-end*.496,end<0?nose+.078:tail-.081,ratio)
     const roll=ease((ratio-.688)/.312),fold=ease((Math.abs(across)-.819)/.181)
     return [across*(breadth+.087*roll),shape.floor-.051+.061*roll+.017*fold,depth]
   }
   grid(guard,34,22,panel);border(blackSteel,.006,panel,26,19)
   if(!low)for(const rib of [.123,.312,.688,.877]){
     trim(grate,.009,ratio=>panel(rib,.109+.746*ratio),21)
     for(const stop of [.083,.879])oval(silver,panel(rib,stop),[.009,.005,.009])
   }
 }
 const plate=(along,ratio)=>face(1,.57*(along-.5),.421+.133*ratio,.024)
 grid(black,25,7,plate);border(grate,.006,plate)
 kit.showPlate(plate)
 outlet(face(1,id===40?.035:-.639,.224,.104),.062,.052,silver)
 if(id===40){
   const garnish=(along,ratio)=>face(1,(2*along-1)*.933,.688+.136*ratio+.024*(along*2-1)**4,.017)
   grid(black,68,11,garnish);border(blackSteel,.008,garnish,64,10)
   for(const side of [-1,1]){
     grid(stripe,26,21,(along,ratio)=>face(1,side*(.319+.681*along),.289+.371*ratio,.008))
     const vents=(along,ratio)=>face(1,side*(.413+.469*along),.354+.196*ratio+.012*along,.017)
     grid(inlet,24,9,vents);border(carbon,.007,vents)
     for(const height of [.17,.39,.61,.83])trim(grate,.007,along=>vents(along,height),16)
   }
   if(!low)marking(grid,ivory,'YARIS',(along,ratio)=>face(1,-.468+.22*along,.794-.036*ratio,.03))
 }else if(classic){
   for(const end of [-1,1])trim(black,.024,along=>face(end,2*along-1,.387,.031),44)
 }
 if(id===42){
   const splitter=(along,ratio)=>{
     const across=along*2-1,point=face(-1,across,.115+.026*ratio,.048+.143*ratio)
     point[0]+=across*(.109+.033*ratio)
     return point
   }
   grid(paint,58,11,splitter);border(blackSteel,.011,splitter,54,10)
   trim(stripe,.009,along=>splitter(along,.864),56)
 }
 for(const side of [-1,1]){
   if(id===40){
     const lamp=(along,ratio,push=0)=>face(-1,side*(.431+.495*along+.026*ratio),.591+.061*along+(.042+.066*along)*ratio-.029*wave(along),.017+push)
     grid(lens,34,12,lamp);border(blackSteel,.009,lamp,31,11)
     trim(white,.006,along=>lamp(along,.161+.639*along**5,.011),32)
     for(let unit=0;unit<3;unit++){
       const offset=.316+.206*unit
       const projector=(around,reach,lift=0)=>lamp(offset+.067*Math.cos(2*Math.PI*around)*reach,.596+.291*Math.sin(2*Math.PI*around)*reach,.01+lift)
       kit.headlamp(projector,white)
     }
     const brake=(along,ratio,push=0)=>face(-1,side*(.759+.198*along+.029*ratio),.172+.247*ratio+.043*along*ratio,.021+push)
     grid(side<0?stripe:carbon,26,11,brake);border(blackSteel,.007,brake)
     if(!low){
       for(const edge of [.112,.883])for(const level of [.112,.883])oval(silver,brake(edge,level,.006),[.006,.006,.004])
       const winglet=(along,ratio)=>{
         const point=brake(along,.696-.237*along,.009+.063*ratio)
         point[1]+=.041*ratio;return point
       }
       grid(carbon,21,7,winglet);trim(grate,.004,along=>winglet(along,1),16)
     }
   }else if(id===42){
     const lamp=(along,ratio,push=0)=>face(-1,side*(.584+.359*along),.444+.156*ratio,.019+push)
     grid(lens,27,12,lamp);border(black,.013,lamp,27,11)
     grid(silver,26,9,(along,ratio)=>lamp(.048+along*.906,.093+ratio*.803,.006))
     if(low)trim(white,.011,along=>lamp(.152+.676*along,.514,.014),19)
     else{
       for(const offset of [.271,.708]){
         const reflector=(around,reach,lift=0)=>lamp(offset+.175*Math.cos(2*Math.PI*around)*reach,.493+.337*Math.sin(2*Math.PI*around)*reach,.01+lift)
         kit.headlamp(reflector,white,true)
       }
       for(const rib of [.079,.484,.496,.895])trim(grate,.002,ratio=>lamp(rib,.11+.778*ratio,.01),7)
     }
     const cornerVent=(along,ratio,push=0)=>face(-1,side*(.643+.296*along),.176+.151*ratio,.023+push)
     duct(cornerVent,11,5,black,.009)
     for(let slat=1;slat<4;slat++)trim(grate,.009,along=>cornerVent(along,slat/4,.011),16)
   }else{
     const housing=(along,ratio)=>face(-1,side*(.419+.545*along),.421+.198*ratio,.012)
     grid(black,31,12,housing);border(blackSteel,.008,housing,29,11)
     for(const unit of [0,1]){
       const across=side*(.542+.253*unit),size=id===43?.072+.012*unit:.084-.008*unit
       const ring=(angle,ratio,push=0)=>face(-1,across+Math.cos(2*Math.PI*angle)*size*1.26*ratio,.521+Math.sin(2*Math.PI*angle)*size*ratio,.031+push+.008*(1-ratio**2))
       kit.headlamp(ring,white,true)
     }
     if(id===41){
       const fog=(angle,ratio)=>face(-1,side*(.744+.134*ratio*Math.cos(2*Math.PI*angle)),.258+.091*ratio*Math.sin(2*Math.PI*angle),.03)
       grid(inlet,28,6,fog);trim(paint,.012,angle=>fog(angle,1),28)
     }else{
       const indicator=(along,ratio)=>face(-1,side*(.685+.203*along),.278+.064*ratio,.026)
       grid(amber,18,6,indicator);border(black,.009,indicator,17,5)
     }
   }
   const tailLight=(along,ratio,push=0)=>{
     if(id===43)return face(1,side*(.727+.226*along),.461+.249*ratio,.023+push)
     if(id===42)return face(1,side*(.341+.617*along),.581+.162*ratio,.023+push)
     if(id===41)return face(1,side*(.506+.447*along),.641+.183*ratio+.015*along,.023+push)
     return face(1,side*(.524+.417*along),.678+.164*ratio+.037*along,.038+push)
   }
   grid(ruby,32,12,tailLight);border(blackSteel,.007,tailLight,31,11)
   if(id===40){
     trim(red,.012,along=>tailLight(along,.852,.009),31)
     trim(red,.012,ratio=>tailLight(.883-.186*ratio,ratio,.009),16)
     trim(red,.009,along=>tailLight(.327+.554*along,.128,.009),21)
   }else{
     for(const band of [.164,.357])trim(red,.008,along=>tailLight(along,band,.008),23)
     grid(amber,18,5,(along,ratio)=>tailLight(.55+.43*along,.614+.306*ratio,.007))
     grid(silver,16,5,(along,ratio)=>tailLight(.074+.355*along,.614+.306*ratio,.007))
   }
   rallyBonnet(kit,{id,side,blackSteel,stripe,accent,paint,silver,low})
   const panel=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?.009:0)
   grid(glass,68,21,panel);border(blackSteel,.011,panel,65,20)
   const post=(along,ratio)=>pillar(side,profile.post+.072*along+.029*ratio,.07+.861*ratio,.017)
   grid(blackSteel,7,17,post);border(black,.004,post,6,16)
   trim(blackSteel,.007,along=>roof(side,mix(screen,hatch,along),.991,.003),49)
   mirror(side,pillar(side,frontBase+.056,.869),[side*(car.width/2+.039),kit.deck(frontBase,.883)+.079,frontBase+.114],classic?.721:.844,black)
   const seams=[kit.startDoor+.057,profile.post+.047]
   if(id===41||id===43)seams.push(kit.endDoor-.029)
   for(const depth of seams){
     const level=kit.deck(depth,1)
     trim(blackSteel,.003,ratio=>wall(side,depth+.027*wave(ratio),mix(shape.floor+.108,level,ratio),.004),18)
     if(depth!==seams[0])oval(blackSteel,wall(side,depth-.09,level-.063,.009),[.011,.014,.062])
   }
   trim(blackSteel,.004,along=>wall(side,mix(seams[0],seams.at(-1),along),shape.floor+.109,.004),24)
   if(id===40){
     const scoop=(along,ratio,push=0)=>{
       const point=pillar(side,.683+.423*along+.042*ratio,.267+.671*ratio,.015)
       point[0]+=side*(push+.092*(1-along)**2*wave(ratio));return point
     }
     grid(paint,26,16,scoop);border(carbon,.006,scoop,27,16)
     grid(inlet,11,16,(along,ratio)=>scoop(0,ratio,-.091*along*wave(ratio)))
     trim(grate,.006,ratio=>scoop(0,ratio,.004),16)
     grid(stripe,27,6,(along,ratio)=>pillar(side,.645+.459*along,.024+.113*ratio,.011))
     const quarter=(along,ratio)=>wall(side,.623+.502*along,.799+.055*ratio-.072*along,.009)
     grid(stripe,21,6,quarter)
     const extension=(along,ratio)=>wall(side,mix(nose,-1.763,along),.153+.394*ratio,.011+.022*wave(ratio))
     grid(side<0?stripe:carbon,15,19,extension)
     grid(stripe,14,21,(along,ratio)=>wall(side,1.763+.173*along,.165+.477*ratio,.009))
   }
   if(id===42){
     const fin=(along,ratio)=>{
       const point=face(-1,side,.126+.183*ratio,.025+.172*along)
       point[0]+=side*(.103+.033*along);point[1]-=.101*along*ratio
       return point
     }
     grid(paint,13,9,fin);border(blackSteel,.007,fin,12,8)
     const ductSide=(along,ratio,push=0)=>wall(side,mix(.569-.014*ratio,kit.endDoor-.023,along),.361+.362*ratio,.011+push)
     duct(ductSide,7,11,blackSteel,.009)
     for(let blade=1;blade<5;blade++)trim(grate,.008,along=>ductSide(along,blade/5,.013),11)
   }
   const rocker=(along,ratio)=>wall(side,mix(kit.startDoor+.009,kit.endDoor-.009,along),shape.floor+.013+.081*ratio,.011+.029*(1-ratio))
   grid(classic?paint:carbon,51,6,rocker);trim(stripe,.009,along=>rocker(along,.788),49)
   const sash=(along,ratio,lift=.007)=>{
     const depth=mix(kit.startDoor+.038,kit.endDoor-.038,along)
     const start=id===40?.245+.488*along**2:id===41?.277+.194*along+.075*wave(along):id===42?.288+.051*along:.352+.119*along
     return wall(side,depth,start+ratio*(id===40?.064+.105*wave(along):id===41?.081*wave(along)+.022:.081),lift)
   }
   grid(stripe,56,6,sash)
   grid(accent,56,4,(along,ratio)=>sash(along,-.54+.388*ratio))
   if(id===43)trim(black,.013,along=>sash(along,1.441),51)
   if(id===41||id===43)trim(stripe,.006,along=>wall(side,mix(kit.startDoor+.038,kit.endDoor-.038,along),.609+.051*along,.009),44)
   if(!low){
     const station=mix(seams[0],seams[1],.475)
     const door=(along,ratio,push=0)=>wall(side,station-side*(along-.5)*.519,.762-.423*ratio,.024+push)
     grid(ivory,32,26,door)
     grid(blackSteel,26,5,(along,ratio)=>door(along,.198*ratio,.002))
     grid(stripe,9,5,(along,ratio)=>door(.749+.251*along,.198*ratio,.004))
     marking(grid,ivory,'RALLY',(along,ratio)=>door(.064+.614*along,.042+.117*ratio,.005))
     marking(grid,inlet,number,(along,ratio)=>door(.102+.718*along+.066*(1-ratio),.302+.581*ratio,.003),1.399)
     border(blackSteel,.003,door,26,18)
   }
   for(const axle of [0,1]){
     const center=(axle?1:-1)*car.base/2,radius=car.wheels?.[axle]?.[2]??config.radius,half=radius+.037
     const flare=(along,ratio)=>{
       const angle=Math.PI*along,span=half+ratio*(classic?.065:.042)
       const depth=center-span*Math.cos(angle),arc=wave(along)
       const rounded=radius+(half+.038*ratio)*arc
       const squared=radius+(half+.047)*Math.sqrt(Math.max(0,1-Math.cos(angle)**6))
       const level=Math.min(classic?mix(rounded,squared,ratio):rounded,kit.deck(depth,1)-.005)
       return wall(side,depth,level,.004+(classic?.013:.009)*wave(ratio))
     }
     grid(paint,52,8,flare);trim(blackSteel,.005,along=>flare(along,0),52)
     for(const edge of [0,1]){
       const extension=(along,ratio)=>{
         const depth=center+(edge?1:-1)*(half+along*(classic?.065:.042))
         return wall(side,depth,mix(radius,shape.floor,ratio),.004+(classic?.013:.009)*wave(along))
       }
       grid(paint,6,9,extension);trim(blackSteel,.005,ratio=>extension(0,ratio),9)
     }
     if(!low)for(let bolt=0;bolt<7;bolt++)oval(silver,flare(.059+.882*bolt/6,.49),[.005,.005,.005])
     const flap=(along,ratio)=>{
       const point=wall(side,center+half+.021,shape.floor+.093)
       const tread=car.wheels?.[axle]?.[1]??.262
       point[0]-=side*(tread*along-.012);point[1]-=.176*ratio;point[2]+=.034*ratio;return point
     }
     grid(black,12,7,flap);trim(black,.006,along=>flap(along,1),11)
     if(!low){
       trim(guard,.009,along=>flap(along,.201),13)
       for(const bolt of [.083,.443,.905])oval(silver,flap(bolt,.201),[.008,.008,.012])
     }
   }
 }
 const intake=(surface,depth,length,width,height)=>{
   const cover=(along,ratio)=>surface(along<.5?-1:1,depth+length*ratio,Math.abs(along*2-1)*width,.005+height*(1-ratio)**1.21*(1-(2*along-1)**8))
   grid(paint,36,16,cover);trim(blackSteel,.005,along=>cover(along,0),32)
   grid(inlet,36,8,(along,ratio)=>{const point=cover(along,0);point[1]-=ratio*height*(1-(2*along-1)**8);return point})
 }
 if(id===41)intake(cap,-1.69,.516,.306,.094)
 if(!classic)intake(roof,-.168,.36,.317,id===40?.051:.018)
 if(id===43){
   const lip=(along,ratio)=>roof(along<.5?-1:1,1.377+.196*ratio,Math.abs(2*along-1)*.991,.008+.101*ratio**2)
   grid(paint,48,12,lip);border(blackSteel,.006,lip,44,11)
 }else{
   const span=id===42?.883:id===40?.872:.748,start=tail-(id===40?.282:.236),level=id===40?1.386:id===41?1.261:1.197
   const wing=(along,ratio)=>[span*(2*along-1),level+.045*ratio-.022*wave(ratio)-.009*(2*along-1)**6,start+.235*ratio]
   grid(id===40?carbon:paint,61,13,wing);border(blackSteel,.011,wing,58,12)
   if(!low)wingLettering(kit,id===40?ivory:stripe,['TOYOTA','SUBARU','AUDI'][id-40],wing,span)
   for(const side of [-1,1]){
     const support=(along,ratio)=>{
       const foot=cap(side,start-.063+.211*along,id===42?.817:.718,-.037)
       const top=wing(.5+side*(id===42?.399:.326),.022+.811*along)
       return foot.map((value,index)=>mix(value,top[index],ratio))
     }
     grid(id===40?carbon:paint,12,16,support);border(blackSteel,.008,support,11,15)
     if(id!==41){
       const plate=(along,ratio)=>id===40?[side*span,level-.177+.237*ratio+.026*along,start-.122+.394*along+.055*ratio-.044*wave(ratio)]:[side*span,level-.127+.184*ratio,start-.033+.299*along]
       grid(id===42?paint:carbon,14,11,plate);border(blackSteel,.007,plate,14,11)
       if(id===40&&!low){
         marking(grid,ivory,'GR',(along,ratio)=>{
           const point=plate(.458-side*(along-.5)*.413,.59-.257*ratio)
           point[0]+=side*.005;return point
         })
         for(const station of [.16,.553,.868])oval(silver,plate(station,.242),[.009,.007,.007])
         const divider=(along,ratio)=>{const point=wing(.5+side*.406,along);point[1]-=.111*ratio;return point}
         grid(carbon,21,8,divider);border(blackSteel,.005,divider,21,8)
       }
     }
   }
   if(id!==41){
     const lower=(along,ratio)=>{const point=wing(along,ratio);point[1]-=.085;return point}
     grid(carbon,53,11,lower);border(blackSteel,.008,lower,52,10)
   }
 }
}

export function rallyBonnet(kit,{id,side,blackSteel,stripe,accent,paint,silver,low}){
 const {nose,cap,grid,border,trim,inlet,grate}=kit,screen=cabins[id].bands[0]
 if(id===40){
   const vent=(along,ratio)=>cap(side,nose+.471+.367*along,.531+.253*ratio+.019*wave(along),.009)
   grid(inlet,28,18,vent);border(blackSteel,.007,vent,28,16)
   for(const rib of [.166,.5,.834]){
     const vane=(along,ratio)=>{const point=vent(along,rib+.236*(ratio-.5));point[1]+=.018*wave(ratio)*wave(along);return point}
     grid(grate,19,8,vane);trim(blackSteel,.004,along=>vane(along,.514),18)
   }
   for(const [station,length,width] of [[.001,.29,.316],[.609,.317,.294]])grid(stripe,26,13,(along,ratio)=>cap(side,nose+station+length*along,width*ratio,.006))
   if(side===1&&!low)marking(grid,stripe,'TOYOTA',(along,ratio)=>cap(along<.5?1:-1,nose+.544-.129*ratio,Math.abs(.5-along)*.581,.008),1.217)
   if(side===1)grid(accent,42,11,(along,ratio)=>cap(side,mix(nose+.013,screen,along),.801+.197*ratio,.007))
   trim(blackSteel,.003,along=>cap(side,mix(nose+.043,screen,along),.547+.286*along,.004),33)
   if(!low)hoodCatch(kit,silver,side,nose+.184,.589,false)
   return
 }
 if(id===41&&!low){
   const scoop=(along,ratio,lift=0)=>cap(side,nose+.249+.286*along,ratio*(.205+.018*along),lift)
   const crown=(along,ratio)=>scoop(along,ratio,.044+.009*Math.sin(Math.PI*along))
   grid(paint,32,17,crown)
   const wall=(along,ratio)=>scoop(along,.205+.018*along+.036*ratio,.044*(1-ratio)+.009*Math.sin(Math.PI*along)*(1-ratio))
   grid(paint,26,10,wall)
   for(const edge of [0,1])trim(blackSteel,.006,along=>scoop(along,.205+.018*along+.036*edge,.044*(1-edge)+.009*Math.sin(Math.PI*along)*(1-edge)),28)
   const mouth=(along,ratio)=>scoop(0,along,.009+.033*ratio)
   grid(inlet,26,8,mouth)
   border(blackSteel,.007,mouth,25,7)
   for(let bar=1;bar<10;bar++)trim(grate,.003,ratio=>mouth(bar/10,ratio),8)
 }
 const vent=(along,ratio)=>cap(side,nose+.279+.419*along,(id===42?.171:.338)+(id===40?.164:.241)*ratio,.009)
 grid(inlet,25,11,vent);border(blackSteel,.007,vent,24,10)
 for(let slat=1;slat<7;slat++)trim(id===40?grate:paint,.009,ratio=>vent(slat/7,ratio),14)
 trim(blackSteel,.003,along=>cap(side,mix(nose+.053,screen,along),.691+.107*along,.004),30)
 if(id===40||id===42){
   grid(stripe,48,5,(along,ratio)=>cap(side,mix(nose+.029,screen,along),.609+.112*along+.052*ratio,.006))
   grid(accent,48,5,(along,ratio)=>cap(side,mix(nose+.029,screen,along),.551+.112*along+.048*ratio,.006))
 }
 if(!low)hoodCatch(kit,silver,side,nose+.128,.681,id!==40)
}

function rallySuspension({parent,car,black,silver},kit,floor){
 const {grate,line,trim,oval,grid}=kit
 const corner=articulatedSuspension(parent,car,{carbon:grate,black,titanium:silver})
 const spring=steel(car.id===41?0xd3a535:0xad3622,.34,.412)
 for(const end of [-1,1])for(const side of [-1,1]){
   const [track,width,radius]=car.wheels[end<0?0:1]
   const axis=end*car.base/2,center=track/2
   const inside=center-width/2-.089,face=center-width/2+.012
   const point=(across,level,south=0)=>[side*across,radius+level,axis+south]
   const upright=corner(side,end)
   const lower=point(face,-.092),upper=point(inside,.081),hub=point(face,0)
   const mount=point(inside-.092,radius+.007,-end*.039)
   const tie=point(face,-.036,-end*.117)
   const drive=point(.263,0)
   for(const offset of [-.189,.183]){
     const root=point(.327,Math.max(-.127,floor-radius+.052),offset)
     upright.attach(grate,root,lower,.013,.023)
   }
   upright.attach(black,point(.313,-.046,-end*.152),tie,.008)
   upright.attach(silver,drive,hub,.017)
   line(grate,.024,lower,upper)
   line(grate,.015,lower,tie)
   line(grate,.036,hub,point(center-.022,0))
   line(grate,.031,hub,point(inside,0))
   oval(black,lower,[.028,.029,.027]);oval(black,tie,[.019,.023,.021])
   upright.finish()
   upright.flex(mount,upper,mount,1,()=>{
     const seat=ratio=>blend(mount,upper,ratio)
     line(silver,.015,seat(0),seat(.648))
     line(black,.024,seat(.433),seat(1))
     for(const ratio of [.109,.768])line(grate,.058,seat(ratio-.026),seat(ratio+.026))
     trim(spring,.0064,along=>{
       const point=seat(.154+.569*along)
       const angle=along*12*Math.PI
       point[0]+=.045*Math.cos(angle)
       point[1]+=side*.017*Math.cos(angle)
       point[2]+=.046*Math.sin(angle)
       return point
     },129)
   })
   upright.flex(drive,hub,drive,1,()=>{
     for(const start of [.032,.723]){
       const gaiter=(around,ratio)=>{
         const point=blend(drive,hub,start+.231*ratio)
         const width=.022+.012*wave(6*ratio)**2
         point[1]+=width*Math.cos(2*Math.PI*around)
         point[2]+=width*Math.sin(2*Math.PI*around)
         return point
       }
       grid(black,28,42,gaiter)
       for(const edge of [0,1])trim(silver,.0025,around=>gaiter(around,edge),24)
     }
   })
 }
 parent.userData.suspension.update([])
}

function rallyCabin(kit,{parent,id,classic,cowl,bulkhead,roof,pillar,black,white,silver,stripe,profile,header,corner,hatch}){
 const {carbon,grate,lens,inlet,grid,border,trim,line,path,oval,block}=kit
 const cage=steel([0xdddddd,0x3852a2,0xb7b5ab,0xe7e2da][id-40],.349,.383)
 const suede=steel(0x29282e,.044,.817),fabric=steel([0xc22725,0x304293,0xc7321c,0x262c79][id-40],.039,.759)
 const center=classic?.326:.337,seatDepth=[.137,.086,.163,.104][id-40],seatTop=[1.18,1.151,1.126,1.133][id-40]
 const hoopDepth=seatDepth+.468,hoopHeight=at(profile.roof,hoopDepth,1)-.068
 const shoulder=seatTop-.254,driverDepth=seatDepth+.041
 const dashLevel=kit.deck(cowl,.47)-.034,dashDepth=cowl+.306
 const section=[
  [0,.221,.071,.128],[.214,.219,.089,.157],[.432,.204,.137,.109],[.596,.239,.191,.107],
  [.685,.216,.209,.094],[.772,.141,.236,.052],[.899,.136,.27,.049],[1,.081,.289,.021]
 ]
 block(inlet,[0,.222,(cowl+bulkhead)/2],[1.369,.046,bulkhead-cowl+.019])
 const brace=classic?.018:.022
 for(const side of [-1,1]){
  const door=(along,ratio)=>{
   const depth=mix(cowl,bulkhead,along)
   return blend([side*.667,.236,depth],pillar(side,depth,1,-.006),ratio)
  }
  grid(carbon,43,14,door)
  for(const edge of [0,1])grid(inlet,8,9,(along,ratio)=>{
   const point=door(edge,ratio);point[0]*=along;return point
  })
  grid(suede,24,11,(along,ratio)=>{
   const point=pillar(side,mix(bulkhead,hatch,along),1,-.008);point[0]*=ratio;point[1]+=.009;return point
  })
  trim(grate,.019,along=>door(along,.937),34)
  trim(fabric,.008,along=>door(.241+.173*along,.682+.117*wave(along)),15)
  const frontTop=roof(side,header+.092,.871,-.05),rearTop=[side*.538,hoopHeight,hoopDepth]
  const frontFoot=[side*.621,.256,cowl+.087],rearFoot=[side*.623,.256,hoopDepth]
  const screenBase=pillar(side,cowl+.068,.809,-.123)
  path(cage,brace,[frontFoot,[side*.652,.651,cowl+.084],screenBase,frontTop,roof(side,header+.213,.871,-.051),rearTop],37)
  path(cage,brace,[rearFoot,[side*.631,.884,hoopDepth],[side*.59,hoopHeight-.068,hoopDepth],rearTop,[side*.465,hoopHeight+.014,hoopDepth],[0,hoopHeight+.017,hoopDepth]],32)
  line(cage,brace,rearTop,[side*.479,.67,bulkhead-.053])
  line(cage,brace*.86,[side*.627,.349,hoopDepth],[side*.639,dashLevel-.043,cowl+.088])
  line(cage,brace*.86,[side*.632,.331,cowl+.086],[side*.634,dashLevel+.023,hoopDepth])
  line(cage,brace*.87,[side*.531,hoopHeight-.035,hoopDepth],[-side*.504,.437,hoopDepth+.052])
  if(!classic)line(cage,.016,frontTop,[-side*.493,hoopHeight+.012,hoopDepth])
  const seat=(along,ratio,lift=0)=>{
   const span=2*along-1
   return [side*center+span*at(section,ratio,1),mix(.317,seatTop,ratio),seatDepth+at(section,ratio,2)-span**4*at(section,ratio,3)-lift]
  }
  grid(carbon,27,42,seat);border(carbon,.013,seat,18,31)
  for(const [bottom,top,width] of [[.091,.322,.318],[.343,.625,.304],[.783,.956,.422]]){
   const pad=(along,ratio)=>seat(.5+width*(2*along-1),mix(bottom,top,ratio),.013+.035*wave(along)*wave(ratio))
   grid(suede,13,13,pad);border(suede,.009,pad,9,8)
  }
  const base=(along,ratio)=>[side*center+.222*(along*2-1),.337+.064*ratio+.121*(2*along-1)**4,seatDepth+.093-.461*ratio]
  grid(suede,19,12,base);border(carbon,.011,base,17,11)
  const latch=[side*center,.529,driverDepth-.142]
  for(const edge of [-1,1]){
   const bolster=(along,ratio)=>seat(.5+edge*(.328+.146*along),.098+.536*ratio,.019+.052*wave(along)*wave(ratio))
   grid(suede,8,18,bolster);border(suede,.009,bolster,8,13)
   const slot=(along,ratio)=>seat(.5+edge*(.099+.223*along),.679+.061*ratio,.009)
   grid(inlet,9,5,slot);border(grate,.004,slot,7,5)
   const belt=shoulderHarness(slot,side*center,edge,shoulder,driverDepth,latch)
   grid(fabric,5,22,belt);trim(grate,.0017,ratio=>belt(.783,ratio),19)
   grid(fabric,5,2,(along,ratio)=>blend(slot(along,.612),[side*center+edge*(.039+.059*along),.889,hoopDepth],ratio))
   const buckle=belt(.528,.346);buckle[2]-=.008
   block(silver,buckle,[.061,.028,.007])
   if(!classic)oval(carbon,[side*center+.139*edge,seatTop-.129,seatDepth+.167],[.049,.091,.112])
  }
  block(grate,latch,[.088,.054,.024])
  oval(silver,[side*center,latch[1],latch[2]-.013],[.024,.024,.009])
  const top=roof(side,header+.092,.871,-.052)
  line(cage,brace,top,roof(side,header+.092,0,-.052))
  for(let wire=1;wire<8;wire++)trim(grate,.00094,ratio=>roof(side,mix(corner+.051,hatch-.022,wire/8),ratio,-.002),18)
 }
 line(cage,brace,[-.607,.889,hoopDepth],[.607,.889,hoopDepth])
 const dash=(along,ratio)=>{
  const span=2*along-1
  return [.671*span,dashLevel+.049*wave(ratio)+.035*hump((span+.487)*5),cowl+.306*ratio-.051*span**4]
 }
 grid(suede,47,14,dash)
 grid(carbon,47,7,(along,ratio)=>{
  const point=dash(along,1);point[1]-=.173*ratio;point[2]-=.052*ratio;return point
 })
 trim(grate,.015,along=>dash(along,1),39)
 const hub=[-center,dashLevel-.046,Math.max(driverDepth-.486,Math.min(dashDepth+.19,driverDepth-.311))]
 const wheel=around=>[hub[0]+.163*Math.sin(around*2*Math.PI),hub[1]+.158*Math.cos(around*2*Math.PI),hub[2]-.042*Math.cos(around*2*Math.PI)]
 line(black,.033,hub,[-center,dashLevel-.084,dashDepth-.051])
 const finishWheel=kit.steering(hub,.042/.158)
 oval(carbon,hub,[.043,.043,.024])
 trim(suede,.017,wheel,54);trim(stripe,.018,along=>wheel(-.01+.02*along),5)
 for(const angle of [.252,.5,.748])line(grate,.014,hub,wheel(angle))
 finishWheel()
 touringDriver(kit,{parent,black,silver,low:false},-center,stripe,{depth:driverDepth-.013,level:shoulder+.188,reach:.163,tilt:.042/.158,lap:.439})
 if(classic||id===41){
  for(const offset of [-1,0,1]){
   const size=offset?.047:.061
   const gauge=(around,ratio)=>[-center+.109*offset+size*ratio*Math.sin(2*Math.PI*around),dashLevel+.034+size*ratio*Math.cos(2*Math.PI*around),dashDepth+.031]
   oval(inlet,gauge(0,0),[size,size,.009]);trim(silver,.004,around=>gauge(around,1),29)
   for(let tick=-9;tick<=9;tick++){
    const start=gauge(tick/24,.897),end=gauge(tick/24,tick%3?.786:.713)
    start[2]+=.01;end[2]+=.01;line(white,.001,start,end)
   }
   const start=gauge(0,0),end=gauge(-.327+.066*offset,.779)
   start[2]+=.012;end[2]+=.012
   if(offset<0)line(stripe,.002,start,end)
   else kit.pointer(stripe,start,.779*size,.75,offset?240:0)
  }
 }else{
  block(carbon,[-center,dashLevel+.054,dashDepth+.014],[.231,.126,.041])
  block(lens,[-center,dashLevel+.052,dashDepth+.038],[.21,.096,.009])
  kit.lights(id,index=>[-center+.011*index,dashLevel+.109,dashDepth+.036],.0035)
 }
 block(carbon,[center,dashLevel-.036,dashDepth+.031],[.236,.113,.06])
 for(const offset of [-1,1]){
  block(lens,[center+.053*offset,dashLevel-.023,dashDepth+.063],[.089,.048,.006])
  for(let key=0;key<4;key++)block(key===2?stripe:grate,[center+.053*offset-.031+.021*key,dashLevel-.063,dashDepth+.064],[.013,.012,.008])
 }
 const board=(along,ratio)=>[center+.234*(along-.5),.49+.157*ratio,seatDepth-.149-.184*ratio]
 grid(black,9,9,board);border(grate,.006,board,7,7)
 const paper=steel(0xe9e7d9,.019,.874)
 grid(paper,8,8,(along,ratio)=>{
  const point=board(.043+.914*along,.034+.901*ratio);point[1]+=.004;return point
 })
 for(let row=0;row<8;row++)for(const offset of [0,.451]){
  const start=board(.084+offset,.115+.099*row),end=board(.286+offset+.032*(row%5),.115+.099*row)
  start[1]+=.006;end[1]+=.006;line(grate,.0014,start,end)
 }
 navigator(kit,{parent,center,shoulder,driverDepth,board,black,silver,stripe,paper,suede})
 block(carbon,[0,.354,seatDepth-.184],[.147,.218,.674])
 for(const side of [-1,1]){
  const start=[side*.039,.461,seatDepth-.267],end=[side*.049,dashLevel-(classic?.159:.022),seatDepth-.317-.048*side]
  line(silver,.011,start,end);oval(grate,end,[.024,.041,.024])
 }
}

function navigator(kit,{parent,center,shoulder,driverDepth,board,black,silver,stripe,paper,suede}){
 const {line,trim,grid,oval,grate}=kit
 const crew=parent.userData.driver
 const head=touringHelmet(kit,{parent,low:false,silver,black},center,stripe,driverDepth-.013,shoulder+.188,silver,'navigatorHelmet')
 const suit=new Group(),page=new Group(),arm=new Group()
 crew.add(head,suit,page,arm)
 const begin=parent.children.length
 oval(suede,[center,shoulder-.059,driverDepth],[.175,.146,.091]).rotation.x=.29
 oval(black,[center,shoulder+.044,driverDepth],[.086,.063,.079])
 oval(suede,[center,(shoulder+.439)/2-.064,driverDepth-.039],[.153,(shoulder-.439)/2+.022,.094]).rotation.x=.204
 for(const edge of [-1,1]){
  oval(suede,[center+edge*.083,.439,driverDepth-.193],[.077,.072,.214])
  oval(suede,[center+edge*.091,.357,driverDepth-.442],[.071,.063,.173]).rotation.x=-.668
  const elbow=[center+edge*.186,shoulder-.216,driverDepth-.077]
  line(suede,.049,[center+edge*.127,shoulder-.03,driverDepth],elbow)
  oval(suede,elbow,[.048,.048,.048])
  if(edge<0){
   line(suede,.041,elbow,board(.034,.382))
   oval(black,board(.018,.389),[.027,.026,.043])
   for(let digit=0;digit<4;digit++)line(black,.009,board(.012,.261+.069*digit),board(.091,.302+.069*digit))
  }
 }
 for(let ring=0;ring<13;ring++)trim(grate,.0015,along=>{
  const point=board(.5,.084+.068*ring)
  point[0]+=.007*Math.cos(along*2*Math.PI);point[1]+=.006+.007*Math.sin(along*2*Math.PI)
  return point
 },13)
 suit.add(...parent.children.slice(begin))
 const fold=board(.5,.5);fold[1]+=.012
 page.position.set(...fold)
 const leaf=(along,ratio,lift=0)=>{
  const point=board(.5+along*.445,.046+.876*ratio)
  point[1]+=.012+.003*wave(along)+lift
  return point.map((value,index)=>value-fold[index])
 }
 grid(paper,12,9,leaf)
 for(let row=0;row<8;row++)line(row%3?grate:stripe,.0014,leaf(.096,.097+.108*row,.002),leaf(.61+.069*(row%5),.097+.108*row,.002))
 page.add(...parent.children.slice(begin))
 const pivot=new Vector3(0,.157,-.184).normalize(),tip=new Vector3(...leaf(.946,.431,.011))
 const elbow=new Vector3(center+.186,shoulder-.216,driverDepth-.077)
 const hand=oval(black,[0,0,0],[.031,.021,.036])
 const forearm=oval(suede,[0,0,0],[.043,1,.044])
 arm.add(hand,forearm)
 const up=new Vector3(0,1,0),direction=new Vector3()
 function update(clock){
  const time=clock%8,turn=ease((time-6.6)/.83),release=ease((time-7.43)/.56)
  head.rotation.x=-.365-.079*Math.sin(time*1.571)+.287*ease((Math.cos(time*2.356)-.546)*2.203)
  head.rotation.y=.081*Math.sin(time*2.356)
  page.quaternion.setFromAxisAngle(pivot,-Math.PI*turn)
  hand.position.copy(tip).applyAxisAngle(pivot,-Math.PI*turn*(1-release)).add(page.position)
  forearm.position.lerpVectors(elbow,hand.position,.5)
  forearm.scale.y=.5*direction.subVectors(hand.position,elbow).length()+.014
  forearm.quaternion.setFromUnitVectors(up,direction.normalize())
 }
 parent.userData.navigator={head,suit,page,hand,arm,update}
 update(0)
}
