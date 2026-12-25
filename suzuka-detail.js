import {placeStructures} from './circuit-structures.js'
import {addSuzukaPark} from './suzuka-park.js'
import {addSuzukaSpectatorSites} from './suzuka-stands.js'

// Use the same road stations as the course and marshal posts. The buildings are
// illustrative trackside details, not surveyed replicas. Positive Z faces the
// approaching car, positive X is the driver's right, and Y zero is slab level.
const concrete=0xb8b9b1,white=0xf0f1ea,steel=0x79858a,slate=0x26353b
const blue=0x1d4770,red=0xc52f32,yellow=0xe3b52d,green=0x27815b,black=0x181e23
const glass=0x466573,orange=0xe7671e

function sCurveDeck({detail,box,beam,railing,warningBoard}){
  // The floor joins the top stair landing along the right side. Cut a notch
  // so the wing of the deck never overlaps the descending stairs.
  const top=3.15,platform=3.075,edge=1.838,landing=2.87
  const zTop=-1.68,zBottom=2.22,xMid=(edge+landing)/2
  for(const x of [-1.72,1.72])for(const z of [-2.8,2.8]){
    box(x,.112,z,.48,.224,.48,concrete)
    box(x,3.04,z,.16,5.97,.16,steel)
  }
  for(const x of [-1.72,1.72]){
    for(const d of [-1,1])beam([x,.25,-2.8*d],[x,2.97,2.8*d],.094,slate)
    if(x<0)railing(x,top,0,5.58,true)
    else railing(x,top,.564,4.47,true)
  }
  box((edge-2.05)/2,top-.13,0,edge+2.05,.26,2*platform,concrete)
  box(xMid,top-.13,(-platform+zTop)/2,landing-edge,.26,zTop+platform,concrete)
  box((edge-2.05)/2,3.13,3.08,edge+2.09,.16,.13,blue)
  railing(0,top,2.8,3.44)
  railing(.55,top,-2.98,4.54)
  box(0,6.04,0,4.37,.19,6.71,blue)
  box(0,5.89,0,4.18,.13,6.45,white)
  warningBoard(0,3.36,4.24,5.61,.48)
  for(const x of [-1.77,1.77])box(x,5.93,0,.18,.22,6.47,slate)
  const count=17,rise=top/(count+1),going=(zBottom-zTop)/count
  for(let i=0;i<count;i++){
    const z=zBottom-(i+.5)*going,y=rise*(i+1)
    box(xMid,y-.043,z,.981,.086,going+.006,concrete)
    if(detail)box(xMid,y+.006,z+going/2-.018,.87,.012,.037,yellow)
  }
  for(const x of [edge+.056,landing-.056]){
    beam([x,.002,zBottom],[x,top-rise-.086,zTop],.113,steel)
    beam([x,rise+1,zBottom],[x,top+1,zTop],.061,white)
    if(detail)beam([x,rise+.489,zBottom],[x,top+.489,zTop],.042,steel)
    for(const i of [0,4,8,12,17]){
      const y=rise*(i+1),z=zBottom-i*going
      beam([x,Math.max(0,y-.236),z],[x,y+1,z],.056,steel)
    }
    box(x,.048,zBottom,.198,.096,.234,concrete)
  }
  const outer=landing-.056
  for(const h of [.37,.69,1.04])beam([outer,top+h,zTop],[outer,top+h,-2.98],.055,white)
  for(const z of [-2.98,zTop]){
    beam([outer,top-.222,z],[outer,top+1.04,z],.063,steel)
    beam([1.72,top-.925,-2.8],[outer,top-.201,z],.109,steel)
  }
  if(detail){
    box(-1.39,3.55,.63,.48,.8,1.6,blue)
    box(-1.39,4,.63,.63,.1,1.77,white)
    for(const z of [.25,.63,1.02])box(-1.39,4.13,z,.26,.18,.28,slate)
    beam([1.72,6,-2.8],[1.72,8.29,-2.8],.07,steel,true)
    box(1.72,7.79,-2.8,.23,.59,.19,white)
  }
}

function degnerMedical({detail,box,beam}){
  // Local +X faces the circuit. Leave the windows and entrance recessed,
  // letting the projecting piers and eaves cast real shadows across them.
  const wall=2.275,depth=4.05,sill=1.31,lintel=2.93,door=2.55
  const front=(z,w,bottom,top,color)=>box(wall-.098,(bottom+top)/2,z,.196,top-bottom,w,color)
  box(0,.086,0,4.55,.172,8.1,concrete)
  box(-wall+.097,1.95,0,.194,3.9,8.1,white)
  for(const side of [-1,1]){
    box(-.097,1.95,side*(depth-.09),4.356,3.9,.18,white)
    box(-.097,.32,side*depth,4.356,.64,.06,slate)
  }
  front(0,8.1,lintel,3.85,white)
  front(-1.225,5.65,0,.64,slate)
  front(-1.225,5.65,.64,sill,white)
  front(3.775,.55,0,.64,slate)
  front(3.775,.55,.64,lintel,white)
  front(-3.84,.42,sill,lintel,white)
  front(-2.11,.08,sill,lintel,white)
  front(-.55,.08,sill,lintel,white)
  front(1.285,.63,sill,lintel,white)
  for(const z of [-2.89,-1.33,.23]){
    box(2.131,2.12,z,.049,1.62,1.48,glass)
    for(const s of [-1,1]){
      box(2.188,2.12,z+s*.709,.105,1.62,.062,steel)
      box(2.188,2.12+s*.775,z,.105,.07,1.391,steel)
    }
    box(2.245,sill-.008,z,.313,.074,1.537,concrete)
    if(detail){
      box(2.202,2.43,z,.089,.056,1.368,white)
      box(2.192,1.887,z,.067,1.01,.046,steel)
      box(2.283,2.961,z,.14,.051,1.532,steel)
    }
  }
  // Recessed double doors with separate kick plates and glazed upper panels.
  for(const side of [-1,1]){
    const z=door+side*.467
    box(2.134,1.543,z,.103,2.737,.918,blue)
    box(2.192,2.09,z,.042,1.09,.747,glass)
    box(2.201,.358,z,.048,.354,.887,steel)
    box(2.225,1.536,door+side*.939,.136,2.786,.06,steel)
    if(detail){
      const u=door+side*.125
      beam([2.303,.978,u],[2.303,1.416,u],.034,white,true)
      for(const y of [.994,1.403])beam([2.169,y,u],[2.303,y,u],.031,steel)
    }
    beam([2.268,2.672,door+side*1.084],[2.855,3.114,door+side*1.084],.057,steel)
  }
  box(2.368,.084,door,.708,.168,2.142,concrete)
  box(2.606,3.17,door,.908,.13,2.557,slate)
  box(3.05,3.152,door,.053,.178,2.573,steel)
  box(0,3.82,0,4.87,.34,8.46,red)
  box(0,4.04,0,5.12,.15,8.65,steel)
  box(0,2.18,4.095,1.92,1.92,.104,green)
  box(0,2.18,4.155,1.45,.45,.051,white)
  box(0,2.18,4.16,.45,1.45,.055,white)
  if(detail){
    for(const z of [-3.88,3.88]){
      beam([2.36,.17,z],[2.36,3.7,z],.088,steel,true)
      beam([2.36,.17,z],[2.52,.075,z],.089,steel,true)
      for(const y of [.58,1.98,3.45])box(2.32,y,z,.156,.054,.125,slate)
    }
    for(const x of [-1.39,-.18]){
      box(x,4.42,-2.65,1.09,.62,1.56,white)
      box(x,4.444,-1.855,.941,.456,.057,slate)
      for(let row=0;row<5;row++)box(x,4.26+row*.091,-1.812,.892,.037,.056,steel)
      for(const sign of [-1,1])beam([x+sign*.301,4.175,-3.43],[x+sign*.301,4.175,-3.686],.063,steel,true)
    }
  }
}

// Switchback runs share the landing at the rear of the tower. Local Z is
// positive towards the incoming cars. All dimensions below are estimates.
function hairpinTower({detail,box,beam,railing,warningBoard}){
  const start=.12,rise=2.83,pitch=.18,count=15,run=count*pitch
  const levels=[start,start+rise,start+rise*2]
  const lobby=levels[2]
  box(0,start/2,0,4.18,start,4.26,concrete)
  for(const x of [-1.83,1.83])for(const z of [-1.86,1.86]){
    box(x,.16,z,.51,.32,.51,concrete)
    box(x,4.51,z,.18,8.71,.18,steel)
  }
  for(let floor=0;floor<2;floor++){
    const base=levels[floor],top=levels[floor+1],direction=floor?-1:1
    const x=-direction*.825,entry=direction*run/2,exit=-entry
    // Open central stairwell with full-width landings at each end. The
    // flight leaving a landing must also have an opening below its first step.
    for(const sign of [-1,1]){
      box(0,top-.11,sign*(2.13+run/2)/2,4.18,.22,2.13-run/2,concrete)
      box(sign*1.76,top-.11,0,.66,.22,run,concrete)
      if(floor===0&&sign===1){
        // A braced portal leaves the first flight accessible from the apron.
        for(const jamb of [-1.438,-.212]){
          box(jamb,base+1.271,1.86,.099,2.542,.104,steel)
          box(jamb,base+.082,1.86,.196,.164,.182,slate)
        }
        box(0,base+2.37,1.86,3.72,.135,.128,steel)
        beam([-.212,base+.127,1.86],[1.83,base+2.37,1.86],.104,slate)
        beam([1.83,base+.127,1.86],[-.212,base+2.37,1.86],.104,slate)
        beam([-1.83,base+1.914,1.86],[-1.438,base+2.37,1.86],.083,steel)
        box(-.825,.04,2.314,1.19,.08,.367,concrete)
        if(detail)box(-.825,.085,2.456,1.16,.01,.051,yellow)
      }else{
        beam([-1.83,base,1.86*sign],[1.83,top-.23,1.86*sign],.104,slate)
        beam([1.83,base,1.86*sign],[-1.83,top-.23,1.86*sign],.104,slate)
      }
      beam([1.83*sign,base,-1.86],[1.83*sign,top-.23,1.86],.103,steel)
    }
    box(0,top-.11,0,.44,.22,run,concrete)
    if(floor)box(-.825,top-.11,0,1.21,.22,run,concrete)
    if(!floor){
      for(const sign of [-1,1]){
        railing(0,top,sign*2,4)
        railing(sign*1.98,top,0,3.94,true)
      }
    }
    const dz=(exit-entry)/count,dy=rise/(count+1)
    for(const sign of [-1,1]){
      const edge=x+sign*.526
      beam([edge,base+.012,entry],[edge,top-dy-.076,exit],.109,slate)
      beam([edge,base+dy+1,entry],[edge,top+1,exit],.058,white)
      for(let i=0;i<=count;i+=detail?3:5){
        const z=entry+i*dz,y=base+dy*(i+1)
        beam([edge,y-.29,z],[edge,y+1,z],.049,steel)
      }
    }
    if(detail){
      for(let i=0;i<count;i++){
        const y=base+(i+1)*dy,z=entry+(i+.5)*dz
        box(x,y-.038,z,1.075,.076,pitch+.018,steel)
        box(x,y+.005,z+direction*(pitch/2-.018),.978,.01,.036,0xe0bb5e)
      }
    }else{
      // A sloped steel underside keeps the staircase visible from the road
      // even on the low detail setting. Face normals are baked per side.
      // The thick inclined cap projects past its centre into the ground-floor doorway.
      const foot=floor===0?entry-pitch:entry
      for(const side of [-1,1])beam([x+side*.215,base+.005,foot],[x+side*.215,top-dy-.124,exit],.439,steel)
    }
  }
  // Perimeter cabin walls leave the upper flight and inner aisle accessible.
  // An opening and threshold on the west wall connect the existing catwalk.
  for(const sign of [-1,1]){
    box(0,lobby+.48,sign*2.05,4.18,.96,.16,blue)
    box(0,7.53,sign*1.994,4.05,1.58,.112,glass)
  }
  for(const [side,z,span] of [[1,0,3.94],[-1,-1.49,.96],[-1,1.05,1.84]]){
    box(side*2.01,lobby+.48,z,.16,.96,span,blue)
    box(side*1.967,7.53,z,.112,1.58,span,glass)
  }
  box(-1.967,8.155,-.44,.112,.33,1.14,glass)
  for(const z of [-1.01,.13])box(-2.04,6.9,z,.11,2.24,.087,white)
  box(-2.04,7.997,-.44,.11,.085,1.184,white)
  for(const k of [-1,0,1])for(const sign of [-1,1]){
    box(k*1.99,7.53,sign*2.065,.106,1.64,.097,white)
    if(sign>0||k!==0)box(sign*2.04,7.53,k*2,.1,1.64,.106,white)
  }
  box(0,8.43,0,4.65,.22,4.73,slate)
  box(0,8.64,0,4.83,.2,4.88,white)
  warningBoard(0,2.43,4.76,8.32,.42)
  beam([1.45,8.72,-1.41],[1.45,11.39,-1.41],.075,steel,true)
  for(const h of [10.44,10.83,11.24])beam([1.16,h,-1.41],[1.74,h,-1.41],.047,white)
  box(-2.23,lobby-.0825,0,.56,.165,4.14,steel)
  railing(-2.47,lobby,0,4.13,true)
  for(const sign of [-1,1]){
    const z=sign*2.014
    beam([-2.47,lobby+1.04,z],[-2.03,lobby+1.04,z],.064,white)
    beam([-1.83,lobby-.95,z],[-2.44,lobby-.16,z],.091,steel)
  }
  if(detail){
    railing(.22,lobby,0,run,true)
    railing(1.43,lobby,0,run,true)
    railing(.825,lobby,-run/2,1.21)
    box(-.98,lobby+.4,1.643,1.39,.8,.43,slate)
    box(-.98,lobby+.873,1.643,1.51,.146,.522,white)
    for(const x of [-1.36,-.61]){
      box(x,lobby+1.114,1.71,.42,.289,.067,black)
      box(x,lobby+1.11,1.669,.386,.241,.022,0x517785)
      box(x,lobby+.956,1.71,.065,.098,.065,steel)
    }
  }
}

// Simple painted strokes avoid texture uploads and keep signs legible in rain.
const lettering={
  D:[[0,0,0,1,.61,1,.91,.74,.91,.26,.61,0,0,0]],U:[[0,1,0,.18,.21,0,.7,0,.91,.18,.91,1]],
  N:[[0,0,0,1,.91,0,.91,1]],L:[[0,1,0,0,.88,0]],
  O:[[.18,0,0,.18,0,.82,.18,1,.74,1,.91,.82,.91,.18,.74,0,.18,0]],
  P:[[0,0,0,1,.72,1,.91,.85,.91,.64,.72,.48,0,.48]],
  1:[[.16,.74,.48,1,.48,0],[.1,0,.87,0]],3:[[0,1,.73,1,.91,.82,.91,.65,.67,.5,.91,.34,.91,.18,.73,0,0,0],[.67,.5,.27,.5]],
  R:[[0,0,0,1,.72,1,.91,.85,.91,.64,.72,.48,0,.48],[.44,.48,.93,0]]
}
function letteringPanel(beam,text,base,z,height,color){
  const pitch=1.29*height
  for(let i=0;i<text.length;i++){
    const x=(i-(text.length-1)/2)*pitch-height*.51
    for(const stroke of lettering[text[i]==='0'?'O':text[i]]){
      const point=k=>[x+height*(stroke[k]+.095*stroke[k+1]),base+height*stroke[k+1],z]
      for(let k=2;k<stroke.length;k+=2)beam(point(k-2),point(k),height*.147,color)
    }
  }
}

function spoonDunlop({detail,box,beam}){
  for(const x of [-5.68,0,5.68]){
    box(x,.23,0,.76,.46,2.52,concrete)
    box(x,3.28,.58,.24,6.05,.21,steel)
    beam([x,.42,-1.03],[x,4.94,.58],.17,slate)
    if(detail)for(const y of [1.62,3.17])beam([x,y,.58],[x,y,-1.03+(y-.42)*.356],.082,steel)
  }
  box(0,5.28,.72,12.44,2.67,.2,yellow)
  box(0,6.61,.72,12.64,.14,.38,white)
  box(0,3.95,.72,12.64,.14,.38,slate)
  // Tie the upper edge into the rear of the panel, including the centre
  // post. The painted lettering remains on the +Z approach side.
  for(const y of [4.094,5.289,6.492])box(0,y,.536,12.342,.101,.183,steel)
  for(const x of [-5.68,0,5.68]){
    box(x,6.406,.518,.253,.373,.206,steel)
    if(detail){
      for(const y of [4.094,5.289,6.492])box(x,y,.411,.364,.192,.084,slate)
      for(const sign of [-1,1])box(x+.225*sign,.509,-1.032,.088,.104,.083,steel)
    }
  }
  if(detail){
    for(let i=1;i<8;i++){
      const x=-5.68+i*1.42
      if(i===4)continue
      box(x,5.286,.577,.062,2.543,.102,slate)
    }
    box(0,3.795,-.029,12.008,.117,1.186,steel)
    for(const x of [-5.68,0,5.68]){
      beam([x,2.73,.545],[x,3.731,-.552],.11,slate)
      box(x,3.741,-.041,.134,.119,1.242,steel)
    }
    for(let i=0;i<=8;i++)box(-5.886+i*1.4715,4.358,-.555,.063,1.052,.063,steel)
    for(const y of [4.353,4.871])box(0,y,-.555,11.835,.053,.053,white)
    for(const z of [-.555,.038]){
      box(-6.021,2.668,z,.064,4.428,.066,steel)
      beam([-6.021,3.762,z],[-5.799,3.762,z],.059,steel)
      beam([-6.021,4.871,z],[-5.886,4.871,z],.054,white)
      box(-6.021,.224,z,.275,.448,.276,concrete)
    }
    // Return both handrails along their respective sides of the ladder.
    box(-5.886,4.358,.038,.063,1.052,.063,steel)
    box(-5.795,4.871,.038,.183,.054,.054,white)
    for(let i=1;i<=12;i++)box(-6.021,.448+i*(3.8535-.448)/12,-.2585,.057,.051,.591,steel)
  }
  letteringPanel(beam,'DUNLOP',4.56,.86,1.45,black)
  if(detail)for(const d of [-1,1]){
    beam([0,.6,.42],[d*5.68,3.96,.42],.074,steel)
    beam([0,3.96,.42],[d*5.68,.6,.42],.074,steel)
  }
}

function r130Shelter({detail,box,beam,railing,face}){
  // The covered bank faces local -X towards the road. Keep a 1.20 m central
  // passage between the seat blocks, including at the outermost riser.
  const first=-1.74,run=1.17,rise=.53,front=first-run*.5,top=.32+3*rise
  const aisle=1.2,span=14.22,block=(span-aisle)/2,pitch=block/10
  const stairWidth=aisle-.14
  for(let row=0;row<4;row++){
    const x=first+row*run,h=.32+row*rise
    box(x,h/2,0,run,h,span,concrete)
    // A pair of intermediate treads splits a 530 mm rise three ways.
    if(row<3)for(let step=1;step<=2;step++){
      const depth=run/3,edge=x-run/2+step*depth
      box(edge+depth/2,h+rise*step/6,0,depth,rise*step/3,stairWidth,0xd0cdbf)
      box(edge+.032,h+rise*step/3+.006,0,.063,.012,stairWidth-.055,yellow)
    }
    box(x-run/2+.032,h+.006,0,.063,.012,stairWidth-.055,yellow)
    for(const side of [-1,1]){
      const center=side*(aisle+block)/2
      box(x,h+.147,center,.162,.09,block-.11,slate)
      for(let i=0;i<5;i++){
        const z=side*(aisle/2+(i*2+1)*pitch)
        box(x,h+.072,z,.133,.144,.116,steel)
        if(detail)box(x,h+.019,z,.312,.038,.206,slate)
      }
      for(let i=0;i<10;i++){
        const z=side*(aisle/2+(i+.5)*pitch),w=.265
        const color=(row+(side<0?9-i:10+i))%7===0?white:row===2?blue:0x5084a7
        box(x,h+.24,z,.48,.13,w*2,color)
        if(!detail){box(x+.23,h+.43,z,.095,.49,w*2,color);continue}
        // The moulded backs lean away from the track and taper at shoulder level.
        const skin=dx=>[[x+.16+dx,h+.28,z-w],[x+.16+dx,h+.28,z+w],
          [x+.228+dx,h+.617,z+w*.93],[x+.242+dx,h+.678,z+w*.74],
          [x+.242+dx,h+.678,z-w*.74],[x+.228+dx,h+.617,z-w*.93]]
        const outside=skin(.055),inside=skin(0)
        face(inside,color);face(outside.slice().reverse(),color)
        for(let k=0;k<inside.length;k++){
          const n=(k+1)%inside.length
          face([inside[k],outside[k],outside[n],inside[n]],color)
        }
        face([[x-.25,h+.231,z-w],[x-.25,h+.231,z+w],[x-.223,h+.313,z+w],[x-.223,h+.313,z-w]],color)
      }
    }
  }
  for(const sign of [-1,1]){
    const z=sign*(aisle/2-.037)
    for(let row=0;row<4;row++){
      const x=front+.13+row*run,y=.32+rise*row
      box(x,y+.494,z,.05,.988,.05,steel)
    }
    beam([front+.13,1.308,z],[front+.13+3*run,top+.988,z],.059,white)
    beam([front+.13+3*run,top+.988,z],[first+3*run+.56,top+.988,z],.059,white)
    if(detail)beam([front+.13,.836,z],[front+.13+3*run,top+.516,z],.043,steel)
  }
  box(front-.22,.08,0,.44,.16,stairWidth,concrete)
  box(front-.405,.166,0,.069,.012,stairWidth-.053,yellow)
  for(const z of [-6.96,-2.32,2.32,6.96]){
    for(const x of [-2.52,2.52])box(x,2.44,z,.15,4.88,.15,steel)
    beam([-2.52,4.84,z],[2.52,4.84,z],.17,slate)
    if(detail)for(const d of [-1,1]){
      beam([d*2.51,3.81,z],[d*1.51,4.83,z],.112,steel)
      box(d*2.52,.082,z,.36,.164,.287,concrete)
      box(d*2.52,.188,z,.224,.048,.222,slate)
    }
  }
  box(0,5,0,5.86,.21,14.9,white)
  box(-2.91,4.86,0,.16,.39,14.96,red)
  railing(2.35,top,0,13.86,true)
  box(0,4.46,7.45,5.79,1.32,.14,blue)
  letteringPanel(beam,'130R',4.05,7.55,.83,white)
}

function casioSignal({detail,box,beam,face}){
  for(const x of [-2.79,2.79]){
    box(x,.2,0,.72,.4,1.4,concrete)
    for(const z of [-.46,.46])box(x,3,z,.154,5.78,.154,steel)
    for(let i=0;i<5;i++){
      const z=i%2?.46:-.46
      beam([x,.4+i*.97,z],[x,1.37+i*.97,-z],.083,slate)
    }
  }
  box(0,5.16,0,6.13,1.73,1.15,slate)
  box(0,5.17,.62,5.92,1.48,.16,black)
  box(0,6.09,0,6.4,.16,1.62,white)
  box(0,4.27,0,6.18,.13,1.22,blue)
  for(let i=0;i<5;i++){
    const x=(i-2)*1.13
    // Unlit caution lenses are deliberately dark to avoid a false race signal.
    beam([x,5.17,.69],[x,5.17,.89],.88,slate,true)
    beam([x,5.17,.88],[x,5.17,.98],.73,0x3f3222,true)
    // A rolled visor shades the actual circular lens, leaving its centre
    // and the colour of each unlit diode unchanged. Both skins are closed.
    const segments=detail?12:6
    const rim=(i,r,rear)=>{
      const a=Math.PI*(.036+.928*i/segments)
      return [x+Math.cos(a)*r,5.17+Math.sin(a)*r,rear?.704:1.029+.273*Math.sin(a)]
    }
    for(let k=0;k<segments;k++){
      const a=rim(k,.477,true),b=rim(k+1,.477,true),c=rim(k+1,.477,false),d=rim(k,.477,false)
      const e=rim(k,.441,true),f=rim(k+1,.441,true),g=rim(k+1,.441,false),h=rim(k,.441,false)
      face([a,b,c,d],black);face([e,h,g,f],slate)
      face([d,c,g,h],black);face([a,e,f,b],black)
      if(k===0)face([a,d,h,e],black)
      if(k===segments-1)face([b,f,g,c],black)
    }
    if(detail){
      for(let y=-2;y<=2;y++)for(let k=-2;k<=2;k++){
        if(k*k+y*y>5)continue
        box(x+.117*k,5.17+.117*y,.984,.053,.055,.018,0x8c5921)
      }
    }
  }
  for(const x of [-2.79,2.79]){
    box(x,1.04,.57,.28,.83,.11,orange)
    if(detail){
      for(const y of [1.36,2.33,3.3,4.27])box(x,y,0,.166,.083,1.056,steel)
      for(const z of [-.46,.46]){
        box(x,.448,z,.302,.103,.287,slate)
        for(const sign of [-1,1])box(x+.11*sign,.513,z,.046,.046,.045,white)
      }
    }
  }
  if(detail){
    for(let i=0;i<5;i++){
      const x=(i-2)*1.13
      box(x,5.18,-.618,1.006,1.391,.105,black)
      box(x,5.18,-.676,.94,1.316,.051,steel)
      for(let k=0;k<4;k++)box(x,5.385+k*.083,-.718,.76,.033,.067,slate)
      box(x+.335,5.026,-.726,.047,.191,.058,white)
      beam([x,4.56,-.696],[x,4.371,-.696],.049,black)
    }
    box(0,4.37,-.68,5.621,.117,.168,steel)
    beam([2.79,4.39,-.677],[2.79,.741,-.677],.069,black)
    box(2.79,.755,-.563,.24,.461,.34,slate)
  }
}

function parkTower({detail,box,beam,railing}){
  const steel=0x657178,white=0xf0efe6,red=0xb82c2d,glass=0x3a6872
  const side=1.775,ladderX=.91,ladderZ=.57,clear=.85,half=clear/2
  for(const x of [-1.62,1.62])for(const z of [-1.62,1.62]){
    box(x,.18,z,.53,.36,.53,0x96988e)
    beam([x,.28,z],[x,15.2,z],.13,steel)
  }
  // Alternate the hatch side between stages. The new ladder starts off the
  // opening below and every rung is reachable from a solid floor.
  const levels=[0,1.4,4.82,8.24,11.66,15.24]
  for(let i=1;i<levels.length;i++){
    const y=levels[i],base=levels[i-1],sign=i%2===1?1:-1,x=sign*ladderX
    const last=i===levels.length-1,finish=last?red:white
    const slab=(left,right,back,front)=>box((left+right)/2,y-.1,(back+front)/2,right-left,.2,front-back,finish)
    slab(-side,x-half,-side,side);slab(x+half,side,-side,side)
    slab(x-half,x+half,-side,ladderZ-half);slab(x-half,x+half,ladderZ+half,side)
    const uprights=[x-.295,x+.295],railZ=ladderZ+.244
    for(const u of uprights){
      box(u,(base+y+1.04)/2,railZ,.055,y-base+1.04,.055,steel)
      beam([u,y-.102,railZ],[u,y-.102,ladderZ+half+.052],.056,steel)
      beam([u,y+1.04,railZ],[u,y+1.04,ladderZ+half],.052,white)
    }
    const count=Math.ceil((y-base)/.31)
    for(let k=1;k<=count;k++)box(x,base+(y-base)*k/count,railZ,.594,.045,.047,detail&&k===count?yellow:steel)
    for(const dx of [-half,half]){
      box(x+dx,y+.52,ladderZ-half,.047,1.04,.047,steel)
      box(x+dx,y+.52,ladderZ+half,.047,1.04,.047,steel)
      box(x+dx,y+1.04,ladderZ,.049,.049,clear,white)
      if(detail)box(x+dx,y+.53,ladderZ,.044,.044,clear,steel)
    }
    box(x,y+1.04,ladderZ+half,clear,.05,.05,white)
    if(i===1)continue
    for(const s of [-1,1]){
      beam([-1.62,base,1.62*s],[1.62,y-.2,1.62*s],.08,steel)
      beam([1.62,base,1.62*s],[-1.62,y-.2,1.62*s],.08,steel)
      beam([1.62*s,base,-1.62],[1.62*s,y-.2,1.62],.079,steel)
      if(!last){railing(0,y,s*1.67,3.38);railing(s*1.67,y,0,3.27,true)}
      if(detail)box(s*1.69,y-.56,0,.06,.92,2.94,glass)
    }
  }
  // Thin perimeter walls keep the observation room and its hatch open.
  for(const s of [-1,1]){
    box(0,16.32,s*1.557,3.21,2.18,.066,glass)
    box(s*1.571,16.32,0,.068,2.18,3.05,glass)
    box(0,15.37,s*1.594,3.32,.26,.095,red)
    box(s*1.605,15.37,0,.097,.26,3.16,red)
  }
  for(const k of [-1,0,1])for(const s of [-1,1]){
    box(k*1.57,16.32,s*1.63,.07,2.2,.09,white)
    box(s*1.62,16.32,k*1.57,.09,2.2,.07,white)
  }
  box(0,17.52,0,3.8,.19,3.8,white)
  box(0,17.677,0,.49,.13,.49,steel)
  beam([0,17.65,0],[0,23.4,0],.09,steel,true)
  for(const h of [19.5,20.2,20.9,21.6])beam([-.33,h,0],[.33,h,0],.052,h%1<.5?red:white)
  if(detail){
    for(const x of [-1.26,1.26])for(const z of [-1.26,1.26]){
      box(x,17.65,z,.221,.078,.221,steel)
      beam([x,17.68,z],[0,19.13,0],.032,steel)
    }
    box(0,17.405,0,3.46,.065,3.46,slate)
    for(const z of [-.57,.57])box(0,17.355,z,.76,.056,.153,white)
  }
}

export function addSuzukaDetails(scene,path,settings={}){
  if(path.track?.id!=='JP')return
  placeStructures(scene,path,settings,'suzuka',{
    's-curves-deck':sCurveDeck,
    'degner-medical':degnerMedical,
    'hairpin-tower':hairpinTower,
    'spoon-billboard':spoonDunlop,
    '130r-shelter':r130Shelter,
    'casio-panel':casioSignal,
    'park-observation-tower':parkTower
  })
  addSuzukaPark(scene,path,settings)
  addSuzukaSpectatorSites(scene,path,settings)
}
