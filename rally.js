import {coachkit,steel,mix,wave,hump,ease,at,blend,marking,wingLettering,wingEndplate,hoodCatch,hoodLouvers,towEye,honeycomb,roadWindow,roadHandle,roofDuct,lampHousing,sideDuct,socketScrew,roadShifter} from './coachkit.js'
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
  41:{roof:[[-1.111,.81,.685],[-.943,.946,.669],[-.68,1.16,.64],[-.449,1.313,.608],[-.195,1.36,.606],[.265,1.381,.602],[.741,1.361,.609],[.923,1.309,.608],[1.183,1.151,.62],[1.473,.983,.636]],bands:[-1.05,-.341,.918,1.402],window:[-.302,-.925,.847,1.232],post:.243},
  42:{roof:[[-.85,.807,.681],[-.744,.947,.661],[-.591,1.132,.648],[-.445,1.296,.627],[-.335,1.329,.627],[.243,1.341,.625],[.699,1.332,.619],[.875,1.305,.621],[1.109,1.18,.641],[1.479,.966,.673],[1.693,.873,.695]],bands:[-.789,-.414,.851,1.618],window:[-.351,-.714,.811,1.287],post:.465},
  43:{roof:[[-1.019,.774,.681],[-.875,.915,.669],[-.643,1.161,.636],[-.472,1.320,.629],[-.326,1.343,.63],[.277,1.354,.632],[.975,1.347,.631],[1.379,1.332,.632],[1.514,1.297,.628],[1.676,.992,.648],[1.787,.76,.678]],bands:[-.939,-.453,1.511,1.749],window:[-.381,-.86,1.362,1.552],post:.174}
}

export function rallyColors(id){
 const stripe=steel([0xd50822,0xd3f315,0xeb3928,0x194693][id-40],.227,.31)
 const accent=steel([0x191d25,0xc5ef42,0xfef8f1,0xc43138][id-40],.217,.311)
 return {stripe,accent,blackSteel:steel(0x171a1e,.42,.31)}
}

function imprezaStars(grid,material,project){
 const stars=[[-.505,.277,.483,.637],[.151,-.036,.243,.28],[.696,.395,.248,.294],[.642,-.211,.249,.291],[-.314,-.523,.248,.292],[.245,-.682,.238,.272]]
 for(const [east,up,span,rise] of stars){
   for(const sign of [-1,1])grid(material,12,5,(along,ratio)=>{
     const step=2*along-1
     const reach=1-Math.abs(step)
     return project(east+span*step,up+sign*rise*ratio*(.24*reach+.76*Math.max(0,1-6*Math.abs(step))))
   })
 }
}

export function rally(config){
 const {car,parent,paint,black,glass,silver,white,red,low}=config
 const {id}=car,shape=cars[id],profile=cabins[id],classic=id>=42
 const roofLift=[0,.006,.001,.003][id-40]
 const [screen,header,corner,hatch]=profile.bands
 const [frontTop,frontBase,rearTop,rearBase]=profile.window
 const cowl=frontBase+.093,bulkhead=Math.min(rearBase,hatch-.146)
 const windowUV=(along,ratio)=>[mix(mix(frontTop,frontBase,ratio),mix(rearTop,rearBase,ratio),along),mix(.074,.925-.07*along**5,ratio)]
 const {stripe,accent,blackSteel}=rallyColors(id),ruby=steel(0x8d1018,.38,.2),amber=steel(0xd28c24,.36,.24)
 const body=shape.body.map(([depth,width,top,shoulder,roll])=>{
   const arch=classic?ease((.606-Math.abs(Math.abs(depth)-car.base/2))/.276):hump((Math.abs(depth)-car.base/2)/.55)
   const edge=car.width/2-(1-arch)*(classic?.098:.063)
   return [depth,Math.min(width,edge)-(id===41?.002:.008),top,shoulder,roll]
 })
 parent.userData.hasRearWing=true
 const kit=coachkit(config,{body,floor:shape.floor,front:shape.front,back:shape.back,
  opening:depth=>low?0:.882*ease((depth-cowl+.069)/.069)*ease((bulkhead-depth+.081)/.081),
  roofShape:depth=>roofLift*ease((depth-header)/.3)*ease((corner-depth)/.3),
  glazing:{windowUV,columns:68,rows:21,road:true,sensors:false,reverseHeader:id===43,color:classic?0x26404a:0x1c3041,opacity:classic?.338:.377,metalness:.319,roughness:.093},
  crease:(depth,ratio)=>.016*hump((ratio-.29-.17*(depth+2.03))*29)*hump((depth+1.54)/.68),
  scallop:(depth,level)=>-.024*hump(depth/.66)*hump((level-.51)/.19)+.014*hump((level-.25)*22),
  fascia:(end,level)=>end<0?.052*hump((level-.29)/.16)-.034*hump((level-.16)/.13):.035*hump((level-.43)/.15)-.02*hump((level-.23)/.12)
 })
 const {carbon,inlet,lens,grate,grid,trim,oval,border,outlet,cap,wall,face,cabin,mirror,nose,tail}=kit
 if(!low)rallySuspension(config,kit,shape.floor)
 const ivory=steel(classic?0xf8f4e6:0xf5f7f8,.107,.323),number=['69','05','04','06'][id-40]
 const bands=[[profile.roof[0][0],screen,black],[screen,header,glass],[header,header+.02,black],[header+.02,corner,paint],[corner,corner+.021,black],[corner+.021,hatch,glass],[hatch,profile.roof.at(-1)[0],paint]]
 const {roof,pillar,doorJoints}=cabin(profile.roof,bands,depth=>(classic?.092:.177)*hump((depth-screen)/.52)-.061*hump((depth-hatch)/.37),depth=>.882-.046*ease((depth-corner)/.68),classic?.029:.046)
 const frames=roadWindow(config,windowUV,68,21)
 frames.frame(kit,pillar)
 if(!low)rallyCabin(kit,{config,parent,id,classic,cowl,bulkhead,roof,pillar,black,white,silver,stripe,profile,header,corner,hatch})
 if(!low){
   const plate=(along,ratio,lift=0)=>roof(along<.5?-1:1,(classic?.016:.254)+.591*ratio,Math.abs(2*along-1)*.616,.0011+lift)
   grid(ivory,38,30,plate).name='rally-roof-field'
   const ink=(material,cols,rows,point)=>{grid(material,cols*3,rows*2,point).name='rally-roof-ink'}
   marking(ink,inlet,number,(along,ratio)=>plate(.122+.681*along+.071*(1-ratio),.184+.632*ratio,.0009),1.411)
 }
 const aerial=(east,depth,height,slope)=>{
   const anchor=roof(Math.sign(east),depth,Math.abs(east))
   const pad=(around,reach)=>{
     const angle=Math.PI*2*around
     const taper=1-.46*reach**2
     return [anchor[0]+.017*taper*Math.cos(angle),anchor[1]-.006+.019*reach,anchor[2]+.021*taper*Math.sin(angle)]
   }
   grid(blackSteel,24,5,pad).name='roof-aerial-base'
   trim(carbon,.002,around=>pad(around,.41),24).name='roof-aerial-seal'
   const stem=ratio=>[anchor[0],anchor[1]+.013+ratio*height,anchor[2]+ratio*slope*height]
   grid(carbon,24,2,(around,ratio)=>blend(pad(around,1),stem(0),ratio)).name='roof-aerial-cap'
   const whip=(around,ratio)=>{
     const point=stem(ratio),radius=.00145+.0016*(1-ratio)**3+.004*ease((.026-ratio*height)/.019)
     point[0]+=radius*Math.cos(around*2*Math.PI)
     point[2]+=radius*Math.sin(around*2*Math.PI)
     return point
   }
   grid(blackSteel,12,18,whip).name='roof-aerial'
   oval(carbon,stem(1),[.002,.0025,.002]).name='roof-aerial'
 }
 const intake=(project,cols,rows,depth,finish,meshSize=0)=>{
   const screen=low||!meshSize?inlet:honeycomb(meshSize)
   screen.userData.panelFollower=true
   const mouth=(along,ratio,reach)=>{
     const inset=(1-reach)*.014
     return project(mix(inset,1-inset,along),mix(inset,1-inset,ratio),depth*reach)
   }
   const shoulder=(lip,edge,vertical,along,ratio)=>{
     const across=vertical?edge:along,up=vertical?along:edge
     const base=project(1.028*across-.014,1.068*up-.034,low?-.042:-.03)
     const point=blend(lip,base,ease(ratio))
     point[2]-=.002*wave(ratio)
     return point
   }
   sideDuct(kit,'rally-duct-',cols,rows,screen,mouth,shoulder,()=>blackSteel,finish)
 }
 const slat=(project,level,cols,depth)=>{
   const vane=(along,reach)=>project(along,level+.033*(1-reach),.001+reach*depth)
   grid(grate,cols,3,vane).name='rally-vane'
   trim(grate,.003,along=>vane(along,1),cols)
 }
 const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(id===40?.679+.078*ratio:.58),.167+(id===40?.295:.178)*ratio+.011*wave(along),.018+push)
 if(id===40){
   intake(grille,54,21,.029,blackSteel,68)
   for(const height of [.117,.416,.852])slat(grille,height,46,.022)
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
   if(!low)for(const [east,depth,height] of [[-.126,.911,.127],[.109,.902,.087]])aerial(east,depth,height,.121)
 }else if(id===41){
   const radiator=(along,ratio,push=0)=>face(-1,(2*along-1)*(.486+.104*ratio),.151+.197*ratio+.017*wave(along),.021+push)
   intake(radiator,43,15,.024,blackSteel,47)
   if(!low)for(let fin=1;fin<14;fin++)trim(grate,.0035,ratio=>radiator(fin/14,ratio,.005),11)
   const upper=(along,ratio,push=0)=>face(-1,(2*along-1)*(.312+.087*ratio+.031*wave(ratio)),.447+.166*ratio+.017*(2*along-1)**4,.018+push)
   intake(upper,47,16,.017,blackSteel,32)
   const badge=(angle,radius,push=0)=>upper(.5+.114*radius*Math.cos(angle*2*Math.PI),.502+.237*radius*Math.sin(angle*2*Math.PI),.017+push)
   grid(paint,31,5,badge);trim(silver,.005,angle=>badge(angle,1),31)
   if(!low){
     imprezaStars(grid,silver,(east,up)=>upper(.5-.088*east,.494+.169*up,.022))
     marking(grid,ivory,'STI',(along,ratio)=>face(-1,.777-.145*along,.288-.048*ratio,.019))
     marking(grid,ivory,'STI',(along,ratio)=>face(-1,-.632-.145*along,.288-.048*ratio,.019))
     for(const [east,depth,height] of [[-.588,.189,.08],[-.198,.178,.164],[.294,.192,.197],[.693,.18,.063]])aerial(east,depth,height,.237)
   }
 }else{
   intake(grille,36,14,.021,carbon)
   if(!low){
     for(let bar=1;bar<36;bar++)trim(grate,.0017,ratio=>grille(bar/36,ratio,.002),9)
     for(let row=1;row<9;row++)trim(grate,.0018,along=>grille(along,row/9,.004),19)
   }
 }
 if(!low){
   const offset=[-.408,.381,-.414,.412][id-40]
   towEye(kit,silver,face(-1,offset,.291,.032),-1)
   towEye(kit,silver,face(1,.451,.319,.032),1)
 }
 if(classic){
   const upper=(along,ratio,push=0)=>face(-1,(2*along-1)*(id===42?.571:.331+.077*ratio),.427+.187*ratio,.018+push)
   intake(upper,32,10,.018,id===42?blackSteel:silver)
   for(let row=1;row<8;row++)slat(upper,row/8,28,.011)
   if(id===42){
     for(let ring=0;ring<4;ring++)trim(silver,.005,angle=>face(-1,(ring-1.5)*.086+.055*Math.cos(angle*2*Math.PI),.521+.042*Math.sin(angle*2*Math.PI),.048),28)
     if(!low){
       for(const slot of [.093,.19,.81,.907])trim(blackSteel,.005,ratio=>upper(slot,ratio,.011),12)
       marking(grid,ivory,'QUATTRO',(along,ratio)=>face(-1,.248-.496*along,.414-.049*ratio,.061))
     }
   }else{
     trim(silver,.007,ratio=>upper(.5,ratio,.017),14)
     for(const side of [-1,1]){
       const shield=(along,ratio,push=0)=>upper(.5+side*along*(.181-.14*(1-ratio)**3),.294+.577*ratio,.026+push)
       grid(stripe,13,15,shield)
       trim(silver,.003,ratio=>shield(1,ratio,.003),15)
       trim(silver,.003,along=>shield(along,1,.003),13)
       trim(silver,.003,along=>shield(along,0,.003),13)
     }
     if(!low){
       trim(silver,.002,angle=>upper(.5+.096*Math.cos(2*Math.PI*angle),.589+.211*Math.sin(2*Math.PI*angle),.031),38)
       marking(grid,ivory,'LANCIA',(along,ratio)=>upper(.628-.256*along,.738-.137*ratio,.033))
       grid(blackSteel,13,6,(along,ratio)=>upper(.782+.195*along,.252+.312*ratio,.013))
       marking(grid,accent,'HF',(along,ratio)=>upper(.943-.138*along,.511-.204*ratio,.018))
     }
   }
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
 kit.showPlate(plate,grate,.006)
 outlet(face(1,id===40?.035:-.639,.224,.104),.062,.052,silver,null,.163)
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
 }else if(id===41){
   const recess=(along,ratio,push=0)=>face(1,(2*along-1)*(.322+.068*ratio),.395+.189*ratio,.006+push)
   grid(blackSteel,31,12,recess);border(paint,.007,recess)
   trim(paint,.013,along=>recess(along,1,.007),31)
   const badge=(angle,radius,push=0)=>face(1,.081*radius*Math.cos(angle*2*Math.PI),.772+.039*radius*Math.sin(angle*2*Math.PI),.011+push)
   grid(blackSteel,26,6,badge);trim(silver,.004,angle=>badge(angle,1),32)
   if(!low){
     imprezaStars(grid,silver,(east,up)=>face(1,.065*east,.769+.027*up,.014))
     marking(grid,silver,'SUBARU',(along,ratio)=>face(1,.57*along-.285,.698-.043*ratio,.009))
     marking(grid,silver,'IMPREZA',(along,ratio)=>face(1,-.919+.311*along,.523-.034*ratio,.01))
     marking(grid,ruby,'STI',(along,ratio)=>face(1,.652+.186*along,.534-.049*ratio,.011))
   }
   trim(blackSteel,.003,along=>face(1,2*along-1,.368+.014*(2*along-1)**4,.005),58)
   trim(blackSteel,.003,along=>face(1,.968*along-.484,.378,.005),38)
 }else if(classic){
   for(const end of [-1,1])trim(black,.024,along=>face(end,2*along-1,.387,.031),44)
   const lid=id===42?.332:.696
   const panel=(along,ratio,push=0)=>face(1,(2*along-1)*lid,.414+.334*ratio,.009+push)
   border(blackSteel,.004,panel,43,19)
   trim(grate,.009,along=>panel(.344+.312*along,.532,.008),16)
   if(!low){
     if(id===42){
       for(let ring=0;ring<4;ring++)trim(silver,.004,angle=>face(1,(ring-1.5)*.077+.048*Math.cos(angle*2*Math.PI),.67+.037*Math.sin(angle*2*Math.PI),.028),32)
       for(const [side,label] of [[-1,'AUDI'],[1,'QUATTRO']])marking(grid,blackSteel,label,(along,ratio)=>face(1,side*.679+.399*(along-.5),.539-.051*ratio,.014))
     }else{
       for(const [side,label] of [[-1,'LANCIA'],[1,'DELTA']]){
         const tag=(along,ratio,push=0)=>face(1,side*.486+.313*(along-.5),.643-.074*ratio,.016+push)
         grid(blackSteel,19,6,tag);border(grate,.004,tag)
         marking(grid,silver,label,(along,ratio)=>tag(.071+.858*along,.21+.579*ratio,.006))
       }
       marking(grid,blackSteel,'INTEGRALE',(along,ratio)=>face(1,.348+.307*along,.545-.032*ratio,.017))
     }
   }
 }
 if(id===42){
   const splitter=(along,ratio)=>{
     const across=along*2-1,point=face(-1,across,.115+.026*ratio,.048+.143*ratio)
     point[0]+=across*(.109+.033*ratio)
     return point
   }
   grid(paint,58,11,splitter);border(blackSteel,.011,splitter,54,10)
   grid(paint,58,9,(along,ratio)=>blend(face(-1,2*along-1,.165,.002),splitter(along,0),ratio))
   for(const edge of [0,1]){
     const cheek=(along,ratio)=>blend(face(-1,edge===0?-1:1,.147+.153*ratio,.009),splitter(edge,along),along)
     grid(paint,15,10,cheek)
   }
   trim(stripe,.009,along=>splitter(along,.864),56)
 }
 for(const side of [-1,1]){
   const frontHousing=(cols,rows,layout,push,bead)=>{
     const lamp=(along,ratio,offset=0)=>{
       const [across,up]=layout(along,ratio)
       return face(-1,side*across,up,push+offset)
     }
     const seat=(along,ratio)=>{
       const [across,up]=layout(along,ratio)
       return face(-1,side*across,Math.min(up,kit.deck(nose,across)-.017),low?-.016:-.006)
     }
     lampHousing(kit,'rally-head',cols,rows,id===43?black:lens,lamp,seat,{bead,frame:id===42?black:blackSteel})
     return lamp
   }
   if(id===40){
     const lamp=frontHousing(34,12,(along,ratio)=>[.431+.495*along+.026*ratio,.591+.061*along+(.042+.066*along)*ratio-.029*wave(along)],.017,.009)
     trim(white,.006,along=>lamp(along,.161+.639*along**5,.011),32)
     for(let unit=0;unit<3;unit++){
       const offset=.316+.206*unit
       const projector=(around,reach,lift=0)=>lamp(offset+.067*Math.cos(2*Math.PI*around)*reach,.596+.291*Math.sin(2*Math.PI*around)*reach,.01+lift)
       kit.headlamp(projector,white,false,.015)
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
     const lamp=frontHousing(27,12,(along,ratio)=>[.584+.359*along,.444+.156*ratio],.019,.013)
     grid(silver,26,9,(along,ratio)=>lamp(.048+along*.906,.093+ratio*.803,.006))
     if(low)trim(white,.011,along=>lamp(.152+.676*along,.514,.014),19)
     else{
       for(const offset of [.271,.708]){
         const reflector=(around,reach,lift=0)=>lamp(offset+.175*Math.cos(2*Math.PI*around)*reach,.493+.337*Math.sin(2*Math.PI*around)*reach,.01+lift)
         kit.headlamp(reflector,white,true,.014)
       }
       for(const rib of [.079,.484,.496,.895])trim(grate,.002,ratio=>lamp(rib,.11+.778*ratio,.01),7)
     }
     const cornerVent=(along,ratio,push=0)=>face(-1,side*(.643+.296*along),.176+.151*ratio,.023+push)
     intake(cornerVent,18,9,.019,black)
     for(let row=1;row<4;row++)slat(cornerVent,row/4,16,.016)
     const indicator=(along,ratio)=>face(-1,side*(.764+.196*along),.352+.062*ratio,.063)
     grid(amber,21,7,indicator);border(black,.005,indicator)
     if(!low)for(let rib=1;rib<12;rib++)trim(silver,.0012,ratio=>indicator(rib/12,ratio),6)
   }else if(id===41){
     const lamp=frontHousing(49,14,(along,ratio)=>[.391+.551*along+.024*ratio-.014*wave(ratio),.398+.067*along+.022*(1-wave(along))+(.181+.017*wave(along))*ratio],.018,.01)
     for(const [offset,rise,size] of [[.218,.438,.201],[.59,.491,.172]]){
       const projector=(around,radius,lift=0)=>lamp(offset+size*radius*Math.cos(2*Math.PI*around),rise+2*size*radius*Math.sin(2*Math.PI*around),.008+lift)
       kit.headlamp(projector,white,false,.015)
     }
     const corner=(along,ratio)=>lamp(.782+.16*along,.177+.694*ratio,.011)
     grid(silver,14,8,corner);border(grate,.004,corner)
     if(!low){
       for(let rib=1;rib<7;rib++)trim(grate,.0014,ratio=>corner(rib/7,ratio),8)
       oval(amber,lamp(.422,.803,.023),[.02,.017,.008])
       trim(silver,.003,along=>lamp(.132+.603*along,.929,.011),24)
     }
     const vent=(along,ratio,push=0)=>face(-1,side*(.846+.115*along+.02*ratio),.167+.184*ratio,.013+push)
     intake(vent,14,8,.013,blackSteel,47)
     const lip=(along,ratio)=>face(-1,side*(.583+.403*along),.368+.015*wave(along)+.024*ratio,.017+.052*ratio)
     grid(paint,27,7,lip);trim(paint,.012,along=>lip(along,1),27)
   }else{
     frontHousing(31,12,(along,ratio)=>[.419+.545*along,.421+.198*ratio],.012,.008)
     for(const unit of [0,1]){
       const across=side*(.542+.253*unit),size=.072+.012*unit
       const ring=(angle,ratio,push=0)=>face(-1,across+Math.cos(2*Math.PI*angle)*size*1.26*ratio,.521+Math.sin(2*Math.PI*angle)*size*ratio,.031+push+.008*(1-ratio**2))
       kit.headlamp(ring,white,true,.027)
     }
     const indicator=(along,ratio)=>face(-1,side*(.685+.203*along),.278+.064*ratio,.026)
     grid(amber,18,6,indicator);border(black,.009,indicator,17,5)
     const fog=(along,ratio)=>face(-1,side*(.644+.271*along),.145+.107*ratio,.028)
     grid(silver,16,6,fog);border(grate,.009,fog)
     if(!low){
       for(let rib=1;rib<16;rib++)trim(rib%3===0?grate:white,.0012,ratio=>fog(rib/16,ratio),6)
       for(const reach of [.064,.915])oval(blackSteel,indicator(reach,.511),[.006,.006,.004])
     }
   }
   const lampLayout=(along,ratio)=>{
     if(id===43)return [.727+.226*along,.461+.249*ratio]
     if(id===42)return [.341+.617*along,.581+.162*ratio]
     if(id===41)return [.523+.39*along+.032*wave(ratio)*(2*along-1)-.032*ratio,.617+.203*ratio+.017*along-.038*wave(along)*(1-ratio)]
     return [.524+.417*along,.678+.164*ratio+.037*along]
   }
   const tailLight=(along,ratio,push=0)=>{
     const [across,up]=lampLayout(along,ratio)
     return face(1,side*across,up,(id===40?.038:.023)+push)
   }
   const lampSeat=(along,ratio)=>{
     const [across,up]=lampLayout(along,ratio)
     return face(1,side*across,Math.min(up,kit.deck(tail,across)-.019),low?-.015:-.006)
   }
   lampHousing(kit,'rally-tail',32,12,ruby,tailLight,lampSeat,{bead:.007})
   if(id===40){
     trim(red,.012,along=>tailLight(along,.852,.009),31).name='rally-lamp-guide'
     trim(red,.012,ratio=>tailLight(.883-.186*ratio,ratio,.009),16).name='rally-lamp-guide'
     trim(red,.009,along=>tailLight(.327+.554*along,.128,.009),21).name='rally-lamp-guide'
     if(!low){
       const reverse=(along,ratio)=>tailLight(.083+.443*along,.31+.314*ratio-.054*along,.006)
       grid(silver,18,7,reverse)
       border(grate,.0027,reverse,18,7)
       for(let rib=1;rib<14;rib++)trim(rib>9?amber:grate,.0016,ratio=>reverse(rib/14,ratio),7)
     }
   }else if(id===41){
     const reverse=(along,ratio)=>tailLight(.035+.919*along,.616+.25*ratio+.055*along,.009)
     grid(silver,32,7,reverse);border(blackSteel,.003,reverse)
     for(const offset of [.264,.724]){
       const optic=(angle,radius,lift=0)=>tailLight(offset+.184*radius*Math.cos(2*Math.PI*angle),.302+.275*radius*Math.sin(2*Math.PI*angle),.006+lift)
       grid(ruby,34,9,optic)
       for(const size of [.612,.922])trim(red,.005,angle=>optic(angle,size,.007),33).name='rally-lamp-guide'
       if(!low)for(let rib=0;rib<18;rib++)grid(grate,2,4,(angle,radius)=>optic((rib+.227*angle)/18,.154+.336*radius,.003*wave(radius)))
     }
     if(!low){
       for(let rib=1;rib<22;rib++)trim(rib>13?amber:grate,.0016,ratio=>reverse(rib/22,ratio),6)
       trim(blackSteel,.003,along=>face(1,side*(.485-.022*wave(along)),.38+.5*along,.006),22)
     }
   }else if(id===43){
     for(const [material,start,extent] of [[amber,.638,.327],[silver,.145,.146],[red,.308,.292],[red,.026,.093]]){
       const compartment=(along,ratio,push=0)=>tailLight(.028+.944*along,start+extent*ratio,.009+push+.003*wave(along)*wave(ratio))
       const segment=grid(material,28,9,compartment)
       if(material===red)segment.name='rally-lamp-guide'
       border(grate,.0024,(along,ratio)=>compartment(along,ratio,-.0018))
       if(!low)for(let rib=1;rib<14;rib++)trim(rib%3===0?grate:material,.0008,ratio=>compartment(rib/14,ratio,.0006),8)
     }
   }else{
     for(const band of [.164,.357])trim(red,.008,along=>tailLight(along,band,.008),23).name='rally-lamp-guide'
     grid(amber,18,5,(along,ratio)=>tailLight(.55+.43*along,.614+.306*ratio,.007))
     grid(silver,16,5,(along,ratio)=>tailLight(.074+.355*along,.614+.306*ratio,.007))
     if(!low){
       for(let rib=1;rib<33;rib++)trim(grate,.00096,ratio=>tailLight(rib/33,ratio,.009),5)
       for(const stop of [.456,.589])trim(black,.003,ratio=>tailLight(stop,ratio,.011),8)
     }
   }
   rallyBonnet(kit,{id,side,blackSteel,stripe,accent,paint,silver,low})
   const panel=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?.009:0)
   grid(glass,68,21,panel);border(blackSteel,.011,panel,65,20)
   frames.post(kit,pillar,side,profile.post+.036,profile.post+.065,.072,blackSteel)
   if(!low){
     const slider=(along,ratio,push=0)=>{
       const height=.391+ratio*.324
       const start=windowUV(0,height)[0],end=windowUV(1,height)[0]
       const depth=profile.post-(classic?.364:.406)+(classic?.269:.307)*along
       return pillar(side,...windowUV((depth-start)/(end-start),height),.008+push)
     }
     border(blackSteel,.004,slider,19,10)
     for(const edge of [0,1]){
       trim(grate,.002,along=>slider(along,edge,.004),14)
       for(const offset of [.043,.953])oval(silver,slider(offset,edge,.005),[.002,.003,.003])
     }
     trim(carbon,.005,ratio=>slider(.584,ratio,.003),11)
     trim(blackSteel,.006,ratio=>slider(.538,.288+.427*ratio,.009),8)
   }
   trim(blackSteel,.007,along=>roof(side,mix(screen,hatch,along),.991,.003),49)
   mirror(side,pillar(side,frontBase+.056,.869),[side*(car.width/2+.039),kit.deck(frontBase,.883)+.079,frontBase+.114],classic?.721:.844,black)
   const seams=[kit.startDoor+(classic?.084:.057),profile.post+.047]
   const joints=[[seams[0],seams[0],frontBase,.027],[seams[1],seams[1],profile.post+.065,id===42?.012:.027]]
   if(id===41||id===43){
     const rear=id===41?.984:1.021
     frames.post(kit,pillar,side,id===41?.754:.897,rear,.031,blackSteel)
     joints.push([kit.endDoor-(classic?.092:.069),rear,rear,classic?-.128:-.054])
     seams.push(rear)
   }
   const doorBase=id===42?.326:shape.floor+.109
   doorJoints(side,doorBase,joints)
   for(const depth of seams.slice(1)){
     const level=kit.deck(depth,1)-(id===43?.043:id===40?.047:.051)
     roadHandle(config,kit,wall,side,depth-.217,level,.143,blackSteel,classic?'recess':'pull')
   }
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
     const ductSide=(along,ratio,push=0)=>wall(side,mix(.562-.023*ratio,kit.endDoor-.023,along),.361+.362*ratio,.011+push)
     grid(inlet,9,18,ductSide);border(blackSteel,.006,ductSide)
     for(let blade=1;blade<6;blade++){
       const vane=(along,ratio)=>ductSide(along,blade/6-.092*ratio,.014+.021*ratio)
       grid(grate,9,4,vane);trim(silver,.002,along=>vane(along,1),13)
     }
     if(!low){
       grid(ivory,49,9,(along,ratio)=>wall(side,mix(kit.startDoor+.097,.263,along),.749+.078*ratio,.004))
       marking(grid,blackSteel,'AUDI',(along,ratio)=>wall(side,-.167-side*(along-.5)*.361,.816-.041*ratio,.008))
       const sill=(along,ratio)=>wall(side,mix(kit.startDoor+.091,kit.endDoor-.085,along),.237+.078*ratio,.02+.049*(1-ratio))
       grid(paint,32,7,sill);trim(grate,.006,along=>sill(along,0),32)
     }
   }
   if(id===43){
     const shoulder=(along,ratio,push=0)=>wall(side,mix(.198,.818,along),.643+.083*ratio+.059*along,.0025+push)
     grid(stripe,27,7,shoulder)
     grid(accent,27,5,(along,ratio)=>shoulder(along,1.04+.37*ratio))
     if(!low){
       marking(grid,ivory,'LANCIA',(along,ratio)=>shoulder(.451-side*(along-.5)*.639,.825-.661*ratio,.004))
       const louver=(along,ratio)=>pillar(side,1.363+.143*along+.037*ratio,.191+.548*ratio,.019)
       grid(blackSteel,11,19,louver);border(grate,.006,louver)
       for(let slat=1;slat<8;slat++)trim(grate,.005,along=>louver(along,slat/8),9)
     }
   }
   const rocker=(along,ratio)=>wall(side,mix(kit.startDoor+.009,kit.endDoor-.009,along),shape.floor+.013+.081*ratio,id===41?.016+.045*(1-ratio)+.017*wave(ratio):.011+.029*(1-ratio))
   grid(classic?paint:carbon,51,6,rocker);
   if(id!==41)trim(stripe,.009,along=>rocker(along,.788),49)
   const sash=(along,ratio,lift=.0023)=>{
     const depth=mix(kit.startDoor+.038,kit.endDoor-.038,along)
     const start=id===40?.245+.488*along**2:id===42?.288+.051*along:.352+.119*along
     return wall(side,depth,start+ratio*(id===40?.064+.105*wave(along):.081),lift)
   }
   if(id===41){
     const arc=(along,ratio)=>{
       const sweep=Math.sin(1.83*along)
       return wall(side,-.167-.544*wave(along)+1.248*along**2+ratio*.619*(1-along)**1.19,.259+.517*sweep-.041*ratio*wave(along),.0025)
     }
     grid(stripe,65,16,arc)
     for(const level of [.561,.666])grid(accent,31,7,(along,ratio)=>{
       const station=mix(.495,.908,along)
       return wall(side,station,level+(.749-level)*along-.045*ratio*(1-along),.0029)
     })
     imprezaStars(grid,stripe,(east,up)=>wall(side,.433+.313*east,.434+.147*up,.0031))
     if(!low){
       const door=(along,ratio,push=0)=>wall(side,-.392-side*(along-.5)*.622,.763-.179*ratio,.021+push)
       grid(blackSteel,31,8,door);border(ivory,.004,door,31,9)
       marking(grid,stripe,'5',(along,ratio)=>door(.056+.149*along,.114+.786*ratio,.004))
       marking(grid,ivory,'RALLY',(along,ratio)=>door(.287+.614*along,.272+.439*ratio,.004))
       marking(grid,stripe,'SUBARU',(along,ratio)=>rocker(.498-side*(along-.5)*.357,.886-.494*ratio).map((value,index)=>index===0?value+side*.005:value))
       marking(grid,amber,'5',(along,ratio)=>pillar(side,.537-side*(along-.5)*.131+.146*ratio,.167+.457*ratio,.021))
     }
   }else{
     grid(stripe,56,6,sash)
     grid(accent,56,4,(along,ratio)=>sash(along,-.54+.388*ratio))
     if(id===43){
       const gap=seams[1]+.027*wave((.532-doorBase)/(kit.deck(seams[1],1)-doorBase))
       const split=(gap-kit.startDoor-.038)/(kit.endDoor-kit.startDoor-.076)
       for(const [start,end] of [[0,split-.005],[split+.005,1]])trim(black,.013,along=>sash(mix(start,end,along),1.441),29)
       grid(stripe,53,4,(along,ratio)=>wall(side,mix(kit.startDoor+.038,kit.endDoor-.038,along),.603+.051*along+.012*ratio,.0024))
     }
   }
   if(!low&&id!==41){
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
     const {center,level:radius,size:half,relief,spread}=kit.arches[axle]
     const flare=(along,ratio)=>{
       const angle=Math.PI*along,span=half+ratio*(classic?.065:.042)
       const depth=center-span*Math.cos(angle),arc=wave(along)
       const rounded=radius+(half+.038*ratio)*arc
       const squared=radius+(half+.047)*Math.sqrt(Math.max(0,1-Math.cos(angle)**6))
       const level=Math.min((classic?mix(rounded,squared,ratio):rounded)+relief(along),kit.deck(depth,1)-.005)
       return wall(side,depth,level,.004+(classic?.013:.009)*wave(ratio)+spread(along)*(1-ease(ratio)))
     }
     grid(paint,52,8,flare).name='wheel-lip';trim(blackSteel,.005,along=>flare(along,0),52)
     for(const edge of [0,1]){
       const extension=(along,ratio)=>{
         const depth=center+(edge?1:-1)*(half+along*(classic?.065:.042))
         return wall(side,depth,mix(radius,shape.floor,ratio),.004+(classic?.013:.009)*wave(along))
       }
       grid(paint,6,9,extension);trim(blackSteel,.005,ratio=>extension(0,ratio),9)
     }
     if(!low)for(let bolt=0;bolt<7;bolt++)oval(silver,flare(.059+.882*bolt/6,.49),[.005,.005,.005])
     mudguard(kit,{side,center,half,axle,car,classic,floor:shape.floor,black,guard,silver,low})
   }
 }
 if(id===41)roofDuct(kit,roof,low,{start:-.216,length:.335,width:.319,height:.065,power:6,taper:.153,paint,accent:blackSteel,ribs:[.244,.5,.756]})
 if(id===40)roofDuct(kit,roof,low,{start:-.168,length:.36,width:.317,height:.051,power:9,taper:.234,paint,accent:blackSteel,ribs:[.328,.672]})
 const fastener=socketScrew(grid,silver,grate,inlet)
 const upright=(material,surface,cols,rows)=>{
   const name=id===43?'rally-spoiler-post':'rally-wing-post'
   if(low){
     grid(material,cols,rows,surface).name=name
     return
   }
   for(const edge of [0,1]){
     grid(material,cols,rows,(along,ratio)=>surface(along,ratio,2*edge-1)).name=name
     grid(blackSteel,3,rows,(across,ratio)=>surface(edge,ratio,2*across-1)).name=name+'-edge'
   }
 }
 if(id===43){
   const lip=(along,ratio,under=0)=>roof(along<.5?-1:1,1.377+.196*ratio,Math.abs(2*along-1)*.991,.008+.101*ratio**2-under*(.011+.005*wave(ratio)))
   rallyFoil(kit,lip,paint,'spoiler')
   for(const edge of [.047,.953]){
     const support=(along,ratio,offset=0)=>{
       const chord=.042+.916*along,point=lip(edge+.006*offset,chord,.51)
       point[1]-=(.011+.101*chord**2)*ratio
       return point
     }
     upright(grate,support,15,8)
     if(!low)for(const stop of [.391,.867])fastener(lip(edge,stop),[0,1,0],.006)
   }
 }else{
   const span=id===42?.883:id===40?.872:.748,start=tail-(id===40?.282:.236),level=id===40?1.386:id===41?1.261:1.197
   const [rise,bow,gauge,reach,sweep]=[[.045,.022,.019,.235,.019],[.034,.018,.014,.228,.004],[.051,.026,.023,.242,.009]][id-40]
   const wing=(along,ratio,under=0)=>{
     const across=2*along-1,curve=wave(ratio)
     const thickness=.004+gauge*Math.sqrt(Math.max(0,curve))*(1.31-.73*ratio)
     return [span*across,level+rise*ratio-bow*curve-.009*across**6-thickness*under,start+reach*ratio-sweep*across**2]
   }
   const lower=(along,ratio,under=0)=>{
     const point=wing(along,ratio,.744*under)
     point[1]-=id===41?.257-.053*ratio:.085
     if(id===41)point[2]-=.086*(1-ratio)
     return point
   }
   rallyFoil(kit,wing,id===40?carbon:paint,'upper')
   rallyFoil(kit,lower,carbon,'lower')
   if(!low)wingLettering(kit,id===40?ivory:stripe,['TOYOTA','SUBARU','AUDI'][id-40],wing,span,.015,id===40?.616:.775)
   for(const side of [-1,1]){
     const mount=id===42?.399:id===41?.492:.326
     const support=(along,ratio,offset=0)=>{
       const foot=cap(side,start-.063+.211*along,(id===42?.817:id===41?.876:.718)+.013*offset,-.037)
       const target=id===41?lower:wing
       const top=target(.5+side*(mount+.005*offset),.093+.722*along,.47)
       return foot.map((value,index)=>mix(value,top[index],ratio))
     }
     upright(id===40?carbon:paint,support,12,16)
     if(!low)for(const station of [.253,.665]){
       const joint=(id===41?lower:wing)(.5+side*mount,station)
       fastener(joint,[0,1,0],.006)
     }
     if(id!==41){
       const plate=(along,ratio)=>id===40?[side*span,level-.177+.217*ratio+.022*along,start-.122+.394*along+.055*ratio-.044*wave(ratio)]:[side*span,level-.139+.196*ratio,start-.033+.299*along]
       wingEndplate(kit,'rally',side,plate,id===42?paint:carbon,blackSteel,14,11,.006,low)
       if(id===40&&!low){
         marking(grid,ivory,'GR',(along,ratio)=>{
           const point=plate(.458-side*(along-.5)*.413,.59-.257*ratio)
           point[0]+=side*.007;return point
         })
         for(const station of [.16,.553,.868])oval(silver,plate(station,.242),[.009,.007,.007])
         const divider=(along,ratio)=>{const point=wing(.5+side*.406,along);point[1]-=.111*ratio;return point}
         grid(carbon,21,8,divider);border(blackSteel,.005,divider,21,8)
       }
     }
   }
   if(id===41){
     for(const station of [0,.19,.393,.607,.81,1]){
       const outer=station===0||station===1
       const fin=(along,ratio)=>{
         const chord=outer?along:.016+.968*along
         return blend(lower(station,chord,.5),wing(station,chord,.5),ratio)
       }
       if(outer)wingEndplate(kit,'rally',2*station-1,fin,paint,blackSteel,16,18,.006,low)
       else{
         grid(carbon,16,18,fin).name='rally-divider'
         border(blackSteel,.006,fin,16,16)
       }
     }
   }
 }
}

function mudguard(kit,{side,center,half,axle,car,classic,floor,black,guard,silver,low}){
 const {wall,grid,trim,oval}=kit
 const [track,tread]=car.wheels[axle]
 const origin=wall(side,center+half,floor+.052)
 const outer=Math.max(Math.abs(origin[0])+.016,(track+tread)/2+.004),inner=(track-tread)/2-.017
 const sweep=(classic?.041:.058)*(axle?1.14:1)
 const flap=(along,ratio,back=0)=>{
   const heel=ease((ratio-.673)/.327),curl=.009*wave(along)*ratio**2
   const taper=.012*heel*(along**3-(1-along)**3)
   const across=mix(outer,inner,along)+taper
   const height=mix(floor+.061,.052,ratio)+.014*(2*along-1)**8*heel
   return [side*across,height,origin[2]-.003+.006*back+sweep*ratio**2+curl]
 }
 for(const edge of [0,1]){
   grid(black,16,12,(along,ratio)=>flap(along,ratio,edge)).name='rally-mud-skin'
   grid(black,16,2,(along,back)=>flap(along,edge,back)).name='rally-mud-edge'
   grid(black,2,12,(back,ratio)=>flap(edge,ratio,back)).name='rally-mud-side'
 }
 if(low)return
 const bracket=(along,ratio,push=0)=>{
   const point=flap(.091+.866*along,.068+.103*ratio)
   point[2]-=.004+push
   return point
 }
 grid(guard,16,4,bracket).name='rally-mud-strip'
 for(const edge of [0,1])trim(guard,.002,along=>bracket(along,edge),16).name='rally-mud-trim'
 for(const bolt of [.083,.443,.905])oval(silver,bracket(bolt,.5,.001),[.005,.005,.003]).name='rally-mud-bolt'
 for(const rib of [.167,.5,.833])trim(black,.002,ratio=>flap(rib,.251+.641*ratio,1),12).name='rally-mud-rib'
}

function rallyFoil(kit,profile,finish,label){
 const {grid,carbon}=kit,cols=60,rows=16,prefix='rally-'+label+'-'
 for(const edge of [0,1]){
   grid(edge?carbon:finish,cols,rows,(along,ratio)=>profile(along,ratio,edge)).name=prefix+(edge?'bottom':'top')
   grid(carbon,cols,3,(along,ratio)=>profile(along,edge,ratio)).name=prefix+'edge'
   grid(carbon,3,rows,(along,ratio)=>profile(edge,ratio,along)).name=prefix+'tip'
 }
}

export function rallyBonnet(kit,{id,side,blackSteel,stripe,accent,paint,silver,low}){
 const {nose,cap,grid,border,trim,inlet,grate}=kit,screen=cabins[id].bands[0]
 if(id===40){
   const vent=(along,ratio)=>cap(side,nose+.471+.367*along,.531+.253*ratio+.019*wave(along),.009)
   hoodLouvers(kit,{name:'rally',low,surface:(across,along)=>vent(along,across),count:3,height:.018,finish:grate,frame:blackSteel,rim:blackSteel,gauge:.007})
   for(const [station,length,width] of [[.001,.29,.316],[.609,.317,.294]])grid(stripe,26,13,(along,ratio)=>cap(side,nose+station+length*along,width*ratio,.006))
   if(side===1&&!low)marking(grid,stripe,'TOYOTA',(along,ratio)=>cap(along<.5?1:-1,nose+.544-.129*ratio,Math.abs(.5-along)*.581,.008),1.217)
   if(side===1)grid(accent,42,11,(along,ratio)=>cap(side,mix(nose+.013,screen,along),.801+.197*ratio,.007))
   trim(blackSteel,.003,along=>cap(side,mix(nose+.043,screen,along),.547+.286*along,.004),33)
   if(!low)hoodCatch(kit,silver,side,nose+.184,.589,false)
   return
 }
 if(id===41){
   if(side===1){
     roofDuct(kit,cap,low,{start:-1.558,length:.396,width:.344,height:.076,power:8,taper:-.024/.344,paint,accent:blackSteel,ribs:[.25,.5,.75],bonnet:true})
     const exhaust=(along,ratio)=>cap(along<.5?-1:1,nose+.207+.179*ratio+.032*(2*along-1)**2,Math.abs(along*2-1)*(.466+.104*ratio),.009+.015*ratio*wave(along))
     grid(inlet,46,12,exhaust);border(blackSteel,.006,exhaust,41,12)
     if(!low){
       grid(grate,41,6,(along,ratio)=>{const point=exhaust(along,1);point[1]-=.018*ratio*wave(along);return point})
       marking(grid,stripe,'SUBARU',(along,ratio)=>cap(along<.5?1:-1,nose+.151-.093*ratio,Math.abs(along*2-1)*.39,.008))
     }
   }
   trim(blackSteel,.003,along=>cap(side,mix(nose+.015,screen,along),.561+.187*along,.005),39)
   if(!low)hoodCatch(kit,silver,side,nose+.151,.689,true)
   return
 }
 const vent=(along,ratio)=>cap(side,nose+(id===42?.281+.428*along:.592+.203*along),(id===42?.116+.374*ratio:.303+.359*ratio),.009)
 hoodLouvers(kit,{name:'rally',low,surface:(along,ratio)=>vent(1-along,ratio),count:id===42?7:5,height:id===42?.024:.013,finish:paint,frame:blackSteel,rim:grate,gauge:.006})
 trim(blackSteel,.003,along=>cap(side,mix(nose+.053,screen,along),.691+.107*along,.004),30)
 if(id===42){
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

function rallyCabin(kit,{config,parent,id,classic,cowl,bulkhead,roof,pillar,black,white,silver,stripe,profile,header,corner,hatch}){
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
 const base=new Vector3(0,classic?.531:.658,seatDepth-.291)
 block(carbon,[0,(base.y+.46)/2,base.z],[.161,base.y-.46,.189])
 roadShifter(config,kit,{base,leather:suede,seam:stripe,finish:id===42?silver:black})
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
 const handbrake=[.054,dashLevel-(classic?.159:.022),seatDepth-.164]
 line(silver,.011,[.039,.461,seatDepth-.109],handbrake);oval(grate,handbrake,[.024,.041,.024])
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
