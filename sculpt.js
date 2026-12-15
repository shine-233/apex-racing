import * as T from 'three'
import {gt3} from './gt3.js'
import {italia} from './italia.js'
import {ultra} from './ultra.js'
import {chiron} from './chiron.js'
import {nismo} from './nismo.js'
import {roadster,streetDriver} from './roadster.js'
import {revuelto} from './revuelto.js'
import {supra} from './supra.js'
import {nsxr} from './nsxr.js'
import {touring} from './touring.js'
import {hatch} from './hatch.js'
import {gtforty} from './gtforty.js'
import {hybrid} from './hybrids.js'
import {mclaren} from './mclaren.js'
import {huayra} from './huayra.js'
import {nevera} from './nevera.js'
import {jesko} from './jesko.js'
import {senna} from './senna.js'
import {maranello} from './maranello.js'
import {kurzheck} from './kurzheck.js'
import {fastback} from './fastbacks.js'
import {compact} from './compacts.js'
import {suv} from './suv.js'
import {epnine} from './epnine.js'
import {sedan} from './sedans.js'
import {valkyrie} from './valkyrie.js'
import {amgone} from './amgone.js'
import {gtclass} from './gtclass.js'
import {rally} from './rally.js'
import {prototypes} from './prototypes.js'
import {historicFormula} from './historicFormula.js'
import {silhouette} from './silhouettes.js'
import {volt} from './volt.js'

const specialist={
  0:volt,
  3:historicFormula,5:historicFormula,
  46:sedan,50:epnine,51:sedan,52:suv,53:suv,54:suv,55:compact,58:compact,59:compact,
  12:kurzheck,14:maranello,48:fastback,49:fastback,
  15:gtclass,16:gtclass,17:gtclass,18:gtclass,19:gtclass,20:gtclass,21:gtclass,22:gtclass,
  40:rally,41:rally,42:rally,43:rally,
  6:prototypes,7:prototypes,8:prototypes,9:prototypes,10:prototypes,11:prototypes,
  23:valkyrie,24:amgone,
  13:gtforty,25:senna,26:jesko,27:chiron,28:hybrid,29:hybrid,30:huayra,31:mclaren,32:nevera,33:gt3,
  34:italia,35:revuelto,36:nismo,37:supra,38:nsxr,39:roadster,44:touring,45:touring,
  47:ultra,56:hatch,57:hatch,60:gt3,61:gt3
}
export const hasSpecialBody=id=>Object.hasOwn(specialist,id)

const vector=(...values)=>new T.Vector3(...values)
const smooth=value=>{const ratio=Math.min(1,Math.max(0,value));return ratio*ratio*(3-2*ratio)}
function spline(keys,position){
  const end=keys.findIndex(key=>key[0]>position)
  if(end<0)return keys.at(-1)[1]
  if(!end)return keys[0][1]
  const start=keys[end-1],finish=keys[end],before=keys[Math.max(0,end-2)],after=keys[Math.min(keys.length-1,end+1)]
  const span=finish[0]-start[0],ratio=(position-start[0])/span
  const slopeA=(finish[1]-before[1])/(finish[0]-before[0])*span
  const slopeB=(after[1]-start[1])/(after[0]-start[0])*span
  return start[1]+(finish[1]-start[1])*smooth(ratio)+ratio*(1-ratio)*((1-ratio)*slopeA-ratio*slopeB)
}
export function sculpt({parent,car,paint,black,glass,silver,red,white,radius,low}){
  const first=parent.children.length
  const config={parent,car,paint,black,glass,silver,red,white,radius,low}
  const builder=hasSpecialBody(car.id)?specialist[car.id]:coachwork
  builder(config)
  if(!low&&parent.userData.steeringWheel&&!parent.userData.helmet)streetDriver(config)
  if(builder===gt3)return fitFenders(parent,car)
  if(builder===historicFormula)return
  const fixed=car.base/2+(car.wheels?.[1]?.[2]??radius)+0.089
  const ends=[],bounds=new T.Box3(),box=new T.Box3()
  const references=new Map()
  parent.traverse(mesh=>{
    if(mesh.isMesh)references.set(mesh.geometry,(references.get(mesh.geometry)??0)+1)
  })
  for(const mesh of parent.children.slice(first)){
    if(!mesh.isMesh)continue
    mesh.updateMatrix()
    let geometry=mesh.geometry
    geometry.computeBoundingBox()
    box.copy(geometry.boundingBox).applyMatrix4(mesh.matrix)
    if(box.min.z>=-fixed&&box.max.z<=fixed)continue
    if(references.get(geometry)>1){
      references.set(geometry,references.get(geometry)-1)
      mesh.geometry=geometry=geometry.clone()
    }
    geometry.applyMatrix4(mesh.matrix)
    mesh.position.setScalar(0);mesh.rotation.set(0,0,0);mesh.scale.setScalar(1);mesh.updateMatrix()
    bounds.union(geometry.boundingBox);ends.push(geometry)
  }
  const overhang=car.length/2-fixed
  const forward=overhang/(-bounds.min.z-fixed),rear=overhang/(bounds.max.z-fixed)
  parent.userData.bonnet={...parent.userData.bonnet,fixed,forward,rear}
  parent.userData.rearWiper?.fit()
  fitOverhang(ends,fixed,forward,rear)
  fitFenders(parent,car)
  parent.userData.cornerAero?.mount(parent.userData.bonnet)
  parent.userData.mountWing?.(fixed,rear)
  parent.userData.activeWing?.update(0,0)
}

function deckEdges(parent){
  const shoulders=[[],[]],point=new T.Vector3()
  for(const mesh of parent.children){
    if(mesh.name!=='coach-deck'&&mesh.name!=='gt3-deck')continue
    const {index,attributes:{position,normal}}=mesh.geometry,stride=index.array[2]-1
    for(let col=0;col<stride;col++){
      if(position.getX(col)!==0||Math.abs(normal.getX(col))>.36)continue
      point.set(0,normal.getY(col),normal.getZ(col)).normalize()
      normal.setXYZ(col,0,point.y,point.z)
    }
    mesh.updateMatrix()
    if(mesh.userData.midDeck)continue
    const matrix=new T.Matrix3().getNormalMatrix(mesh.matrix)
    const inverse=matrix.clone().invert()
    for(let col=position.count-stride;col<position.count;col++){
      point.fromBufferAttribute(position,col).applyMatrix4(mesh.matrix)
      const direction=new T.Vector3().fromBufferAttribute(normal,col).applyNormalMatrix(matrix)
      shoulders[Number(point.x>0)].push({point:point.clone(),direction,normal,col,inverse})
    }
  }
  for(const [side,points] of shoulders.entries()){
    points.sort((left,right)=>left.point.z-right.point.z)
    shoulders[side]=points.filter((entry,index)=>!index||entry.point.z>points[index-1].point.z)
  }
  return shoulders
}

function fitFenders(parent,car){
  const shoulders=deckEdges(parent),reversed=[33,34,60,61].includes(car.id)
  const point=new T.Vector3(),target=new T.Vector3(),back=new T.Matrix4()
  for(const mesh of parent.children){
    if(mesh.name!=='wheel-fender')continue
    const {index,attributes:{position}}=mesh.geometry,stride=index.array[2]-1
    const rim=reversed?0:position.count-stride,rows=position.count/stride-1
    mesh.updateMatrix()
    back.copy(mesh.matrix).invert()
    const top=Array.from({length:stride},(_,col)=>new T.Vector3().fromBufferAttribute(position,rim+col).applyMatrix4(mesh.matrix))
    const edge=shoulders[Number(top[0].x>0)]
    const knots=edge.filter(({point})=>point.z>top[0].z&&point.z<top.at(-1).z)
    const depths=[top[0].z]
    const joints=[]
    let cursor=1,previous=0
    const anchor=(column,depth)=>{
      for(let index=previous+1;index<column;index++){
        const progress=(top[index].z-top[previous].z)/(top[column].z-top[previous].z)
        depths[index]=depths[previous]+(depth-depths[previous])*progress
      }
      depths[column]=depth
      previous=column
    }
    for(const [index,entry] of knots.entries()){
      const knot=entry.point
      const last=stride-1-(knots.length-index)
      while(cursor<last&&top[cursor].z+top[cursor+1].z<2*knot.z)cursor++
      joints.push({entry,index:rim+cursor})
      anchor(cursor++,knot.z)
    }
    anchor(stride-1,top.at(-1).z)
    const sections=[]
    let segment=1
    for(const [col,depth] of depths.entries()){
      while(segment<edge.length-1&&edge[segment].point.z<depth)segment++
      const start=edge[segment-1],end=edge[segment]
      const ratio=(depth-start.point.z)/(end.point.z-start.point.z)
      if(ratio!==0&&ratio!==1)sections.push({start,end,ratio,col})
      target.lerpVectors(start.point,end.point,ratio).applyMatrix4(back)
      target.sub(point.fromBufferAttribute(position,rim+col))
      for(let row=0;row<rows*.44;row++){
        const vertex=rim+col+(reversed?1:-1)*row*stride
        point.fromBufferAttribute(position,vertex).addScaledVector(target,1-smooth(row/(rows*.44)))
        position.setXYZ(vertex,point.x,point.y,point.z)
      }
    }
    mesh.geometry.computeVertexNormals()
    mesh.geometry.computeBoundingBox()
    const normal=mesh.geometry.attributes.normal,matrix=new T.Matrix3().getNormalMatrix(mesh.matrix)
    const inverse=matrix.clone().invert(),sign=reversed?1:-1
    for(const {entry,index} of joints){
      point.fromBufferAttribute(normal,index).applyNormalMatrix(matrix).multiplyScalar(sign)
      const weight=smooth((point.dot(entry.direction)-.52)/.168)*.5
      if(!weight)continue
      target.lerpVectors(entry.direction,point,weight).normalize()
      point.lerp(entry.direction,weight).applyNormalMatrix(inverse).multiplyScalar(sign)
      normal.setXYZ(index,point.x,point.y,point.z)
      entry.direction.copy(target)
      target.applyNormalMatrix(entry.inverse)
      entry.normal.setXYZ(entry.col,target.x,target.y,target.z)
    }
    for(const {start,end,ratio,col} of sections){
      target.lerpVectors(start.direction,end.direction,ratio).applyNormalMatrix(inverse).multiplyScalar(sign)
      point.fromBufferAttribute(normal,rim+col)
      point.lerp(target,smooth((point.dot(target)-.623)/.169)).normalize()
      normal.setXYZ(rim+col,point.x,point.y,point.z)
    }
  }
}

export function fitOverhang(geometries,fixed,forward,rear=1){
  const normal=new T.Vector3()
  for(const geometry of geometries){
    const {position,normal:normals}=geometry.attributes
    for(let index=0;index<position.count;index++){
      const depth=position.getZ(index)
      if(Math.abs(depth)<=fixed)continue
      const amount=depth<0?forward:rear
      position.setZ(index,Math.sign(depth)*(fixed+(Math.abs(depth)-fixed)*amount))
      normal.fromBufferAttribute(normals,index);normal.z/=amount;normal.normalize()
      normals.setXYZ(index,normal.x,normal.y,normal.z)
    }
    geometry.computeBoundingBox()
  }
}
function coachwork({parent,car,paint,black,glass,silver,red,white,radius,low}){
  const {type,id,length,height,width,base}=car,half=width/2,nose=length/2
  const race='XGPHC'.includes(type),prototype=type==='P',sedan='DEU'.includes(type)||[41,43,55,56,58].includes(id)
  const {canopyFront,peakFront,peakBack,canopyBack,roofSpan,beltHeight,headlights,taillights,intake}=silhouette(id)
  const boxy=[41,42,43,51,54,56,57,58].includes(id),midEngine=peakFront<-0.14&&race
  const roofTop=height-(prototype&&id!==11?0.082:0.014),belt=height*beltHeight,roofWidth=half*roofSpan,arch=radius+0.046
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>3)
  if(chassis){chassis.scale.x=0.696;chassis.scale.z=0.941;chassis.position.y=0.147}
  const panels=low?76:210,cross=low?10:38
  const add=(geo,mat)=>{const mesh=new T.Mesh(geo,mat);parent.add(mesh);return mesh}
  const panel=(mat,segments,rows,sample,flip=false)=>{
    const vertices=[],indices=[]
    for(let row=0;row<=rows;row++)for(let col=0;col<=segments;col++){
      vertices.push(...sample(col/segments,row/rows))
      if(!row||!col)continue
      const here=row*(segments+1)+col,prev=here-segments-1
      if(flip)indices.push(prev-1,here-1,prev,here,prev,here-1)
      else indices.push(prev-1,prev,here-1,here,here-1,prev)
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();add(geo,mat)
  }
  const pipe=(mat,points,size,steps=30)=>{
    const curve=new T.CatmullRomCurve3(points.map(point=>vector(...point)))
    add(new T.TubeGeometry(curve,low?8:steps,size,low?5:9,false),mat)
  }
  const ball=(mat,center,size)=>{
    const mesh=add(new T.SphereGeometry(1,low?12:28,low?8:16),mat);mesh.position.set(...center);mesh.scale.set(...size);return mesh
  }
  const span=position=>half*spline([[-1,boxy?0.881:midEngine?0.742:0.824],[-0.925,boxy?0.973:0.924],[-base/length,0.996],[-0.3,boxy?0.982:0.958],[0.036,midEngine?0.884:boxy?0.972:0.941],[base/length,0.998],[0.89,0.966],[1,boxy?0.897:0.842]],position)
  const deck=position=>spline([[-1,belt*(boxy?0.872:midEngine?0.671:race?0.724:0.772)],[-0.834,belt*(boxy?0.924:0.812)],[-0.46,belt],[-0.21,belt*1.048],[0.26,belt*1.02],[0.74,belt*(midEngine?1.158:1.112)],[0.952,belt*(midEngine?1.193:1.082)],[1,belt*(boxy?1.008:1.059)]],position)
  const shoulder=position=>{
    const dist=Math.abs(position*nose)-base/2
    const rise=Math.exp(-(dist**2)/(race?0.29:0.177))
    const level=deck(position)-0.028
    return level+rise*Math.max(boxy?0.034:0.064,2*radius+0.201-level)+0.023*Math.sin(position*2.7)
  }
  const sweep=(position,ratio)=>position*nose+((boxy?0.097:0.193)*smooth((-position-0.791)/0.209)-(boxy?0.079:0.142)*smooth((position-0.809)/0.191))*(0.654*ratio**2+0.346*ratio**7)
  const cap=(side,position,ratio)=>{
    const top=deck(position),outer=shoulder(position)
    const roll=1-Math.sqrt(Math.max(0,1-Math.max(0,(ratio-0.796)/0.204)**2))
    const channel=prototype?0.125*Math.exp(-(((ratio-0.52)/0.128)**2))*smooth((-position-0.242)*3.1)*smooth((position+1)*5.3):0
    const height=top+(outer-top)*smooth((ratio-0.31)*1.87)-0.062*roll+0.019*Math.exp(-((ratio-0.756)**2)/0.005)-channel
    return [side*span(position)*ratio,height,sweep(position,ratio)]
  }
  const wall=(side,position,ratio,atWheel=false)=>{
    const top=cap(side,position,1)[1],distance=Math.abs(position*nose)-base/2
    const bottom=0.129+0.028*position**2
    const cut=atWheel?radius+Math.sqrt(Math.max(0,arch*arch-distance*distance)):bottom
    const archBlend=smooth((arch+0.17-Math.abs(distance))/0.19)
    const crease=0.035*Math.exp(-(((ratio-0.61+0.124*position)/0.183)**2))+0.012*Math.exp(-(((ratio-0.177)/0.084)**2))
    const edge=span(position)-(1-archBlend)*(0.066*ratio**2+crease*smooth(ratio*9))+0.009*Math.sin(ratio*6)
    return [side*edge,top+(cut-top)*ratio,sweep(position,1)]
  }
  const roofline=position=>spline([[canopyFront,deck(canopyFront)-0.036],[peakFront,roofTop*(boxy?0.978:0.951)],[(peakFront+peakBack)*0.5,roofTop],[peakBack,roofTop*(boxy?0.989:0.969)],[canopyBack,deck(canopyBack)-0.017]],position)
  const canopy=(side,position,ratio)=>{
    const level=deck(position)-0.025,top=roofline(position)
    const blend=smooth((top-level)/(roofTop-belt))
    const peak=roofWidth+(half*0.69-roofWidth)*(1-blend)
    const width=half*(prototype?0.614:boxy?0.932:0.87)-0.039*Math.abs(position)
    const reach=ratio<0.7?peak*ratio/0.7:peak+(width-peak)*(ratio-0.7)/0.3
    const drop=ratio<0.7?0.096*(ratio/0.7)**2:0.096+0.904*((ratio-0.7)/0.3)**1.09
    return [side*reach,top-(top-level)*drop,nose*position]
  }
  const band=(start,end,steps,fn)=>Array.from({length:steps+1},(_,index)=>fn(start+(end-start)*index/steps))
  if(type==='R'){
    const scoop=(along,ratio)=>{
      const point=cap(1,-0.68+along*0.196,Math.abs(ratio*2-1)*0.296)
      point[0]*=Math.sign(ratio-0.5);point[1]+=(1-along**1.4)*(0.017+0.069*Math.sin(Math.PI*ratio)**0.46)
      return point
    }
    panel(paint,26,24,scoop)
    panel(black,22,4,(along,ratio)=>{
      const point=scoop(0,along)
      point[1]-=ratio*(0.016+0.066*Math.sin(Math.PI*along)**0.46);point[2]-=0.003
      return point
    })
    if(id===40||id===41){
      const top=(along,ratio)=>{
        const point=canopy(1,peakFront+0.054+along*0.216,Math.abs(ratio*2-1)*0.273)
        point[0]*=Math.sign(ratio-0.5);point[1]+=0.013+(1-along**2)*0.078*Math.sin(Math.PI*ratio)**0.54
        return point
      }
      panel(paint,14,19,top)
      panel(black,16,4,(along,ratio)=>{
        const point=top(0,along)
        point[1]-=ratio*(0.013+0.073*Math.sin(Math.PI*along)**0.54);point[2]-=0.002
        return point
      })
    }
    pipe(black,[[0,roofTop,0.29],[0,roofTop+0.276,0.414]],0.005,8)
  }
  if(prototype&&id!==11){
    const spine=(along,ratio,side)=>{
      const position=peakBack+0.015+(0.898-peakBack)*along,top=roofTop-0.019+0.047*along
      return [side*(0.011+0.009*(1-ratio)**2),deck(position)+(top-deck(position))*ratio,position*nose]
    }
    for(const side of [-1,1]){
      panel(paint,45,7,(along,ratio)=>spine(along,ratio,side))
      pipe(black,band(0,1,29,along=>spine(along,1,side)),0.009)
    }
    panel(black,30,2,(along,ratio)=>spine(along,1,2*ratio-1))
    const snorkel=(along,around)=>{
      const depth=peakFront+0.094+along*0.684,radius=0.154-0.102*along
      const level=roofTop-0.01-0.139*along**2
      return [Math.cos(around)*radius,level+Math.sin(around)*(0.067-0.031*along),depth*nose]
    }
    panel(paint,34,28,(along,around)=>snorkel(along,around*2*Math.PI))
    const entrance=snorkel(0,0)
    ball(black,[0,entrance[1],entrance[2]],[0.151,0.066,0.014])
    pipe(paint,band(0,Math.PI*2,31,around=>snorkel(0,around)),0.009,36)
  }
  for(const side of [-1,1]){
    panel(paint,panels,cross,(along,ratio)=>cap(side,along*2-1,ratio),side<0)
    const near=(base/2-arch)/nose,far=(base/2+arch)/nose
    for(const [start,finish] of [[-1,-far],[-near,near],[far,1]]){
      panel(paint,Math.max(6,Math.ceil((finish-start)*panels/2)),low?7:26,(along,ratio)=>wall(side,start+(finish-start)*along,ratio),side<0)
    }
    panel(glass,low?30:84,cross,(along,ratio)=>canopy(side,canopyFront+(canopyBack-canopyFront)*along,ratio),side<0)
    panel(type==='X'||prototype?black:paint,40,10,(along,ratio)=>{
      const coord=canopy(side,peakFront+(peakBack-peakFront)*along,ratio*0.701);coord[1]+=0.009;return coord
    },side<0)
    pipe(paint,band(canopyFront+0.01,canopyBack-0.012,23,pos=>canopy(side,pos,0.7)),race?0.024:0.035)
    pipe(black,band(canopyFront+0.03,canopyBack-0.023,18,pos=>canopy(side,pos,0.98)),0.015)
    for(const end of [-1,1]){
      const center=end*base/2
      const lip=angle=>wall(side,(center-Math.cos(angle)*arch)/nose,1,true)
      panel(paint,low?22:58,low?4:12,(along,ratio)=>wall(side,(center-Math.cos(along*Math.PI)*arch)/nose,ratio,true),side<0)
      pipe(type==='U'?black:paint,band(0,Math.PI,46,lip),type==='U'?0.023:0.011,52)
      panel(black,44,2,(along,ratio)=>{
        const point=lip(along*Math.PI)
        point[0]+=(side*(half-0.394)-point[0])*ratio
        return point
      })
      panel(black,44,2,(along,ratio)=>{
        const point=lip(along*Math.PI)
        point[0]=side*(half-0.394);point[1]=0.125+(point[1]-0.125)*ratio
        return point
      })
      for(const edge of [-1,1]){
        const position=(center+edge*arch)/nose
        panel(black,2,5,(along,ratio)=>{
          const point=wall(side,position,1)
          point[0]+=(side*(half-0.394)-point[0])*along;point[1]+=(radius-point[1])*ratio
          return point
        })
      }
    }
    const end=base/2-arch-0.015
    pipe(black,band(-end,end,24,south=>[side*(span(south/nose)-0.049),0.144,south]),0.053)
    pipe(paint,band(-end,end,24,south=>[side*(span(south/nose)-0.031),0.177,south]),0.022)
    const stalk=canopy(side,canopyFront*0.487+peakFront*0.513,0.925)
    const mirror=[side*(half+0.043),Math.max(belt+0.089,stalk[1]+0.106),stalk[2]+0.046]
    pipe(black,[stalk,mirror],0.024)
    ball(paint,mirror,[0.134,0.058,0.092]);ball(silver,[mirror[0],mirror[1],mirror[2]+0.066],[0.101,0.043,0.019])
    const doorLimit=Math.min(near-0.039,0.414)
    const divider=Math.min(doorLimit-0.203,0.5*(peakFront+peakBack)-0.073)
    if(sedan){
      panel(black,5,10,(along,ratio)=>{
        const point=canopy(side,divider+0.034*(along-0.5)+(ratio-1)*0.028,0.696+ratio*0.291)
        point[0]+=side*0.007;return point
      })
    }
    if(type==='U'||id===45){
      const rail=along=>{
        const point=canopy(side,peakFront+0.038+(peakBack-peakFront-0.081)*along,0.568)
        point[1]+=0.019+0.037*Math.sin(along*Math.PI)**0.327;return point
      }
      pipe(id===54?silver:black,band(0,1,41,rail),0.019,46)
      for(const position of [0.051,0.924]){
        const start=rail(position)
        pipe(black,[start,[start[0],start[1]-0.061,start[2]]],0.021,6)
      }
    }
    if(type==='R')for(const end of [-1,1]){
      const flare=(along,amount)=>{
        const angle=along*Math.PI,south=base/2*end-(arch+0.055*amount)*Math.cos(angle)
        const offset=0.006+0.027*Math.sin(amount*Math.PI)+0.026*(1-amount)
        return [side*(span(south/nose)+offset),radius+(arch+0.057*amount)*Math.sin(angle),sweep(south/nose,1)]
      }
      panel(id===40?black:paint,53,6,flare)
      if(!low)for(let rivet=0;rivet<7;rivet++)ball(silver,flare(0.07+rivet*0.143,0.59),[0.0067,0.0067,0.0067])
      const depth=base/2*end+arch+0.009
      panel(black,4,4,(along,amount)=>[side*(half-0.263+0.283*along),0.049+0.299*amount,depth-0.095*amount])
    }
    if(prototype){
      const crest=(along,ratio,up=0)=>{
        const point=cap(side,-base/length-0.063+0.238*along,0.681+0.206*ratio)
        point[1]+=0.004+up;return point
      }
      panel(black,24,9,crest)
      for(let slot=0;slot<6;slot++)panel(paint,10,4,(along,ratio)=>crest(0.054+slot*0.154+0.059*ratio,along,0.003+0.021*ratio))
      const dorsal=(along,ratio)=>{
        const point=cap(side,-0.976+0.546*along,0.607+0.017*ratio)
        point[1]+=ratio*(0.094-0.049*along);return point
      }
      panel(paint,33,6,dorsal)
      pipe(black,band(0,1,30,along=>dorsal(along,1)),0.008)
      const throat=(along,ratio)=>{
        const position=-0.283+0.566*along
        const point=wall(side,position,0.88-ratio*(0.531+0.177*along))
        point[0]+=side*(0.012+0.014*ratio);return point
      }
      panel(black,36,15,throat)
      for(let slot=0;slot<3;slot++)pipe(paint,band(0,1,22,along=>throat(along,0.147+slot*0.295)),0.012)
      const lower=(along,ratio)=>{
        const depth=(2*along-1)*(base/2-arch),point=wall(side,depth/nose,1)
        point[0]+=side*ratio*(0.051+0.072*Math.sin(along*Math.PI));point[1]-=0.055*ratio
        return point
      }
      panel(black,40,5,lower)
      pipe(black,band(0,1,31,along=>lower(along,1)),0.012)
    }
    const lamp=(along,ratio,up=0)=>{
      const narrow=headlights==='stack'||headlights==='round',angle=headlights==='rect'?0.015:narrow?0.073:0.207
      const reach=narrow?0.718:0.643,span=narrow?0.116:0.193
      const taper=headlights==='blade'||headlights==='fork'?1-0.785*along:1-0.117*along
      const position=-0.986+along*(narrow?0.206:0.106)+(ratio-0.5)*(narrow?0.018:0.033)
      const point=cap(side,position,reach+angle*along+(2*ratio-1)*span*taper)
      point[1]+=up+0.008;return point
    }
    if(headlights==='round'){
      const round=(phase,ratio,up=0)=>{
        const point=cap(side,-0.899+0.084*ratio*Math.sin(phase),0.764+0.157*ratio*Math.cos(phase))
        point[1]+=0.004+0.015*(1-ratio*ratio)+up;return point
      }
      panel(glass,48,12,(amount,ratio)=>round(amount*2*Math.PI,ratio))
      for(const [material,ring] of [[black,1],[silver,0.865],[white,0.721]])pipe(material,band(0,2*Math.PI,36,phase=>round(phase,ring,0.003)),0.006,44)
    }else if(headlights!=='twin'){
      panel(glass,24,13,lamp)
      for(const edge of [0,1])pipe(black,band(0,1,16,along=>lamp(along,edge)),0.006,20)
      if(headlights==='pixel'){
        for(let light=0;light<4;light++)for(const level of [0.213,0.633])panel(white,3,2,(along,ratio)=>lamp(level+ratio*0.131,0.069+light*0.235+along*0.147,0.008))
      }else if(headlights==='fork'){
        for(const edge of [0.101,0.897])pipe(white,band(0,1,10,ratio=>lamp(0.081+ratio*0.381,edge+(0.48-edge)*ratio,0.009)),0.011,15)
        pipe(white,band(0.46,0.96,10,along=>lamp(along,0.48,0.009)),0.011,14)
      }else if(headlights==='claw'){
        for(const edge of [0.17,0.5,0.83])pipe(white,band(0.08,0.947,11,along=>lamp(along,edge,0.009)),0.011,16)
      }else{
        for(const level of headlights==='stack'?[0.14,0.354,0.566]:[0.168])pipe(white,band(0.067,0.935,18,ratio=>lamp(level,ratio,0.009)),0.012,20)
        pipe(white,band(0.139,0.889,16,along=>lamp(along,0.946,0.009)),0.007,17)
      }
    }
    if(!low){
      pipe(black,band(-0.95,-0.49,20,pos=>cap(side,pos,0.433)),0.004)
      const fore=Math.max(canopyFront+0.057,-doorLimit),aft=doorLimit
      for(const edge of sedan?[fore,divider,aft]:[fore,aft]){
        pipe(black,band(0,0.916,32,ratio=>wall(side,edge-0.026*Math.sin(ratio*Math.PI/0.916),ratio)),0.0028,36)
        pipe(black,band(0.847,1,13,ratio=>cap(side,edge,ratio)),0.0027,15)
      }
      pipe(black,band(fore,aft,31,position=>wall(side,position,0.916)),0.0028,34)
      for(const handle of sedan?[divider,aft]:[aft]){
        pipe(black,band(handle-0.103,handle-0.035,9,pos=>wall(side,pos,0.191)),0.012,11)
        pipe(paint,band(handle-0.098,handle-0.039,9,pos=>{
          const point=wall(side,pos,0.191);point[0]+=0.008*side;return point
        }),0.009,11)
      }
      for(const [roofEdge,sillEdge,gauge] of [[peakFront,canopyFront+0.044,0.019],[peakBack,Math.min(canopyBack-0.02,peakBack+0.168),0.032]]){
        const pillar=amount=>canopy(side,roofEdge+(sillEdge-roofEdge)*amount,0.694+amount*0.295)
        pipe(paint,band(0,1,19,pillar),gauge,26)
      }
      if(race&&!prototype){
        panel(black,28,8,(along,ratio)=>{
          const coord=wall(side,0.074+along*0.292,0.761-ratio*(0.09+along*0.414));coord[0]+=side*0.009;return coord
        })
        for(let slot=0;slot<5;slot++)pipe(black,band(0.58,0.84,8,ratio=>cap(side,0.545+slot*0.027,ratio)),0.008)
      }
    }
  }
  for(const end of [-1,1]){
    const face=(across,ratio)=>{
      const top=cap(Math.sign(across),end,Math.abs(across)),edge=wall(1,end,ratio)
      return [across*edge[0],top[1]*(1-ratio)+0.157*ratio,top[2]+end*0.029*Math.sin(ratio*Math.PI)*(1-across**4)]
    }
    panel(paint,56,14,(along,ratio)=>face(along*2-1,ratio),end>0)
    const inset=(across,ratio,amount=0.009)=>{
      const point=face(across,ratio);point[2]+=end*amount;return point
    }
    const duct=(sample,vertical,accent=black)=>{
      panel(black,low?15:39,low?5:12,sample)
      for(const edge of [0,1]){
        pipe(accent,band(0,1,22,along=>sample(along,edge,0.014)),0.009,25)
        pipe(accent,band(0,1,13,ratio=>sample(edge,ratio,0.014)),0.009,15)
      }
      if(!low){
        for(let index=1;index<vertical;index++)pipe(accent,band(0,1,6,ratio=>sample(index/vertical,ratio,0.015)),accent===silver?0.006:0.003,7)
        for(let index=1;index<6;index++)pipe(black,band(0,1,16,along=>sample(along,index/6,0.017)),0.004,19)
      }
    }
    if(end<0){
      const lowNose=intake==='low',split=intake==='split',kidney=intake==='kidney'
      if(kidney){
        for(const side of [-1,1]){
          const kidneyPoint=(along,ratio,amount)=>inset(side*(0.022+along*(0.335-0.079*ratio**3-0.046*(1-ratio)**5)),0.068+ratio*0.842,amount)
          duct(kidneyPoint,9)
          for(const edge of [0,1]){
            pipe(silver,band(0,1,17,along=>kidneyPoint(along,edge,0.018)),0.005,20)
            pipe(silver,band(0,1,17,ratio=>kidneyPoint(edge,ratio,0.018)),0.005,20)
          }
        }
      }else if(intake==='arch'){
        const horseshoe=(along,ratio,amount)=>inset((2*along-1)*(0.243-0.164*(1-ratio)**6),0.056+0.884*ratio,amount)
        duct(horseshoe,19)
        for(const edge of [0,1]){
          pipe(silver,band(0,1,21,ratio=>horseshoe(edge,ratio,0.017)),0.008,23)
          pipe(silver,band(0,1,14,along=>horseshoe(along,edge,0.017)),0.008,16)
        }
        ball(red,horseshoe(0.5,0.186,0.019),[0.033,0.018,0.007])
      }else{
        const narrow=split?0.37:lowNose?0.74:0.674
        duct((along,ratio,amount)=>{
          const reach=narrow+(split?0.091:-0.124)*ratio-0.068*(1-ratio)**4
          const upper=lowNose?0.627:split?0.414:0.207
          return inset((2*along-1)*reach,upper+(0.917-upper)*ratio,amount)
        },intake==='amg'?18:31,intake==='amg'?silver:black)
      }
      if(!lowNose)for(const side of [-1,1]){
        const start=kidney?0.451:intake==='arch'?0.321:split?0.512:0.716
        duct((along,ratio,amount)=>inset(side*(start+along*(0.96-start)-0.056*ratio),0.399+ratio*0.485+0.047*along,amount),6)
      }
      if(headlights==='twin')for(const side of [-1,1]){
        const light=(along,ratio,amount)=>inset(side*(0.397+0.568*along),0.053+0.055*(1-along)**3+ratio*(0.161+0.089*along),amount)
        panel(glass,31,12,light)
        for(const edge of [0,1])pipe(black,band(0,1,19,along=>light(along,edge,0.012)),0.005,20)
        for(const center of [0.26,0.733]){
          const lens=(angle,scale,amount)=>light(center+0.168*Math.cos(angle)*scale,0.502+0.383*Math.sin(angle)*scale,amount)
          panel(black,26,5,(along,ratio)=>lens(along*2*Math.PI,ratio,0.016))
          pipe(white,band(-0.264,Math.PI+0.264,22,phase=>lens(phase,0.977,0.024)),0.009,28)
          pipe(silver,band(0,2*Math.PI,26,phase=>lens(phase,0.571,0.022)),0.005,32)
        }
        pipe(white,band(0.072,0.953,18,along=>light(along,0.085,0.018)),0.004,19)
      }
    }else{
      if(taillights==='strip'||race)panel(black,44,8,(along,ratio)=>inset((along*2-1)*0.957,0.133+ratio*0.302))
      for(const side of [-1,1]){
        const rear=(along,ratio)=>inset(side*(0.453+0.516*along),0.191+0.208*ratio-0.054*along,0.021)
        if(taillights==='round'||taillights==='rings'){
          for(const horizontal of taillights==='rings'?[0.533,0.829]:[0.751]){
            const reach=taillights==='rings'?0.114:0.138
            const ring=(phase,amount,depth)=>inset(side*(horizontal+reach*Math.cos(phase)*amount),0.29+0.144*Math.sin(phase)*amount,depth)
            panel(black,34,5,(along,ratio)=>ring(along*Math.PI*2,ratio*1.162,0.018))
            pipe(red,band(0,Math.PI*2,32,angle=>ring(angle,0.84,0.027)),0.015,36)
            pipe(silver,band(0,Math.PI*2,28,angle=>ring(angle,0.43,0.029)),0.005,30)
          }
        }else if(taillights==='strip'){
          pipe(red,band(0,0.97,35,along=>inset(side*along,0.212+0.052*Math.cos(along*4.3),0.023)),0.014,37)
          pipe(red,band(0.59,0.962,20,along=>inset(side*along,0.302-0.082*along,0.021)),0.016,23)
        }else{
          panel(black,23,7,rear)
          if(taillights==='fork'){
            for(const edge of [0.104,0.896])pipe(red,band(0,1,13,along=>rear(0.038+along*0.435,edge+(0.49-edge)*along)),0.012,14)
            pipe(red,band(0.47,1,13,along=>rear(along,0.49)),0.013,14)
          }else if(taillights==='claw'||taillights==='slash'){
            const total=taillights==='claw'?3:1
            for(let index=0;index<total;index++)pipe(red,band(0.051,0.941,13,ratio=>rear((index+0.354)/total+(total===1?0.57:0.105)*ratio,ratio)),0.019,14)
          }else if(taillights==='pixel'){
            for(let col=0;col<7;col++)for(const row of [0,1])panel(red,2,2,(along,ratio)=>inset(side*(0.451+0.071*col+0.057*along),0.217+row*0.071+ratio*0.054,0.029))
          }else if(taillights==='box'){
            for(const edge of [0.101,0.899]){
              pipe(red,band(0.093,0.905,14,along=>rear(along,edge)),0.012,15)
              pipe(red,band(0.094,0.901,11,ratio=>rear(edge,ratio)),0.012,12)
            }
          }else for(const edge of [0.193,0.587])pipe(red,band(0,1,16,along=>rear(along,edge+0.119*Math.sin(along*3.14))),0.014,20)
        }
      }
      panel(black,49,8,(along,ratio)=>inset(2*along-1,0.807+ratio*0.193-0.062*Math.abs(2*along-1)**2))
      panel(black,22,6,(along,ratio)=>inset((2*along-1)*0.281,0.491+0.177*ratio,0.014))
    }
    const lip=(across,ratio)=>{
      const point=face(across,1)
      point[0]+=0.052*ratio*across;point[1]-=0.043*ratio;point[2]+=end*0.037*ratio
      return point
    }
    panel(black,54,4,(along,ratio)=>lip(along*2-1,ratio))
    pipe(black,band(-1,1,39,across=>lip(across,1)),0.014,42)
    for(const side of [-1,1]){
      const returnEdge=(along,ratio)=>{
        const position=end*(1+along*((base/2+arch)/nose-1)),point=wall(side,position,1)
        point[0]+=side*ratio*(0.052-0.028*along)
        point[1]-=0.043*ratio;point[2]+=end*0.037*ratio*(1-along)**4
        return point
      }
      panel(black,29,5,returnEdge)
      pipe(black,band(0,1,22,along=>returnEdge(along,1)),0.014,25)
    }
  }
  for(const side of [-1,1]){
    if(car.cyl){
      const pos=[side*half*0.513,0.242,sweep(1,0.66)+0.046]
      add(new T.TorusGeometry(0.063,0.011,10,28),silver).position.set(...pos)
      ball(black,pos,[0.061,0.061,0.009])
    }
    if(race)pipe(black,band(0.485,0.969,22,position=>cap(side,position,0.45)),0.016)
  }
  if(race||type==='S')for(let fin=-3;fin<=3;fin++){
    const mesh=add(new T.BoxGeometry(0.019,0.118,0.36),black);mesh.position.set(fin*0.175,0.139,sweep(1,Math.abs(fin)*0.218)-0.151);mesh.rotation.x=-0.22
  }
}
