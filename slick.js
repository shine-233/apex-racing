import * as T from 'three'
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {TessellateModifier} from 'three/addons/modifiers/TessellateModifier.js'
import {alloyFinish,compoundColors,contactPatch,formulaCompound,frictionTrack,lockFinish,markFitting,sidewallFlex,wheelSurface} from './wheelSurface.js'
import {brakeBell,formulaCaliper,formulaShield} from './wheelBrake.js'
import {racingCarbon} from './brakes.js'
import {raceTread,tyreShell} from './roadTyre.js'

const turn=Math.PI*2
const letterFaces=new Map()
const subdivide=new TessellateModifier(0.35,5)
const glyphs={
  C:[[0.18,0],[0,0.18],[0,0.82],[0.18,1],[1,1],[1,0.77],[0.37,0.77],[0.3,0.7],[0.3,0.3],[0.37,0.23],[1,0.23],[1,0]],
  N:[[0,0],[0,1],[0.3,1],[0.71,0.45],[0.71,1],[1,1],[1,0],[0.7,0],[0.29,0.55],[0.29,0]],
  U:[[0.2,0],[0,0.2],[0,1],[0.3,1],[0.3,0.3],[0.37,0.23],[0.63,0.23],[0.7,0.3],[0.7,1],[1,1],[1,0.2],[0.8,0]],
  P:[[0,0],[0,1],[0.8,1],[1,0.82],[1,0.47],[0.81,0.3],[0.29,0.3],[0.29,0]],
  R:[[0,0],[0,1],[0.8,1],[1,0.82],[1,0.49],[0.81,0.33],[1.03,0],[0.69,0],[0.5,0.3],[0.29,0.3],[0.29,0]],
  I:[[0,0],[0,1],[0.34,1],[0.34,0]],
  E:[[0,0],[0,1],[1,1],[1,0.78],[0.3,0.78],[0.3,0.61],[0.89,0.61],[0.89,0.41],[0.3,0.41],[0.3,0.22],[1,0.22],[1,0]],
  L:[[0,0],[0,1],[0.31,1],[0.31,0.23],[1,0.23],[1,0]],
  Z:[[0,0],[0,0.22],[0.57,0.77],[0,0.77],[0,1],[1,1],[1,0.78],[0.43,0.23],[1,0.23],[1,0]],
  O:[[0.2,0],[0,0.18],[0,0.82],[0.2,1],[0.8,1],[1,0.82],[1,0.18],[0.8,0]],
  F:[[0,0],[0,1],[1,1],[1,0.78],[0.3,0.78],[0.3,0.6],[0.86,0.6],[0.86,0.39],[0.3,0.39],[0.3,0]],
  S:[[0,0],[0,0.23],[0.7,0.23],[0.7,0.39],[0.16,0.39],[0,0.56],[0,0.82],[0.17,1],[1,1],[1,0.77],[0.3,0.77],[0.3,0.61],[0.84,0.61],[1,0.44],[1,0.17],[0.83,0]],
  T:[[0,0.76],[0,1],[1,1],[1,0.76],[0.66,0.76],[0.66,0],[0.34,0],[0.34,0.76]],
  A:[[0,0],[0.29,1],[0.71,1],[1,0],[0.71,0],[0.66,0.19],[0.34,0.19],[0.29,0]]
}

const advance=letter=>letter==='I'?0.53:letter===' '?0.44:1.145
const textStart=text=>-[...text].reduce((sum,letter)=>sum+advance(letter),0)/2
const lettering=['PIRELLI','P ZERO','CINTURATO']
const aspects=[1.04,1.06,0.93]

function letterOutline(letter){
  const points=path=>path.map(([east,up])=>new T.Vector2(east,up))
  const outline=new T.Shape(points(glyphs[letter]))
  if(letter==='P'||letter==='R'||letter==='O'){
    const base=letter==='O'?0.22:0.52
    outline.holes.push(new T.Path(points([[0.29,base],[0.66,base],[0.71,base+0.05],[0.71,0.73],[0.66,0.78],[0.29,0.78]])))
  }
  if(letter==='A')outline.holes.push(new T.Path(points([[0.39,0.39],[0.61,0.39],[0.5,0.79]])))
  return outline
}

function stamp(letter,detailed){
  const key=letter+(detailed?'large':'small')
  if(letterFaces.has(key))return letterFaces.get(key).clone()
  const outline=letterOutline(letter)
  const stamp=new T.ExtrudeGeometry(outline,{depth:0.0013,bevelEnabled:false})
  const source=detailed?subdivide.modify(stamp):stamp
  source.deleteAttribute('uv')
  const face=mergeVertices(source,1e-7)
  if(source!==stamp)source.dispose()
  stamp.dispose()
  letterFaces.set(key,face)
  return face.clone()
}

function sharedTable(build){
  const tables=new WeakMap()
  return (root,material)=>{
    if(!tables.has(root))tables.set(root,{texture:build(),users:0})
    const shared=tables.get(root)
    shared.users++
    material.addEventListener('dispose',function drop(){
      material.removeEventListener('dispose',drop)
      if(material.map===shared.texture)material.map=material.bumpMap=null
      if(--shared.users)return
      shared.texture.dispose()
      shared.texture.image.data=null
      tables.delete(root)
    })
    return shared.texture
  }
}

const labelTable=sharedTable(()=>{
    const width=256,rows=24,height=lettering.length*(rows+2)
    const data=new Uint16Array(width*height)
    for(const [line,text] of lettering.entries()){
      const segments=[]
      let cursor=textStart(text)
      for(const letter of text){
        if(letter!==' '){
          const outline=letterOutline(letter)
          for(const loop of [outline,...outline.holes]){
            const contour=loop.getPoints()
            for(const [index,point] of contour.entries()){
              const next=contour[(index+1)%contour.length]
              if(point.y!==next.y)segments.push([cursor,point,next])
            }
          }
        }
        cursor+=advance(letter)
      }
      for(let row=0;row<rows;row++){
        const level=(row+0.5)/rows,intervals=[]
        for(const [start,first,last] of segments){
          if((first.y>level)===(last.y>level))continue
          const cross=first.x+(last.x-first.x)*(level-first.y)/(last.y-first.y)
          intervals.push((start+cross+level*0.119)*aspects[line])
        }
        intervals.sort((first,last)=>first-last)
        const offset=(line*(rows+2)+row+1)*width
        let integral=0,index=0
        for(let column=0;column<width;column++){
          const reach=12*(column+0.5)/width-6
          while(index<intervals.length&&intervals[index+1]<=reach){
            integral+=intervals[index+1]-intervals[index]
            index+=2
          }
          const partial=index<intervals.length?Math.max(0,reach-intervals[index]):0
          data[offset+column]=T.DataUtils.toHalfFloat(integral+partial)
        }
      }
    }
    const table=new T.DataTexture(data,width,height,T.RedFormat,T.HalfFloatType)
    table.magFilter=table.minFilter=T.LinearFilter
    table.needsUpdate=true
    return table
})

const weave=sharedTable(()=>{
  const width=128,data=new Uint8Array(width*width*4)
  for(let row=0;row<width;row++)for(let column=0;column<width;column++){
    const east=row+column,south=row-column+width
    const warp=((east>>3)+(south>>3))%4<2
    const thread=(warp?east:south)%8
    const light=28+(warp?6:0)+Math.sin(Math.PI*(thread+0.5)/8)*10+(thread%2)*3
    data.set([light,light+2,light+5,255],(row*width+column)*4)
  }
  const map=new T.DataTexture(data,width,width)
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
  return map
})

export function driveNut(side,face){
  const points=[],triangles=[]
  const bands=[[31,-19,0],[36,-15,1],[36,0.8,1],[35.5,1.6,1],[33,3,1],
    [30,3,0],[29.55,2.56,0],[28.9,2.56,0],[28.45,3,0],[24,3,0],[22.5,1.4,0],[22.5,-19,0],[31,-19,0]]
  const teeth=[[0,0],[0.1,0],[0.2,1.6],[0.28,2.9],[0.5,2.9],[0.72,2.9],[0.8,1.6],[0.9,0]]
  const count=12*teeth.length
  for(let band=1;band<bands.length;band++){
    const start=points.length/3
    for(let step=0;step<count;step++){
      const [phase,relief]=teeth[step%teeth.length]
      const angle=(Math.floor(step/teeth.length)+phase)*turn/12
      for(let edge=band-1;edge<=band;edge++){
        const [base,depth,height]=bands[edge],radial=(base+height*relief)/1000
        points.push(side*(face+depth/1000),radial*Math.cos(angle),radial*Math.sin(angle))
      }
      const here=start+2*step,next=start+2*((step+1)%count)
      if(side>0)triangles.push(here,next,here+1,next,next+1,here+1)
      else triangles.push(here,here+1,next,next,here+1,next+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  return geometry
}

function coverFastener(side,angle){
  const vertices=[],indices=[],segments=18
  const profile=[[2.85,-5.2],[2.85,-4.2],[2.52,-3.8],[1.77,-3.8],[1.54,-4.05],[1.54,-5.1]]
  for(const [ring,[radius,depth]] of profile.entries())for(let point=0;point<segments;point++){
    const phase=angle+turn*point/segments
    const size=ring<3?radius:radius*Math.cos(Math.PI/6)/Math.cos((point%3)*Math.PI/9-Math.PI/6)
    vertices.push(side*depth/1000,size*Math.cos(phase)/1000,size*Math.sin(phase)/1000)
    if(!ring)continue
    const current=ring*segments+point,next=ring*segments+(point+1)%segments
    if(side>0)indices.push(current-segments,next-segments,current,current,next-segments,next)
    else indices.push(current-segments,current,next-segments,current,next,next-segments)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function spokeGeometry(vertices,side){
  const indices=[]
  const triangle=(first,second,third)=>side>0?indices.push(first,third,second):indices.push(first,second,third)
  for(let start=8;start<vertices.length/3;start+=8){
    for(let corner=0;corner<8;corner++){
      const current=start+corner,next=start+(corner+1)%8
      triangle(current-8,next-8,current)
      triangle(current,next-8,next)
    }
  }
  const first=vertices.length/3,last=first+8
  vertices.push(...vertices.slice(0,24),...vertices.slice(-24))
  for(let corner=1;corner<7;corner++){
    triangle(first,first+corner+1,first+corner)
    triangle(last,last+corner,last+corner+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // Give each section the same weight regardless of spacing between samples.
  // GPU pipelines consume the same normals. The two end caps above remain flat.
  // Using area-weighted triangle normals here causes a visible diagonal through
  // each polished strip, particularly near a fork or a sharp change of width.
  const {position,normal}=geometry.attributes
  const center=new T.Vector3(),before=new T.Vector3(),after=new T.Vector3()
  const run=new T.Vector3(),rim=new T.Vector3(),axis=new T.Vector3()
  for(let i=0;i<first;i++){
    const j=i%8
    center.fromBufferAttribute(position,i)
    before.fromBufferAttribute(position,i<8?i:i-8).sub(center).normalize()
    after.fromBufferAttribute(position,i+8>=first?i:i+8).sub(center).normalize()
    run.subVectors(after,before)
    before.fromBufferAttribute(position,j===0?i+7:i-1).sub(center)
    after.fromBufferAttribute(position,j===7?i-7:i+1).sub(center)
    // Soften a rolled edge without letting its deep sidewall swallow the
    // narrow highlight on the front chamfer of the forging.
    before.multiplyScalar(1/Math.sqrt(Math.max(1e-8,before.length())))
    after.multiplyScalar(1/Math.sqrt(Math.max(1e-8,after.length())))
    rim.subVectors(after,before)
    axis.crossVectors(run,rim)
    if(axis.lengthSq()<1e-14)continue
    axis.normalize().multiplyScalar(side)
    normal.setXYZ(i,axis.x,axis.y,axis.z)
  }
  return geometry
}

function splitSpoke(side,face,angle,branch){
  const positions=[]
  const sections=[[0.045,0.0049,0.0052,0.022],[0.065,0.0055,0.0048,0.02],[0.093,0.0093,0.004,0.014],
    [0.132,0.0149,0.0042,0.012],[0.146,0.017,0.0058,0.013],[0.158,0.018,0.008,0.016]]
  const corners=[[-1,0.002],[-0.7,0],[0.7,0],[1,0.002],[1,0.018],[0.7,0.02],[-0.7,0.02],[-1,0.018]]
  for(const [reach,split,halfWidth,recess] of sections){
    for(const [edge,depth] of corners){
      const tangent=branch*split+halfWidth*edge
      positions.push(side*(face-recess-depth),reach*Math.cos(angle)-tangent*Math.sin(angle),reach*Math.sin(angle)+tangent*Math.cos(angle))
    }
  }
  return spokeGeometry(positions,side)
}

function trackRubber(side,front){
  const width=2048,height=384,data=new Uint8Array(width*height)
  const response=Uint8Array.from({length:128},(_,level)=>Math.min(255,Math.round(2550*((level/255+0.055)/1.055)**2.4)))
  const half=width/2
  const wave=Float32Array.from({length:half},(_,index)=>Math.sin(2*turn*index/width+0.7*side))
  const sine=Float64Array.from(wave,Math.sin),cosine=Float64Array.from(wave,Math.cos)
  const detailSine=Float64Array.from(wave,angle=>Math.sin(0.4*angle))
  const detailCosine=Float64Array.from(wave,angle=>Math.cos(0.4*angle))
  const streaks=new Float64Array(half)
  let seed=front?1340:3288
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  for(let row=0;row<height;row++){
    const shoulder=Math.abs(row/(height-1)*2-1)**3
    const grain=(random()-0.5)*5-shoulder*9
    const bandSin=Math.sin(0.9*row),bandCos=Math.cos(0.9*row)
    const detailSin=Math.sin(0.245*row),detailCos=Math.cos(0.245*row)
    for(let column=0;column<half;column++){
      const band=bandSin*cosine[column]+bandCos*sine[column]
      const detail=detailSin*detailCosine[column]+detailCos*detailSine[column]
      streaks[column]=39+grain+(band+detail)*1.7
    }
    for(let start=row*width;start<(row+1)*width;start+=half){
      for(let column=0;column<half;column++)data[start+column]=streaks[column]+(random()-0.5)*(15+shoulder*8)
    }
  }
  for(let mark=0;mark<880;mark++){
    const start=Math.floor(random()*width),row=Math.floor(random()*height)
    const length=2+Math.floor(random()*28),intensity=7+random()*16
    for(let step=0;step<length;step++){
      const offset=row*width+(start+step)%width
      const shade=Math.max(10,data[offset]-intensity*(1-step/length))
      data[offset]=shade
    }
  }
  for(let index=0;index<data.length;index++)data[index]=response[data[index]]
  const map=new T.DataTexture(data,width,height,T.RedFormat)
  map.userData.owned=true;map.needsUpdate=true
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.wrapS=T.RepeatWrapping;map.anisotropy=4
  return map
}

const frontDrains=[0.17,0.52],rearDrains=[...frontDrains,0.74]

export function formulaChannels(front){
  return {centers:front?frontDrains:rearDrains,halfGap:0.019,depth:0.0065,crown:0.002,reach:front?0.1525:0.2025}
}

function rainPattern(dry,width,height,side,drains){
  const data=dry.slice(),blocks=48,pitch=width/blocks
  const repeat=width/16
  for(let row=0;row<height;row++){
    const across=row/(height-1)*2-1,span=Math.abs(across)
    if(span>0.94)continue
    let ribs=1
    for(const center of drains)ribs=Math.min(ribs,Math.abs(span-center))
    const sweep=span*(2.27-span*0.95)+(across<0?0.46:0)
    const shoulder=T.MathUtils.smoothstep(span,0.46,0.79)
    const tip=T.MathUtils.smoothstep(span,0.052,0.125)*(1-T.MathUtils.smoothstep(span,0.864,0.94))
    for(let column=0;column<repeat;column++){
      const phase=(column+0.5)/pitch+side*sweep
      const cross=Math.abs(phase-Math.round(phase))*1024/blocks
      const fork=Math.abs(phase-0.5-Math.round(phase-0.5))*1024/blocks
      const shoulderCut=span>0.6&&span<0.895?fork-0.94*shoulder:99
      const trench=Math.min(ribs*96-1.9,tip>0?cross-(1.14+shoulder*0.78)*tip:99,shoulderCut)
      if(trench>1.3)continue
      const relief=0.18+1.06*T.MathUtils.smoothstep(trench,-0.15,0.79)-0.24*T.MathUtils.smoothstep(trench,0.79,1.3)
      for(let index=row*width+column;index<(row+1)*width;index+=repeat){
        data[index]=Math.min(255,Math.round(data[index]*relief*relief))
      }
    }
  }
  return data
}

export function slick(pivot,axle,side,depth,radius,front,car){
  const legacy=car.id===4,face=depth/2,lip=legacy?0.1651:0.2286
  const seat=front?(legacy?0.174:0.16765):0.21465
  const flange=legacy?0.179:0.2453,flangeWidth=legacy?0.009:0.0085
  const {centers:drains,halfGap,depth:grooveDepth,crown:rainCrown,reach:shoulder}=formulaChannels(front)
  const badge=(lip+radius)/2-0.003,letterHeight=legacy?0.055:0.043
  const compoundColor=compoundColors[formulaCompound(car.id)]
  const material=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const rubber=material(0x17181b,0,0.785),tread=material(0x222225,0,0.648),ink=material(compoundColor,0,0.62)
  const graphite=material(0x292c31,0.58,0.32),bore=material(0x0b0c0f,0.18,0.67)
  const steel=material(0xa49d8f,0.72,0.275),lock=material(side>0?0x224fb6:0xc71f25,0.61,0.265)
  const foil=material(0xc8c7bf,0.38,0.51)
  rubber.name='wheel-sidewall'
  graphite.name='wheel-rim'
  graphite.userData.fittings=true
  function mesh(geometry,finish,distance=0,level=0,south=0,parent=axle){
    if(parent===axle&&(finish===bore||finish===steel)){
      markFitting(geometry,finish===bore?1:4)
      finish=graphite
    }else if(finish===graphite)markFitting(geometry)
    const part=new T.Mesh(geometry,finish)
    part.position.set(distance*side,level,south);parent.add(part)
    return part
  }
  function lathe(finish,points,steps=112,parent=axle){
    const shape=new T.LatheGeometry(points.map(([size,distance])=>new T.Vector2(size,distance)),steps)
    const part=mesh(shape,finish,0,0,0,parent);part.rotation.z=-side*Math.PI/2
    return part
  }
  function disk(finish,size,offset,thickness,segments=48,level=0,south=0,parent=axle){
    const part=mesh(new T.CylinderGeometry(size,size,thickness,segments),finish,offset,level,south,parent)
    part.rotation.z=Math.PI/2
    return part
  }
  function bar(finish,angle,distance,radial,thickness,height,width){
    const part=mesh(new T.BoxGeometry(thickness,height,width),finish,distance,Math.cos(angle)*radial,Math.sin(angle)*radial)
    part.rotation.x=angle;return part
  }
  function label(text,start,letterSize,radial,finish,offset,aspect=0.87,parent=axle){
    const pitch=letterSize*aspect
    const letters=[]
    let cursor=textStart(text)
    for(const letter of text){
      if(letter!==' '){
        const shape=stamp(letter,letterSize>0.02),vertices=shape.attributes.position
        for(let index=0;index<vertices.count;index++){
          const height=vertices.getY(index),rise=radial+(height-0.5)*letterSize
          const angle=start+(cursor+vertices.getX(index)+height*0.119)*pitch/radial
          vertices.setXYZ(index,side*(offset+vertices.getZ(index)),rise*Math.cos(angle),-side*rise*Math.sin(angle))
        }
        shape.computeVertexNormals();letters.push(shape)
      }
      cursor+=advance(letter)
    }
    const badge=mesh(mergeGeometries(letters),finish,0,0,0,parent)
    for(const shape of letters)shape.dispose()
    return badge
  }
  const edge=radius-0.029,holder=new T.Group()
  axle.add(holder)
  const compound=material(0xffffff,0,0.648)
  compound.name='wheel-slick'
  compound.userData.wearPits=true
  compound.map=trackRubber(side,front);compound.bumpMap=compound.map;compound.bumpScale=0.0006
  contactPatch(compound,radius,lip,face,side,edge)
  const crown=face-0.006-shoulder
  const baseOfInk=badge-letterHeight*0.57,topOfInk=badge+letterHeight*0.57
  const seamSlope=0.5*(0.003/(edge-0.005-topOfInk)+0.09*crown/0.008)
  function shoulderNormals(geometry,sectionSize,point,end){
    const {position,normal}=geometry.attributes
    const across=1/Math.hypot(seamSlope,1),outward=seamSlope*across/edge
    for(let index=point;index<position.count;index+=sectionSize){
      normal.setXYZ(index,position.getX(index)*outward,across*end,position.getZ(index)*outward)
    }
  }
  const halfTread=[[edge,face-0.006],[radius-0.021,shoulder+crown*0.91],[radius-0.013,shoulder+crown*0.72],
    [radius-0.007,shoulder+crown*0.46],[radius-0.003,shoulder+crown*0.19],[radius-0.002,shoulder]]
  const treadOwner=pivot.parent??pivot
  const treadKey=[legacy,front,depth,radius].join('|')
  function makeTread(wet){
    return raceTread(treadOwner,treadKey+'|'+wet,()=>buildTread(wet))
  }
  function buildTread(wet){
    const profile=[...halfTread]
    if(wet){
      const trench=face*halfGap
      for(let index=drains.length-1;index>=0;index--){
        const center=face*drains[index]
        for(const sign of [1,-1]){
          const samples=[[trench+0.0045,0],[trench+0.0025,0],[trench+0.00185,0.00055],[trench+0.00062,0.00592],[trench,grooveDepth]]
          if(sign<0)samples.reverse()
          for(const [span,cut] of samples){
            const offset=center+sign*span
            const height=radius-rainCrown*(offset/shoulder)**2
            profile.push([height-cut,offset])
          }
        }
      }
    }else profile.push([radius-0.0007,shoulder*0.53])
    const section=[...profile.map(([size,offset])=>[size,-offset]),[radius,0],...profile.reverse()]
    const geometry=tyreShell(section,144,{treadWidth:depth})
    shoulderNormals(geometry,section.length,0,-1)
    shoulderNormals(geometry,section.length,section.length-1,1)
    return geometry
  }
  const surface=mesh(makeTread(false),compound,0,0,0,holder)
  surface.rotation.z=-side*Math.PI/2
  const brakes=racingCarbon[car.id]
  const rotor=brakes.disc[front?0:1]/2000
  const rotorPlane=legacy?face-0.092:face-0.097
  const thickness=brakes.thick[front?0:1]/1000
  const vents={columns:front?210:180,rows:legacy&&front?7:5,
    opening:legacy?0.00125:0.0015,spacing:legacy?0.0035:0.0045,center:side*(rotorPlane-thickness/2)}
  const disc=material(0x554f47,0.22,0.63),caliper=material(0x84796e,0.68,0.38)
  disc.name='wheel-brake';caliper.name='wheel-caliper'
  pivot.userData.brakeFit={rotor,plane:rotorPlane,barrel:lip-0.011,drum:false,spokes:legacy?12:0,rim:lip,thickness,vents}
  const startOfLabel=badge-letterHeight*0.76
  const roundover=level=>face-0.003*(level-topOfInk)/(edge-0.005-topOfInk)
  for(const end of [-1,1]){
    const wall=[[lip-0.004,seat],[flange-0.004,seat],[flange+0.003,seat+0.004],[flange+0.009,seat+(face-seat)*0.73],
      [(flange+0.009+startOfLabel)/2,face-0.002],[startOfLabel,face-0.001],[baseOfInk,face],[(baseOfInk+badge)/2,face],[badge,face],
      [(topOfInk+badge)/2,face],[topOfInk,face],[(topOfInk+edge-0.01)/2,roundover((topOfInk+edge-0.01)/2)],
      [edge-0.01,roundover(edge-0.01)],[edge-0.005,face-0.003],[edge,face-0.006]]
    if(end>0)wall.reverse()
    const sidewall=lathe(rubber,wall.map(([size,offset])=>[size,offset*end]),144)
    shoulderNormals(sidewall.geometry,wall.length,end>0?0:wall.length-1,end)
  }
  for(const size of [badge-letterHeight*0.56,badge+letterHeight*0.56]){
    lathe(ink,[[size-0.0017,face],[size-0.0013,face+0.0009],[size+0.0013,face+0.0009],[size+0.0017,face]],144)
  }
  for(const inside of [-1,1]){
    for(const ratio of [0.62,0.69]){
      const size=badge+inside*letterHeight*ratio
      const height=inside<0?face-0.001*(ratio-0.57)/0.19:roundover(size)
      lathe(tread,[[size-0.00065,height-0.00025],[size-0.00033,height+0.00049],[size+0.00033,height+0.00049],[size+0.00065,height-0.00025]])
    }
  }
  for(const angle of [0.98,Math.PI+0.98]){
    for(const sign of [-1,1]){
      const arrow=bar(tread,angle,face+0.0004,badge+sign*0.0032,0.0009,0.0019,0.012)
      arrow.rotation.x+=side*sign*0.58
    }
    bar(tread,angle+side*0.039,face+0.0004,badge,0.0009,0.0018,0.016)
  }
  label(lettering[0],0,letterHeight,badge,ink,face+0.00022,aspects[0])
  const dryBadge=label(lettering[1],Math.PI,letterHeight,badge,ink,face+0.00022,aspects[1],holder)
  const wetBadge=label(lettering[2],Math.PI,letterHeight,badge,ink,face+0.00022,aspects[2],holder)
  dryBadge.name='wheel-dry-compound';wetBadge.name='wheel-wet-compound'
  wetBadge.visible=false
  for(const angle of [Math.PI/2,-Math.PI/2]){
    label((front?'F':'R')+(side<0?'L':'R'),angle,0.011,badge+0.008,tread,face+0.0002)
    label('SET A',angle,0.008,badge-0.008,tread,face+0.0002)
  }
  for(let index=0;index<18;index++){
    const angle=side*(1.121+index*0.006)
    bar(index%3===0?foil:tread,angle,face+0.00058,badge,0.0009,0.012,0.00068+0.00032*(index%2))
  }
  disk(ink,0.004,face+0.0007,0.0013,12,badge*0.42,badge*0.907)
  const shoulderSeat=seat+flangeWidth
  lathe(graphite,[[lip-0.009,-shoulderSeat],[lip-0.011,face-0.02],[lip-0.003,shoulderSeat],[lip,shoulderSeat],[lip,seat],[lip,-seat],[lip,-shoulderSeat],[lip-0.009,-shoulderSeat]])
  const lipSection=[[lip-0.001,seat],[lip-0.001,shoulderSeat],[flange-0.002,shoulderSeat],[flange,shoulderSeat-0.002],
    [flange,seat+0.002],[flange-0.002,seat],[lip-0.001,seat]]
  for(const end of [-1,1])lathe(graphite,lipSection.map(([size,offset])=>[size,end*offset]))
  const trim=lathe(graphite,[[lip-0.003,shoulderSeat],[lip-0.001,shoulderSeat+0.001],[lip+0.001,shoulderSeat]])
  trim.geometry.attributes.fitting.array.fill(4)
  if(legacy){
    const angle=turn/24,level=Math.cos(angle)*(lip-0.012),south=Math.sin(angle)*(lip-0.012)
    for(const [size,offset,length,segments,finish] of [[0.006,-0.015,0.011,20,1],[0.0045,-0.008,0.005,6,4],[0.003,-0.003,0.009,12,1],[0.0039,0.003,0.004,8,4]]){
      const fitting=disk(graphite,size,shoulderSeat+offset,length,segments,level,south)
      fitting.geometry.attributes.fitting.array.fill(finish)
    }
  }
  const root=rotor*0.56,back=rotorPlane-thickness
  formulaShield(pivot,side,face)
  lathe(bore,[[0.02,back-0.052],[0.036,back-0.052],[0.038,back-0.05],[0.038,back-0.011],
    [0.047,back-0.005],[root-0.002,back-0.005],[root,back-0.003],[root,back]],48)
  lathe(steel,[[0.038,back-0.021],[0.039,back-0.020],[0.039,back-0.015],[0.038,back-0.014]],40)
  frictionTrack(disc,rotor,root,car.id,front,vents)
  disc.userData.caliperShade.value.z=0.505
  const damage=alloyFinish(graphite,flange,side,false,front,shoulderSeat,compound,disc)
  compound.userData.lettering={map:labelTable(pivot.parent??pivot,compound),color:ink.color,rubber:rubber.color,layout:new T.Vector4(badge,letterHeight,side,front?1:-1)}
  for(const finish of [rubber,tread,ink,foil])sidewallFlex(finish,damage,flange,edge,side,front,compound)
  wheelSurface(pivot,compound,disc,damage)
  const update=pivot.userData.updateWheel,texture=compound.map
  let dry=texture.image.data,rain
  compound.addEventListener('dispose',function release(){
    compound.removeEventListener('dispose',release)
    delete pivot.userData.updateWheel
    compound.map=compound.bumpMap=null
    texture.image.data=null
    dry=rain=null
  })
  pivot.userData.updateWheel=state=>{
    update(state)
    const wet=!!state?.wetTyre
    if(wet===wetBadge.visible)return
    if(wet&&!rain)rain=rainPattern(dry,texture.image.width,texture.image.height,side,drains)
    const previous=surface.geometry
    surface.geometry=makeTread(wet)
    if(wet)compound.userData.drainage.value.set(grooveDepth,rainCrown,shoulder)
    else compound.userData.drainage.value.setScalar(0)
    texture.image.data=wet?rain:dry
    texture.needsUpdate=true
    ink.color.setHex(wet?compoundColors[4]:compoundColor)
    wetBadge.visible=wet;dryBadge.visible=!wet
    previous.dispose()
  }
  lathe(disc,[[root,rotorPlane],[rotor-0.002,rotorPlane],[rotor,rotorPlane-0.002],[rotor,back+0.002],[rotor-0.002,back],[root,back],[root,rotorPlane]])
  brakeBell(axle,side,rotorPlane,face,root,disc,true)
  formulaCaliper(pivot,side,front,rotorPlane,caliper,bore,steel,disc)
  if(legacy){
    const alloy=material(0x292c31,0.58,0.32)
    alloy.name='wheel-alloy'
    alloyFinish(alloy,lip,side,false,front,shoulderSeat,compound,disc,damage)
    for(let index=0;index<12;index++){
      const angle=index*turn/12
      for(const branch of [-1,1])mesh(splitSpoke(side,face,angle,branch),alloy,0)
      const relief=angle+turn/24
      disk(bore,0.0034,face-0.019,0.003,12,Math.cos(relief)*0.05,Math.sin(relief)*0.05)
    }
  }else{
    const carbon=material(0xffffff,0.23,0.38);carbon.map=weave(pivot.parent??pivot,carbon);carbon.name='wheel-cover'
    carbon.bumpMap=carbon.map;carbon.bumpScale=0.003
    alloyFinish(carbon,lip,side,false,front,shoulderSeat,compound,disc,damage)
    const plate=lathe(carbon,[[0.047,face-0.026],[0.058,face-0.014],[0.086,face-0.007],[0.144,face-0.005],[0.195,face-0.006],[0.208,face-0.009],[lip-0.009,face-0.016]],112,holder)
    const {position,uv}=plate.geometry.attributes
    for(let index=0;index<position.count;index++)uv.setXY(index,position.getX(index)*10,position.getZ(index)*10)
    plate.geometry.rotateZ(plate.rotation.z)
    plate.rotation.z=0
    lathe(graphite,[[0.191,face-0.006],[0.192,face-0.004],[0.194,face-0.004],[0.195,face-0.006]])
    const socket=material(0x0f1013,0.54,0.47)
    socket.name='wheel-cover-seat'
    alloyFinish(socket,lip,side,false,front,shoulderSeat,compound,disc,damage)
    for(let index=0;index<12;index++){
      const angle=index*turn/12
      const level=Math.cos(angle)*0.2,south=Math.sin(angle)*0.2
      disk(socket,0.0048,face-0.0068,0.0036,16,level,south)
      const head=mesh(coverFastener(side,angle),graphite,face,level,south)
      head.geometry.attributes.fitting.array.fill(3)
    }
  }
  disk(bore,0.056,face-0.032,0.024)
  lathe(steel,[[0.035,face-0.022],[0.038,face-0.014],[0.045,face-0.014],[0.05,face-0.022]],64)
  lockFinish(lock,side,face,compound)
  mesh(driveNut(side,face),lock,0)
  lathe(steel,[[0.0225,face-0.02],[0.0225,face+0.003],[0.021,face+0.0045],[0.018,face+0.0045],
    [0.0165,face+0.003],[0.0165,face-0.018]],48)
  lathe(bore,[[0.0165,face-0.018],[0.0165,face+0.001],[0.014,face+0.001],[0.014,face-0.016]],40)
  disk(graphite,0.014,face-0.017,0.005,20)
  for(const direction of [-1,1]){
    bar(steel,direction*Math.PI/2,face+0.002,0.014,0.003,0.011,0.0035)
    disk(graphite,0.0011,face+0.004,0.001,8,0,direction*0.016)
  }
}
