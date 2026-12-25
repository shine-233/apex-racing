import * as T from 'three'
import {roadHeight} from './surface.js'
import {addEauRougeShoulders} from './spa-eau-rouge.js'
import {fitSpaHillside} from './spa-hillside.js'

const chalk=0xe7e5db,alloy=0x95a2a5,iron=0x535f64,slate=0x263139,glass=0x54717c
const belgium=[0x191e22,0xf1bc26,0xc93128],sides=[-1,1]

// Match the level landing in paddock-architecture.js exactly. It follows
// the chord of the right-hand pit wall midway between the two stands.
function landingFrame({track,get,step},wall,frame){
  const bay=Math.max(1,Math.round(12/step))*step
  const station=track.landmarks[0].exit+(76+16.5*bay+293-.5*bay)/2
  function edge(index){
    const p=get(index),width=(p.width??track.width)+5.52
    return new T.Vector3(p.x+width*p.rx,roadHeight(p,width,wall),p.z+width*p.rz)
  }
  function end(offset){
    const row=(station+offset)/step,index=Math.floor(row)
    return edge(index).lerp(edge(index+1),row-index)
  }
  const a=end(-5.4),b=end(5.4),yaw=Math.atan2(b.x-a.x,a.z-b.z)
  const center=a.lerp(b,.5)
  center.x-=wall*Math.cos(yaw);center.z-=wall*Math.sin(yaw)
  frame.makeRotationY(-yaw).setPosition(center)
  return center
}

// Five seven-segment digits share a static vertex buffer. Only the short
// list of lit segments changes on each tenth of a second.
function bridgeClock(scene,frame,x,y,forward){
  const positions=[],faces=[],masks=[63,6,91,79,102,109,125,7,127,111]
  function segment(x,y,vertical=false,length=.56){
    const start=positions.length/3,r=length/2,h=.065
    for(const [u,v] of [[-r,0],[-r+h,-h],[r-h,-h],[r,0],[r-h,h],[-r+h,h]]){
      positions.push(x+(vertical?-v:u),y+(vertical?u:v),0)
    }
    for(let i=1;i<=4;i++)faces.push(start,start+i,start+i+1)
  }
  segment(-.65,.255,false,.185);segment(-.65,-.255,false,.185);segment(1.56,-.59,false,.185)
  const dots=faces.length,stride=12
  for(const center of [-2.22,-1.29,-.01,.92,2.2]){
    segment(center,.6);segment(center+.3,.3,true);segment(center+.3,-.3,true)
    segment(center,-.6);segment(center-.3,-.3,true);segment(center-.3,.3,true);segment(center,0)
  }
  const geometry=new T.BufferGeometry(),index=new T.Uint16BufferAttribute(faces,1)
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(index.setUsage(T.DynamicDrawUsage))
  const lamps=new T.MeshBasicMaterial({color:0xffc04d,toneMapped:false})
  const screen=new T.Mesh(geometry,lamps)
  screen.name='spa-endurance-lap-time'
  screen.matrixAutoUpdate=false
  screen.matrix.makeTranslation(x,y,-forward).premultiply(frame)
  scene.add(screen)
  let lastTick,lastValid
  function update(sim,visible){
    screen.visible=visible
    if(!visible)return
    const seconds=sim.finished?sim.last:sim.time,valid=(sim.finished?sim.lastValid:sim.valid)!==false
    if(valid!==lastValid)lamps.color.setHex(valid?0xffc04d:0xff573b)
    lastValid=valid
    const tick=Number.isFinite(seconds)?T.MathUtils.clamp(Math.floor(seconds*10),0,59999):0
    if(tick===lastTick)return
    lastTick=tick
    const packed=Math.floor(tick/600)*1000+tick%600
    let count=dots,divisor=10000
    for(let digit=0;digit<5;digit++,divisor/=10){
      const mask=masks[Math.floor(packed/divisor)%10]
      for(let bit=0;bit<7;bit++)if(mask&(1<<bit)){
        const first=dots+(digit*7+bit)*stride
        for(let k=0;k<stride;k++)index.array[count++]=faces[first+k]
      }
    }
    geometry.setDrawRange(0,count)
    index.clearUpdateRanges();index.addUpdateRange(dots,count-dots);index.needsUpdate=true
  }
  update({},true)
  return update
}

function tower(center,{box,beam,sign}){
  const axis=center-1.55,face=-6.744,side=center-5.27
  // Leave the hands and hour marks on the original clock face exposed.
  const facets=32,radius=1.91
  for(let i=0;i<facets;i++){
    const angle=(i+.5)*2*Math.PI/facets
    box(axis+radius*Math.sin(angle),20.63+radius*Math.cos(angle),face,
      2*radius*Math.tan(Math.PI/facets)+.012,.107,.154,slate,-angle)
  }
  box(axis,20.63,face-.161,.213,.213,.096,slate,Math.PI/4)
  box(axis,20.63,face-.215,.123,.123,.035,belgium[2],Math.PI/4)
  // Track-facing race control gallery and sloping folded roof edge.
  box(side-.064,19.92,0,.16,2.31,11.56,slate)
  box(side-.145,19.94,0,.059,2.04,11.32,glass)
  for(let i=-4;i<=4;i++)box(side-.19,19.94,i*1.414,.097,2.14,.094,chalk)
  box(side-.23,18.77,0,.495,.149,11.88,alloy)
  box(side-.342,21.12,0,.807,.137,11.98,chalk)
  box(side-.091,22.54,0,.224,1.34,11.79,slate)
  sign(side-.211,22.54,0,11.71,1.27,'SPA-FRANCORCHAMPS','#263139','#faf8f1',-Math.PI/2)
  for(const [stripe,paint] of belgium.entries())box(side-.096,21.765,(1-stripe)*3.93,.23,.161,3.93,paint)
  for(const end of sides)box(center+1.04,22.93,end*6.889,13.21,.267,.149,iron,-.195)
  // Mast and stays terminate at the actual roof slope.
  const mast=center+3.86,roof=x=>23.015-(x-center-1.04)*Math.tan(.195)
  box(mast,roof(mast)+.062,2.81,.89,.223,.94,iron,-.195)
  box(mast,roof(mast)+2.91,2.81,.115,5.82,.115,alloy)
  for(const end of sides){
    const foot=mast+end*1.21
    beam([foot,roof(foot)-.031,2.81+end*1.14],[mast,roof(mast)+2.82,2.81],.058,iron)
  }
  for(const up of [3.86,4.42,4.98])box(mast,roof(mast)+up,2.81,1.185,.068,.068,slate)
  box(mast,roof(mast)+5.79,2.81,.167,.23,.167,belgium[2])
}

function bridge(wall,center,{box,beam,sign}){
  const left=-wall-19.6,right=center-5.21,length=right-left,mid=(left+right)/2
  for(const side of sides){
    box(mid,8.79,side*1.29,length,.103,.447,iron)
    box(mid,9.177,side*1.571,length,.174,.086,alloy)
    // Axial joints bear on the same pier caps as the deck.
    for(const pier of [left+.69,-wall-2.06,wall+2.06]){
      box(pier,8.68,side*.718,1.051,.21,.59,slate)
      beam([pier,7.546,side*.714],[pier+1.68,8.977,side*.714],.239,iron)
      if(pier>left+1)beam([pier,7.546,side*.714],[pier-1.68,8.977,side*.714],.239,iron)
    }
    box(left-4.187,10.47,side*1.16,.108,1.38,2.321,alloy)
  }
  const stair=left-1.81
  for(const level of [2.06,5.07,8.08]){
    box(stair,level,-2.362,3.13,1.22,.121,slate)
    box(stair,level,-2.431,2.98,1.066,.054,glass)
    for(const end of sides)box(stair+end*.498,level,-2.475,.095,1.113,.088,alloy)
    box(stair,level-.631,-2.453,3.27,.137,.342,chalk)
  }
  // Hang the board from the upstream balustrade above the lower chord.
  const half=wall-.35,split=half-9.04,board=9.866
  box(0,board,-1.706,half*2,1.995,.252,slate)
  for(const end of sides){
    box(0,board+end*.972,-1.711,half*2+.16,.109,.341,alloy)
    box(end*half,board,-1.716,.108,1.982,.326,iron)
  }
  for(const [index,tint] of belgium.entries())box(-half+.231+index*.282,board,-1.843,.282,1.824,.046,tint)
  sign((split-half+1)/2,board,-1.849,half+split-1.13,1.81,'SPA    •    ENDURANCE','#263139')
  box(split+.026,board,-1.844,.083,1.825,.051,alloy)
  box(half-4.48,board,-1.835,8.797,1.816,.045,0x10181b)
  sign(split+1.55,board,-1.873,2.58,1.04,'LAP','#10181b','#dae2e4')
  return {x:half-3.079,y:board,forward:-1.883}
}

function closeTrim(wall,center,{box,beam}){
  const axis=center-1.55
  for(let minute=0;minute<60;minute++)if(minute%5){
    const a=minute*Math.PI/30
    box(axis+1.739*Math.sin(a),20.63+1.739*Math.cos(a),-6.712,.042,.149,.069,iron,-a)
  }
  for(let pane=0;pane<4;pane++)box(center+.33+pane*1.79,17.55,-6.853,.083,1.739,.085,chalk)
  box(center+3.02,18.411,-6.824,5.739,.131,.382,iron)
  for(const elevation of [6.06,9.48,12.9]){
    // Follow the visible facets of the 28-sided curtain wall between decks.
    for(let column=2;column<=12;column++){
      const angle=column*Math.PI/14
      const edge=center-6.95*Math.sin(angle),along=6.56*Math.cos(angle)
      box(edge,elevation+1.66,along,.113,2.53,.111,slate)
      if(column<12){
        const next=angle+Math.PI/14
        beam([edge,elevation+2.43,along],[center-6.95*Math.sin(next),elevation+2.43,6.56*Math.cos(next)],.074,iron)
      }
    }
  }
  const left=-wall-19.6,right=center-5.21,length=right-left,mid=(left+right)/2
  const bays=Math.ceil(length/2.68),pitch=length/bays
  for(let i=0;i<=bays;i++){
    const x=left+i*pitch
    box(x,8.937,0,.113,.217,2.757,alloy)
    if(i%2===1){
      box(x,8.811,0,.249,.136,1.381,slate)
      box(x,8.732,0,.186,.057,1.271,0xe8ead7)
    }
    if(Math.abs(x)<wall-.39){
      box(x,9.802,-1.552,.083,1.937,.152,iron)
      for(const up of [9.077,10.654])box(x,up,-1.839,.071,.071,.072,alloy)
    }
    if(i)beam([x-pitch,8.964,i%2?.99:-.99],[x,8.964,i%2?-.99:.99],.072,iron)
  }
  for(const side of sides){
    box(mid,8.807,side*.961,length,.068,.087,slate)
    const pier=side*(wall+2.06)
    box(pier,4.486,-.903,.136,8.613,.15,iron)
    for(let i=0;i<5;i++)box(pier,1.18+i*1.828,-.91,.291,.092,.239,alloy)
  }
}

export function addSpaEnduranceDetails(scene,path,settings,tools){
  const {frame,batch,flush}=tools,wall=path.track.width+5.52,center=wall+19.2
  const detail=settings.quality>.8,origin=landingFrame(path,wall,frame)
  tower(center,tools)
  const display=bridge(wall,center,tools),outline=batch.count
  if(detail)closeTrim(wall,center,tools)
  const structure=flush(),total=structure.count
  structure.name='spa-endurance-tower-bridge'
  structure.computeBoundingSphere()
  const updateClock=bridgeClock(scene,frame,display.x,display.y,display.forward)
  const updateShoulders=addEauRougeShoulders(scene,path,settings)
  fitSpaHillside(scene,path,settings,tools)
  const previous=scene.userData.update
  scene.userData.update=sim=>{
    previous?.(sim)
    const d2=(origin.x-sim.x)**2+(origin.z-sim.z)**2
    structure.visible=d2<580**2
    if(d2<136**2)structure.count=total
    else if(d2>156**2)structure.count=outline
    updateClock(sim,d2<320**2)
    updateShoulders(sim)
  }
}
