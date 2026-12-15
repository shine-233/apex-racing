import * as T from 'three'
import {aperture,coachTools,honeycomb,marking,ovalMirror,rearWing,roadDoors,roadHandle,roadInterior,roadScreen,sillTray,windscreenArms,roadDuct,coupeWing,lampGlass,lampHousing,wrappedTail,serviceCover} from './coachkit.js'

const mix=(start,end,ratio)=>start+(end-start)*ratio
const ease=value=>{const ratio=Math.max(0,Math.min(1,value));return ratio*ratio*(3-2*ratio)}
const hump=value=>Math.exp(-value*value)
const wave=ratio=>Math.sin(ratio*Math.PI)
const blend=(first,last,ratio)=>first.map((value,index)=>mix(value,last[index],ratio))
const vec=position=>new T.Vector3(...position)
const body=[
  [-2.498,0.782,0.544,0.597,0.069],[-2.441,0.823,0.598,0.659,0.084],
  [-2.289,0.903,0.646,0.743,0.087],[-2.065,0.951,0.683,0.827,0.103],
  [-1.844,0.976,0.724,0.879,0.098],[-1.5,0.982,0.784,0.937,0.094],
  [-1.212,0.969,0.821,0.931,0.088],[-0.928,0.946,0.858,0.910,0.071],
  [-0.664,0.941,0.883,0.906,0.068],[-0.131,0.944,0.889,0.921,0.071],
  [0.342,0.945,0.903,0.936,0.076],[0.774,0.950,0.918,0.960,0.073],
  [1.148,0.971,0.920,0.988,0.089],[1.501,0.984,0.934,1.029,0.093],
  [1.871,0.968,0.981,1.022,0.104],[2.181,0.945,1.021,1.001,0.096],
  [2.384,0.907,1.023,0.981,0.111],[2.517,0.866,0.997,0.949,0.131]
]
const cabin=[
  [-1.204,0.817,0.704],[-1.002,0.939,0.675],[-0.733,1.113,0.641],
  [-0.477,1.284,0.611],[-0.268,1.378,0.596],[-0.073,1.429,0.581],
  [0.246,1.4646,0.582],[0.527,1.446,0.587],[0.882,1.388,0.581],
  [1.218,1.297,0.576],[1.547,1.189,0.578],[1.853,1.093,0.605],
  [2.077,1.032,0.626],[2.174,1.006,0.649]
]

function at(stations,depth,key){
  let index=0
  while(index<stations.length-2&&stations[index+1][0]<depth)index++
  const start=stations[index],end=stations[index+1],prev=stations[Math.max(0,index-1)],next=stations[Math.min(index+2,stations.length-1)]
  const span=end[0]-start[0],ratio=Math.max(0,Math.min(1,(depth-start[0])/span))
  const before=(end[key]-prev[key])/(end[0]-prev[0]),after=(next[key]-start[key])/(next[0]-start[0])
  return mix(start[key],end[key],ease(ratio))+span*ratio*(1-ratio)*mix(before,-after,ratio)
}

export function ultra(config){
  const {parent,car,paint,black,glass,silver,red,white,radius,low}=config
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>4)
  const inside=0.519
  if(chassis){chassis.scale.z=0.929;chassis.scale.x=2*inside/chassis.geometry.parameters.width;chassis.position.y=0.143}
  const nose=body[0][0],tail=body.at(-1)[0],axle=car.base/2,floor=0.122
  const steel=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const carbon=steel(0x21242a,0.46,0.259),inlet=steel(0x040508,0.03,0.892),lens=steel(0x263746,0.568,0.135),stripe=steel(0x383d43,0.58,0.241)
  const ruby=steel(0x79091c,0.318,0.166),netting=low?inlet:honeycomb(61)
  const tools=coachTools(config)
  const clear=low?null:lampGlass(0xe4f1ff,.137),garnet=low?null:lampGlass(0xc41c36,.165)
  const add=(material,geometry)=>{const mesh=new T.Mesh(geometry,material);parent.add(mesh);return mesh}
  const grid=(material,width,height,project)=>{
    const cols=low?Math.max(1,Math.round(width*0.342)):width,rows=low?Math.max(1,Math.round(height*0.329)):height
    const positions=new Float32Array(3*(cols+1)*(rows+1)),indices=[]
    for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
      const index=row*(cols+1)+col,prev=index-cols-1
      positions.set(project(col/cols,row/rows),index*3)
      if(row&&col)indices.push(prev-1,prev,index,index,index-1,prev-1)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals()
    return add(material,geometry)
  }
  const trim=(material,gauge,project,detail=24)=>{
    const count=low?Math.max(3,Math.round(detail/3)):detail
    const path=new T.CatmullRomCurve3(Array.from({length:count+1},(_,index)=>vec(project(index/count))))
    add(material,new T.TubeGeometry(path,count,gauge,low?4:gauge<0.006?5:8,false))
  }
  const line=(material,gauge,start,end)=>add(material,new T.TubeGeometry(new T.LineCurve3(vec(start),vec(end)),1,gauge,low?4:7,false))
  const oval=(material,center,size)=>{
    const mesh=add(material,new T.SphereGeometry(1,low?11:26,low?6:14));mesh.position.set(...center);mesh.scale.set(...size);return mesh
  }
  const plate=(material,center,size)=>{
    const mesh=add(material,new T.BoxGeometry(...size));mesh.position.set(...center);return mesh
  }
  const widthAt=depth=>at(body,depth,1)
  const sweep=(depth,ratio)=>depth+(0.148*ratio**2+0.102*ratio**8)*ease((-depth-1.914)/0.584)-(0.103*ratio**2+0.068*ratio**6)*ease((depth-1.941)/0.576)
  const deck=(depth,ratio)=>{
    const rise=ease((ratio-0.406)/0.388),drop=1-Math.sqrt(1-Math.min(1,Math.max(0,(ratio-0.797)/0.203))**2)
    const ridge=0.479+0.169*ease((depth+2.217)/1.074)
    const crease=(0.012*hump((ratio-ridge)*26)-0.009*hump((ratio-ridge+0.05)*20))*hump((depth+1.658)/0.61)
    return mix(at(body,depth,2),at(body,depth,3),rise)-drop*at(body,depth,4)-0.008*ratio**2+crease
  }
  const cap=(side,depth,ratio,up=0)=>[side*widthAt(depth)*ratio,deck(depth,ratio)+up,sweep(depth,ratio)]
  config.parent.userData.bonnet={nose,cap}
  const wall=(side,depth,level,push=0)=>{
    const belt=deck(depth,1),ratio=Math.max(0,Math.min(1,(belt-level)/(belt-floor)))
    const arch=hump((Math.abs(depth)-axle)/0.432),door=hump(depth/1.163)
    const scoop=0.044*hump((level-0.423-0.086*depth)/0.129)+0.017*hump((level-0.699-0.037*depth)/0.115)
    const rib=0.019*hump((level-0.279-0.042*depth)/0.048)+0.016*hump((level-0.551-0.092*depth)/0.084)
    const edge=widthAt(depth)-0.074*ratio**2+0.062*arch*ratio**2+door*(rib-scoop)*ease(ratio*6.2)
    return [side*(edge+push),level,sweep(depth,1)]
  }
  const roof=(side,depth,ratio,rise=0)=>{
    const reach=at(cabin,depth,2),level=at(cabin,depth,1)
    const warp=0.224*hump((depth+1.167)*1.974)-0.102*hump((depth-1.753)*1.872)
    return [side*ratio*reach,level-(0.039*ratio**2+0.024*ratio**7)*ease((2.229-depth)*2.5)+rise,depth+ratio**2*warp]
  }
  const reach=depth=>0.881-0.088*ease((depth-1.075)/0.788)
  const pillar=(side,depth,ratio,push=0)=>{
    const start=roof(side,depth,1),end=cap(side,start[2],reach(depth))
    const point=blend(start,end,ratio)
    point[0]+=side*(push+0.024*wave(ratio));point[1]+=0.014*wave(ratio)
    return point
  }
  const arches=[-1,1].map((end,index)=>{
    const level=car.wheels?.[index]?.[2]??radius
    return {center:end*axle,level,size:level+0.038}
  })
  const windowUV=(along,ratio)=>{
    const front=-0.21-0.839*ratio+0.028*ratio**9,end=0.835+0.937*Math.sin(ratio*1.257)-0.107*ratio**12
    const depth=mix(front,end,along),lower=0.967-0.301*ease((depth-0.871)/0.766)
    return [depth,mix(0.064,lower,ratio)]
  }
  const interior=roadInterior(config,windowUV,68,27)
  const doorJoints=roadDoors(config,tools,{cap,wall,deck,arches,roof,pillar,reach,windowUV})
  if(!low){
    const {color,opacity,roughness,metalness}=interior.glazing
    Object.assign(glass,{transparent:true,depthWrite:false,forceSinglePass:true,opacity,roughness,metalness})
    glass.color.set(color)
    interior.fit(tools,roof,pillar)
    roadScreen(tools,roof,-1.118,-0.268)
    roadScreen(tools,roof,2.022,1.026,true)
    windscreenArms(parent,car,roof,-1.118,-0.268,0,1.026)
  }
  for(const side of [-1,1]){
    grid(paint,192,49,(along,amount)=>{
      const depth=mix(nose,tail,along)
      return cap(side,depth,mix(interior.opening(depth),1,1-(1-amount)**1.56))
    }).name='coach-deck'
    for(const [start,end] of [[nose,-axle-arches[0].size],[-axle+arches[0].size,axle-arches[1].size],[axle+arches[1].size,tail]]){
      const panel=grid(paint,Math.ceil((end-start)*45),31,(along,ratio)=>{
        const depth=mix(start,end,along)
        return wall(side,depth,mix(deck(depth,1),floor,ratio))
      })
      if(end===tail)panel.userData.servicePanel=true
    }
    sillTray(tools,carbon,tools.grate,side,wall,floor,-axle+arches[0].size,axle-arches[1].size,low)
    for(const {center,level,size} of arches){
      const height=(along,ratio=0)=>level+(size+ratio)*wave(along)+(center<0?0.014*ease(wave(along)/0.65):0)
      const spread=along=>center<0?0.009*ease(wave(along)/0.55)*ease((1-wave(along))/0.16):0
      const arc=(along,ratio=0,push=0)=>wall(side,center-(size+ratio)*Math.cos(along*Math.PI),height(along,ratio),push+spread(along))
      grid(paint,62,12,(along,ratio)=>{
        const depth=center-size*Math.cos(along*Math.PI)
        return wall(side,depth,mix(height(along),deck(depth,1),ratio),spread(along)*(1-ease(ratio)))
      }).name='wheel-fender'
      const lip=(along,ratio)=>arc(along,0.032*ratio,0.002+0.005*wave(ratio))
      grid(paint,62,8,lip).name='wheel-lip'
      const lining=(along,ratio)=>{
        const point=lip(along,0)
        point[0]=mix(point[0],inside*side,ratio)
        const ceiling=deck(point[2],Math.abs(point[0])/widthAt(point[2]))-0.009
        point[1]+=Math.min(0.069*wave(along)**0.57,ceiling-point[1])*ease(ratio/0.022)
        return point
      }
      grid(inlet,62,15,(along,ratio)=>lining(along,ratio**2.35)).name='wheel-liner'
      grid(inlet,62,2,(along,ratio)=>{
        const point=lining(along,1)
        point[1]=mix(floor,point[1],ratio)
        return point
      }).name='wheel-back'
      for(const edge of [-1,1]){
        const depth=center+size*edge
        grid(inlet,15,7,(along,ratio)=>{
          const point=wall(side,depth,mix(floor,level,ratio),0.002*ratio);point[0]=mix(point[0],inside*side,along**2.35);return point
        }).name='wheel-throat'
        trim(paint,0.007,ratio=>wall(side,depth,mix(floor,level,ratio)),12)
      }
    }
    for(const [start,end,material] of [[-1.204,-1.118,carbon],[-1.118,-0.268,glass],[-0.268,-0.19,black],[-0.19,0.982,carbon],[0.982,1.026,black],[1.026,2.022,glass],[2.022,2.174,paint]]){
      const panel=grid(material,Math.max(4,Math.ceil((end-start)*41)),23,(along,ratio)=>roof(side,mix(start,end,along),ratio))
      if(start<-.061&&end>-.349)panel.name='ultra-roof'
    }
    const boundary=(along,ratio)=>[mix(-1.204,2.174,along),ratio]
    if(low)grid(paint,115,18,(along,ratio)=>pillar(side,...boundary(along,ratio)))
    else aperture(grid,paint,boundary,windowUV,(depth,ratio)=>pillar(side,depth,ratio),68,27)
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,68,27,window)
    for(const edge of [0,1]){
      trim(black,0.012,along=>window(along,edge),46)
      trim(black,0.012,ratio=>window(edge,ratio),28)
    }
    interior.post(tools,pillar,side,0.164,0.24,0.078)
    interior.post(tools,pillar,side,1.113,1.294,0.042)
    trim(paint,0.016,along=>roof(side,mix(-1.071,1.939,along),0.992,0.002),52)
    trim(black,0.007,along=>roof(side,mix(-1.044,1.933,along),0.951,0.004),51)
    const skirt=(along,ratio)=>{
      const depth=mix(-axle+arches[0].size,axle-arches[1].size,along),edge=0.021*(2*along-1)**4
      return [side*(0.877+0.082*ratio+edge),0.151+edge+0.054*along**5-0.041*ratio-0.017*wave(ratio),depth]
    }
    grid(carbon,51,9,skirt)
    grid(black,51,6,(along,ratio)=>{
      const point=skirt(along,1)
      return blend(point,wall(side,point[2],point[1]+0.077),ratio)
    })
    trim(carbon,0.012,along=>skirt(along,1),38)
    trim(paint,0.005,along=>skirt(along,0.961),38)
    const stem=pillar(side,-0.715,0.913,0.01)
    ovalMirror(tools,config,side,carbon,stem,[side*1.013,0.997,-0.629],[side*1.018,0.996,-0.551],[0.114,0.058,0.084],[0.089,0.044],{support:[side*0.986,0.973,-0.617],sweep:0.146,signal:white})
    line(black,0.026,stem,[side*0.986,0.973,-0.617])
    if(!low){
      const sill=depth=>skirt((depth+axle-arches[0].size)/(2*axle-arches[0].size-arches[1].size),1)[1]+0.087
      doorJoints(side,sill,[[-0.949,-0.877,-1.021,-0.038],[0.175,0.239,0.24,-0.033],[0.972,1.174,1.294,-0.096]])
      for(const depth of [0.002,0.902])roadHandle(config,tools,wall,side,depth,0.795+depth*0.032,0.158,paint,'recess')
      const sensor=(around,radius,push=0)=>wall(side,-0.816+0.047*radius*Math.cos(2*Math.PI*around),0.798+0.024*radius*Math.sin(2*Math.PI*around),0.006+push)
      grid(carbon,30,6,sensor);trim(black,0.003,around=>sensor(around,1),31)
      oval(lens,sensor(0,0,0.007),[0.006,0.013,0.014])
      if(side===-1)serviceCover({...tools,wall},paint,side,1.984,.798,.104,.071,.591)
    }
  }
  const face=(end,across,level,extension=0)=>{
    const depth=end<0?nose:tail,upper=deck(depth,Math.abs(across)),width=wall(1,depth,level)[0]
    const relief=end<0?0.042*hump((level-0.438)/0.098)-0.022*hump((level-0.262)/0.093):0.025*hump((level-0.576)/0.126)-0.054*hump((level-0.207)/0.097)
    return [across*width,level,sweep(depth,across)+end*(extension+relief*(1-across**4)*ease((upper-level)/0.079))]
  }
  const tunnel=across=>ease((0.661-Math.abs(across))/0.116)
  for(const end of [-1,1]){
    const depth=end<0?nose:tail
    const panel=grid(paint,88,38,(along,ratio)=>{
      const across=2*along-1
      return face(end,across,mix(deck(depth,Math.abs(across)),floor+(end>0?0.132*tunnel(across):0),ratio))
    })
    panel.userData[end>0?'rearPanel':'frontPanel']=true
    const splitter=(along,ratio)=>{
      const across=2*along-1,point=face(end,across,floor+(end>0?0.132*tunnel(across):0))
      point[0]+=0.064*across*ratio;point[1]-=0.03*ratio;point[2]+=end*ratio*(end<0?0.06:0.059)
      return point
    }
    grid(carbon,69,7,splitter)
    trim(black,0.012,along=>splitter(along,1),47)
    for(const side of [-1,1]){
      const sill=(along,ratio)=>{
        const depth=mix(end<0?nose:tail,end*(axle+arches[end<0?0:1].size),along)
        const point=wall(side,depth,floor,ratio*(0.064-0.054*along))
        point[1]-=0.03*ratio;point[2]+=end*ratio*(end<0?0.06:0.059)*(1-along)**5
        return point
      }
      grid(carbon,39,7,sill)
      trim(black,0.012,along=>sill(along,1),22)
    }
  }
  function opening(end,left,right,bottom,upper){
    const openingPoint=(along,ratio,extra=0)=>face(end,mix(left(ratio),right(ratio),along),mix(bottom(along),upper(along),ratio),0.009+extra)
    roadDuct(tools,netting,openingPoint,41,15,.026,.033,.041,carbon,stripe)
    return openingPoint
  }
  const mouth=opening(-1,ratio=>-0.611+0.147*ratio,ratio=>0.611-0.147*ratio,along=>0.132+0.013*wave(along),along=>0.413-0.042*wave(along))
  trim(carbon,0.021,along=>mouth(along,0.381,0.018),31)
  plate(black,[0,0.354,-2.551],[0.423,0.114,0.012])
  if(!low){
    marking(grid,silver,'SU7 ULTRA',(along,ratio)=>[0.327*(0.5-along),0.385-0.061*ratio,-2.559],0.806)
    for(const side of [-1,1])oval(stripe,[side*0.189,0.352,-2.558],[0.005,0.005,0.003])
  }
  for(const side of [-1,1]){
    const sideIntake=opening(-1,ratio=>side*(0.656-0.185*ratio),ratio=>side*(0.916+0.057*ratio),along=>0.134+0.018*along,along=>0.392+0.082*along)
    const vane=(along,ratio)=>sideIntake(mix(0.099,1,along),0.199+0.537*along**3+0.131*ratio,0.005+0.032*ratio)
    grid(carbon,28,7,vane)
    trim(black,0.01,along=>vane(along,1),25)
    const sideBlade=(along,ratio)=>wall(side,mix(nose+0.049,-axle-arches[0].size-0.007,along),0.121+0.081*along+0.062*ratio+0.099*along**5,0.011+0.027*ratio)
    grid(carbon,31,8,sideBlade)
    trim(black,0.011,along=>sideBlade(along,1),29)
    const lamp=(along,ratio,rise=0)=>{
      const depth=-2.465+0.468*along+0.061*(1-ratio)**3
      const width=0.16*(0.407+0.624*wave(along)**0.577)*(1-0.593*along**4)
      return cap(side,depth,0.741+0.131*along+(2*ratio-1)*width,rise+0.006)
    }
    grid(lens,45,16,lamp)
    if(!low){
      const cover=(along,ratio)=>lamp(along,ratio,.003+.029*ease(along/.164)+.006*wave(ratio)*wave(along))
      lampHousing(tools,'ultra-head',62,26,clear,cover,(along,ratio)=>lamp(along,ratio,-.021),{frame:stripe,bead:.0025})
    }
    for(const edge of [0,1]){
      trim(black,0.007,along=>lamp(along,edge),39)
      trim(black,0.007,ratio=>lamp(edge,ratio),17)
    }
    const blade=(across,level)=>lamp(0.084+0.258*level+0.156*across+0.028*wave(across),0.053+0.883*across,0.012)
    for(const level of [0,1])trim(white,0.009,amount=>blade(amount,level),25)
    trim(white,0.007,along=>lamp(0.116+0.79*along,0.045+0.084*along,0.012),29)
    trim(white,0.007,along=>lamp(0.273+0.638*along,0.947-0.047*along,0.012),29)
    for(const offset of [0.31,0.651]){
      const optic=(angle,radius,lift=0)=>lamp(0.637+0.087*radius*Math.cos(angle*2*Math.PI),offset+0.127*radius*Math.sin(angle*2*Math.PI),0.011+lift)
      tools.headlamp(optic,white,false,low?0:.014)
    }
    for(const [width,size] of [[0.013,0.076],[0.101,0.012]]){
      grid(stripe,58,4,(along,ratio)=>{
        const depth=mix(-2.442,-1.139,along)
        return cap(side,depth,(width+size*ratio)*(0.91+along*0.09),0.003)
      })
      grid(stripe,21,4,(along,ratio)=>cap(side,mix(2.024,2.513,along),width+size*ratio,0.003))
    }
    const archVent=(along,ratio)=>wall(side,mix(-1.095,-0.961,along)+0.046*ratio,0.461+ratio*0.313+0.027*along,0.005)
    grid(carbon,13,15,archVent)
    for(let slot=1;slot<6;slot++)trim(inlet,0.007,along=>archVent(0.071+along*0.863,slot/6),8)
    if(!low){
      trim(black,0.0025,along=>cap(side,mix(-2.364,-1.132,along),0.446+0.157*along,0.002),38)
      trim(black,0.0025,along=>cap(side,-2.364,0.446*along,0.002),17)
      const park=face(-1,side*0.374,0.464,0.005)
      oval(carbon,park,[0.016,0.016,0.006])
    }
  }
  const pod=(angle,rise)=>{
    const bearing=(angle-.5)*2*Math.PI
    const east=Math.sin(bearing),forward=Math.cos(bearing)
    const lateral=Math.sign(east)*Math.abs(east)**.694,front=Math.sign(forward)*Math.abs(forward)**.792
    const depth=-.208-.145*front
    const point=roof(east<0?-1:1,depth,.173*Math.abs(lateral)/at(cabin,depth,2),-.006)
    return blend(point,[.148*lateral,1.451-.006*front-.007*lateral**2,-.211-.115*front],rise)
  }
  {
    tools.grid(carbon,80,12,pod).name='ultra-pod'
    tools.grid(carbon,80,12,(angle,radius)=>{
      const crown=blend([0,1.459,-.193],pod(angle,1),radius)
      crown[1]+=.002*wave(radius)
      return crown
    }).name='ultra-crown'
    const sensor=(along,ratio,push=0)=>{
      const angle=.5+.304*(along-.5)
      const point=pod(angle,.458+.438*ratio)
      point[2]-=.004+push
      return point
    }
    tools.grid(lens,46,9,sensor).name='ultra-window'
    tools.border(stripe,.0027,sensor,46,9)
    if(!low){
      const cover=(along,ratio)=>sensor(along,ratio,.006+.004*wave(along)*wave(ratio))
      lampHousing(tools,'ultra-pod',46,9,clear,cover,(along,ratio)=>sensor(along,ratio,-.01),{bead:.0015,frame:stripe})
      for(const station of [.202,.305,.431,.569,.695,.798]){
        const optic=(angle,ratio,lift=0)=>sensor(station+.02*ratio*Math.cos(2*Math.PI*angle),.483+.249*ratio*Math.sin(2*Math.PI*angle),.002+lift)
        tools.grid(inlet,20,4,optic)
        tools.trim(stripe,.0009,angle=>optic(angle,1),22)
        tools.grid(lens,20,5,(angle,ratio)=>optic(angle,ratio*.846,.002*(1-ratio**2)))
      }
    }
  }
  const crestDepth=-2.393
  const crest=(east,depth,lift)=>cap(east<0?-1:1,crestDepth+depth,Math.abs(east)/widthAt(crestDepth+depth),lift)
  const rim=angle=>{
    const cosine=Math.cos(angle*2*Math.PI),sine=Math.sin(angle*2*Math.PI)
    return crest(0.036*Math.sign(cosine)*Math.abs(cosine)**0.625,0.036*Math.sign(sine)*Math.abs(sine)**0.625,0.008)
  }
  grid(carbon,17,17,(along,ratio)=>crest((along-0.5)*0.064,(ratio-0.5)*0.064,0.006))
  trim(silver,0.002,rim,38)
  if(!low)marking(grid,silver,'MI',(along,ratio)=>crest((0.5-along)*0.047,(0.5-ratio)*0.031,0.01))
  const tailLamp=(along,ratio,rise=0)=>{
    const across=along*2-1,outer=ease((Math.abs(across)-0.559)/0.422)
    return face(1,across*.986,0.784-0.059*outer+ratio*(0.061+0.05*outer),0.011+rise)
  }
  for(const edge of [0,1])trim(carbon,0.004,along=>tailLamp(along,edge),81)
  const airfoil=(along,depth)=>{
    const across=2*along-1
    return [.842*across,1.101+.054*depth+.021*across**4-.005*wave(depth),2.216+.211*depth+.071*across**2]
  }
  coupeWing({...tools,cap,widthAt},config,airfoil,{span:.842,tip:.008,camber:.018,post:.445,base:.402,chord:[.059,.953],depth:[2.179,2.402]})
  trim(black,.004,along=>airfoil(along,1),52)
  for(const side of [-1,1]){
    const tip=(along,ratio,push=0)=>wall(side,mix(2.201,tail,along),.792-.067*along+ratio*(.022+.082*along),.008+push)
    const lamp=(along,ratio,push=0)=>tailLamp(.5+side*.5*along,ratio,push)
    wrappedTail(tools,{lamp,sideLamp:tip,ruby,red,garnet,frame:stripe,inner:.804,outer:.804,secondary:.171})
    trim(red,.008,ratio=>lamp(.994,.171+.633*ratio,.009),11)
    if(!low){
      const edge=.5+.5*side
      trim(stripe,.003,along=>airfoil(edge,along),34)
      for(const station of [.197,.763])oval(stripe,airfoil(edge,station),[.004,.005,.006])
      for(let index=0;index<21;index++){
        const station=0.059+0.043*index
        trim(red,0.0014,ratio=>tip(station,0.231+0.503*ratio,.005),6)
      }
      const tag=(along,ratio)=>face(1,side*0.746+0.178*(along-0.5+0.059*(1-ratio)),0.646-0.038*ratio,0.012)
      if(side>0)marking(grid,carbon,'SU7 ULTRA',tag,1.026)
    }
    if(!low)for(let segment=0;segment<24;segment++){
      const along=0.5+side*(0.255+segment*0.01)
      trim(red,0.002,ratio=>tailLamp(along,0.185+0.61*ratio,0.007),5)
    }
  }
  plate(black,[0,0.526,2.544],[0.475,0.156,0.014])
  plate(carbon,[0,0.526,2.553],[0.458,0.142,0.009])
  if(!low){
    for(const side of [-1,1]){
      oval(stripe,[side*0.194,0.529,2.558],[0.006,0.006,0.003])
      const seam=ratio=>face(1,side*(0.626-0.059*ratio),0.447+0.282*ratio,0.003)
      trim(carbon,0.002,seam,25)
      for(const offset of [0.366,0.928])trim(stripe,0.002,around=>face(1,side*offset+0.015*Math.cos(Math.PI*2*around),0.514+0.012*Math.sin(Math.PI*2*around),0.004),21)
    }
    oval(carbon,face(1,0,0.638,0.019),[0.031,0.017,0.012])
    oval(lens,face(1,0,0.637,0.029),[0.012,0.012,0.008])
    const letters=[[[0,0],[5,6]],[[0,6],[5,0]],[[8,0],[8,6]],[[11,0],[13.5,6],[16,0]],[[12,2],[15,2]],[[19,0],[23,0],[23,6],[19,6],[19,0]],[[26,0],[26,6],[29,2],[32,6],[32,0]],[[35,0],[35,6]]]
    for(const stroke of letters)for(let index=1;index<stroke.length;index++){
      const project=([east,up])=>face(1,(east-17.5)*0.015,0.693+up*0.008,0.006)
      line(silver,0.004,project(stroke[index-1]),project(stroke[index]))
    }
    const plateMark=[[[5,6],[0,6],[0,3],[5,3],[5,0],[0,0]],[[7,6],[7,0],[12,0],[12,6]],[[14,6],[19,6],[16,0]]]
    for(const stroke of plateMark)for(let index=1;index<stroke.length;index++){
      const project=([east,up])=>[(east-9.5+0.21*up)*0.013,0.494+up*0.011,2.56]
      line(silver,0.005,project(stroke[index-1]),project(stroke[index]))
    }
  }
  const diffuser=(along,ratio)=>{
    const across=2*along-1
    return face(1,across,mix(0.105+0.132*tunnel(across),0.351+0.092*across**4,ratio),0.014+(1-ratio)**2*0.048)
  }
  grid(carbon,84,17,diffuser)
  trim(black,0.014,along=>diffuser(along,1),59)
  const pivot=[0,0.103,2.294]
  const ramp=(along,ratio,under=0)=>{
    const across=along*2-1
    return [across*mix(0.372,0.431,ratio),pivot[1]+0.056*ratio**1.5+0.004*across**2-0.009*under,pivot[2]+ratio*(0.267-0.033*across**2)]
  }
  grid(inlet,48,4,(along,ratio)=>[0.521*(2*along-1),mix(0.093,0.282,ratio),pivot[2]-0.008])
  grid(black,48,6,(along,ratio)=>blend([0.521*(2*along-1),0.282,pivot[2]-0.008],diffuser(0.169+0.662*along,0),ratio))
  line(stripe,0.012,[-0.491,pivot[1],pivot[2]],[0.491,pivot[1],pivot[2]])
  const shell=(name,finish,cols,rows,surface)=>{
    for(const edge of [0,1]){
      tools.grid(finish,cols,rows,(along,ratio)=>surface(along,ratio,edge)).name=name+'-skin'
      tools.grid(stripe,cols,4,(along,reach)=>surface(along,edge,reach)).name=name+'-edge'
      tools.grid(stripe,4,rows,(reach,ratio)=>surface(edge,ratio,reach)).name=name+'-tip'
    }
  }
  const moving=rearWing(parent,pivot,0.157)
  moving(()=>{
    shell('ultra-ramp',carbon,48,20,ramp)
    trim(stripe,0.007,along=>ramp(along,1,0.5),42)
    for(const center of [0.158,0.4,0.6,0.842]){
      const vane=(along,ratio,reach)=>{
        const point=ramp(center+(2*reach-1)*(.005+.003*wave(along)),along)
        point[0]+=.005*ratio*wave(along)*Math.sign(center-.5)
        point[1]+=ratio*(0.021+0.027*along)
        point[2]-=ratio*0.032*along
        return point
      }
      shell('ultra-moving-vane',carbon,20,8,vane)
    }
  })
  for(const side of [-1,1]){
    trim(red,0.009,along=>face(1,side*mix(0.719,0.944,along),0.451+0.019*along,0.012),17)
    grid(black,11,9,(along,ratio)=>blend([side*mix(0.39,0.446,along),0.092,mix(pivot[2],2.533,along)],blend([side*0.521,0.282,pivot[2]],diffuser(0.5+side*0.29,0),along),ratio))
    for(const center of [0.674,0.917]){
      const fin=(along,ratio,reach)=>{
        const point=diffuser(.5+(side*center+(2*reach-1)*(.008+.003*wave(along)))*.5,ratio*.952)
        point[0]+=side*.013*wave(along)*ratio
        point[2]+=mix(-0.379,0.009*(1-ratio),along)
        point[1]-=0.024*along*(1-ratio)
        return point
      }
      shell('ultra-fixed-vane',carbon,17,20,fin)
    }
  }
}
