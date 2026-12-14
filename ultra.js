import * as T from 'three'
import {aperture,coachTools,mirrorMount,rearWing,roadInterior,windscreenArms} from './coachkit.js'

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
  [0.246,1.460,0.582],[0.527,1.446,0.587],[0.882,1.388,0.581],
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
  if(chassis){chassis.scale.z=0.929;chassis.scale.x=0.715;chassis.position.y=0.143}
  const nose=body[0][0],tail=body.at(-1)[0],axle=car.base/2,floor=0.122
  const steel=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const carbon=steel(0x21242a,0.46,0.259),inlet=steel(0x040508,0.03,0.892),lens=steel(0x263746,0.568,0.135),stripe=steel(0x383d43,0.58,0.241)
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
    add(material,geometry)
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
  const pillar=(side,depth,ratio,push=0)=>{
    const start=roof(side,depth,1),end=cap(side,start[2],0.881-0.088*ease((depth-1.075)/0.788))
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
  if(!low){
    const {color,opacity,roughness,metalness}=interior.glazing
    Object.assign(glass,{transparent:true,depthWrite:false,forceSinglePass:true,opacity,roughness,metalness})
    glass.color.set(color)
    interior.fit(coachTools(config),roof,pillar)
    windscreenArms(parent,car,roof,-1.118,-0.268)
  }
  for(const side of [-1,1]){
    grid(paint,192,49,(along,amount)=>{
      const depth=mix(nose,tail,along)
      return cap(side,depth,mix(interior.opening(depth),1,1-(1-amount)**1.56))
    })
    for(const [start,end] of [[nose,-axle-arches[0].size],[-axle+arches[0].size,axle-arches[1].size],[axle+arches[1].size,tail]]){
      grid(paint,Math.ceil((end-start)*45),31,(along,ratio)=>{
        const depth=mix(start,end,along)
        return wall(side,depth,mix(deck(depth,1),floor,ratio))
      })
    }
    for(const {center,level,size} of arches){
      const arc=(along,ratio=0,push=0)=>wall(side,center-(size+ratio)*Math.cos(along*Math.PI),level+(size+ratio)*wave(along),push)
      grid(paint,58,12,(along,ratio)=>{
        const depth=center-size*Math.cos(along*Math.PI)
        return wall(side,depth,mix(level+size*wave(along),deck(depth,1),ratio))
      })
      grid(paint,58,8,(along,ratio)=>arc(along,0.032*ratio,0.002+0.005*wave(ratio)))
      grid(inlet,58,2,(along,ratio)=>{
        const point=arc(along);point[0]=mix(point[0],0.519*side,ratio);return point
      })
      grid(inlet,58,2,(along,ratio)=>[0.519*side,mix(floor,level+size*wave(along),ratio),center-size*Math.cos(along*Math.PI)])
      for(const edge of [-1,1]){
        const depth=center+size*edge
        grid(inlet,3,7,(along,ratio)=>{
          const point=wall(side,depth,mix(floor,level,ratio));point[0]=mix(point[0],0.519*side,along);return point
        })
        trim(paint,0.007,ratio=>wall(side,depth,mix(floor,level,ratio)),12)
      }
    }
    for(const [start,end,material] of [[-1.204,-1.118,carbon],[-1.118,-0.268,glass],[-0.268,-0.19,black],[-0.19,0.982,carbon],[0.982,1.026,black],[1.026,2.022,glass],[2.022,2.174,paint]]){
      grid(material,Math.max(4,Math.ceil((end-start)*41)),23,(along,ratio)=>roof(side,mix(start,end,along),ratio))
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
    for(const depth of [0.164,1.113]){
      grid(black,6,24,(along,ratio)=>{
        const back=depth>1,point=depth+(along-0.5)*(back?0.042:0.078)+ratio*(back?0.181:0.076)
        return pillar(side,point,mix(back?0.173:0.057,back?0.813:0.976,ratio),0.014)
      })
    }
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
    mirrorMount(parent,side,stem,[side*1.013,0.997,-0.629],[side*1.018,0.996,-0.551],0.089,0.044,{support:[side*0.986,0.973,-0.617]})
    line(black,0.026,stem,[side*0.986,0.973,-0.617])
    oval(carbon,[side*1.013,0.997,-0.629],[0.114,0.058,0.084]).rotation.y=-side*0.146
    oval(silver,[side*1.018,0.996,-0.576],[0.089,0.044,0.025]).rotation.y=-side*0.146
    if(!low){
      trim(white,0.004,along=>[side*(1.034+0.084*along),1.001,-0.704+0.041*along**2],13)
      for(const seam of [-0.877,0.239,1.174]){
        const segment=ratio=>seam-(seam<0?0.056:seam>1?0.193:0.045)*wave(ratio*0.73)-0.03*ratio**3
        trim(black,0.0027,ratio=>wall(side,segment(ratio),mix(deck(segment(ratio),1),0.174,ratio),0.001),43)
        trim(black,0.0027,ratio=>cap(side,seam,1-0.126*ratio,0.001),16)
      }
      for(const depth of [0.022,0.959]){
        const height=0.795+depth*0.032
        trim(black,0.015,along=>wall(side,depth+0.158*along,height+0.009*along,0.001),11)
        trim(paint,0.011,along=>wall(side,depth+0.006+0.146*along,height+0.009*along,0.008),11)
      }
      for(let heater=0;heater<11;heater++)trim(stripe,0.001,along=>roof(side,1.129+heater*0.075,along*0.927,0.002),13)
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
    grid(paint,88,38,(along,ratio)=>{
      const across=2*along-1
      return face(end,across,mix(deck(depth,Math.abs(across)),floor+(end>0?0.132*tunnel(across):0),ratio))
    })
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
    grid(inlet,41,15,openingPoint)
    for(const edge of [0,1]){
      trim(carbon,0.01,along=>openingPoint(along,edge,0.004),30)
      trim(carbon,0.009,ratio=>openingPoint(edge,ratio,0.004),19)
    }
    if(!low){
      const count=Math.max(3,Math.ceil(Math.abs(left(0.5)-right(0.5))*34))
      for(let index=1;index<count;index++)trim(black,0.0022,ratio=>openingPoint(index/count,ratio,0.003),10)
      for(let row=1;row<8;row++)trim(black,0.002,along=>openingPoint(along,row/8,0.004),21)
    }
    return openingPoint
  }
  const mouth=opening(-1,ratio=>-0.611+0.147*ratio,ratio=>0.611-0.147*ratio,along=>0.132+0.013*wave(along),along=>0.413-0.042*wave(along))
  trim(carbon,0.021,along=>mouth(along,0.381,0.018),31)
  plate(black,[0,0.354,-2.551],[0.423,0.114,0.012])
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
    for(const edge of [0,1]){
      trim(black,0.007,along=>lamp(along,edge),39)
      trim(black,0.007,ratio=>lamp(edge,ratio),17)
    }
    const blade=(across,level)=>lamp(0.084+0.258*level+0.156*across+0.028*wave(across),0.053+0.883*across,0.012)
    for(const level of [0,1])trim(white,0.009,amount=>blade(amount,level),25)
    trim(white,0.007,along=>lamp(0.116+0.79*along,0.045+0.084*along,0.012),29)
    trim(white,0.007,along=>lamp(0.273+0.638*along,0.947-0.047*along,0.012),29)
    for(const offset of [0.31,0.651]){
      const beam=lamp(0.572,offset,0.011)
      oval(silver,beam,[0.037,0.014,0.044]).rotation.x=-0.511
      oval(lens,[beam[0],beam[1]+0.006,beam[2]-0.004],[0.029,0.013,0.035]).rotation.x=-0.511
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
  oval(carbon,[0,1.407,-0.226],[0.163,0.047,0.123])
  oval(lens,[0,1.413,-0.294],[0.136,0.026,0.075])
  oval(silver,[0,0.638,-2.38],[0.035,0.009,0.039]).rotation.x=-0.318
  const tailLamp=(along,ratio,rise=0)=>{
    const across=along*2-1,outer=ease((Math.abs(across)-0.559)/0.422)
    return face(1,across,0.784-0.059*outer+ratio*(0.061+0.05*outer),0.011+rise)
  }
  grid(lens,98,12,tailLamp)
  for(const ratio of [0.105,0.912])trim(red,0.009,along=>tailLamp(along,ratio,0.007),77)
  for(const side of [-1,1]){
    const tip=(along,ratio)=>wall(side,mix(2.201,tail,along),0.792-0.067*along+ratio*(0.011+0.093*along),0.008)
    grid(lens,32,7,tip)
    grid(lens,5,9,(along,ratio)=>blend(tip(1,ratio),tailLamp(0.5+0.5*side,ratio),along))
    for(const ratio of [0.109,0.917])line(red,0.008,tip(1,ratio),tailLamp(0.5+0.5*side,ratio,0.006))
    for(const ratio of [0.112,0.919])trim(red,0.007,along=>tip(along,ratio),25)
    trim(red,0.008,ratio=>tailLamp(0.5+0.497*side,ratio,0.008),11)
    const wing=(along,ratio)=>{
      const depth=2.122+0.275*along+0.093*ratio,level=1.016+0.094*ratio+0.038*along
      return [side*(0.402+0.043*ratio),level,depth]
    }
    grid(carbon,13,7,wing)
    for(const boundary of [0,1])trim(black,0.009,along=>wing(along,boundary),15)
    trim(black,0.019,ratio=>wing(0.776,ratio),12)
    if(!low)for(let segment=0;segment<24;segment++){
      const along=0.5+side*(0.255+segment*0.01)
      trim(red,0.002,ratio=>tailLamp(along,0.185+0.61*ratio,0.007),5)
    }
  }
  const airfoil=(along,ratio)=>{
    const across=2*along-1,angle=Math.PI*2*ratio,depth=0.5-0.5*Math.cos(angle)
    return [0.842*across,1.097+0.054*depth+0.021*across**4-0.014*wave(depth)+0.013*Math.sin(angle),2.216+0.211*depth+0.071*across**2]
  }
  grid(carbon,53,28,airfoil)
  trim(black,0.006,along=>airfoil(along,0.5),45)
  for(const edge of [0,1])grid(black,28,2,(along,ratio)=>blend(airfoil(edge,along),airfoil(edge,1-along),ratio))
  plate(black,[0,0.526,2.544],[0.475,0.156,0.014])
  plate(carbon,[0,0.526,2.553],[0.458,0.142,0.009])
  if(!low){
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
  const moving=rearWing(parent,pivot,0.157)
  moving(()=>{
    for(const edge of [0,1]){
      grid(carbon,40,11,(along,ratio)=>ramp(along,ratio,edge))
      grid(black,13,2,(along,ratio)=>ramp(edge,along,ratio))
    }
    trim(stripe,0.007,along=>ramp(along,1,0.5),42)
    for(const center of [0.158,0.4,0.6,0.842]){
      const vane=(along,ratio)=>{
        const point=ramp(center,along)
        point[1]+=ratio*(0.021+0.027*along)
        point[2]-=ratio*0.032*along
        return point
      }
      grid(carbon,13,3,vane)
      trim(stripe,0.004,ratio=>vane(1,ratio),4)
      if(!low)trim(black,0.004,along=>vane(along,1),13)
    }
  })
  for(const side of [-1,1]){
    trim(red,0.009,along=>face(1,side*mix(0.719,0.944,along),0.451+0.019*along,0.012),17)
    grid(black,11,9,(along,ratio)=>blend([side*mix(0.39,0.446,along),0.092,mix(pivot[2],2.533,along)],blend([side*0.521,0.282,pivot[2]],diffuser(0.5+side*0.29,0),along),ratio))
    for(const center of [0.674,0.917]){
      const fin=(along,ratio)=>{
        const point=diffuser(0.5+side*center*0.5,ratio*0.952)
        point[2]+=mix(-0.379,0.009*(1-ratio),along)
        point[1]-=0.024*along*(1-ratio)
        return point
      }
      grid(black,7,13,fin)
      trim(stripe,0.009,ratio=>fin(1,ratio),12)
    }
  }
}
