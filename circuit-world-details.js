import {placeStructures} from './circuit-structures.js'
import {algarveTower} from './algarve-tower.js'

const steel=0x4e5960,white=0xe9ece8,red=0xc23131,blue=0x315b83,concrete=0xb3b6b0,dark=0x283238,glass=0x537783,green=0x576b56,yellow=0xd6ad34

// Marshal posts are single-storey huts while the control rooms use a raised
// suite over the service floor. Both share the same glazed room and catwalk.
function observationPost({box,beam,face,railing,detail},{width,depth,side},tower=false,trim=red,fagnes=false){
  const half=width/2-1.24,end=depth/2-1.62,front=-side*half
  const floor=tower?3.51:.6,roof=floor+(tower?3.36:2.8)
  const sill=floor+.84,head=roof-.2,rise=head-sill,mid=(head+sill)/2
  const lip=front-side*.94,back=-front+side*.21
  box(0,.16,0,width-.5,.32,2*end+1.04,concrete)
  box(0,(floor+.12)/2,0,2*half,floor-.52,2*end,white)
  box((lip+back)/2,floor-.1,0,Math.abs(lip-back),.2,2*end+1.78,concrete)
  box(0,floor+.42,0,2*half,.84,2*end,white)
  box(0,mid,0,2*half,rise,2*end,glass)
  box(-front,mid,0,.15,rise,2*end,white)
  box((lip+back)/2,roof-.1,0,Math.abs(lip-back)+.14,.2,2*end+1.84,trim)
  box((lip+back)/2,roof+.1,0,Math.abs(lip-back)+.14,.2,2*end+1.84,white)
  const rail=lip+side*.08
  railing(rail,floor,0,2*end,true)
  const bays=Math.ceil(2*end/1.8),across=Math.ceil(2*half/1.6)
  for(let i=0;i<=bays;i++){
    const z=end*(i*2/bays-1)
    box(front,mid,z,.14,rise,.086,steel)
    if(i===0||i===bays||detail&&i%2===0)
      beam([front,floor-.91,z],[rail,floor-.2,z],.11,steel)
  }
  for(const sign of [-1,1]){
    const z=sign*end
    box(rail,(floor+roof)/2,z,.097,roof-floor,.097,steel)
    railing((rail+front)/2,floor,z,.86)
    for(let i=1;i<across;i++)box(half*(i*2/across-1),mid,z,.086,rise,.14,steel)
    for(const x of [-half,half])box(x,mid,z,.14,rise,.14,steel)
    box(0,sill,z,2*half+.14,.088,.18,steel)
    if(detail)box(0,head-.26,z,2*half,.055,.105,steel)
  }
  box(front,sill,0,.18,.088,2*end,steel)
  if(detail)box(front,head-.26,0,.105,.055,2*end,steel)
  const door=side*(half-.91)
  const threshold=fagnes?floor:.32,doorZ=end+(fagnes?.09:0)
  box(door,threshold+1.065,doorZ+.035,1.18,2.13,.09,steel)
  box(door,threshold+1.03,doorZ+.095,1.01,2.06,.043,dark)
  box(door,threshold+1.55,doorZ+.124,.8,.76,.024,glass)
  if(fagnes)fagnesAccess({box,beam,detail},door,end,floor,back,roof)
  else box(door,.08,end+.68,1.42,.16,.32,concrete)
  box(door,threshold+2.19,doorZ+.31,1.56,.08,.65,trim)
  const mast=-front-side*.52,at=-end+.48,base=roof+(fagnes?.2:.05),height=tower?3.42:2.18
  box(mast,base+.13,at,.57,.26,.57,steel)
  beam([mast,base+.26,at],[mast,base+height,at],.079,steel,detail)
  box(mast,base+height-.28,at,.098,.56,.098,white)
  // The single-piece Fagnes hatch remains visible on the low roof LOD.
  if(detail||fagnes)box(0,base+.067,.16,1.15,.134,1.44,steel)
  if(!detail)return
  for(const sign of [-1,1]){
    beam([mast,base+1.08,at],[mast-side*.65,base,at+sign*.42],.045,steel)
    const x=door+sign*.56
    beam([x,threshold+1.93,doorZ+.05],[x,threshold+2.16,doorZ+.57],.055,steel)
  }
  box(door-side*.36,threshold+1.02,doorZ+.15,.05,.28,.049,white)
  if(fagnes){
    // Recess the louvres into the solid apron below the observation windows.
    const center=(floor+sill)/2
    box(front+.024,center,0,.064,.558,1.66,dark)
    for(const sign of [-1,1]){
      box(front+.064,center,sign*.795,.127,.558,.07,steel)
      box(front+.064,center+sign*.258,0,.127,.042,1.52,steel)
    }
    for(let i=-2;i<=2;i++){
      const y=center+.09*i
      const blade=[[front+.044,y+.023,.76],[front+.12,y-.023,.76],
        [front+.12,y-.023,-.76],[front+.044,y+.023,-.76]]
      face(blade,steel)
      face(blade.map(([x,h,z])=>[x,h-.007,z]).reverse(),dark)
      box(front+.119,y-.023,0,.021,.024,1.52,steel)
    }
    for(const sign of [-1,1]){
      const x=front+.102,z=sign*(end+.06)
      box(x,sill+.06,z,.24,.048,.28,white)
      beam([front,sill-.12,z],[x+.084,sill+.04,z],.036,steel)
    }
  }else{
    box(front-side*.05,1.63,0,.11,1.11,1.66,dark)
    for(let i=0;i<7;i++)box(front-side*.124,1.18+i*.15,0,.06,.052,1.51,steel)
  }
  // Hatch and condenser sit on the roof slab. Reserve a clear strip for
  // the aerial bracing and a downpipe at the far corner of the service bay.
  box(0,base+.16,.16,1.04,.052,1.33,concrete)
  box(mast,base+.34,end-.83,.8,.68,1.3,white)
  for(let i=0;i<5;i++)box(mast-side*.411,base+.13+i*.103,end-.83,.03,.047,1.12,steel)
  if(fagnes)return
  const pipe=-front-side*.15
  beam([pipe,.32,-end],[pipe,roof,-end],.106,steel,true)
  for(const y of [.64,floor-.31,head])box(-front-side*.085,y,-end,.23,.095,.15,steel)
}

// The Fagnes post has the track on local +X. The entrance faces the approach
// (+Z), leaving the rear eave free for a gutter and an external access ladder.
function fagnesAccess({box,beam,detail},door,end,floor,back,roof){
  const landing=end+.89,run=.34,rise=floor/3
  // The window sill projects 90 mm beyond the wall. Pack the doorway out
  // to meet the steel frame and support the landing at the stair edge.
  box(door,floor+1.06,end+.035,1.174,2.12,.104,dark)
  box(door,floor+2.19,end+.042,1.56,.08,.105,red)
  box(door,floor/2,landing-.16,1.42,floor-.4,.32,concrete)
  for(let i=0;i<2;i++){
    const height=(2-i)*rise,z=landing+(i+.5)*run
    box(door,height/2,z,1.42,height,run,concrete)
    if(detail)box(door,height+.004,z+.14,1.26,.008,.044,yellow)
  }
  for(const sign of [-1,1]){
    const x=door+sign*.664,toe=landing+2*run-.05
    beam([x,rise,toe],[x,rise+.94,toe],.047,steel,detail)
    beam([x,floor,landing-.045],[x,floor+.94,landing-.045],.047,steel,detail)
    beam([x,rise+.94,toe],[x,floor+.94,landing-.045],.047,white,detail)
    beam([x,floor+.94,landing-.045],[x,floor+.94,end+.036],.047,white,detail)
  }
  const gutter=back-.145,base=roof+.061,span=2*end+1.84
  box(gutter,base,0,.162,.026,span,steel)
  box(gutter-.071,base+.067,0,.02,.109,span,steel)
  for(const sign of [-1,1])box(gutter,base+.067,sign*(span/2-.01),.162,.109,.02,steel)
  const outlet=-end+.38,pipe=back-.065
  beam([gutter,base,outlet],[pipe,roof-.24,outlet],.098,steel,true)
  beam([pipe,roof-.24,outlet],[pipe,.51,outlet],.098,steel,true)
  beam([pipe,.51,outlet],[back-.59,.39,outlet],.098,steel,true)
  box(back-.59,.33,outlet,.26,.02,.28,dark)
  if(!detail)return
  for(let i=-3;i<=3;i++)box(gutter+.025,base-.03,i*1.14,.216,.04,.048,dark)
  for(const y of [.74,1.89,3.02])box(back+.084,y,outlet,.38,.058,.134,dark)
  for(let i=-2;i<=2;i++)box(back-.59,.345,outlet+i*.051,.24,.01,.017,steel)

  const ladder=back-.46,top=roof+.2
  for(const sign of [-1,1]){
    const z=sign*.273
    box(ladder,.34,z,.16,.04,.135,dark)
    beam([ladder,.35,z],[ladder,top+.88,z],.055,steel,true)
    for(const y of [.51,1.47,2.94])beam([ladder,y,z],[back+.22,y,z],.043,steel)
    beam([ladder,top+.88,z],[back+.23,top+.88,z],.055,steel,true)
    beam([back+.23,top+.88,z],[back+.23,top,z],.055,steel,true)
    box(back+.23,top+.02,z,.156,.04,.128,dark)
  }
  for(let i=1;i<=11;i++){
    const y=.32+(top-.32)*i/11
    beam([ladder,y,-.273],[ladder,y,.273],.039,white,true)
  }
}

function terrace({box,beam,railing,detail},{width,depth,side},kind='spa'){
  // X points right of the racing line. Keep the same rake and silhouette at both LODs.
  const run=width-1.8,span=depth-.7,rows=Math.round(run/1.12),pitch=run/rows
  const rise=pitch*.41,back=side*(width/2-.4),front=back-side*run,top=.65+(rows-1)*rise
  const seats=Math.floor((span/2-1)/.7),spacing=(span/2-1)/seats
  for(let i=0;i<rows;i++){
    const x=front+side*(i+.5)*pitch,h=.65+i*rise
    box(x,h-.13,0,pitch,.26,span,concrete)
    if(i)box(x-side*(pitch-.1)/2,h-.26-rise/2,0,.1,rise,span,steel)
    const tint=kind==='shanghai'?(i%3?blue:0x477d9b):(i%3?0x3d6781:0x7893a4)
    for(const section of [-1,1]){
      const count=detail?seats:1,step=spacing*seats/count
      for(let seat=0;seat<count;seat++){
        const z=section*(.8+(seat+.5)*step)
        box(x,h+.10,z,.47,.2,detail?.54:step,tint)
      }
      box(x+side*.22,h+.32,section*(.8+seats*spacing/2),.08,.3,seats*spacing,tint)
    }
    if(i<rows-1){
      box(x+side*pitch*.25,h+rise*.25,0,pitch*.5,rise*.5,1.4,concrete)
      if(detail)box(x+side*.026,h+rise*.5+.004,0,.052,.008,1.39,yellow)
    }
  }
  railing(back,top,0,span,true)
  // Leave the aisle open through the front rail and the advertising fascia.
  const panel=span/2-.8
  for(let i=0;i<3;i++){
    const height=.65*(i+1)/4
    box(front-side*(2.5-i)*.34,height/2,0,.34,height,1.55,concrete)
  }
  for(const sign of [-1,1]){
    const center=sign*(.8+panel/2)
    railing(front,.65,center,panel,true)
    if(kind==='shanghai'){
      box(front,.97,center,.16,.5,panel,red)
      for(let z=1.1;z<span/2-.12;z+=2.2)box(front-side*.1,.97,sign*z,.05,.5,.1,yellow)
    }
    const at=(i,lift)=>[front+side*pitch*(i+.5),.65+rise*i+lift,sign*(span/2-.06)]
    for(const lift of detail?[.52,1.04]:[1.04])beam(at(0,lift),at(rows-1,lift),.057,white)
    for(let i=0;i<rows;i++)if(i%2===0||i===rows-1)beam(at(i,0),at(i,1.04),.067,steel)
    for(const [i,x,h] of [[0,front,.65],[rows-1,back,top]])beam([x,h+1.04,sign*(span/2-.06)],at(i,1.04),.057,white)
  }
  const bays=Math.ceil(span/5.8)
  for(let n=0;n<=bays;n++){
    const z=(span-.4)*(n/bays-.5)
    beam([front,.17,z],[back,top-.32,z],.2,steel)
    beam([back,0,z],[back,top-.19,z],.22,steel)
    beam([front,0,z],[front,.44,z],.22,steel)
    if(detail&&n<bays)beam([back,0,z],[back,top-.28,z+(span-.4)/bays],.12,steel)
  }
}
function mediaScreen({box,beam,detail},{width}){
  // The viewing face points along the road axis and fits within the site's X span.
  const span=width-2.1,post=span*.39
  for(const x of [-post,post]){
    box(x,.5,0,1.5,1,1.6,concrete)
    box(x,2.6,0,.45,3.2,.45,steel)
    for(const sign of [-1,1])beam([x,2.6,0],[x+sign*1.06,4.2,0],.18,steel)
    box(x,.32,-1.73,1.12,.64,3.32,concrete)
    beam([x,.61,-3.05],[x,4.2,-.1],.22,steel)
  }
  for(const y of [4.2,7.72])box(0,y,0,span,.32,.48,dark)
  for(const x of [-span/2+.16,span/2-.16])box(x,5.96,0,.32,3.2,.48,steel)
  box(0,5.96,0,span-.64,3.2,.24,blue)
  // Place the arrows flat against the display, visible on approach.
  for(const x of [-3,0,3])for(const sign of [-1,1])
    beam([x,7,.16],[x+sign*1.1,4.98,.16],.21,yellow)
  if(detail){
    for(let x=-post;x<=post;x+=2)box(x,5.96,-.16,.12,3.2,.08,steel)
    for(const y of [5.15,6.77])box(0,y,-.23,span-.48,.12,.08,steel)
  }
}
function bridge({box,beam,railing,detail},{width,depth,ground=()=>0}){
  const edge=2.45,deck=6.61,bay=2.32,outer=width/2-.22,inner=outer-2*bay,span=inner*2
  const bottom=-.91,turn=depth/2-1.59,far=depth/2-.19
  box(0,deck-.21,0,span,.42,2*edge+.3,concrete)
  for(const side of [-1,1]){
    // Every pad has its own toe and bearing. Only the columns and stair
    // rises change with the slope. No terrain skirt spans the carriageway.
    function footing(x,z,w,d,limit){
      let low=Infinity,high=-Infinity
      for(const i of [-.5,0,.5])for(const j of [-.5,0,.5]){
        const elevation=ground(side*(x+w*i),z+d*j)
        low=Math.min(low,elevation);high=Math.max(high,elevation)
      }
      const top=Math.min(limit,high+.17),base=Math.min(top-.3,low-.3)
      box(side*x,(top+base)/2,z,w,top-base,d,concrete)
      return top
    }
    const pier=inner-.5,base=footing(pier,0,1.28,2*edge,deck-1.23)
    for(const z of [-edge+.36,edge-.36]){
      beam([side*pier,base,z],[side*pier,deck-.42,-z],.22,steel)
      box(side*pier,(base+deck-.42)/2,z,.36,deck-.42-base,.36,steel)
    }
    const midpoint=inner+bay,lowX=outer-bay/2,highX=inner+bay/2
    const start=(bottom-edge)/2,well=(turn+far)/2
    const foot=footing(lowX,start,bay,bottom+edge,deck-1.1)
    const toe=footing(midpoint,well,2*bay,far-turn,deck-1)
    const half=Math.max((deck+foot)/2,toe+.48)
    box(side*midpoint,half-.12,well,2*bay,.24,far-turn,concrete)
    box(side*highX,deck-.12,start,bay,.24,bottom+edge,concrete)
    for(const x of [inner+.24,outer-.24])box(side*x,(toe+half-.24)/2,well,.28,half-.24-toe,.32,steel)
    const upperBase=footing(highX,start,bay,bottom+edge,deck-1.18)
    for(const z of [-edge+.23,bottom-.23])box(side*(midpoint-.23),(upperBase+deck-.24)/2,z,.26,deck-.24-upperBase,.26,steel)
    railing(side*midpoint,half,far,2*bay)
    for(const x of [inner,outer])railing(side*x,half,well,far-turn,true)
    railing(side*highX,deck,-edge,bay)
    railing(side*midpoint,deck,start,bottom+edge,true)
    railing(side*inner,deck,(bottom+edge)/2,edge-bottom,true)
    // Opposing flights share a landing at the far end. Preserve one open
    // entry at road level and one opening onto the pedestrian deck.
    function flight(x,from,to){
      const steps=Math.max(3,Math.ceil(Math.abs(to-from)/(detail?.178:.32)))
      const tread=(turn-bottom)/steps,rise=(to-from)/steps
      for(let i=0;i<steps;i++){
        const y=from+rise*(i+.5),z=bottom+tread*(i+.5)
        box(side*x,y-.065,z,bay-.095,.13,tread+.012,concrete)
        if(detail)box(side*x,y+.005,z+Math.sign(rise)*(.02-tread/2),bay-.1,.01,.04,yellow)
      }
      for(const sign of [-1,1]){
        const at=(t,h)=>[side*(x+sign*(bay/2-.077)),from+(to-from)*t+h,bottom+(turn-bottom)*t]
        beam(at(0,-.13),at(1,-.13),.2,steel)
        for(const lift of detail?[.54,1.04]:[1.04])beam(at(0,lift),at(1,lift),.065,white)
        for(let i=0;i<=4;i++)beam(at(i/4,-.13),at(i/4,1.04),.067,steel)
      }
    }
    flight(highX,deck,half);flight(lowX,foot,half)
  }
  // Both trusses run across the road. Keep the walkway clear through the centre.
  for(const z of [-edge,edge]){
    railing(0,deck,z,span-.2)
    box(0,deck+1.42,z,span,.16,.18,steel)
    const bays=Math.round(span/(detail?2.1:3.5)),pitch=(span-.2)/bays
    for(let i=0;i<bays;i++){
      const x=(i-bays/2)*pitch
      beam([x,deck+(i%2?1.42:0),z],[x+pitch,deck+(i%2?0:1.42),z],.14,steel)
    }
  }
}
function paddockWing({box,beam,railing,detail},kind){
  box(0,.2,0,12,.4,18,concrete)
  box(0,3.65,0,10.6,6.5,16.2,kind==='shanghai'?blue:white)
  box(0,6.9,0,11.3,.26,17,red)
  for(const z of [-6.3,-3.15,0,3.15,6.3]){
    box(-5.32,4.1,z,.08,3.8,2.45,steel);box(-5.37,4.1,z,.04,3.45,2.2,glass)
  }
  for(const side of [-1,1]){

    box(-5.42,1.1,side*7.7,.2,1.9,.22,dark)
    beam([-5.35,2.05,side*7.7],[5.35,6.2,side*7.7],.12,steel)
  }
  railing(-5.58,7.03,0,16.4,true)
  if(detail)for(let i=-4;i<=4;i++)box(i*1.17,7.36,0,.06,.35,16.7,white)
}

const common={
  'eau-rouge-terrace':(kit,site)=>terrace(kit,site,'spa'),
  'les-combes-platform':(kit,site)=>terrace(kit,site,'spa'),
  'pouhon-gallery':(kit,site)=>terrace(kit,site,'spa'),
  'stavelot-grandstand':(kit,site)=>terrace(kit,site,'spa'),
  'fagnes-marshals':(kit,site)=>observationPost(kit,site,false,red,true),
  'bruxelles-control':(kit,site)=>observationPost(kit,site,true,dark),
  'bus-stop-bridge':{fitToGround:bridge},
  'shanghai-t1-tower':(kit,site)=>observationPost(kit,site,true),
  'shanghai-t6-deck':(kit,site)=>terrace(kit,site,'shanghai'),
  'shanghai-t11-marshals':observationPost,
  'shanghai-backstraight-screen':mediaScreen,
  'shanghai-t14-grandstand':(kit,site)=>terrace(kit,site,'shanghai'),
  'shanghai-pit-tower':kit=>paddockWing(kit,'shanghai'),
  'kyalami-sunset-grandstand':(kit,site)=>terrace(kit,site,'spa'),
  'kyalami-crowthorne-tower':(kit,site)=>observationPost(kit,site,false,green),
  'kyalami-leukop-platform':(kit,site)=>terrace(kit,site,'spa'),
  'kyalami-paddock-bridge':{fitToGround:bridge}
}

const siteData={
  PT:{prefix:'algarve',builders:{'torre-vip':{fitToGround:algarveTower}}},
  BE:{prefix:'spa',builders:Object.fromEntries(Object.entries(common).filter(([key])=>key.startsWith('eau-')||key.startsWith('les-')||key.startsWith('pouhon')||key.startsWith('fagnes')||key.startsWith('stavelot')||key.startsWith('bruxelles')||key.startsWith('bus-stop')))},
  CN:{prefix:'shanghai',builders:Object.fromEntries(Object.entries(common).filter(([key])=>key.startsWith('shanghai-')))},
  ZA:{prefix:'kyalami',builders:Object.fromEntries(Object.entries(common).filter(([key])=>key.startsWith('kyalami-')))}
}

export function addCircuitWorldDetails(scene,path,settings={}){
  const data=siteData[path.track?.id]
  if(data)placeStructures(scene,path,settings,data.prefix,data.builders)
}
