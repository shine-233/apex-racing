import {buildEifelFlag,bindEifelFlag} from './eifel-flag.js'
import {placeStructures} from './circuit-structures.js'
import {bindWindsock} from './race-windsock.js'
import {addEifelRidge} from './eifel-ridge.js'
import {addArembergDeckRail} from './eifel-bridge-rail.js'

// Illustrative roadside buildings and spectator facilities. Distances follow
// the named sections of the loop, so new centreline samples keep them aligned.
const concrete=0xa7aaa0,stone=0x898a7e,white=0xecebdd,steel=0x74828a,iron=0x333c3d
const glass=0x38525c,timber=0x573d30,slate=0x434e55,red=0xaf372a,blue=0x275489
const gold=0xe9b532,black=0x202627,grass=0x747c4d,trim=0xb6bcb6

function flugplatzWindsock({box,beam,face,detail,vertexCount}){
  box(0,.14,0,1.6,.28,1.6,0x9b9c92)
  for(let i=0;i<8;i++)beam([0,.28+i,0],[0,1.28+i,0],.155-i*.007,i%2?white:red,true)
  beam([0,7.53,0],[0,8.33,0],.168,iron,true)
  beam([0,8.25,0],[0,8.4,0],.224,steel,true)
  const first=vertexCount()
  const slices=detail?20:12,bands=6,subdivisions=detail?3:1
  const ring=(t,j,depth=0)=>{
    const angle=j*2*Math.PI/slices
    const radius=.455-.325*t+Math.sin(Math.PI*t)*.035+(detail?.008*Math.sin(angle*3+t*3)*Math.sin(Math.PI*t):0)-depth
    return [.55+2.77*t,7.8-.196*t-.405*t*t+radius*Math.cos(angle),.46*t*t+radius*Math.sin(angle)]
  }
  for(let j=0;j<slices;j++){
    const next=(j+1)%slices
    if(j%(slices/4)===0)beam([.045,7.8,0],ring(0,j),.026,steel,true)
    beam(ring(0,j),ring(0,next),.036,iron,true)
  }
  const clothStart=vertexCount()
  for(let j=0;j<slices;j++){
    const next=(j+1)%slices
    for(let i=0;i<bands*subdivisions;i++){
      const t=i/(bands*subdivisions),end=(i+1)/(bands*subdivisions),stripe=Math.floor(i/subdivisions)%2
      face([ring(t,j),ring(t,next),ring(end,next),ring(end,j)],stripe?0xf1eee4:0xd44b32)
      face([ring(t,j,.014),ring(end,j,.014),ring(end,next,.014),ring(t,next,.014)],stripe?0xd3cabc:0xa93d29)
    }
    face([ring(0,j),ring(0,j,.014),ring(0,next,.014),ring(0,next)],0xd44b32)
    face([ring(1,j),ring(1,next),ring(1,next,.014),ring(1,j,.014)],0xf1eee4)
  }
  const hemStart=vertexCount()
  if(detail)for(let j=0;j<slices;j++)beam(ring(1,j,.005),ring(1,(j+1)%slices,.005),.022,white,true)
  return {first,clothStart,hemStart}
}

function schwedenkreuz({box,beam,detail}){
  const stone=0x96948a,edge=0xd3d0c2,iron=0x535b5a
  box(0,.18,0,2.4,.36,1.86,stone)
  box(0,.43,0,.92,.14,.85,edge)
  // Build the upright from the plinth up to the cap. A buried centre
  // previously left almost a metre of daylight below the top stone.
  const bottom=.46,cap=4.08
  box(0,(bottom+cap)/2,0,.58,cap-bottom,.58,stone)
  box(0,3.03,0,2.66,.67,.58,stone)
  box(0,3.05,.31,2.42,.41,.1,edge)
  box(0,4.24,0,.73,.32,.7,stone)
  // Iron repair straps sit against the rear face and wrap the shaft.
  for(const side of [-1,1]){
    box(side*.17,2.29,-.308,.053,3.49,.043,iron)
    box(side*1.302,3.03,0,.08,.705,.612,edge)
  }
  for(const y of [.67,2.55,3.52,3.94]){
    box(0,y,-.02,.626,.062,.681,iron)
    if(detail)for(const s of [-1,1])beam([s*.17,y,.31],[s*.17,y,.354],.045,trim,true)
  }
  if(detail){
    for(const y of [.88,1.48,2.08])box(0,y,.286,.54,.031,.031,edge)
    box(0,4.057,0,.642,.046,.642,edge)
    box(0,3.05,.368,.064,.32,.026,iron)
    box(0,3.096,.371,.216,.052,.029,iron)
  }
}

function arembergBridge(kit){
  const {box,beam,face,detail}=kit
  // The cross-road rests on abutments beyond both guardrails. Its datum is
  // the road elevation at midspan, independent of the steep descent below.
  for(const s of [-1,1]){
    box(18.95*s,.07,0,10.1,13.58,10.32,stone)
    box(14.08*s,.2,0,1.15,13.43,10.86,concrete)
    // Leave a visible shelf outside the back wall. Each girder lands on
    // its own elastomer pad between two steel plates, below the flange.
    box(14*s,5.48,0,2.05,.42,11.05,concrete)
    for(let k=-3;k<=3;k++){
      const x=13.235*s,z=k*1.47
      box(x,5.725,z,.48,.07,.68,steel)
      box(x,5.8475,z,.405,.175,.5,black)
      box(x,5.97,z,.48,.07,.64,steel)
      if(detail){
        for(const y of [5.82,5.875])box(x,y,z,.411,.013,.516,trim)
        for(const sign of [-1,1])box(x,6.5,z+sign*.19,.08,.78,.15,steel)
      }
    }
    for(const z of [-5.11,5.11]){
      box(s*19.36,2.14,z,10.43,9.35,.56,concrete)
      if(detail)for(let k=0;k<5;k++)box(s*(15.21+2.05*k),2.12,z*1.059,.064,9.19,.03,stone)
    }
    for(const z of [-4.13,-1.43,1.43,4.13])box(s*13.46,2.4,z,.17,5.74,.07,stone)
    for(const z of [-4.82,4.82])box(s*13.39,1.73,z,.3,1.42,.18,white)
    const x=24.59*s,tip=38.65*s
    const upper=[[x,7.65,5.24],[tip,-3.5,5.24],[tip,-3.5,-5.24],[x,7.65,-5.24]]
    face(s>0?upper:upper.reverse(),grass)
    for(const sign of [-1,1]){
      const z=sign*5.24
      const bank=[[x,-5,z],[tip,-5,z],[tip,-3.5,z],[x,7.65,z]]
      face(sign===s?bank:bank.reverse(),stone)
    }
  }
  for(let k=-3;k<=3;k++){
    const z=k*1.47
    box(0,6.5,z,26.96,.84,.25,iron)
    for(const y of [6.06,6.95])box(0,y,z,26.99,.11,.58,steel)
  }
  if(detail)for(let i=-4;i<=4;i++){
    const x=3.17*i
    box(x,6.71,0,.18,.56,9.09,steel)
    for(let j=-3;j<3;j++){
      // The lower diagonal is exposed to a driver passing under the deck.
      const a=j*1.47+.126,b=(j+1)*1.47-.126
      beam([x,6.115,a],[x,6.47,b],.083,trim)
      beam([x,6.47,a],[x,6.115,b],.083,trim)
    }
  }
  box(0,7.25,0,49.6,.54,10.84,concrete)
  box(0,7.56,0,49.6,.1,8.16,slate)
  for(const s of [-1,1]){
    box(0,7.65,s*4.68,49.6,.27,1.37,stone)
    box(0,7.27,s*5.4,49.66,.89,.34,concrete)
    box(0,7.04,s*5.59,49.66,.11,.11,iron)
    addArembergDeckRail(kit,s)
    if(detail)for(const side of [-1,1]){
      const x=14.4*side,z=5.59*s
      beam([x,6.95,z],[x,.52,z],.153,steel,true)
      beam([x,.52,z],[x,.28,z+s*.2],.153,steel,true)
      for(const h of [.83,2.31,3.79,5.27,6.46]){
        box(x,h,5.476*s,.086,.075,.236,iron)
        beam([x,h-.044,z],[x,h+.044,z],.186,trim,true)
      }
    }
    for(let i=-6;i<=6;i++){
      box(i*3.91,7.29,s*5.573,.057,.86,.024,stone)
      if(i%2===0)box(i*3.91,7.44,s*5.604,.33,.14,.05,white)
    }
  }
}

function valleyHouse({box,beam,detail,roof},inn){
  const w=inn?9.27:7.63,d=inn?13.86:10.67,top=inn?6.88:6.2
  const facade=inn?0xd6c6a4:0xe1dfce,accent=inn?0x5a3927:0x385848
  const front=d/2,right=w/2
  const eave=top+.038-.47*3.72/right-.04
  box(0,top/2,0,w,top,d,facade)
  box(0,.33,0,w+.12,.66,d+.12,stone)
  box(0,top*.51,0,w+.15,.19,d+.15,accent)
  box(0,top-.09,0,w+.18,.19,d+.18,timber)
  roof(0,top,0,w,d,3.72,facade,inn?slate:0x99533d,.47)
  box(-1.23,top+2.82,-2.98,.77,2.63,.87,0x9e7864)
  box(-1.23,top+4.17,-2.98,.92,.18,1.02,iron)
  for(const s of [-1,1]){
    const gutter=s*(right+.49),pipe=s*(right+.16)
    box(gutter,eave,0,.17,.17,d+1,slate)
    for(const end of [-1,1]){
      box(s*right,top*.5,end*front,.2,top,.2,accent)
      beam([s*right,top,end*(front+.08)],[0,top+3.69,end*(front+.08)],.18,accent)
      if(detail){
        const z=end*(front-.26)
        beam([gutter,eave,z],[gutter,eave-.16,z],.128,slate,true)
        beam([gutter,eave-.16,z],[pipe,eave-.46,z],.115,slate,true)
        beam([pipe,eave-.46,z],[pipe,.1,z],.115,slate,true)
        for(const y of [.48,top*.51,eave-.58]){
          box(s*(right+.086),y,z,.174,.048,.05,iron)
          beam([pipe,y-.034,z],[pipe,y+.034,z],.138,trim,true)
        }
        box(pipe,.05,z,.26,.1,.26,iron)
      }
    }
  }
  const window=(u,y,side=false)=>{
    const part=(h,margin,width,height,depth,color,offset=0)=>side?
      box(right+margin,y+h,u+offset,depth,height,width,color):box(u+offset,y+h,front+margin,width,height,depth,color)
    part(0,.04,1.44,1.73,.13,white)
    part(0,.12,1.23,1.53,.049,glass)
    part(-.89,.13,1.61,.095,.33,stone)
    if(detail){
      part(0,.163,.062,1.52,.049,white)
      part(.27,.168,1.26,.061,.056,white)
      for(const s of [-1,1])part(0,.086,.4,1.65,.077,accent,s*.94)
    }
  }
  for(const h of [1.93,top-1.72]){
    for(const u of [-w*.32,0,w*.32]){
      if(u===0&&h===1.93)continue
      window(u,h)
    }
    const count=inn?5:4
    for(let i=0;i<count;i++)window((i-(count-1)/2)*(d-.68)/count,h,true)
  }
  window(0,top+1.27)
  box(0,1.43,front+.07,1.59,2.86,.21,accent)
  box(0,1.89,front+.2,1.22,1.26,.08,glass)
  // Solid steps begin at the threshold and stay on each site's level slab.
  const tread=inn?.25:.18
  for(let i=0;i<3;i++){
    const h=.12*(i+1),z=front+.153+(2.5-i)*tread
    box(0,h/2,z,2,h,tread+.004,concrete)
    if(detail)box(0,h+.003,z+tread/2-.024,1.94,.006,.044,trim)
  }
  if(detail){
    for(const s of [-1,1])box(s*.801,1.625,front+.135,.095,2.53,.14,timber)
    box(0,2.918,front+.135,1.702,.106,.14,timber)
    box(0,1.27,front+.24,1.32,.061,.073,white)
    for(const s of [-1,1])beam([-.57,1.18+s*.087,front+.164],[-.57,1.18+s*.087,front+.277],.031,steel,true)
    beam([-.57,1.093,front+.277],[-.57,1.267,front+.277],.04,steel,true)
  }
  if(inn){
    for(const s of [-1,1]){
      beam([s*2.06,top,front+.055],[s*2.06,top+1.92,front+.055],.16,timber)
      beam([s*2.1,top,front+.06],[s*3.36,top+.98,front+.06],.15,timber)
    }
    box(0,top+2.28,front+.06,3.35,.16,.14,timber)
    box(0,top+2.97,front+.06,.16,1.36,.14,timber)
    box(0,3.11,front+.44,3.09,.19,1,accent)
    for(const s of [-1,1])beam([s*1.28,2.26,front+.08],[s*1.28,3.1,front+.85],.104,accent)
    for(let i=-2;i<=2;i++){
      const z=i*2.64
      box(right+.22,4.31,z,.54,.25,1.62,0x85452e)
      box(right+.23,4.51,z,.44,.19,1.49,0x415b32)
      if(detail)for(let j=-2;j<=2;j++)box(right+.41,4.61,z+.29*j,.19,.14,.17,j%2?red:white)
    }
  }
}

function workshop({box,beam,roof,detail},large){
  const w=large?14.38:9,d=large?28.3:15.68,h=large?6.16:4.46
  const across=large?1:-1,edge=w*.5*across,end=d/2
  const finish=large?0xb8c0bb:0xd4c8a9,accent=large?0x24544f:red
  const bays=large?6:3,bay=(d-1)/bays,top=h-1.03,recess=.34
  // A setback across the lower volume forms real reveals. The front of
  // each shutter is inside the wall plane even with its external hardware.
  box(-across*recess/2,top/2,0,w-recess,top,d,finish)
  box(0,(h+top)/2,0,w,h-top,d,finish)
  box(-across*(recess+.065)/2,.34,0,w-recess+.065,.68,d+.13,stone)
  box(0,h-.33,0,w+.13,.43,d+.13,accent)
  const rise=large?1.7:1.98
  roof(0,h,0,w,d,rise,finish,large?iron:slate,.36)
  for(let i=0;i<=bays;i++){
    const outside=i===0||i===bays
    const z=(i-bays/2)*bay+(outside?Math.sign(i-bays/2)*.25:0)
    const width=outside?.91:.41
    box(edge-across*recess/2,top/2,z,recess,top,width,finish)
    box(edge-across*(recess-.065)/2,.34,z,recess+.065,.68,width,stone)
  }
  for(let i=0;i<bays;i++){
    const z=(i-(bays-1)/2)*bay
    const panel=(out,y,along,length,height,depth,color)=>box(edge+across*out,y,z+along,depth,height,length,color)
    panel(-.285,top/2,0,bay-.41,top,.14,iron)
    panel(-.192,top/2,0,bay-.68,top-.23,.072,steel)
    panel(-.144,top*.69,0,bay-.89,.62,.042,glass)
    panel(.099,top+.11,0,bay-.47,.16,.32,white)
    for(const offset of [-1,1]){
      panel(-.11,top*.69,offset*(bay-.89)/6,.087,.66,.047,trim)
      panel(-.087,top/2,offset*(bay-.525)/2,.115,top,.222,iron)
    }
    panel(-.054,.061,0,bay-.61,.122,.323,black)
    if(detail){
      const slats=Math.ceil(top/.29)
      for(let k=1;k<slats;k++){
        const y=k*top/slats
        if(Math.abs(y-top*.69)>.33)panel(-.15,y,0,bay-.66,.025,.027,trim)
      }
      panel(.055,1.48,-(bay-.514)/2,.1,.32,.08,gold)
      for(const side of [-1,1])panel(-.123,.82,side*.62,.315,.073,.113,iron)
    }
  }
  for(const side of [-1,1]){
    box(side*w*.32,h*.54,end+.03,w*.22,1.69,.14,white)
    box(side*w*.32,h*.54,end+.11,w*.22-.23,1.46,.052,glass)
    box(side*w*.32,h*.54,end+.15,.09,1.59,.063,white)
    const roofEdge=h+.038-.36*rise/(.5*w)-.054
    const channel=side*(w*.5+.383),pipe=side*(w*.5-.135)
    box(channel,roofEdge,0,.17,.18,d+.86,steel)
    if(detail)for(const endSign of [-1,1]){
      const z=endSign*(end+.123)
      beam([channel,roofEdge,z],[pipe,roofEdge-.43,z],.112,steel,true)
      beam([pipe,roofEdge-.43,z],[pipe,.08,z],.112,steel,true)
      for(const y of [.37,h*.5,roofEdge-.62])box(pipe,y,endSign*(end+.068),.098,.072,.165,iron)
    }
  }
  box(0,1.37,end+.068,1.69,2.74,.18,accent)
  box(0,1.99,end+.17,1.43,1.07,.072,glass)
  box(0,2.87,end+.33,2.16,.16,.86,iron)
  if(large){
    box(0,h+.29,end+.025,4.96,1.14,.16,accent)
    for(const s of [-1,1])for(let i=-1;i<=1;i++){
      const x=i*1.12
      beam([x-.32,h+.28,end+.23],[x+.21,h+.28+.34*s,end+.23],.155,white)
    }
    for(const s of [-1,1])box(0,h+1.95,8*s,1.09,.88,3.13,steel)
  }
}

function fans({box,beam,face,detail},x,y,z,count,pitch,seed,wet=false){
  const jackets=[0x657751,0x1b4382,red,iron,white,0x4d7096,0xc1962e,0x414853]
  const skin=[0xd8aa87,0xbc8763,0xdeae8a,0x965c46,0x794931]
  for(let i=0;i<count;i++){
    const variant=(i*29+seed*17)%71
    if(variant%7===0||!detail&&variant%4===0)continue
    const along=z+(i-(count-1)/2)*pitch+(variant%3-1)*.047
    const across=x+.083*(variant%4-1.5),t=.88+(variant%8)*.028
    const poncho=wet&&variant%6!==1
    const c=poncho&&variant%3===0?0xe5bf42:jackets[variant%jackets.length]
    const yaw=(variant%5-2)*.119,cos=Math.cos(yaw),sin=Math.sin(yaw)
    const p=(a,h,b)=>[across+a*cos-b*sin,y+t*h,along+a*sin+b*cos]
    const complexion=skin[variant%skin.length],trousers=variant%2?black:0x323e4c
    for(const s of [-1,1]){
      const foot=p(s*.07,0,s*.136)
      if(detail){
        const knee=p(.048+s*.035,.44,.109*s)
        beam(p(s*.07,.078,s*.136),knee,.125,trousers)
        beam(knee,p(.002,.824,s*.086),.153,trousers)
        box(foot[0]+.057,y+.055,foot[2],.281,.11,.139,black)
      }else beam(foot,p(0,.84,s*.095),.149,trousers)
    }
    // Elliptical sections shape the shoulders and jaw within the site batch.
    const profile=(rings,color)=>{
      const n=detail?8:6
      let previous
      for(const [offset,h,depth,halfWidth] of rings){
        const ring=[]
        for(let j=0;j<n;j++){
          const a=2*Math.PI*j/n
          ring.push(p(offset+depth*Math.cos(a),h,halfWidth*Math.sin(a)))
        }
        if(previous)for(let j=0;j<n;j++){
          const k=(j+1)%n
          face([previous[j],ring[j],ring[k],previous[k]],color)
        }
        else face(ring,color)
        previous=ring
      }
      face(previous.reverse(),color)
    }
    if(poncho){
      profile(detail?[[0,.498,.193,.247],[.014,.981,.165,.218],[.043,1.279,.162,.248],[.044,1.36,.121,.155]]:
        [[0,.498,.193,.247],[.043,1.334,.152,.232]],c)
      if(detail)beam(p(.187,.546,0),p(.187,.594,0),.022,trim)
    }else profile(detail?[[0,.74,.14,.18],[.014,.987,.134,.165],[.043,1.265,.145,.221],[.045,1.345,.089,.11]]:
      [[0,.74,.14,.177],[.043,1.317,.144,.211]],c)
    if(detail)beam(p(.045,1.309,0),p(.062,1.428,0),.139,complexion)
    profile([[.092,detail?1.391:1.31,.09,.085],[.079,1.514,.129,.11],[.072,1.611,.118,.108]],complexion)
    if(poncho){
      // Offset the hood rearward so the driver's side of the face stays open.
      profile([[.014,1.304,.108,.128],[.016,1.509,.117,.138],[.042,1.62,.156,.141],[.041,1.72,.081,.079]],c)
      if(detail)beam(p(.175,1.624,-.087),p(.175,1.624,.087),.043,c)
    }else{
      profile([[.06,1.568,.139,.119],[.059,1.652,.108,.103],[.062,1.693,.05,.044]],variant%3===0?c:variant%2?timber:black)
      if(detail&&variant%3===0)box(...p(.208,1.589,0),.189,.041,.197,c)
    }
    for(const s of [-1,1]){
      const wave=!poncho&&s===1&&variant%5===0
      const elbow=p(.11,wave?1.53:1.05,s*(wave?.42:.253))
      const hand=p(wave?.18:.33,wave?1.93:1.17,s*(wave?.34:.17))
      beam(p(.04,1.26,.17*s),elbow,.135,c)
      beam(elbow,hand,.114,c)
      if(detail)box(...hand,.102,.115,.098,complexion)
    }
  }
}

function campsite(kit,wet){
  const {box,beam,detail,railing}=kit
  box(0,.065,0,12.33,.13,19.33,0x818355)
  // Caravan, drawbar, wheel arches, roof vent and folded awning case.
  const x=-3.89,z=3.5
  for(const s of [-1,1]){
    beam([x+s*.93,.525,z],[x+s*1.26,.525,z],.79,black,true)
    beam([x+s*1.25,.525,z],[x+s*1.281,.525,z],.41,trim,true)
    beam([x+s*.88,.625,z+3.07],[x,.52,z+4.55],.11,steel)
    box(x+s*.77,.158,z-2.68,.28,.056,.25,steel)
    beam([x+s*.77,.18,z-2.68],[x+s*.77,.78,z-2.28],.094,iron)
    if(detail){
      // Wheel opening and its two vertical returns are part of the skirt.
      const outside=x+s*1.248
      beam([x+s*1.268,.525,z],[x+s*1.312,.525,z],.128,iron,true)
      for(const end of [-1,1]){
        box(outside,.791,z+end*.474,.098,.312,.041,trim)
        // Triangular wheel chocks sit on the campsite ground, not the slab datum.
        const chock=(u,v,h)=>[x+s*1.1+u,.13+h,z+end*v]
        const left=[chock(-.134,.178,0),chock(-.134,.387,0),chock(-.134,.387,.146)]
        const right=left.map(([a,b,c])=>[a+.268,b,c])
        const face=(points)=>kit.face(end>0?points:points.reverse(),gold)
        face(left.slice());face([...right].reverse())
        for(let j=0;j<3;j++){
          const n=(j+1)%3
          face([left[j],right[j],right[n],left[n]])
        }
      }
      box(outside,.968,z,.098,.084,.984,trim)
      for(let i=0;i<5;i++){
        const a=i*2*Math.PI/5,y=.525+.127*Math.sin(a),u=z+.127*Math.cos(a)
        beam([x+s*1.278,y,u],[x+s*1.304,y,u],.045,iron,true)
      }
    }
  }
  // The parked trailer rests on its axle, rear stabilizers and jockey wheel.
  beam([x-.985,.525,z],[x+.985,.525,z],.135,iron,true)
  box(x,.54,z+4.55,.23,.15,.31,iron)
  beam([x,.284,z+4.19],[x,.79,z+4.19],.095,steel,true)
  beam([x-.09,.252,z+4.19],[x+.09,.252,z+4.19],.244,black,true)
  box(x,.54,z+4.19,.35,.15,.16,iron)
  box(x,1.994,z,2.45,2.052,6.55,white)
  for(const end of [-1,1])box(x,.804,z+end*1.865,2.45,.328,2.82,white)
  box(x,.804,z,1.8,.328,.91,iron)
  if(detail){
    box(x+1.479,.496,z+2.14,.42,.067,.89,steel)
    box(x+1.805,.31,z+2.14,.348,.067,.89,steel)
    for(const side of [-1,1]){
      const u=z+2.14+side*.363
      beam([x+1.192,.659,u],[x+1.944,.24,u],.065,iron)
      box(x+1.89,.206,u,.085,.152,.09,iron)
    }
    box(x+1.29,1.458,z+2.45,.085,.071,.18,iron)
  }
  box(x,2.98,z,2.55,.19,6.59,trim)
  box(x,3.19,z-1.21,1.07,.26,1.2,white)
  box(x,1.31,z,2.48,.229,6.59,blue)
  box(x,2.18,z+3.3,1.92,1.01,.089,glass)
  for(const along of [-2.05,.17])box(x+1.244,2.19,z+along,.08,.97,1.78,glass)
  box(x+1.25,1.72,z+2.14,.08,2.13,.94,trim)
  box(x+1.301,2.06,z+2.14,.058,.87,.61,glass)
  box(x+1.31,2.95,z,.22,.19,6.27,steel)
  for(const s of [-1,1]){
    const tx=s*2.77-.31,tz=-4.87,color=s<0?blue:red
    for(const dx of [-2.19,2.19])for(const dz of [-2.18,2.18]){
      beam([tx+dx,.12,tz+dz],[tx+dx,2.59,tz+dz],.067,white)
      if(detail){
        box(tx+dx,.159,tz+dz,.158,.058,.158,iron)
        beam([tx+dx,2.18,tz+dz],[tx+dx*.72,2.58,tz+dz],.047,steel)
        beam([tx+dx,2.18,tz+dz],[tx+dx,2.58,tz+dz*.72],.047,steel)
      }
    }
    // Open gables under the canopy. Keep separate windward and inner faces.
    const peak=3.55,eave=2.552,half=2.4,length=2.44
    for(const sign of [-1,1]){
      const panel=[[tx,peak,tz+length],[tx+sign*half,eave,tz+length],
        [tx+sign*half,eave,tz-length],[tx,peak,tz-length]]
      if(sign<0)panel.reverse()
      kit.face(panel,color)
      const inside=panel.map(([x,y,z])=>[x,y-.013,z])
      kit.face([...inside].reverse(),sign>0?0xbfc5be:0xc7c7ba)
      for(let i=0;i<4;i++){
        const next=(i+1)%4
        if(panel[i][0]===tx&&panel[next][0]===tx)continue
        kit.face([inside[i],inside[next],panel[next],panel[i]],color)
      }
      if(detail){
        const eaveX=tx+sign*half
        beam([eaveX,eave,tz-length],[eaveX,eave,tz+length],.027,color)
        for(const end of [-1,1]){
          const z=tz+end*length
          beam([tx,peak,z],[eaveX,eave,z],.031,color)
        }
      }
      for(const end of [-1,1]){
        const z=tz+end*2.18
        beam([tx+sign*2.19,2.562,z],[tx,peak-.045,z],.074,white)
        if(detail)beam([tx+sign*1.049,2.575,z],[tx+sign*1.049,3.031,z],.047,steel)
      }
      beam([tx-2.19,2.572,tz+sign*2.18],[tx+2.19,2.572,tz+sign*2.18],.076,white)
    }
    beam([tx,peak-.041,tz-2.24],[tx,peak-.041,tz+2.24],.071,white)
    if(detail)for(const sign of [-1,1])for(const end of [-1,1]){
      const anchor=[tx+sign*2.537,.13,tz+end*2.627]
      beam([tx+sign*2.19,2.524,tz+end*2.18],anchor,.018,trim)
      beam(anchor,[anchor[0]+sign*.034,.262,anchor[2]+end*.044],.039,iron)
    }
    for(const dx of [-2.21,2.21])box(tx+dx,2.48,tz,.09,.29,4.54,color)
    for(const dz of [-2.24,2.24])box(tx,2.48,tz+dz,4.46,.29,.091,color)
    box(tx,.97,tz,.83,.12,3.31,0x92643f)
    for(const edge of [-1,1]){
      box(tx+.79*edge,.64,tz,.34,.11,3.31,0xbe9464)
      for(const dz of [-1,1]){
        box(tx+.79*edge,.36,tz+dz,.11,.51,.1,iron)
        beam([tx+edge*.45,.14,tz+dz],[tx,.94,tz+dz],.097,steel)
      }
    }
  }
  railing(5.96,.13,.03,18.89,true)
  fans(kit,5.44,.13,3,12,.84,4,wet)
  return buildEifelFlag(kit,3.24,.13,8.59,7.88)
}

function terrace(kit,wet){
  const {box,railing,beam,detail}=kit
  const front=4.415,tier=1.73,aisle=.715,edge=9.03
  for(let i=0;i<5;i++){
    const x=front-(i+.5)*tier,h=.31+i*.58
    for(const s of [-1,1]){
      box(x,h/2,s*4.9,tier,h,8.37,stone)
      box(x,h-.038,s*4.9,1.71,.099,8.37,grass)
    }
    // Split a 580 mm terrace rise into four separately supported steps.
    // The first two shallower steps lead to a level apron at the first row.
    const rise=i?.145:.155,steps=i?4:2,pitch=tier/4
    for(let j=0;j<steps;j++){
      const at=front-i*tier-j*pitch,y=h-(steps-j-1)*rise
      const run=!i&&j===1?pitch*3:pitch
      box(at-run/2,y/2,0,run,y,aisle*2,concrete)
      if(detail)box(at-.038,y+.006,0,.055,.012,1.31,white)
    }
    if(i%2===0)for(const s of [-1,1])fans(kit,x,h+.015,s*4.89,10,.777,i+(s>0?0:7),wet)
  }
  for(const s of [-1,1]){
    // Keep a walkable opening through the front guard directly onto the steps.
    railing(4.37,.31,s*(edge+aisle)/2,edge-aisle,true)
    const point=(x,y)=>[x,y,s*.652]
    const rails=[[front-.045,.155],[front-.51,.31]]
    for(let i=1;i<=5;i++)rails.push([front-i*tier,.31+(i-1)*.58])
    for(let j=0;j<rails.length;j++){
      const [x,y]=rails[j]
      beam(point(x,y-.035),point(x,y+1.04),.058,steel)
      if(j)for(const lift of detail?[.53,1.04]:[1.04]){
        const [u,v]=rails[j-1]
        beam(point(u,v+lift),point(x,y+lift),.055,trim)
      }
    }
  }
  railing(-4.16,2.63,0,18.06,true)
  for(const z of [-9,9]){
    for(let i=0;i<5;i++)beam([3.55-i*1.73,.25+i*.58,z],[3.55-i*1.73,1.34+i*.58,z],.081,steel)
    beam([3.55,1.34,z],[-3.37,3.66,z],.084,trim)
  }
  return buildEifelFlag(kit,-1.47,2.05,-8.36,6.46)
}

function viewingDeck(kit){
  const {box,beam,railing,detail}=kit
  const wood=0x795435,deck=0xb18c65
  const top=2.648, deckEnd=5.73, deckHalf=2.945
  const openingLeft=-2.15,openingRight=-.88,landing=-1.65,start=-5.68
  const stairX=(openingLeft+openingRight)/2,stairWidth=openingRight-openingLeft-.13
  for(const x of [-2.71,2.71]){
    for(const z of [-5.4,0,5.4]){
      box(x,.21,z,.58,.42,.58,stone)
      box(x,1.38,z,.226,2.38,.226,wood)
    }
    for(const s of [-1,1]){
      beam([x,.36,0],[x,2.42,s*5.4],.14,wood)
      beam([x,2.42,0],[x,.36,s*5.4],.14,wood)
    }
    railing(x,top,0,10.81,true)
  }
  const floor=(left,right,near,far)=>{
    const width=right-left,length=far-near,x=(left+right)/2,z=(near+far)/2
    box(x,top-.206,z,width,.28,length,wood)
    if(detail){
      const rows=Math.ceil(length/.316),pitch=length/rows
      for(let i=0;i<rows;i++)box(x,top-.033,near+(i+.5)*pitch,width,.066,pitch-.012,deck)
    }else box(x,top-.033,z,width,.066,length,deck)
  }
  floor(-deckHalf,deckHalf,landing,deckEnd)
  floor(-deckHalf,openingLeft,-deckEnd,landing)
  floor(openingRight,deckHalf,-deckEnd,landing)
  for(const x of [openingLeft-.076,openingRight+.076]){
    box(x,top-.244,(-deckEnd+landing)/2,.152,.36,landing+deckEnd,wood)
    railing(x,top,(-5.4+landing)/2,landing+5.4,true)
  }
  box(stairX,top-.244,landing+.095,stairWidth+.29,.36,.19,wood)
  railing((-2.71+openingLeft)/2,top,-5.4,openingLeft+2.71)
  railing((openingRight+2.71)/2,top,-5.4,2.71-openingRight)
  railing(0,top,5.4,5.42)
  for(const [a,b] of [[-2.71,openingLeft-.1],[openingRight+.1,2.71]]){
    beam([a,.36,-5.4],[b,2.42,-5.4],.135,wood)
    beam([a,2.42,-5.4],[b,.36,-5.4],.135,wood)
  }
  beam([-2.71,.36,5.4],[2.71,2.42,5.4],.135,wood)
  beam([-2.71,2.42,5.4],[2.71,.36,5.4],.135,wood)
  // Open sightline between the windbreak sill and the upper fascia.
  box(-2.82,top+.532,0,.105,1.064,10.8,wood)
  box(-2.82,3.709,0,.179,.074,10.84,deck)
  box(-2.82,5.045,0,.105,.284,10.8,wood)
  for(const z of [-5.345,-2.69,0,2.69,5.345])box(-2.82,4.328,z,.112,1.252,.109,wood)
  if(detail)for(let i=-11;i<=11;i++)box(-2.883,top+.53,.468*i,.029,1.051,.052,deck)
  for(const z of [-5.4,0,5.4]){
    beam([-2.71,2.54,z],[-2.71,5.23,z],.155,wood)
    beam([1.41,2.54,z],[1.41,5.7,z],.142,wood)
    beam([-2.71,5.14,z],[1.41,5.61,z],.19,wood)
  }
  // Pitch the two skins and the fascia continuously across the full span.
  // Separate end faces keep the eaves crisp when vertex normals are baked.
  const low=-3.04,high=1.85,end=5.85
  const panel=(x,z,lift)=>[x,5.61+x*.114+lift,z]
  const corners=[[low,end],[high,end],[high,-end],[low,-end]]
  const upper=corners.map(([x,z])=>panel(x,z,.082))
  const lower=corners.map(([x,z])=>panel(x,z,-.082))
  kit.face(upper,slate);kit.face([...lower].reverse(),iron)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    kit.face([lower[i],lower[j],upper[j],upper[i]],i===1?white:steel)
  }
  box(high,5.61+.114*high,0,.13,.31,11.72,white)
  if(detail){
    for(let i=-8;i<=8;i++)beam(panel(low,i*.674,.091),panel(high,i*.674,.091),.033,steel)
    // Collect runoff on the lower eave behind the viewing platform.
    const drain=5.61+.114*low-.11
    box(-3.064,drain,0,.119,.125,11.8,iron)
    for(const sign of [-1,1]){
      const z=5.22*sign
      beam([-3.064,drain,z],[-2.966,drain-.27,z],.091,steel,true)
      beam([-2.966,drain-.27,z],[-2.966,.045,z],.091,steel,true)
      for(const y of [.46,2.51,4.61])box(-2.887,y,z,.17,.049,.069,iron)
    }
  }
  fans(kit,2.16,2.65,0,13,.752,6)
  fans(kit,.34,2.65,0,10,.833,9)
  const steps=14,bottom=.052,run=(landing-start)/steps,rise=(top-bottom)/steps
  box(stairX,bottom/2,-5.81,stairWidth,bottom,.28,stone)
  for(let i=0;i<steps;i++){
    const front=start+i*run,z=front+run/2,y=bottom+(i+1)*rise
    box(stairX,y-.061,z,stairWidth,.122,run+.014,wood)
    box(stairX,y-rise/2-.034,front+.024,stairWidth,rise-.058,.048,wood)
    if(detail)box(stairX,y+.005,front+.038,stairWidth-.085,.01,.043,deck)
  }
  for(const x of [openingLeft+.098,openingRight-.098]){
    beam([x,.057,start],[x,top-.148,landing],.127,wood)
    for(const lift of [.5,.95])beam([x,bottom+rise+lift,start],[x,top+lift,landing],.061,wood)
    for(let i=0;i<=7;i++){
      const step=2*i,z=start+step*run,y=Math.min(top,bottom+(step+1)*rise)
      const rail=bottom+rise+(top-bottom-rise)*step/steps+.95
      beam([x,y-.115,z],[x,rail,z],.062,wood)
    }
  }
}

function radioMast({box,beam,detail,railing}){
  const levels=9,pitch=3.74
  const leg=(corner,layer)=>{
    const half=2.64-.204*layer
    return [corner===0||corner===3?-half:half,.46+layer*pitch,corner<2?-half:half]
  }
  for(let n=0;n<4;n++){
    const [x,,z]=leg(n,0)
    box(x,.23,z,1.02,.46,1.02,stone)
    const next=(n+1)%4
    for(let i=0;i<levels;i++){
      const frame=i>=6?(i%2?white:red):steel
      beam(leg(n,i),leg(n,i+1),.22-.009*i,frame)
      beam(leg(n,i),leg(next,i),.145,frame)
      beam(leg(n,i),leg(next,i+1),.111,frame)
      if(detail)beam(leg(next,i),leg(n,i+1),.082,frame)
    }
  }
  const top=levels*pitch+.46
  for(const level of [top-7.48,top]){
    // The ladder climbs behind the mast. Keep an open hatch through both
    // maintenance platforms, clear of the central antenna and diagonal legs.
    const half=1.865,hatch=.364,back=-.827,front=-.143
    const floor=(x0,x1,z0,z1)=>box((x0+x1)*.5,level-.084,(z0+z1)*.5,x1-x0,.169,z1-z0,iron)
    floor(-half,-hatch,-half,half);floor(hatch,half,-half,half)
    floor(-hatch,hatch,-half,back);floor(-hatch,hatch,front,half)
    for(const sign of [-1,1]){
      const x=sign*(hatch+.045)
      box(x,level-.157,(front+back)*.5,.086,.235,front-back+.23,steel)
      beam([x,level,back],[x,level+.94,back],.053,trim)
      beam([x,level,front],[x,level+.94,front],.053,trim)
      beam([x,level+.94,back],[x,level+.94,front],.053,trim)
    }
    for(const s of [-1,1]){
      railing(1.79*s,level,0,3.58,true)
      railing(0,level,1.79*s,3.58)
      box(1.72*s,level+1.43,0,.19,2.85,.19,steel)
      box(2.03*s,level+2.07,0,.51,2.66,.7,white)
    }
  }
  beam([0,top,0],[0,top+7.46,0],.207,trim,true)
  for(let i=0;i<5;i++)beam([0,top+3.5+i*.78,0],[0,top+4.28+i*.78,0],.267,i%2?white:red,true)
  // Tie the radome yoke directly to the tapered forward legs.
  const dishY=top-5.39,offset=2.64-.204*(dishY-.46)/pitch
  beam([-offset,dishY,offset],[offset,dishY,offset],.14,steel)
  beam([0,dishY,offset],[0,dishY,1.8],.181,steel)
  for(const sign of [-1,1])beam([sign*offset,dishY,offset],[0,dishY,1.75],.094,steel)
  beam([0,dishY,1.76],[0,dishY,2.15],1.68,white,true)
  if(detail){
    beam([0,dishY,1.745],[0,dishY,1.809],1.737,steel,true)
    beam([0,dishY,2.14],[0,dishY,2.169],1.583,0xd8dedb,true)
    const z=-.264
    box(0,.105,z,.834,.21,.427,stone)
    // Leave the upper landing and first two metres clear of the ladder cage.
    const cage=(angle,h)=>[.323*Math.cos(angle),h,z-.039-.431*Math.sin(angle)]
    const sections=[[2.25,top-8.03],[top-6.12,top-.615]]
    for(const [start,end] of sections){
      const bands=Math.ceil((end-start)/1.68)
      for(let j=0;j<=bands;j++){
        const h=start+(end-start)*j/bands
        for(let i=0;i<8;i++)beam(cage(i*Math.PI/8,h),cage((i+1)*Math.PI/8,h),.031,trim)
        for(const sign of [-1,1])beam([sign*.23,h,z],[sign*.323,h,z-.039],.033,steel)
      }
      for(let i=1;i<8;i+=2)beam(cage(i*Math.PI/8,start),cage(i*Math.PI/8,end),.025,steel)
    }
    for(const s of [-1,1]){
      const x=.23*s
      beam([x,.19,z],[x,top+.95,z],.075,iron)
      for(let i=0;i<=levels;i++){
        const [u,y,v]=leg(s<0?0:1,i)
        beam([x,y,z],[u,y,v],.066,steel)
      }
    }
    const count=Math.ceil((top-.4)/.31)
    for(let n=0;n<=count;n++){
      const y=.4+(top-.4)*n/count
      beam([-.24,y,z],[.24,y,z],.052,steel)
    }
  }
}

export function addEifelDetails(scene,path,settings={}) {
  if(path.track?.id!=='DE2')return
  let start
  let campFlag,terraceFlag
  placeStructures(scene,path,settings,'eifel',{
    'flugplatz-windsock':kit=>{start=flugplatzWindsock(kit)},
    'schwedenkreuz':schwedenkreuz,
    'aremberg-bridge':arembergBridge,
    'breidscheid-inn':kit=>valleyHouse(kit,true),
    'breidscheid-house':kit=>valleyHouse(kit,false),
    'adenau-workshop':kit=>workshop(kit,false),
    'brunnchen-camp':kit=>{campFlag=campsite(kit,settings.wet)},
    'brunnchen-terrace':kit=>{terraceFlag=terrace(kit,settings.wet)},
    'pflanzgarten-deck':viewingDeck,
    'dottinger-halle':kit=>workshop(kit,true),
    'dottinger-mast':radioMast
  })
  const flags=[]
  if(campFlag)flags.push(bindEifelFlag(scene.getObjectByName('eifel-brunnchen-camp'),campFlag,settings))
  if(terraceFlag)flags.push(bindEifelFlag(scene.getObjectByName('eifel-brunnchen-terrace'),terraceFlag,settings))
  const updateFacilities=scene.userData.update
  scene.userData.update=sim=>{updateFacilities?.(sim);for(const update of flags)update(sim)}
  addEifelRidge(scene,path,settings)
  const sleeve=scene.getObjectByName('eifel-flugplatz-windsock')
  if(sleeve&&start!=null){
    const animate=bindWindsock(sleeve,{...start,mouth:.55,height:7.8,length:2.77,yaw:sleeve.rotation.y,
      droop:t=>.196*t+.405*t*t,sway:t=>.46*t*t,rate:settings.quality>.8?18:10})
    const previous=scene.userData.update
    scene.userData.update=sim=>{previous?.(sim);animate(sim,(sim.x-sleeve.position.x)**2+(sim.z-sleeve.position.z)**2)}
  }
}
