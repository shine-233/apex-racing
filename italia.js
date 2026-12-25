import * as T from 'three'
import {aperture,coachTools,marking,ovalMirror,sillTray,steel,windscreenArms,roadHandle,roadScreen,roadWindow,coveredProjector} from './coachkit.js'

const mix=(start,finish,amount)=>start+(finish-start)*amount
const clamp=value=>Math.max(0,Math.min(1,value))
const ease=value=>clamp(value)**2*(3-2*clamp(value))
const hump=value=>Math.exp(-value*value)
const wave=value=>Math.sin(Math.PI*value)
const around=value=>2*Math.PI*value
const vec=coords=>new T.Vector3(...coords)
const series=(count,fn)=>Array.from({length:count+1},(_,index)=>fn(index/count))
const blend=(first,last,ratio)=>first.map((value,index)=>mix(value,last[index],ratio))
const flankStations=[
  [-2.365,0.738,0.383,0.392,0.045],[-2.282,0.803,0.442,0.501,0.065],
  [-2.109,0.877,0.521,0.656,0.082],[-1.916,0.929,0.556,0.746,0.092],
  [-1.632,0.955,0.607,0.817,0.082],[-1.326,0.959,0.660,0.848,0.083],
  [-1.052,0.946,0.703,0.836,0.098],[-0.832,0.920,0.736,0.798,0.090],
  [-0.514,0.896,0.745,0.767,0.066],[-0.147,0.901,0.739,0.772,0.064],
  [0.197,0.909,0.743,0.788,0.061],[0.487,0.910,0.752,0.818,0.066],
  [0.762,0.925,0.717,0.864,0.086],[1.018,0.954,0.701,0.897,0.103],
  [1.316,0.967,0.705,0.903,0.105],[1.630,0.960,0.739,0.876,0.094],
  [1.850,0.934,0.788,0.865,0.073],[2.014,0.913,0.825,0.846,0.067],
  [2.149,0.866,0.862,0.837,0.071]
]
const cabinStations=[
  [-1.222,0.674,0.650],[-1.001,0.799,0.631],[-0.743,0.928,0.592],
  [-0.477,1.063,0.555],[-0.247,1.158,0.532],[-0.080,1.195,0.529],
  [0.160,1.213,0.535],[0.396,1.198,0.543],[0.579,1.168,0.538],
  [0.744,1.112,0.521],[1.017,1.041,0.502],[1.390,0.943,0.488],
  [1.685,0.884,0.487],[1.929,0.849,0.506],[2.062,0.833,0.520]
]
function profile(keys,depth,field){
  let index=0
  while(index<keys.length-2&&keys[index+1][0]<depth)index++
  const prior=keys[Math.max(0,index-1)],start=keys[index],end=keys[index+1],next=keys[Math.min(keys.length-1,index+2)]
  const span=end[0]-start[0],ratio=clamp((depth-start[0])/span)
  const firstSlope=(end[field]-prior[field])/(end[0]-prior[0])*span,lastSlope=(next[field]-start[field])/(next[0]-start[0])*span
  return mix(start[field],end[field],ease(ratio))+ratio*(1-ratio)*mix(firstSlope,-lastSlope,ratio)
}

const cowl=-0.794,firewall=0.636
function windowUV(along,height){
  const front=-0.166-0.884*height+0.039*height**14,rear=0.437+0.654*Math.sin(height*1.399)-0.067*height**9
  const depth=mix(front,rear,along)
  const lower=0.965-0.192*ease((depth-0.46)/0.534),upper=0.056+0.037*hump((depth-0.48)*4)
  return [depth,mix(upper,lower,height)]
}
export function italia({parent,car,paint,black,glass,silver,red,white,low}){
  const tools=coachTools({parent,silver,low})
  if(!low){
    glass.transparent=true;glass.opacity=0.373;glass.depthWrite=false;glass.forceSinglePass=true
    glass.metalness=0.326;glass.roughness=0.086;glass.color.set(0x233947)
  }
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>4)
  const frontInside=0.535
  if(chassis){chassis.scale.z=0.89;chassis.scale.x=2*frontInside/chassis.geometry.parameters.width;chassis.position.y=0.127}
  const axle=car.base/2,nose=-2.363,tail=nose+car.length-0.015,floor=0.108
  const dark=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const carbon=dark(0x202329,0.54,0.32),cavity=dark(0x040506,0.05,0.92),lamp=dark(0x253137,0.66,0.145)
  const enamel=dark(0xb9080e,0.35,0.238),yellow=dark(0xffbf05,0.17,0.233)
  const add=(material,geometry)=>{
    const mesh=new T.Mesh(geometry,material)
    parent.add(mesh);return mesh
  }
  const loft=(material,cols,rows,sample)=>{
    const width=low?Math.max(1,Math.round(cols*0.34)):cols,height=low?Math.max(1,Math.round(rows*0.36)):rows
    const positions=new Float32Array((width+1)*(height+1)*3),indices=[]
    for(let row=0;row<=height;row++)for(let col=0;col<=width;col++){
      const offset=row*(width+1)+col,prior=offset-width-1
      positions.set(sample(col/width,row/height),offset*3)
      if(row&&col)indices.push(prior-1,prior,offset,offset,offset-1,prior-1)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals()
    return add(material,geo)
  }
  const wire=(material,points,radius,count=16)=>{
    const straight=points.length===2
    const path=straight?new T.LineCurve3(...points.map(vec)):new T.CatmullRomCurve3(points.map(vec))
    return add(material,new T.TubeGeometry(path,straight?1:low?Math.max(3,Math.round(count/3)):count,radius,low?4:radius<0.005?5:8,false))
  }
  const strip=(material,sample,radius,count=21)=>wire(material,series(count,sample),radius,count)
  const ellipsoid=(material,position,size,rows=7)=>{
    const mesh=add(material,new T.SphereGeometry(1,12,rows))
    mesh.position.set(...position);mesh.scale.set(...size);return mesh
  }
  const block=(material,position,size)=>{
    const mesh=add(material,new T.BoxGeometry(...size));mesh.position.set(...position);return mesh
  }
  const halfWidth=depth=>profile(flankStations,depth,1)
  const sweep=(depth,across)=>{
    const front=ease((-depth-1.76)/0.605),rear=ease((depth-1.735)/0.414)
    return depth+(0.141*front-0.093*rear)*across**2+(0.081*front-0.069*rear)*across**6
  }
  const deckLevel=(depth,across)=>{
    const height=profile(flankStations,depth,2),shoulder=profile(flankStations,depth,3),drop=profile(flankStations,depth,4)
    const ridge=0.446+0.109*ease((depth+2.251)/1.234),trough=0.008*hump((across-ridge+0.047)*26)
    const haunch=ease((across-0.426)/0.4),fall=1-Math.sqrt(1-clamp((across-0.795)/0.205)**2)
    const rib=0.016*hump((across-ridge)*18)-trough
    return mix(height,shoulder,haunch)-drop*fall-0.006*across**2+rib*hump((depth+1.678)*1.85)
  }
  const top=(side,depth,across,rise=0)=>[side*across*halfWidth(depth),deckLevel(depth,across)+rise,sweep(depth,across)]
  parent.userData.bonnet={nose,cap:top}
  const belt=depth=>deckLevel(depth,1)
  const flank=(side,depth,up,push=0)=>{
    const amount=clamp((belt(depth)-up)/(belt(depth)-floor)),wheel=hump((Math.abs(depth)-axle)/0.384)
    const back=ease((depth-axle-0.393)/0.431),front=ease((-depth-axle-0.375)/0.663)
    const fold=amount**5*(0.049*back+0.024*front)
    const scoop=hump((depth+0.06)/0.843)*hump((up-0.365-0.088*depth)/0.196)
    const channel=hump((depth-0.41)/0.594)*hump((up-0.473-0.246*depth)/0.121)
    const waist=0.047*scoop+0.023*channel+0.032*amount**2-0.026*wheel*amount
    return [side*(halfWidth(depth)-waist*ease(amount*5)-fold+push),up+0.953*fold,sweep(depth,1)+fold*(front-back)]
  }
  const roof=(side,depth,across,rise=0)=>{
    const level=profile(cabinStations,depth,1),width=profile(cabinStations,depth,2),tailgate=ease((depth-0.521)/0.245)
    const roll=(0.032*across**2+0.021*across**6)*(1-0.729*tailgate)
    const warp=0.237*hump((depth+1.164)*1.706)-0.037*hump((depth-1.583)*1.961)
    return [side*width*across,level-roll+rise,depth+across**2*warp]
  }
  const reach=depth=>0.828-0.057*ease((depth-0.637)/1.11)
  const pillar=(side,depth,ratio,push=0)=>{
    const start=roof(side,depth,1),end=top(side,start[2],reach(depth))
    const point=blend(start,end,ratio)
    const fin=0.074*hump((depth-1.201)/0.463)*hump((ratio-0.314)/0.203)
    point[0]+=side*(push+0.016*wave(ratio))
    point[1]+=wave(ratio)*(0.012+fin)
    return point
  }
  const frames=roadWindow({black,low},windowUV,66,30)
  frames.frame(tools,pillar)
  const endPost=windowUV(0.789,1)[0]
  for(const side of [-1,1]){
    loft(paint,166,43,(along,ratio)=>{
      const depth=mix(nose,tail,along)
      const opening=low?0:0.828*ease((depth-cowl+0.091)/0.091)*(1-ease((depth-firewall)/0.081))
      return top(side,depth,mix(opening,1,1-(1-ratio)**1.62))
    }).name='coach-deck'
    for(const [start,end] of [[nose,-axle-0.375],[-axle+0.375,axle-0.393],[axle+0.393,tail]]){
      loft(paint,Math.ceil((end-start)*48),25,(along,ratio)=>{
        const depth=mix(start,end,along)
        return flank(side,depth,mix(belt(depth),floor,ratio))
      })
    }
    sillTray(tools,carbon,tools.grate,side,flank,floor,-axle+0.375,axle-0.393,low)
    for(const end of [-1,1]){
      const center=end*axle,arch=end<0?0.375:0.393,level=end<0?0.336:0.357
      const inside=end<0?frontInside:0.558
      const height=(ratio,offset=0)=>level+(arch+offset)*wave(ratio)+(end<0?0.008*ease(wave(ratio)/0.65):0)
      const wheelArc=(ratio,offset=0,push=0)=>flank(side,center-(arch+offset)*Math.cos(Math.PI*ratio),height(ratio,offset),push)
      loft(paint,66,12,(along,ratio)=>{
        const depth=center-arch*Math.cos(Math.PI*along)
        return flank(side,depth,mix(belt(depth),height(along),ratio))
      }).name='wheel-fender'
      const lip=(along,ratio)=>wheelArc(along,0.022*ratio,0.002+0.004*wave(ratio))
      loft(paint,66,5,lip).name='wheel-lip'
      const liner=(along,ratio)=>{
        const point=lip(along,0)
        point[0]=mix(point[0],side*inside,ratio)
        const ceiling=deckLevel(point[2],Math.abs(point[0])/halfWidth(point[2]))-0.009
        point[1]+=Math.min(0.069*wave(along)**0.57,ceiling-point[1])*ease(ratio/0.061)
        return point
      }
      loft(cavity,66,15,(along,ratio)=>liner(along,ratio**2.35)).name='wheel-liner'
      loft(cavity,66,3,(along,ratio)=>{
        const point=liner(along,1)
        point[1]=mix(0.102,point[1],ratio)
        return point
      }).name='wheel-back'
      for(const edge of [-1,1]){
        const depth=center+arch*edge
        loft(cavity,15,6,(along,ratio)=>{
          const point=flank(side,depth,mix(floor,level,ratio),0.002*ratio)
          point[0]=mix(point[0],side*inside,along**2.35)
          return point
        }).name='wheel-throat'
        wire(paint,[flank(side,depth,floor),flank(side,depth,level)],0.008)
      }
    }
    for(const [start,end,material] of [[-1.222,-1.144,carbon],[-1.144,-0.208,glass],[-0.208,-0.163,black],[-0.163,0.571,paint],[0.571,0.635,black],[1.87,1.914,black],[1.914,2.062,paint]]){
      loft(material,Math.max(3,Math.ceil((end-start)*42)),26,(along,ratio)=>roof(side,mix(start,end,along),ratio))
    }
    if(low)loft(paint,110,25,(along,ratio)=>pillar(side,mix(-1.222,2.062,along),ratio))
    else aperture(loft,paint,(along,ratio)=>[mix(-1.222,2.062,along),ratio],windowUV,(depth,ratio)=>pillar(side,depth,ratio),66,30)
    const pane=(along,height)=>pillar(side,...windowUV(along,height),low?0.006:0)
    loft(glass,66,30,pane)
    for(const boundary of [0,1]){
      strip(black,along=>pane(along,boundary),0.010,44)
      strip(black,along=>pane(boundary,along),0.010,36)
    }
    frames.post(tools,pillar,side,windowUV(0.917,0)[0],endPost,0.044)
    strip(black,ratio=>roof(side,mix(-1.143,-0.207,ratio),1),0.012,28)
    strip(black,ratio=>roof(side,mix(0.63,1.884,ratio),1),0.018,40)
    const sill=(along,across)=>{
      const depth=mix(-0.946,0.925,along),lift=0.148*along**5+0.027*(1-along)**6
      const height=0.099+(0.103+lift)*across+0.022*wave(along)
      return [side*(0.899+0.025*wave(across)+0.023*along**4-0.074*across**4),height,depth]
    }
    loft(paint,54,15,sill)
    strip(carbon,along=>sill(along,0),0.019,32)
    strip(paint,along=>sill(along,0.738),0.006,32)
    const shoulderVent=(along,across)=>pillar(side,mix(0.946+0.257*across,1.773-0.06*across,along),0.21+0.451*(1-0.473*along)*across,0.007)
    loft(carbon,34,8,shoulderVent)
    if(!low){
      for(let bar=1;bar<9;bar++)strip(black,ratio=>shoulderVent(bar/9,ratio),0.006,8)
      const joint=(points,name)=>{
        const outline=new T.CatmullRomCurve3(points.map(([depth,height])=>new T.Vector3(depth,height,0)))
        strip(black,ratio=>{const point=outline.getPoint(ratio);return flank(side,point.x,point.y,0.002)},0.0024,38).name=name
      }
      const left=[-0.585,0.227],right=[0.328,0.261]
      joint([left,[-0.786,0.254],[-0.839,0.396],[-0.816,0.617],[-0.773,belt(-0.773)]],'door-edge')
      joint([right,[0.524,0.341],[0.605,0.492],[0.612,0.665],[0.61,belt(0.61)]],'door-edge')
      joint([left,[-0.116,0.223],right],'door-sill')
      for(const [depth,amount] of [[-0.773,0],[0.61,0.789]]){
        const [station,opening]=windowUV(amount,1),landing=roof(side,station,1)[2]
        strip(black,ratio=>{
          const point=top(side,mix(depth,landing,ease(ratio)),mix(1,reach(station),ratio**1.72))
          point[0]+=0.002*side
          return point
        },0.0024,20).name='door-shoulder'
        strip(black,ratio=>pillar(side,station,mix(1,opening,ratio),0.002),0.0024,10).name='door-frame'
      }
      roadHandle({paint,black,low},tools,flank,side,0.389,0.662,0.148,paint,'recess')
    }
    const stalk=[pillar(side,-0.727,0.844),[side*0.832,0.774,-0.569],[side*0.925,0.862,-0.507]]
    ovalMirror(tools,{parent,silver,low},side,paint,stalk[0],[side*0.958,0.891,-0.518],[side*0.956,0.89,-0.428],[0.116,0.055,0.082],[0.094,0.042],{elbow:stalk[1],support:stalk[2],sweep:0.221})
    wire(carbon,stalk,0.022,18)
  }
  const cover=dark(0x3e535a,0.27,0.115)
  cover.transparent=true;cover.depthWrite=false;cover.opacity=0.32;cover.forceSinglePass=true
  const hatch=(along,across)=>roof(Math.sign(across-0.5),mix(0.635,1.87,along),Math.abs(across*2-1))
  loft(cover,43,40,hatch)
  const bay=(along,across)=>{
    const point=hatch(along,across)
    point[1]-=0.016+0.226*wave(along)**0.62*wave(across)**0.43
    return point
  }
  loft(cavity,43,40,bay)
  if(!low){
    const shield=(along,ratio,rise=0)=>{
      const across=along*2-1
      const leading=.037*across**2+.085*hump(across*3.7)
      const depth=mix(1.515,1.847,ratio)-leading*(1-ease(ratio*4))
      const width=.332+.058*ratio-.034*(1-ratio)**4
      return [across*width,profile(cabinStations,depth,1)-.058-.017*across**2+rise,depth]
    }
    loft(carbon,26,14,shield)
    for(let slot=0;slot<5;slot++){
      loft(cavity,24,2,(along,ratio)=>shield(.12+.76*along,.256+.113*slot+.059*ratio,.003))
      loft(tools.grate,24,2,(along,ratio)=>shield(.12+.76*along,.256+.113*slot+.021*ratio,.003+.004*wave(along)*ratio))
    }
    for(const side of [-1,1]){
      strip(silver,along=>shield(.5+side*.442,.079+.852*along,.003),.003,10)
      for(const ratio of [.164,.878])block(silver,shield(.5+side*.391,ratio,.002),[.013,.008,.011])
    }
  }
  for(const side of [-1,1]){
    strip(carbon,amount=>roof(side,1.87,amount),0.014,22)
    strip(black,amount=>roof(side,0.636,amount),0.012,22)
    const casting=(along,across,rise=0)=>{
      const depth=0.872+along*0.632,roll=Math.abs(across)**3.7
      const bell=1-0.467*(2*along-1)**8
      const level=profile(cabinStations,depth,1)-0.058-0.032*roll-0.041*(1-bell)
      return [side*(0.173+0.105*across*bell),level+rise,depth]
    }
    loft(enamel,48,19,(along,ratio)=>casting(along,2*ratio-1))
    const wall=(along,across,ratio)=>{
      const point=casting(along,across,-0.087*ratio)
      point[0]-=side*across*0.011*ratio
      return point
    }
    for(const edge of [-1,1]){
      loft(enamel,39,6,(along,ratio)=>wall(along,edge,ratio))
      loft(enamel,23,6,(along,ratio)=>wall((edge+1)/2,along*2-1,ratio))
      strip(silver,amount=>casting(0.084+0.832*amount,edge*0.482,0.002),0.0038,26)
    }
    wire(carbon,[[side*0.187,0.948,0.902],[side*0.267,0.946,0.816],[side*0.35,0.926,0.919],[side*0.337,0.873,1.127]],0.042,26)
    if(!low){
      marking(loft,silver,'FERRARI',(along,ratio)=>casting(0.5+side*(along-0.5)*0.576,(0.5-ratio)*0.528,0.002),0.846)
      for(const edge of [-1,1]){
        strip(carbon,amount=>wall(amount,edge,0.47),0.003,27)
        for(const along of [0.105,0.329,0.684,0.895])ellipsoid(silver,casting(along,edge*0.83),[0.005,0.005,0.005])
      }
      for(const depth of [1.028,1.055]){
        const along=(depth-0.919)/0.208
        const center=blend([side*0.35,0.926,0.919],[side*0.337,0.873,1.127],along)
        strip(silver,angle=>[center[0]+0.043*Math.cos(around(angle)),center[1]+0.042*Math.sin(around(angle)),center[2]+0.011*Math.sin(around(angle))],0.004,24)
      }
      for(let cylinder=0;cylinder<4;cylinder++){
        const depth=0.967+cylinder*0.141,level=0.937-0.031*cylinder
        wire(silver,[[side*0.211,level,depth],[side*0.303,level-0.011,depth],[side*0.319,level-0.085,depth]],0.022,12)
        wire(carbon,[[side*0.119,level,depth],[0,level-0.024,depth]],0.029)
        loft(silver,16,3,(angle,along)=>{
          const radius=.029+.002*wave(along)
          return [side*(.048+.009*along),level-.024+.024*(.048+.009*along)/.119+radius*Math.cos(around(angle)),depth+radius*Math.sin(around(angle))]
        })
        wire(black,[[side*0.327,level-0.041,depth],[side*0.373,level-0.023,depth+0.021],[side*0.385,level-0.019,depth+0.054]],0.005,11)
        block(carbon,[side*0.321,level-0.047,depth],[0.055,0.019,0.041]).rotation.z=side*0.391
      }
      wire(carbon,[[side*0.385,0.945,0.969],[side*0.385,0.819,1.491]],0.008)
      wire(black,[[side*.032,.923,.933],[side*.032,.878,1.143],[side*.032,.803,1.448]],.006,10)
      strip(carbon,amount=>roof(side,mix(0.632,1.878,amount),0.927,0.004),0.008,33)
      for(let slat=0;slat<7;slat++)strip(black,amount=>roof(side,0.775+0.122*slat+0.038*amount,mix(0.919,0.996,amount),0.009),0.009,6)
    }
  }
  const meshwork=expandedMesh()
  const clear=dark(0x688291,0.364,0.069)
  clear.transparent=true;clear.depthWrite=false;clear.opacity=0.184;clear.forceSinglePass=true
  for(const side of [-1,1]){
    const pod=(along,ratio,rise=0)=>{
      const depth=mix(-2.293,-1.487,along)+0.066*(ratio-0.22)**2*(1-along)**4-0.052*ratio*along**3
      const center=0.747+0.133*ease(along*1.228)-0.051*(1-along)**4
      const width=(0.069*hump((along-0.226)/0.232)+0.048)*(0.169+0.831*Math.sqrt(1-(1-along)**11))
      return top(side,depth,center+(2*ratio-1)*width,0.006+rise)
    }
    loft(lamp,60,24,pod).name='covered-head-bed'
    tools.border(black,0.0042,pod,42,9)
    const dome=(along,ratio)=>(.031+.066*hump((along-.231)*7))*wave(along)**.357*wave(ratio)**.438
    const projector=(angle,reach,rise=0)=>{
      const east=reach*Math.cos(around(angle)),up=reach*Math.sin(around(angle))
      const along=.245+.079*up,across=.479+.271*east-.052*up
      return pod(along,across,.394*dome(along,across)+.011*up+rise)
    }
    coveredProjector(parent,tools,silver,white,projector,.061)
    if(!low){
      loft(carbon,48,3,(angle,ratio)=>projector(angle,1.085-.083*ratio,-.014+.013*ratio))
      loft(silver,48,2,(angle,ratio)=>projector(angle,1.098-.013*ratio,-.014+.002*wave(ratio)))
      for(let rib=0;rib<6;rib++){
        const along=.063+.014*rib
        loft(carbon,10,2,(across,ratio)=>pod(along+.005*ratio,.24+.52*across,.004+.002*ratio))
      }
    }
    strip(silver,amount=>pod(mix(0.168,0.976,amount),0.861,0.009),0.003,25)
    const duct=(along,ratio)=>top(side,mix(-2.317,-2.081,along),0.466+0.204*along+0.089*along*ratio,0.004)
    loft(meshwork,24,6,duct)
    if(!low){
      loft(carbon,24,2,(along,ratio)=>{
        const point=duct(along,1)
        point[1]+=.007*wave(along)*ratio
        point[0]+=side*.003*ratio
        return point
      })
    }
    for(let diode=0;diode<7;diode++){
      const center=0.377+diode*0.081
      const vane=(along,ratio,rise=0)=>{
        const run=center+0.059*(ratio-.5)+.034*along,across=mix(.141,.879,along)
        const lift=Math.min(.009,.364*dome(run,across))*(.613+.387*wave(ratio))
        return pod(run,across,lift+rise)
      }
      loft(silver,11,7,vane)
      if(!low)loft(carbon,11,2,(along,ratio)=>vane(along,.06*ratio,-.004*(1-ratio)))
      for(const cell of [0.281,0.53,0.84]){
        const point=vane(cell,0.469)
        ellipsoid(lamp,point,[0.009,0.002,0.011],low?7:4)
        ellipsoid(white,vane(cell,0.469,0.003),[0.006,0.002,0.007]).name='covered-daylight'
      }
    }
    loft(clear,60,24,(along,ratio)=>pod(along,ratio,dome(along,ratio))).name='covered-head-cover'
    const slot=(along,across)=>top(side,mix(-1.958,-1.511,along),0.925+0.028*along+0.036*wave(along)*across,0.004)
    loft(cavity,22,5,slot)
    if(!low){
      strip(black,along=>top(side,mix(-2.081,-1.172,along),0.668-0.055*along,0.002),0.002,38)
      strip(black,along=>top(side,-2.317,0.466*along,0.002),0.002,16)
      strip(black,along=>top(side,mix(-1.172,-1.05,along),0.613+0.361*along,0.002),0.002,15)
      strip(black,along=>top(side,mix(-1.488,-1.172,along),mix(0.832,0.613,along),0.002),0.002,15)
    }
  }
  const face=(east,amount,project=0)=>{
    const depth=nose,across=Math.abs(east)/halfWidth(depth)
    const upper=deckLevel(depth,across),level=mix(floor,upper,amount)
    const inset=0.031*wave(amount)+0.026*(1-amount)-0.008*hump((amount-0.841)*8)
    const [width,height,edge]=flank(1,depth,level)
    const crown=0.035*(1-Math.sqrt(1-clamp((amount-0.817)/0.183)**2))
    const fade=1-across**4
    return [Math.sign(east)*width*across,mix(height,level,fade),sweep(depth,across)-project+(edge-sweep(depth,1))*(1-fade)+(inset-0.035+crown)*fade]
  }
  loft(paint,96,31,(across,amount)=>face((across*2-1)*halfWidth(nose),amount))
  const lip=(along,ratio)=>{
    const across=along*2-1,point=face(halfWidth(nose)*across,0)
    point[0]+=across*0.024*ratio
    point[1]-=0.013*ratio
    point[2]-=0.022*ratio
    return point
  }
  loft(carbon,65,4,lip)
  strip(black,along=>lip(along,1),0.007,58)
  for(const side of [-1,1]){
    const edge=(along,ratio)=>{
      const depth=mix(nose,-axle-0.375,along),point=flank(side,depth,floor)
      point[0]+=side*ratio*(0.024-0.013*along)
      point[1]-=0.013*ratio
      point[2]-=0.022*ratio*(1-along)**4
      return point
    }
    loft(carbon,33,5,edge)
    strip(black,along=>edge(along,1),0.007,31)
  }
  const grille=(along,ratio,out=0)=>{
    const amount=Math.abs(along),edge=0.725-0.139*(1-ratio)**2-0.029*ratio**5
    return face(along*edge,mix(0.073+0.062*amount**4,0.764-0.037*amount**3,ratio),0.008+out)
  }
  loft(meshwork,low?86:72,low?21:15,(across,ratio)=>grille(2*across-1,ratio))
  if(!low){
    loft(carbon,72,3,(across,ratio)=>grille(2*across-1,1-.037*ratio,.003+.016*ratio))
    loft(black,72,2,(across,ratio)=>grille(2*across-1,.041*ratio,.016*(1-ratio)))
  }
  strip(carbon,along=>grille(2*along-1,0,0.013),0.016,58)
  strip(black,along=>grille(2*along-1,1,0.004),0.007,58)
  for(const side of [-1,1]){
    const vane=(along,across)=>{
      const ratio=0.219+0.433*(1-ease(along*3.47))+wave(across)*0.126-0.061*across
      return grille(side*mix(0.189+across*0.069,0.994,along),ratio,0.009+0.038*across)
    }
    loft(carbon,38,10,vane)
    strip(carbon,amount=>vane(amount,1),0.009,31)
    strip(paint,amount=>grille(side,amount,0.008),0.015,30)
    if(!low){
      loft(carbon,27,3,(along,ratio)=>grille(side*(.998-.035*ratio),along,.003+.017*ratio))
      loft(black,38,3,(along,ratio)=>{
        const point=vane(along,1)
        point[1]-=.017*wave(along)**.4*ratio
        point[2]+=.022*ratio
        return point
      })
      for(const position of [.33,.62,.88]){
        loft(carbon,2,12,(across,ratio)=>grille(side*(position+.009*across),.046+.885*ratio,.003+.002*wave(across)))
      }
      loft(black,23,11,(along,ratio)=>grille(side*along*(0.239+0.061*wave(ratio)),ratio,0.007+0.01*wave(ratio)))
    }
  }
  const crest=block(yellow,top(1,-2.233,0,0.005),[0.047,0.006,0.077]);crest.rotation.x=-0.422
  const contour=[
    [0.108,-0.146],[0.176,-0.091],[0.278,-0.044],[0.357,-0.02],[0.392,0.003],
    [0.416,0.009],[0.526,0.014],[0.564,0.02],[0.581,0.018],[0.606,0.001],
    [0.724,-0.024],[0.799,-0.027],[0.818,-0.006],[0.862,0]
  ]
  const fascia=(across,level,push=0)=>{
    const distance=Math.abs(across),ratio=distance/halfWidth(tail),weight=1-ratio**4
    const kink=0.043*ratio**3*hump((level-0.395)*13)
    const shelf=0.057*ease((level-0.382)/0.043)*ease((0.566-level)/0.029)*ease((0.298+0.485*(level-0.391)-distance)/0.068)
    const depth=profile(contour,level-kink,1)-shelf-0.038*ease((0.358-level)*23)*ease((0.213-distance)*23)
    const [width,height,edge]=flank(1,tail,level)
    const corner=ease((ratio-0.746)/0.254)*ease((0.689-level)/0.35)
    const round=0.086*corner*(1-ratio)**0.48
    return [Math.sign(across)*(width*ratio+round),mix(height,level,weight),sweep(tail,ratio)+depth*weight+push+(edge-sweep(tail,1))*(1-weight)]
  }
  loft(paint,144,91,(along,ratio)=>{
    const across=2*along-1
    return fascia(halfWidth(tail)*across,mix(floor,deckLevel(tail,Math.abs(across)),ratio))
  }).userData.rearPanel=true
  function expandedMesh(){
    const material=dark(0x323336,0.61,0.32)
    material.grille={expanded:true}
    material.customProgramCacheKey=()=> 'italia-expanded-mesh'
    material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 weave;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      weave=vec2(position.x+position.y*1.26,position.x-position.y*1.26)*105.;`)
    shader.fragmentShader='varying vec2 weave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 pitch=fwidth(weave);
      vec2 walls=abs(fract(weave)-.5);
      vec2 gaps=smoothstep(.095-.44*pitch,.095+.44*pitch,walls);
      float openArea=mix(gaps.x*gaps.y,.656,smoothstep(.28,1.2,max(pitch.x,pitch.y)));
      diffuseColor.rgb*=1.-.962*openArea;`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor*=1.-openArea;
      roughnessFactor+=.61*openArea;`)
    }
    return material
  }
  const ruby=dark(0xab0311,0.21,0.107)
  const pane=dark(0xf33834,0.06,0.088)
  pane.transparent=true;pane.opacity=0.239;pane.depthWrite=false;pane.forceSinglePass=true
  const frost=dark(0xece5d6,0.469,0.144)
  const lipHeight=distance=>0.149+0.088*ease((distance-0.166)/0.073)-0.099*ease((distance-0.411)/0.214)
  const ramp=(across,along)=>{
    const distance=Math.abs(across),level=lipHeight(distance)
    const point=fascia(across,level,0.029)
    point[1]=mix(0.072,level,along**2)
    point[2]-=0.385*(1-along)
    return point
  }
  loft(carbon,120,23,(across,along)=>ramp((2*across-1)*0.696,along))
  loft(carbon,120,8,(across,ratio)=>{
    const east=(2*across-1)*0.696,point=ramp(east,1)
    return blend(point,fascia(east,floor,0.006),ratio)
  })
  for(const side of [-1,1]){
    const exit=(along,height,push=0)=>{
      const inner=0.319+0.11*(1-height)+0.059*(1-height)**9
      const outer=0.838-0.082*(1-height)**5
      const level=mix(0.659+0.018*(1-along)**5+0.025*along**6,0.803-0.025*along**2,height)
      return fascia(side*mix(inner,outer,along),level,0.006+push)
    }
    loft(meshwork,48,16,exit)
    tools.border(carbon,0.004,exit,42,11)
    if(!low){
      loft(black,42,2,(along,ratio)=>exit(along,1-.094*ratio,.004+.011*ratio*wave(along)))
      loft(carbon,42,2,(along,ratio)=>exit(along,.074*ratio,.003+.009*ratio*wave(along)))
      loft(carbon,3,12,(along,ratio)=>exit(.031*along,ratio,.004+.011*along*wave(ratio)))
    }
    for(const edge of [0,1]){
      loft(paint,44,6,(along,ratio)=>exit(along,edge+(2*edge-1)*0.057*ratio,0.009*wave(ratio)))
    }
    strip(black,along=>fascia(side*0.319*along,0.803,0.002),0.002,19)
    strip(black,along=>top(side,mix(1.865,tail,along),0.560+0.05*along,0.002),0.0025,17)
    const surround=(along,ratio,push=0)=>{
      const edge=mix(0.209+0.083*ratio+0.015*ratio**6,0.71-0.033*ratio**2+0.013*wave(ratio),along)
      const top=0.283+0.083*along-0.017*(1-along)**6
      return fascia(side*edge,mix(lipHeight(edge),top,ratio),0.009+push)
    }
    loft(meshwork,63,18,surround)
    tools.border(carbon,0.006,surround,44,14)
    strip(carbon,along=>surround(along,0,0.019),0.012,55)
    const reflector=(along,ratio,push=0)=>surround(mix(0.762-0.101*ratio+0.011*(1-ratio)**4,0.959,along),mix(0.534+0.025*(1-along)**4,0.921,ratio),0.01+push)
    loft(ruby,23,11,reflector)
    tools.border(carbon,0.004,reflector,18,9)
    if(!low)for(let stripe=1;stripe<9;stripe++)strip(enamel,along=>reflector(along,stripe/9,0.002),0.0015,11)
    for(const distance of [0.252,0.392,0.531]){
      const fin=(along,ratio,thickness)=>{
        const point=ramp(side*(distance-0.038*(1-along)+thickness),0.218+0.773*along)
        point[1]=mix(point[1]+0.005,0.067+0.018*along**6,ratio)
        point[2]+=0.023*along**2*(1-ratio**4)
        return point
      }
      for(const edge of [-1,1])loft(carbon,23,7,(along,ratio)=>fin(along,ratio,0.0026*edge))
      strip(carbon,ratio=>fin(1,ratio,0),0.003,12)
      strip(carbon,along=>fin(along,1,0),0.003,19)
    }
    italiaLight({loft,strip,side,paint,black,enamel,ruby,red,pane,silver,frost,low})
  }
  const housing=(along,ratio,push=0)=>{
    const arc=around(along),radius=0.072*ratio
    const oval=value=>Math.sign(value)*Math.abs(value)**0.619
    return fascia(radius*2.478*oval(Math.cos(arc)),0.249+radius*oval(Math.sin(arc)),0.008+push)
  }
  loft(meshwork,72,15,housing)
  strip(carbon,along=>housing(along,1),0.005,65)
  const tempered=dark(0xa18c76,0.791,0.245)
  for(const index of [-1,0,1]){
    const size=index===0?0.044:0.048
    const depth=2.137-.007*Math.abs(index)
    tools.outlet([index*.11,.249,depth],size,size,silver,[tempered,silver],.192)
    if(!low){
      const throat=(angle,radius,offset)=>[index*.11+size*radius*Math.cos(around(angle)),.249+size*radius*Math.sin(around(angle)),depth+offset]
      loft(tempered,48,3,(angle,ratio)=>throat(angle,.812-.05*ratio,-.011-.007*ratio))
      loft(carbon,48,2,(angle,ratio)=>throat(angle,.762-.024*ratio,-.018-.007*ratio))
      for(let notch=0;notch<24;notch++){
        loft(cavity,3,2,(along,ratio)=>throat((notch+.18+.64*along)/24,.799-.023*ratio,-.012-.003*ratio))
      }
    }
  }
  block(black,[0,0.477,2.115],[0.462,0.118,0.009])
  block(carbon,[0,0.477,2.121],[0.451,0.107,0.003])
  if(!low){
    marking(loft,frost,'458',(along,ratio)=>[-0.183+0.222*along-0.022*ratio,0.51-0.031*ratio,2.124],1.182)
    marking(loft,frost,'ITALIA',(along,ratio)=>[-0.027+0.223*along-0.017*ratio,0.469-0.021*ratio,2.124],1.134)
    for(const side of [-1,1])ellipsoid(silver,[side*0.214,0.477,2.123],[0.004,0.004,0.002])
  }
  strip(red,along=>fascia(mix(-0.204,0.204,along),0.853,0.004),0.005,23)
  if(!low){
    windscreenArms(parent,car,roof,-1.144,-0.208,0,.635)
    roadScreen(tools,roof,-1.144,-0.208,false,false)
    italiaCabin(tools,{black,silver,yellow,enamel,white,roof,pillar})
  }
}

function italiaLight({loft,strip,side,paint,black,enamel,ruby,red,pane,silver,frost,low}){
  const lens=(angle,radius,reach=0)=>{
    const east=radius*Math.cos(around(angle)),rise=radius*Math.sin(around(angle))
    return [side*(0.736+east),0.769+rise,2.105+reach-0.265*east-0.039*rise]
  }
  const ring=(material,outer,inner,start,end,bulge=0)=>loft(material,76,bulge?7:1,(along,ratio)=>lens(along,mix(outer,inner,ratio),mix(start,end,ratio)+bulge*wave(ratio)))
  loft(paint,78,14,(along,ratio)=>{
    const point=lens(along,0.099+0.022*ratio,0.002-0.184*ratio)
    point[1]-=0.063*ratio**2
    point[0]+=side*0.007*ratio
    return point
  })
  ring(paint,0.099,0.094,0.002,0.005,0.001)
  ring(black,0.094,0.09,0.005,0.006)
  ring(ruby,0.09,0.054,0.006,0.013,0.003)
  ring(red,0.083,0.061,0.011,0.014,0.002)
  ring(enamel,0.058,0.054,0.013,0.016)
  ring(silver,0.054,0.024,0.016,0.01)
  ring(frost,0.024,0,0.01,0.019,0.002)
  if(low)return
  loft(silver,120,4,(along,ratio)=>lens(along,mix(0.021,0.052,ratio),0.011+0.006*ratio+0.003*wave(30*along)**2))
  ring(black,0.091,0.089,0.009,0.012)
  ring(ruby,0.089,0.085,0.012,0.016)
  ring(enamel,0.059,0.056,0.017,0.02)
  ring(silver,0.056,0.053,0.02,0.018)
  ring(silver,0.022,0.018,0.015,0.02)
  ring(frost,0.018,0.009,0.02,0.021)
  ring(silver,0.009,0,0.021,0.024)
  for(const radius of [0.025,0.043,0.051])strip(frost,along=>lens(along,radius,0.019),0.0013,65)
  for(let section=0;section<24;section++){
    const cell=(along,ratio,push=0)=>lens((section+0.074+0.852*along)/24,0.059+0.026*ratio,0.0157+0.003*wave(along)*wave(ratio)+push)
    loft(ruby,5,5,cell)
    loft(red,6,6,(along,ratio)=>cell(0.064+0.872*along,0.088+0.824*ratio,0.0007))
    loft(frost,4,2,(along,ratio)=>cell(0.252+0.5*along,0.742+0.046*ratio,0.0012))
    loft(enamel,2,3,(along,ratio)=>cell(.011+.068*along,.063+.874*ratio,.0011))
    loft(frost,4,4,(along,ratio)=>lens((section+0.15+0.7*along)/24,0.032+0.009*ratio,0.018+0.002*wave(along)))
  }
  ring(pane,0.091,0.053,0.008,0.021,0.009)
}

function italiaCabin(kit,{black,silver,yellow,enamel,white,roof,pillar}){
  const {carbon,inlet,lens,grate,grid,trim,border,line,path,oval,block}=kit
  const leather=steel(0x994a2a,0.07,0.598),suede=steel(0x252123,0.049,0.772),seam=steel(0xedb485,0.063,0.503)
  const seatStations=[
    [0.262,0.227,0.118,0.133],[0.42,0.228,0.157,0.145],[0.56,0.217,0.194,0.107],
    [0.695,0.233,0.216,0.089],[0.783,0.218,0.241,0.072],[0.842,0.142,0.267,0.047],
    [0.956,0.124,0.312,0.039],[1.028,0.107,0.339,0.021],[1.047,0.041,0.346,0.008]
  ]
  block(inlet,[0,0.179,-0.084],[1.391,0.045,1.445])
  for(const side of [-1,1]){
    const door=(along,ratio)=>{
      const depth=mix(cowl,firewall,along)
      const point=blend([side*0.661,0.193,depth],pillar(side,depth,1,-0.011),ratio)
      point[0]-=side*(0.012*wave(ratio)+0.069*wave(along)*hump((ratio-0.61)*12));return point
    }
    grid(leather,36,22,door)
    for(const edge of [0,1])grid(inlet,12,7,(along,ratio)=>{
      const point=door(edge,ratio);point[0]*=along;return point
    })
    grid(suede,24,11,(along,ratio)=>{
      const point=pillar(side,firewall,ratio);point[0]*=along
      point[1]+=0.044*(1-ratio)*(1-0.65*along**2-0.35*along**6);return point
    })
    trim(suede,0.019,along=>door(along,0.944),32)
    trim(seam,0.0018,along=>door(along,0.873),31)
    trim(carbon,0.017,along=>door(0.194+0.519*along,0.611),24)
    trim(silver,0.009,along=>door(0.253+0.273*along,0.687+0.088*wave(along)),14)
    const center=side*0.343
    const seat=(along,ratio,lift=0)=>{
      const span=along*2-1,level=mix(0.262,1.047,ratio)
      return [center+span*profile(seatStations,level,1),level,profile(seatStations,level,2)-span**4*profile(seatStations,level,3)-lift]
    }
    grid(carbon,32,42,seat);border(carbon,0.012,seat,22,36)
    for(const [bottom,top,width] of [[0.074,0.251,0.299],[0.264,0.409,0.307],[0.421,0.542,0.311],[0.553,0.661,0.321],[0.769,0.968,0.424]]){
      const insert=(along,ratio)=>seat(0.5+width*(2*along-1)*(0.924+0.076*wave(ratio)),mix(bottom,top,ratio),0.016+0.036*wave(along)*wave(ratio))
      grid(leather,14,12,insert);border(leather,0.009,insert,9,7)
    }
    for(const edge of [-1,1]){
      const bolster=(along,ratio)=>seat(0.5+edge*(0.323+0.149*along),0.068+0.609*ratio,0.014+0.044*wave(along)*wave(ratio))
      grid(leather,9,21,bolster);border(suede,0.008,bolster,7,16)
      trim(seam,0.002,ratio=>bolster(0.731,ratio),21)
      const slot=(along,ratio)=>seat(0.5+edge*(0.067+0.279*along),0.692+0.048*ratio+0.014*wave(along),0.012)
      grid(inlet,11,6,slot);border(grate,0.005,slot,9,5)
    }
    const base=(along,ratio)=>[center+0.224*(2*along-1),0.261+0.078*ratio+0.115*(2*along-1)**4,0.126-0.419*ratio]
    grid(leather,24,14,base);border(carbon,0.012,base,19,12)
    trim(seam,0.0024,along=>base(along,0.916),21)
    const belt=(along,ratio)=>[side*(0.603+0.048*along-0.499*ratio),0.903-0.567*ratio,0.313-0.382*ratio-0.134*wave(ratio)]
    grid(inlet,4,24,belt);trim(grate,0.002,ratio=>belt(0.14,ratio),21)
    block(silver,belt(0.5,1),[0.039,0.042,0.026])
  }
  const dash=(along,ratio)=>{
    const span=2*along-1
    return [0.694*span,0.676+0.063*wave(ratio)+0.047*hump((span+0.481)*4.331),-0.789+0.358*ratio-0.068*span**4]
  }
  grid(suede,52,16,dash)
  grid(leather,52,8,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.154*ratio;point[2]-=0.079*ratio;return point
  })
  trim(grate,0.012,along=>dash(along,1),44)
  trim(seam,0.0022,along=>dash(along,0.951),44)
  for(const center of [-0.626,-0.079,0.062,0.605]){
    const depth=Math.abs(center)>0.5?-0.461:-0.415
    const vent=(around,size)=>[center+size*Math.sin(2*Math.PI*around),0.667+size*Math.cos(2*Math.PI*around),depth]
    oval(inlet,vent(0,0),[0.057,0.057,0.013]);trim(silver,0.006,around=>vent(around,0.056),31)
    for(let slat=0;slat<6;slat++){
      const start=vent(slat/6,0.009),end=vent(slat/6+0.056,0.049)
      start[2]+=0.012;end[2]+=0.012;line(grate,0.003,start,end)
    }
  }
  oval(suede,[-0.343,0.726,-0.477],[0.206,0.093,0.096])
  block(lens,[-0.343,0.712,-0.389],[0.31,0.093,0.031])
  const dial=(ratio,radius)=>[-0.343+radius*Math.sin(around(ratio)),0.715+radius*Math.cos(around(ratio)),-0.345]
  oval(yellow,[-0.343,0.715,-0.36],[0.068,0.068,0.014]);trim(silver,0.005,ratio=>dial(ratio,0.068),38)
  for(let mark=-12;mark<=12;mark++)line(black,0.0014,dial(mark/32,0.059),dial(mark/32,mark%3===0?0.046:0.053))
  kit.pointer(enamel,dial(0,0),0.048)
  const hub=[-0.343,0.624,-0.257]
  const wheel=ratio=>{
    const angle=around(ratio),level=Math.max(-0.853,Math.cos(angle))
    return [hub[0]+0.169*Math.sin(angle),hub[1]+0.165*level,hub[2]-0.042*level]
  }
  line(black,0.041,hub,[-0.343,0.556,-0.51])
  for(const side of [-1,1])path(silver,0.013,[[-0.343+side*0.119,0.538,-0.29],[-0.343+side*0.137,0.636,-0.318],[-0.343+side*0.092,0.753,-0.354]],15)
  const finishWheel=kit.steering(hub,0.042/0.165)
  oval(carbon,hub,[0.071,0.063,0.041])
  trim(carbon,0.017,wheel,57);oval(yellow,[-0.343,0.624,-0.219],[0.02,0.02,0.005])
  for(const side of [-1,1]){
    trim(suede,0.019,ratio=>wheel(side*(0.147+0.194*ratio)),19)
    line(carbon,0.021,hub,wheel(side*0.243));line(grate,0.011,hub,wheel(side*0.45))
    oval(enamel,[-0.343+side*0.105,0.613,-0.236],[0.021,0.021,0.014])
  }
  kit.lights(34,index=>{const point=wheel(index*0.034/(2*Math.PI));point[2]+=0.017;return point},0.0023)
  finishWheel()
  block(carbon,[0,0.319,-0.043],[0.157,0.227,0.825])
  block(leather,[0,0.438,0.136],[0.141,0.033,0.312])
  for(let index=0;index<3;index++)oval(silver,[0,0.44,-0.11-0.066*index],[0.021,0.011,0.021])
  line(black,0.008,roof(1,-0.21,0,-0.017),[0,1.034,-0.38]);oval(black,[0,1.034,-0.38],[0.117,0.034,0.014]);oval(silver,[0,1.034,-0.371],[0.111,0.029,0.009])
}
