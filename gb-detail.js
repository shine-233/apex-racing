import {placeStructures} from './circuit-structures.js'

const steel=0x54636a,white=0xecebe3,red=0xb7272e,blue=0x2d5271,concrete=0xa6a8a2,glass=0x476873

const graphite=0x28323b,navy=0x1c344e,trim=0xb9c5c8,orange=0xd85426

// Airfield-inspired sheds beyond Hangar Straight. The barrel roofs, sliding
// doors and glazing strips are illustrative, not a survey of the old base.
function airfieldHangar({box,beam,face,detail},block){
  const wall=block?0x747867:0x676e65,frame=0x414b45,dull=0x828b81
  const eave=6.7,rise=5.5,front=-11.2,rear=15.6,bays=detail?24:12
  const arc=(x,i)=>{
    const t=2*i/bays-1
    return [x,eave+rise*(1-t*t),21*t]
  }
  box(2.2,eave*.5,0,26.8,eave,42,wall)
  for(let i=0;i<bays;i++){
    const a=arc(front,i),b=arc(front,i+1),c=arc(rear,i+1),d=arc(rear,i)
    face([a,b,c,d],(i+block)%3?dull:0x858e86)
    face([[front,eave,0],b,a],wall)
    face([[rear,eave,0],d,c],wall)
    beam(a,b,.23,frame)
    beam(d,c,.22,frame)
    if(detail){
      beam(a,d,.094,0xa3a8a1)
      for(let j=1;j<6;j++)beam(arc(front+j*4.46,i),arc(front+j*4.46,i+1),.105,frame)
    }
  }
  for(const sign of [-1,1]){
    const z=sign*21.1
    box(2.2,6.57,z,27.3,.27,.34,frame)
    box(2.2,.61,z,26.96,1.22,.25,concrete)
    box(2.2,4.76,z,26.74,1.24,.19,glass)
    for(let i=0;i<=6;i++){
      const x=front+i*4.46
      box(x,3.34,z,.22,6.68,.36,frame)
      if(detail)for(const s of [-1,1])box(x+s*.49,4.78,z,.083,1.33,.25,trim)
    }
    box(front-.1,3.32,sign*19.23,.4,6.6,.74,frame)
    box(front-.33,3.18,sign*18.6,.32,6.18,.27,trim)
    for(let i=0;i<3;i++){
      const offset=block?i:Math.max(0,i-1)*.067
      const x=front-.21-i*.09,z=sign*((i+.5)*5.39+offset)
      box(x,3.11,z,.18,6.18,5.38,block?0x65746f:0x5b665c)
      box(x-.13,4.72,z,.13,1.02,4.88,glass)
      for(const p of [-1,0,1])box(x-.21,4.72,z+p*1.57,.089,1.05,.087,trim)
      if(detail)for(let rib=-3;rib<=3;rib++)box(x-.112,2.09,z+rib*.78,.076,4.18,.087,frame)
    }
    for(const z0 of [15.2,17.1]){
      box(-13.51,.46,sign*z0,.18,.89,.18,0xe1b332)
      box(-13.51,.69,sign*z0,.193,.19,.193,graphite)
    }
  }
  if(block){
    // Door partially open on the second building.
    box(front-.56,3.12,0,.1,6.23,7.31,0x202a2d)
    box(front-.64,2.86,1.17,.113,5.73,.17,steel)
    box(front-.68,5.89,0,.11,.52,7.26,frame)
    for(const side of [-1,1])box(front-.62,1.28,side*2.34,.23,2.57,1.64,0x354241)
  }
  box(front-.22,6.52,0,1.08,.37,37.1,frame)
  box(front-.12,8.52,0,.21,1.66,22.12,glass)
  for(let i=-7;i<=7;i++)box(front-.25,8.52,i*1.56,.16,1.78,.093,trim)
  for(const y of [7.68,9.36])box(front-.21,y,0,.31,.16,22.35,frame)
  for(const z of [-12.1,0,12.1]){
    box(front-.65,6.68,z,.6,.28,1.15,steel)
    box(front-.89,6.64,z,.21,.16,1.01,white)
  }
  if(detail)for(let i=0;i<4;i++){
    const x=front+3.36+i*6.55
    box(x,12.32,0,2.53,.57,1.71,dull)
    box(x,12.74,0,2.87,.27,2.02,frame)
    for(const s of [-1,1])box(x,12.41,s*.866,2.31,.27,.052,graphite)
  }
}

function silverstoneBridge({box,beam,railing,detail}){
  const span=33.84,height=6.95
  box(0,height-.17,0,span,.34,4.41,concrete)
  for(const sign of [-1,1]){
    const x=sign*16.12
    box(x,-1.21,0,2.17,3.28,5.44,concrete)
    for(const z of [-1.86,1.86]){
      box(x,3.36,z,.64,6.33,.67,steel)
      beam([x,.41,z],[x,6.3,-z],.25,steel)
      beam([x,4.75,z],[x-sign*1.77,6.27,z],.22,trim)
    }
    box(x,6.23,0,1.61,.46,4.84,graphite)
    for(const z of [-2.02,2.02]){
      const at=(dx,y)=>[sign*(16.89+dx),y,z]
      beam(at(0,6.76),at(10.57,-.15),.29,steel)
      beam(at(0,8.12),at(10.57,1.21),.087,trim)
      for(let k=0;k<=7;k++)beam(at(k*1.51,6.76-k*.987),at(k*1.51,8.12-k*.987),.073,steel)
    }
    const steps=detail?42:21
    for(let k=0;k<steps;k++)box(sign*(16.89+10.57*(k+.5)/steps),6.86-6.91*k/steps,0,10.57/steps+.01,.157,4,concrete)
    box(sign*27.97,-1.55,0,2.19,3.38,4.44,concrete)
    box(0,6.47,2.01*sign,span,.42,.31,graphite)
    box(0,8.97,2.01*sign,span,.19,.25,white)
    for(let k=0;k<=14;k++){
      const x=k*span/14-span*.5,z=sign*2.01
      const top=k===0||k===14?9.32:8.95
      box(x,(6.79+top)*.5,z,.126,top-6.79,.16,steel)
      if(k<14)beam([x,k%2?8.92:6.94,z],[x+span/14,k%2?6.94:8.91,z],.175,steel)
    }
    box(0,7.52,sign*2.22,span+.18,1.92,.16,navy)
    box(0,8.49,sign*2.24,span+.24,.093,.21,trim)
    for(const end of [-1,1])for(let j=0;j<3;j++){
      const x=end*(11.09+j*1.58)
      beam([x-.76,6.69,sign*2.34],[x+.76,8.36,sign*2.34],.49,[white,0x4d81a4,red][j])
    }
  }
  // Complete the deck end frames where they meet the sloping stair rails.
  for(const x of [-16.87,16.87])box(x,9.32,0,.17,.15,4.21,white)
  for(let k=-7;k<=7;k++)box(k*span/14,6.47,0,.16,.29,4.15,steel)
  for(const z of [-1.87,1.87])railing(0,6.95,z,33.65)
  const apex=(x,y)=>[x,y,2.365]
  for(let j=0;j<4;j++){
    const start=-5.88+j*2.92,offset=.34*j
    beam(apex(start,7.03),apex(start+1.05,7.03+offset*.49),.23,white)
    beam(apex(start+1.05,7.03+offset*.49),apex(start+3.1,8.03),.23,white)
  }
}

function stoweGrandstand({box,beam,railing,face,detail}){
  // Split each seating tier around a central aisle. Three compact treads
  // bridge every rise in the open strip between the seat blocks.
  const aisleWidth=1.72,stairWidth=1.5,platformSide=(29.87-aisleWidth)/2
  for(let i=0;i<9;i++){
    const x=-4.82+i*1.2,h=1.06+i*.57
    for(const side of [-1,1])box(x,h-.135,side*(aisleWidth/2+platformSide/2),
      1.21,.27,platformSide,concrete)
    for(const s of [-1,1])box(x+.56,h+.22,s*(aisleWidth/2+platformSide/2),.105,.47,platformSide-.06,steel)
    box(i===8?x+.15:x,h-.12,0,i===8?.9:.6,.24,aisleWidth,concrete)
    if(i<8)for(let step=0;step<3;step++){
      const rise=.57/3,run=.6/3,at=x+.3+(step+.5)*run,level=h+(step+1)*rise
      box(at,level-.045,0,run+.035,.09,stairWidth,concrete)
      box(at-run/2-.017,h+(step+.5)*rise,0,.035,rise,stairWidth,concrete)
      if(detail)box(at-run*.36,level+.008,0,.04,.016,stairWidth-.16,0xd6ad34)
    }
    for(const s of [-1,1]){
      const tint=i%4===3?0x6d91ae:0x356289
      // One shared seat rail, with feet fixed to this half of the tread.
      box(x+.06,h+.11,s*7.83,.17,.092,13.74,steel)
      for(let leg=0;leg<=6;leg++)box(x+.06,h+.044,s*(1.22+leg*2.19),.16,.088,.113,graphite)
      if(detail)for(let seat=0;seat<22;seat++){
        const z=s*(1.197+seat*.61)
        box(x,h+.225,z,.48,.157,.55,tint)
        box(x+.21,h+.469,z,.104,.44,.55,tint)
        if((seat+i*3)%5===0){
          box(x-.091,h+.628,z,.33,.62,.4,[navy,orange,red,white,steel][(seat+2*i)%5])
          box(x-.124,h+1.067,z,.228,.254,.212,0xd5a07b)
          box(x-.154,h+1.193,z,.327,.074,.229,seat%3?blue:graphite)
        }
      }else{
        box(x,h+.214,s*7.65,.48,.179,13.4,tint)
        box(x+.21,h+.49,s*7.65,.104,.448,13.4,tint)
      }
    }
  }
  // Six approach steps connect grade to the first row before the repeated
  // three-tread runs begin between subsequent seat tiers.
  const entrySteps=6,entryRun=1.48,entryBottom=.12,entryTop=1.06
  box(-6.51,entryBottom/2,0,.34,entryBottom,1.78,concrete)
  for(let i=0;i<entrySteps;i++){
    const rise=(entryTop-entryBottom)/entrySteps,run=entryRun/entrySteps
    const x=-6.6+(i+.5)*run,y=entryBottom+rise*(i+1)
    box(x,y-.045,0,run+.02,.09,stairWidth,concrete)
    box(x-run/2-.012,y-rise/2,0,.024,rise,stairWidth,concrete)
    if(detail)box(x-run*.36,y+.008,0,.04,.016,stairWidth-.16,0xd6ad34)
  }
  const handrail=z=>{
    const trace=lift=>{
      for(let i=0;i<8;i++){
        const x=-4.82+i*1.2+.3,next=x+1.2
        const y=1.06+i*.57+.025+lift,nextY=y+.57
        beam([x,y,z],[next,nextY,z],.065,lift<1?steel:white)
      }
    }
    trace(.83);trace(1.18)
    for(let i=0;i<=8;i++){
      const x=-4.82+i*1.2+.3,y=1.06+i*.57+.025
      beam([x,y-.052,z],[x,y+1.18,z],.072,steel)
    }
  }
  for(const z of [-.81,.81])handrail(z)
  for(const z of [-.81,.81]){
    const bottomX=-6.6,topX=bottomX+entryRun,bottomY=entryBottom+.025,topY=entryTop+.025
    beam([bottomX,bottomY+.83,z],[topX,topY+.83,z],.065,steel)
    beam([bottomX,bottomY+1.18,z],[topX,topY+1.18,z],.065,white)
    for(const [lift,color] of [[.83,steel],[1.18,white]])beam([topX,topY+lift,z],[-4.52,topY+lift,z],.065,color)
    for(let i=0;i<=3;i++){
      const t=i/3,x=bottomX+(topX-bottomX)*t,y=bottomY+(topY-bottomY)*t
      // Sink the bottom 10.5 mm into the tread. The earlier footing was
      // almost entirely buried inside the landing at the foot of the stairs.
      box(x,y,z*.95,.15,.071,.188,graphite)
      beam([x,y-.052,z],[x,y+1.18,z],.072,steel)
    }
  }
  for(let k=-3;k<=3;k++){
    const z=k*4.94
    for(const supportZ of k===0?[-1.03,1.03]:[z]){
      for(const x of [-5.31,.11,5.43]){
        const h=x<0?.82:x<1?3.3:9.07
        box(x,h*.5,supportZ,.236,h,.24,steel)
      }
      beam([-5.31,.68,supportZ],[5.43,5.79,supportZ],.274,graphite)
    }
    // Transfer the central truss loads to the two posts beside the exit.
    if(k===0)for(const level of [7.32,8.97])box(5.43,level,0,.26,.22,2.3,steel)
    beam([5.43,7.32,z],[-2.46,9.71,z],.224,steel)
    beam([5.43,8.97,z],[-6.5,10.08,z],.19,white)
    beam([5.43,7.32,z],[.47,9.46,z],.11,trim)
    beam([5.43,7.32,z],[6.62,8.84,z],.23,white)
    if(k<3)beam([5.43,.1,z],[5.43,5.66,z+4.94],.145,steel)
  }
  const panel=[[-6.72,10.18,-15.45],[-6.72,10.18,15.45],[6.81,8.937,15.45],[6.81,8.937,-15.45]]
  face(panel,trim);face(panel.reverse(),0x8e999e)
  box(-6.7,10.01,0,.16,.38,30.91,navy)
  box(5.49,7.13,0,.193,2.68,30.44,0x708290)
  railing(5.33,5.62,0,29.55,true)
  for(const s of [-1,1]){
    const z=s*14.85
    beam([-5.27,2.08,z],[5.06,7,z],.08,trim)
    beam([-5.27,1.53,z],[5.06,6.45,z],.07,steel)
    for(let i=0;i<=8;i++)box(-5.27+i*1.29,1.573+i*.615,z,.082,1.05,.082,steel)
  }
}

function marshalPost({box,beam,railing,detail}){
  box(0,.18,0,4.42,.36,7.35,concrete)
  box(0,2.72,0,3.88,5.08,6.81,white)
  box(0,4.89,3.44,3.95,.2,.16,red)
  for(const z of [-2.6,-.86,.86,2.6]){
    box(2.0,2.84,z,.08,2.25,1.4,steel)
    box(2.05,2.84,z,.04,2.02,1.25,glass)
  }
  box(0,5.3,0,4.17,.18,7.1,red)
  railing(2.15,5.36,0,6.65,true)
  if(detail)for(const z of [-2.8,2.8])beam([2.01,.34,z],[2.01,5.12,z],.1,steel,true)
}

function beckettsTower({box,beam,railing,detail}){
  for(const x of [-1.72,1.72])for(const z of [-1.72,1.72]){
    box(x,.18,z,.46,.36,.46,concrete)
    beam([x,.33,z],[x,11.7,z],.12,steel)
  }
  for(let floor=0;floor<3;floor++){
    const y=1.1+floor*3.45
    box(0,y,0,3.7,.22,3.7,concrete)
    railing(0,y+.16,1.76,3.45)
    railing(-1.76,y+.16,0,3.45,true)
    for(const s of [-1,1]){
      const z=s*1.72
      beam([-1.72,y,z],[1.72,y+3.45,z],.091,steel)
      beam([1.72,y,z],[-1.72,y+3.45,z],.091,steel)
      if(floor<2){
        const dir=floor===0?1:-1
        beam([s*.54-.68*dir,y,-1.52*dir],[s*.54-.68*dir,y+3.45,1.52*dir],.09,graphite)
      }
    }
    if(detail&&floor<2)for(let i=0;i<17;i++){
      const dir=floor===0?1:-1
      box(-.68*dir,y+.17+i*.203,(-1.43+i*.179)*dir,1.18,.087,.216,trim)
    }
  }
  box(0,8.58,0,3.58,.917,3.58,blue)
  box(0,10.13,0,3.48,2.19,3.49,glass)
  for(const x of [-1.72,0,1.72])for(const s of [-1,1]){
    box(x,10.13,1.77*s,.103,2.25,.106,white)
    box(1.77*s,10.13,x,.109,2.25,.104,white)
  }
  box(0,11.45,0,3.98,.22,3.98,red)
  beam([0,11.56,0],[0,16.5,0],.08,steel,true)
  for(const h of [15.1,15.59,16.08])beam([-.55,h,0],[.55,h,0],.052,white)
  box(0,11.27,0,3.87,.16,3.87,white)
}

// The Copse-to-Maggotts residences have deep angular balconies. The number
// and spacing of these simplified houses are chosen for this game layout.
function escapade({box,beam,face,detail},phase){
  const bronze=0x92745e,cedar=0x9c785c,shadow=0x383536
  for(let n=0;n<3;n++){
    const z=(n-1)*12.46,offset=((phase+n)%3-1)*.64
    const lower=offset-1.23,upper=offset+.61
    const shift=(phase+n)%2?1:-1
    const wood=(n+phase)%3===0?0x71625a:cedar
    box(lower,1.98,z,13.09,3.96,10.8,shadow)
    box(lower,4.02,z,13.47,.32,11.15,graphite)
    box(lower+6.568,2.06,z,.114,3.58,10.31,glass)
    box(upper,6.06,z,13.67,3.82,10.55,wood)
    box(upper+.31,7.97,z,14.54,.36,10.94,graphite)
    const edge=upper+6.89,near=shift*5.26
    // Wrapped glazing and the projecting fin leave a tapered shadow line.
    box(edge,6.07,z,.122,3.41,10.26,glass)
    box(edge-2.94,6.1,z-near,.615*10,3.28,.12,glass)
    box(edge+.27,4.24,z,.89,.2,10.88,trim)
    box(edge+.52,7.71,z,.55,.23,10.85,bronze)
    for(let pane=-3;pane<=3;pane++){
      box(edge+.086,6.08,z+pane*1.67,.125,3.45,.081,graphite)
      box(lower+6.655,2.05,z+pane*1.67,.12,3.59,.095,graphite)
    }
    for(const end of [-1,1]){
      box(lower+5.74,2.08,z+end*5.25,2.71,3.76,.24,bronze)
      box(upper-3.28,6.06,z+end*5.31,6.89,3.86,.16,wood)
      box(lower+.46,8.32,z+end*5.19,11.18,.15,.107,shadow)
      for(let i=-3;i<=3;i++)box(lower+.47+i*1.79,8.7,z+end*5.14,.067,1.17,.068,trim)
      box(lower+.47,9.24,z+end*5.14,10.82,.078,.078,trim)
    }
    box(upper+6.96,4.85,z,.093,1.05,10.63,0x617879)
    box(upper+6.99,5.41,z,.132,.085,10.72,trim)
    box(upper+6.89,8.53,z,.124,.84,10.52,0x5d7376)
    box(upper+6.89,8.97,z,.147,.083,10.65,trim)
    box(upper-3.13,9,z,4.86,1.93,6.33,wood)
    box(upper-3.13,10.01,z,5.17,.19,6.77,graphite)
    box(upper-.68,9.03,z,.09,1.65,5.77,glass)
    const fin=[[edge-3.21,4.1,z+near],[edge-2.69,8.02,z+near],[edge+1.18,8.05,z+near],[edge+.53,4.12,z+near]]
    face(fin,bronze);face(fin.reverse(),wood)
    beam([edge+.53,4.12,z+near],[edge+1.18,8.05,z+near],.173,graphite)
    if(detail){
      for(let fin=0;fin<17;fin++){
        const x=upper-6.58+fin*.39
        for(const s of [-1,1])box(x,6.12,z+s*5.415,.071,3.62,.085,bronze)
      }
      for(let i=0;i<5;i++){
        const x=upper-.01+i*1.17
        box(x,10.09,z,.18,.14,6.88,shadow)
      }
      for(const s of [-1,1])box(upper+.03,9.03,z+s*3.26,.135,1.93,.14,shadow)
      for(const s of [-1,1])box(upper+4.68,9.03,z+s*3.26,.135,1.93,.14,shadow)
      box(upper+2.35,10.05,z,4.91,.12,6.54,wood)
      box(upper+2.42,8.41,z,.61,.48,2.81,white)
      for(const side of [-1,1])box(upper+2.43,8.56,z+side*1.89,1.16,.73,.75,wood)
    }
  }
}

function nationalPits({box,beam,railing,face,detail},block){
  const front=-7.37
  const apron=-8.31,bay=5.71
  box(.6,2.35,0,15.87,4.7,51.72,concrete)
  box(.33,4.73,0,16.61,.33,51.89,steel)
  box(.71,6.57,0,14.45,3.42,51.66,white)
  box(-6.56,6.82,0,.132,2.45,51.43,glass)
  box(.11,8.42,0,16.44,.31,51.89,trim)
  box(-8.12,8.35,0,.17,.46,51.89,navy)
  railing(-7.88,4.88,0,51.62,true)
  // The drain crosses the full bank of garage doors. Stops sit by the jambs,
  // leaving the clear width of each door available for vehicle access.
  box(-7.95,.034,0,1.37,.068,51.58,concrete)
  box(apron,.07,0,.169,.008,51.28,graphite)
  // Flush drain ribs and paint marks only need the upward surface. Preserve
  // the original top elevation so that grazing reflections remain aligned.
  function inset(x,y,z,w,d,tone){
    const l=x-w*.5,r=x+w*.5,a=z-d*.5,b=z+d*.5
    face([[l,y,a],[l,y,b],[r,y,b],[r,y,a]],tone)
  }
  for(let k=-4;k<=4;k++){
    const z=k*bay,stop=z-2.78
    box(-7.86,.113,stop,.455,.09,.223,0xd6ad34)
    if(detail){
      for(const x of [-8.027,-7.86,-7.693])inset(x,.163,stop,.055,.206,graphite)
      for(let i=0;i<15;i++)inset(apron,.079,z+(i-7)*.375,.148,.071,steel)
    }
  }
  for(let k=0;k<9;k++){
    const z=(k-4)*5.71
    const shutter=(k+block)%3===0
    box(front,2.2,z,.18,4.19,5.17,graphite)
    if(shutter){
      box(front-.103,2.2,z,.12,4.15,4.97,trim)
      box(front-.176,2.75,z,.053,.56,4.3,glass)
      if(detail)for(let i=0;i<9;i++)box(front-.185,.33+i*.44,z,.045,.055,4.86,steel)
    }else{
      box(front-.1,3.89,z,.113,.81,5.05,steel)
      box(front-.17,3.38,z,.099,.11,4.78,white)
    }
    box(front-.136,2.34,z-2.781,.47,4.65,.35,white)
    box(front-.19,4.39,z,.45,.53,5.31,block===1?navy:blue)
    for(const s of [-1,0,1])box(-6.67,6.82,z+s*1.901,.156,2.56,.093,white)
    beam([-6.73,7.24,z],[-8.04,8.25,z],.115,steel)
    if(detail){
      box(front-.49,4.43,z+2.16,.238,.37,.52,white)
      box(front-.62,4.43,z+2.16,.07,.215,.31,red)
      box(-6.71,5.57,z,.24,.174,5.68,steel)
    }
  }
  if(block===1){
    box(.32,9.03,0,11.82,1.01,15.87,blue)
    box(.36,10.71,0,11.74,2.45,15.6,glass)
    box(-.21,12.07,0,13.46,.27,16.44,white)
    for(let i=-4;i<=4;i++)box(-5.57,10.74,i*1.92,.19,2.44,.12,trim)
    for(const s of [-1,1]){
      beam([2,12.18,s*5.8],[2,16.35,s*5.8],.082,steel,true)
      box(2,15.46,s*5.8,.2,.76,.23,white)
    }
  }
}

export function addGbDetails(scene,path,settings={}){
  if(path.track?.id!=='GB')return
  const builders={
    'airfield-hangar-0':kit=>airfieldHangar(kit,0),
    'airfield-hangar-1':kit=>airfieldHangar(kit,1),
    'hangar-bridge':silverstoneBridge,
    'stowe-grandstand':stoweGrandstand,
    'copse-marshals':marshalPost,
    'becketts-tower':beckettsTower
  }
  for(let i=0;i<4;i++)builders['escapade-'+i]=kit=>escapade(kit,i)
  for(let i=0;i<3;i++)builders['national-pits-'+i]=kit=>nationalPits(kit,i)
  placeStructures(scene,path,settings,'silverstone',builders)
}
