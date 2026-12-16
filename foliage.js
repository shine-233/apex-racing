import * as T from 'three'
import {pitShoulder,railInset,roadHeight} from './surface.js'
import {kerbZones} from './tyres.js'
import {generator} from './materials.js'
import {texture} from './models.js'
import {pineWhorls,crownRadius,parkDensity} from './woodland.js'

const turn=Math.PI*2
const mix=(start,end,ratio)=>start+(end-start)*ratio
const cellKey=(east,south)=>Math.floor(east/20)*100000+Math.floor(south/20)

function leafAtlas(){
  const random=generator(48795)
  const map=texture(1024,1024,ctx=>{
    const stroke=(start,end,color,width)=>{
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(...start);ctx.lineTo(...end);ctx.stroke()
    }
    const twig=(east,up,angle,length,depth)=>{
      const tip=[east+Math.cos(angle)*length,up+Math.sin(angle)*length]
      stroke([east,up],tip,'#443d29',1.5+depth*1.35)
      for(let branch=0;branch<4;branch++){
        const fraction=0.39+0.19*branch,base=[mix(east,tip[0],fraction),mix(up,tip[1],fraction)]
        if(depth>0){
          twig(...base,angle+(branch%2?1:-1)*(0.24+random()*0.81),length*(0.41+random()*0.32),depth-1)
        }else for(let leaf=0;leaf<9;leaf++){
          const offset=random()*turn,distance=random()*28,light=0.26+random()*0.64
          const center=[base[0]+Math.cos(offset)*distance,base[1]+Math.sin(offset)*distance]
          ctx.fillStyle=`rgb(${125*light},${157*light},${67*light})`
          ctx.beginPath();ctx.ellipse(...center,4+random()*7,2+random()*3,offset,0,turn);ctx.fill()
          if(leaf%3===0)stroke(center,[center[0]+6*Math.cos(offset),center[1]+6*Math.sin(offset)],'#d4db7766',1.1)
        }
      }
    }
    ctx.save();ctx.beginPath();ctx.rect(6,6,500,500);ctx.clip()
    for(let index=0;index<6;index++)twig(254,498,-2.47+index*0.369,156+random()*48,2)
    ctx.restore()
    ctx.save();ctx.translate(768,494);ctx.beginPath();ctx.rect(-248,-486,496,490);ctx.clip()
    stroke([0,0],[0,-450],'#493e2b',8)
    for(let layer=0;layer<28;layer++)for(const side of [-1,1]){
      const level=-34-layer*14,reach=side*(0.68+random()*0.31)*(215-layer*6.2),height=-49-random()*43
      stroke([0,level],[reach,level+height],'#413825',3.6)
      for(let shoot=0;shoot<17;shoot++){
        const fraction=shoot/17,east=reach*fraction,up=level+height*fraction
        const slope=side*(0.3+random()*0.82),rise=-32-random()*14
        stroke([east,up],[east-slope*rise,up+rise],'#384725',2.8)
        for(let needle=0;needle<17;needle++){
          const ratio=random(),base=[east-slope*rise*ratio,up+rise*ratio]
          const light=.36+random()*.46+.17*ratio+.14*fraction+.06*side
          const bud=ratio*fraction
          stroke(base,[base[0]+side*(random()*39-10),base[1]-5-random()*22],`rgb(${(76+43*bud)*light},${(114+27*bud)*light},${(72+3*bud)*light})`,1+random()*1.8)
        }
      }
    }
    ctx.restore()
    ctx.save();ctx.beginPath();ctx.rect(6,518,500,500);ctx.clip()
    for(let index=0;index<230;index++){
      const east=59+random()*392,high=114+random()*337,lean=0.34*(east-251)+random()*53-26
      const light=0.41+random()*0.45,base=1010-random()*27
      const shade=ctx.createLinearGradient(east,base,east+lean,base-high)
      shade.addColorStop(0,'#33411c');shade.addColorStop(1,`rgb(${195*light},${213*light},${92*light})`)
      ctx.fillStyle=shade;ctx.beginPath();ctx.moveTo(east,base)
      ctx.quadraticCurveTo(east+lean*0.15,base-high*0.72,east+lean,base-high)
      ctx.quadraticCurveTo(east+lean*0.15+6,base-high*0.72,east+6+random()*6,base);ctx.fill()
    }
    ctx.restore()
    for(let flower=0;flower<14;flower++){
      const east=589+random()*355,up=581+random()*282
      stroke([east+(773-east)*0.42,1007],[east,up],'#617434',5)
      const petals=flower%3===0?'#ffe66a':flower%5===0?'#fc9f77':'#ffffe2'
      for(let index=0;index<7;index++){
        const angle=turn*index/7
        ctx.fillStyle=petals;ctx.beginPath();ctx.ellipse(east+13*Math.cos(angle),up+13*Math.sin(angle),13,6,angle,0,turn);ctx.fill()
      }
      ctx.fillStyle='#f3ae23';ctx.beginPath();ctx.arc(east,up,8,0,turn);ctx.fill()
    }
    ctx.fillStyle='#fff';ctx.fillRect(516,516,38,38)
  })
  map.anisotropy=2
  return map
}

function specimen(kind,detail){
  const random=generator(6117+kind.length*97),positions=[],colors=[],coords=[],indices=[]
  const point=(position,shade,horizontal=0.522,vertical=0.478)=>{
    positions.push(...position);colors.push(shade.r,shade.g,shade.b);coords.push(horizontal,vertical)
    return positions.length/3-1
  }
  const card=(center,angle,tilt,width,height,tile,bright)=>{
    const right=new T.Vector3(Math.cos(angle),0,Math.sin(angle)).multiplyScalar(width/2)
    const tip=new T.Vector3(-Math.sin(angle)*Math.sin(tilt),Math.cos(tilt),Math.cos(angle)*Math.sin(tilt)).multiplyScalar(height).add(center)
    const lower=new T.Color().setScalar(bright*0.57),upper=new T.Color().setScalar(bright)
    const east=tile===3?0.542:tile%2*0.5,up=tile<2?0.5:0
    const rightEdge=tile%2*0.5+0.496
    const index=point(center.clone().sub(right),lower,east+0.004,up+0.004)
    point(center.clone().add(right),lower,rightEdge,up+0.004)
    point(tip.clone().add(right),upper,rightEdge,up+0.496)
    point(tip.clone().sub(right),upper,east+0.004,up+0.496)
    indices.push(index,index+1,index+2,index,index+2,index+3)
  }
  const limb=(base,tip,width,endWidth,sides)=>{
    const direction=tip.clone().sub(base).normalize(),normal=new T.Vector3(1,0,0).cross(direction).normalize()
    const first=positions.length/3
    for(let index=0;index<sides;index++){
      const radial=normal.clone().applyAxisAngle(direction,turn*index/sides)
      const shade=new T.Color(0x655542).multiplyScalar(0.51+random()*0.64)
      point(base.clone().addScaledVector(radial,width),shade);point(tip.clone().addScaledVector(radial,endWidth),shade)
      const here=first+index*2,next=first+(index+1)%sides*2
      indices.push(here,here+1,next,next,here+1,next+1)
    }
  }
  if(kind==='lawn'){
    for(let blade=0;blade<(detail?22:9);blade++){
      const angle=random()*turn,radius=.37*Math.sqrt(random()),across=Math.cos(angle)*radius,along=Math.sin(angle)*radius
      const width=.009+random()*.014,lean=random()*turn,up=.52+random()*.55
      const base=point([across,-.06,along],new T.Color(0x687638))
      point([across+width*Math.cos(lean),-.06,along+width*Math.sin(lean)],new T.Color(0x768644))
      point([across-.043*Math.sin(lean),up,along+.043*Math.cos(lean)],new T.Color(blade%4?0xbbc865:0xd9c688))
      indices.push(base,base+1,base+2)
    }
  }else if(kind==='meadow'||kind==='flowers'){
    const total=detail?4:2
    for(let index=0;index<total;index++){
      const angle=Math.PI*index/total
      card(new T.Vector3(0,-0.068,0),angle,random()*0.48-0.24,0.84+random()*0.29,0.69+random()*0.37,2,0.89+random()*0.4)
      if(kind==='flowers'&&index<2)card(new T.Vector3(),angle*1.73,0.084,0.63,1.27,3,1.37)
    }
    if(detail)for(let blade=0;blade<18;blade++){
      const east=random()*0.64-0.32,south=random()*0.51-0.255,up=0.32+random()*0.7
      const base=point([east,-0.06,south],new T.Color(0x38471b))
      point([east+0.021,-0.06,south+0.016],new T.Color(0x546224))
      point([east*1.43+0.05,up,south*1.32],new T.Color(blade%4?0x9fb255:0xcbbe69))
      indices.push(base,base+1,base+2)
    }
  }else if(kind==='litter'){
    for(let leaf=0;leaf<12;leaf++){
      const center=new T.Vector3(random()-0.5,0.004,random()-0.5),angle=random()*turn
      const axis=new T.Vector3(Math.cos(angle),0,Math.sin(angle)),cross=new T.Vector3(-axis.z,0,axis.x)
      const color=new T.Color([0xab8643,0x906336,0x75602e,0xbd963c,0x73802b][leaf%5])
      const start=point(center.clone().addScaledVector(axis,-0.056),color)
      point(center.clone().addScaledVector(cross,0.028),color)
      point(center.clone().addScaledVector(axis,0.08),color)
      point(center.clone().addScaledVector(cross,-0.028),color)
      point(center.clone().add(new T.Vector3(0,0.017,0)),color.multiplyScalar(1.36))
      for(let edge=0;edge<4;edge++)indices.push(start+edge,start+4,start+(edge+1)%4)
    }
  }else if(kind==='pine'){
    const foot=new T.Vector3(0,-.085,0),top=new T.Vector3(.016,.951,-.026)
    limb(foot,top,.019,.003,detail?8:5)
    for(const {angle,length,level,sag,lift,light,fraction} of pineWhorls(6,.236,.882)){
      const direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const base=foot.clone().lerp(top,(level-foot.y)/(top.y-foot.y))
      const elbow=base.clone().addScaledVector(direction,.59*length);elbow.y-=sag
      const tip=base.clone().addScaledVector(direction,length);tip.y+=lift-sag
      const radius=.0051*(1-.74*fraction),spread=.176-.093*fraction
      if(detail){
        limb(base,elbow,radius,.66*radius,3)
        limb(elbow,tip,.66*radius,.0008,3)
      }else{
        limb(base,tip,radius,.001,3)
        elbow.lerpVectors(base,tip,.59)
      }
      const pitch=1.36-.68*fraction
      for(const side of [-1,1]){
        const fork=elbow.clone().lerp(tip,random()*.54)
        card(fork,-angle+side*.57,pitch+random()*.22,spread*1.09,spread,1,light)
      }
      if(detail)card(base.lerp(elbow,.37),-angle,pitch-.39,spread*1.36,spread*1.29,1,light*.83)
    }
    for(const yaw of [0,Math.PI/2])card(top,yaw,.061,.093,.091,1,1.46)
  }else{
    const shrub=kind==='shrub'
    const foot=new T.Vector3(0,-.085,0),top=new T.Vector3(0.016,0.76,-0.026)
    limb(foot,top,shrub?0.025:0.019,0.004,detail?8:5)
    const branches=shrub?9:15
    for(let index=0;index<branches;index++){
      const angle=index*2.399+random()*0.31,fraction=index/branches,spread=(0.66+0.41*random())*(shrub?0.39:0.232)
      const level=top.y*(shrub?0.064+fraction*0.26:0.302+fraction*0.684)
      const base=foot.clone().lerp(top,(level-foot.y)/(top.y-foot.y))
      const tip=base.clone().add(new T.Vector3(Math.cos(angle)*spread,0.161+0.07*random(),Math.sin(angle)*spread))
      limb(base,tip,0.011,0.002,4)
      const size=shrub?0.696:0.347
      const light=0.67+0.477*fraction+0.053*random()
      for(let layer=0;layer<(detail?3:2);layer++){
        const yaw=angle+layer*1.24,tilt=0.39+random()*0.71
        const start=base.clone().lerp(tip,layer===0?0.42:0.762)
        card(start,yaw,tilt,size*1.29,size,0,light)
      }
      if(detail){
        const fork=tip.clone().add(new T.Vector3(-0.079*Math.sin(angle),0.086,0.079*Math.cos(angle)))
        limb(base.clone().lerp(tip,0.74),fork,0.004,0.001,3)
        card(fork,angle+0.6,-0.34,size*0.73,size*0.58,0,light*1.12)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere()
  return geometry
}

function occupancy(scene,path){
  const cells=new Map(),matrix=new T.Matrix4(),scale=new T.Vector3()
  function reserve(east,south,radius,building){
    const key=cellKey(east,south)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push({east,south,radius,building})
  }
  for(const point of path.points)reserve(point.x,point.z,(point.width??path.track.width)+1.61,false)
  scene.traverse(item=>{
    if(!item.isInstancedMesh||item.geometry.type!=='BoxGeometry')return
    for(let index=0;index<item.count;index++){
      item.getMatrixAt(index,matrix)
      scale.setFromMatrixScale(matrix)
      if(scale.x<1.9||scale.z<1.9)continue
      reserve(matrix.elements[12],matrix.elements[14],Math.hypot(scale.x,scale.z)*0.5+0.48,true)
    }
  })
  return (position,radius,outer)=>{
    const extent=outer?2:1
    for(let across=-extent;across<=extent;across++)for(let forward=-extent;forward<=extent;forward++){
      const list=cells.get(cellKey(position.x+across*20,position.z+forward*20))
      if(!list)continue
      for(const item of list){
        if(!outer&&item.building)continue
        if((position.x-item.east)**2+(position.z-item.south)**2<(radius+item.radius)**2)return false
      }
    }
    return true
  }
}

export function foliage(scene,path,settings){
  const {track,step,count,get}=path
  if(track.city||track.desert||track.id==='US7'||track.id==='US8')return
  const monza=track.id==='IT',mountain=track.region==='hill',high=settings.quality>0.8
  const wall=track.width+5.52,free=occupancy(scene,path)
  const clearance=scene.userData.woodlandClearance
  const aprons=(kerbZones[track.id]??[]).map(zone=>{
    const turn=track.landmarks[zone.turn-1]
    return {side:zone.side,start:turn.distance+zone.start,end:zone.end===undefined?turn.exit+zone.exit:turn.distance+zone.end}
  })
  const atlas=leafAtlas(),material=new T.MeshLambertMaterial({map:atlas,alphaTest:0.37,side:T.DoubleSide,vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      if(vMapUv.y>.5) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.105,0.128,0.096);`)
  }
  const varieties=['meadow','flowers','litter','shrub','oak','pine']
  if(track.id==='US5'||track.id==='BE')varieties.push('lawn')
  const samples={},tintColor=new T.Color()
  const batches=Object.fromEntries(varieties.map(kind=>[kind,{count:0,matrices:new Float32Array(0),colors:new Float32Array(0)}]))
  const span=Math.max(5,Math.round(54/step)),chunks=[]
  for(let index=0;index<count;index+=span){
    const end=Math.min(index+span,count)
    chunks.push({index,end,center:get(Math.floor((index+end)/2)),objects:null})
  }
  const position=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion(),orientation=new T.Euler(),transform=new T.Matrix4()
  const inner=new T.Vector3(),outer=new T.Vector3(),corner=new T.Vector3()
  const normal=new T.Vector3(),vertical=new T.Vector3(0,1,0),slopeRotation=new T.Quaternion()
  function bankVertex(target,point,side,far){
    const toe=far&&scene.userData.bankToe?.(point,side)
    if(toe)return target.set(toe.east,toe.height,toe.south)
    const inset=far?0:railInset(point,side)
    const lateral=side*((point.width??track.width)+(far?44-track.width:Math.max(.04,5.52-inset)))
    return target.set(point.x+point.rx*lateral,roadHeight(point,lateral,wall)-(far?3.82:.069),point.z+point.rz*lateral)
  }
  function vergeVertex(target,point,side,far){
    const trap=track.id==='US5'&&side===1&&point.gravelSide===side
    const loop=side<0&&point.grassEdge
    const limit=loop&&point.accessEdge||5.52-railInset(point,side)
    const lateral=side*((point.width??track.width)+(far?limit:trap?point.gravelOuter:loop||1.56))
    const lift=trap?(far?.006:point.gravelHeight):far||loop?-.016:-.008
    return target.set(point.x+point.rx*lateral,roadHeight(point,lateral,wall)+lift,point.z+point.rz*lateral)
  }
  function bankPosition(point,next,side,along,margin,up,mown=false){
    const inset=mix(railInset(point,side),railInset(next,side),along)
    const first=scene.userData.bankToe?.(point,side),second=scene.userData.bankToe?.(next,side)
    const reach=mix(first?first.span-(point.width??track.width):44-track.width,second?second.span-(next.width??track.width):44-track.width,along)
    const smallVerge=mown&&(side>0?point.gravelSide===side&&next.gravelSide===side:point.grassEdge&&next.grassEdge)
    const ratio=smallVerge?margin:mown?(margin-1.56)/(3.96-inset):Math.min(1,(margin-5.52+inset)/(reach-5.52+inset))
    const vertex=mown?vergeVertex:bankVertex
    vertex(inner,next,side,false)
    vertex(outer,point,side,true)
    if(along+ratio<=1){
      vertex(corner,point,side,false)
      position.copy(corner).multiplyScalar(1-along-ratio).addScaledVector(inner,along).addScaledVector(outer,ratio)
    }else{
      vertex(corner,next,side,true)
      position.copy(corner).multiplyScalar(along+ratio-1).addScaledVector(inner,1-ratio).addScaledVector(outer,1-along)
    }
    position.y+=up
    if(mown){
      T.Triangle.getNormal(inner,outer,corner,normal)
      if(normal.y<0)normal.negate()
      slopeRotation.setFromUnitVectors(vertical,normal)
    }
  }
  function populate(chunk){
    const random=generator(13647+(track.index??0)*19417+chunk.index*317)
    const plant=(kind,width,height,tint,tilt=0,bank=0,yaw=random()*turn)=>{
      tintColor.set(tint).multiplyScalar(0.76+0.42*random())
      if(clearance&&(kind==='oak'||kind==='pine'||kind==='shrub')){
        const geometry=samples[kind]??=specimen(kind,high)
        const reach=crownRadius(geometry)*width+height*1.2*Math.hypot(tilt,bank)
        const ratio=clearance(position.x,position.z)/reach
        if(ratio<.63)return
        if(ratio<1){width*=ratio;height*=ratio}
      }
      if(kind==='lawn')rotation.setFromAxisAngle(vertical,yaw).premultiply(slopeRotation)
      else rotation.setFromEuler(orientation.set(tilt,yaw,bank,'YXZ'))
      transform.compose(position,rotation,scale.set(width,height,width))
      const batch=batches[kind]
      if(batch.count*16===batch.matrices.length){
        const capacity=Math.max(8,batch.count*2)
        const matrices=new Float32Array(capacity*16),colors=new Float32Array(capacity*3)
        matrices.set(batch.matrices);colors.set(batch.colors)
        batch.matrices=matrices;batch.colors=colors
      }
      transform.toArray(batch.matrices,16*batch.count)
      tintColor.toArray(batch.colors,3*batch.count)
      batch.count++
    }
    for(let index=chunk.index;index<chunk.end;index++){
      const point=get(index),next=get(index+1),distance=index*step
      const toe=track.id==='US5'&&distance>=3140&&distance<=3480
      const chute=track.id==='US5'&&distance>=2652&&distance<=2910
      const esses=track.id==='US5'&&distance>=552&&distance<=1368
      const raidillon=track.id==='BE'&&distance>=718&&distance<=1260
      const clipped=toe||chute||esses
      for(const side of [-1,1]){
        const widened=railInset(point,side)<0||railInset(next,side)<0
        if(track.id==='US5'&&(side>0?point.gravelSide===side&&next.gravelSide===side:point.grassEdge&&next.grassEdge)){
          const edge=side<0?'grassEdge':'gravelOuter'
          const space=row=>(side<0&&row.accessEdge||5.52-railInset(row,side))-row[edge]
          const gap=Math.min(space(point),space(next))
          const apron=Math.max(0,gap-1.92)
          const amount=Math.round(Math.min(apron,side<0?9:Infinity)*(high?5.8:2.1))
          for(let tuft=0;tuft<amount;tuft++){
            const fraction=(.56+apron*(tuft+random())/amount)/gap
            bankPosition(point,next,side,.12+random()*.76,fraction,-.006,true)
            const height=.038*(.7+random()*.52)*(1+fraction*.36)
            plant('lawn',.32+random()*.26,height,random()<.45?0xe6d78a:0xdbe5ae)
          }
        }
        if(widened&&!clipped)continue
        const locate=(along,margin,up)=>{
          if(margin>=5.52)return bankPosition(point,next,side,along,margin,up)
          const lateral=side*(mix(point.width??track.width,next.width??track.width,along)+margin)
          const slope=mix(point.bank,next.bank,along),bankOffset=T.MathUtils.clamp(lateral,-wall,wall)*slope
          const descent=mix(0.008,0.016,(margin-1.56)/3.96)
          position.lerpVectors(point,next,along)
          position.x+=lateral*mix(point.rx,next.rx,along);position.z+=lateral*mix(point.rz,next.rz,along)
          position.y+=up-bankOffset-descent
        }
        const growth=0.5+0.28*Math.sin(distance*0.085+side)+0.22*Math.cos(distance*0.174-side*1.35)
        const gravel=track.id==='JP'?point.gravelSide===side||next.gravelSide===side||get(index-1).gravelSide===side:
          clipped?point.gravelSide===side:point.curve*side<-.004
        const hardstand=(point.apronMask|next.apronMask|get(index-1).apronMask)&(side<0?1:2)
        const paved=hardstand||point.paverSide===side||next.paverSide===side||get(index-1).paverSide===side||aprons.some(zone=>zone.side===side&&distance+step+.5>=zone.start&&distance-.5<=zone.end)
        if(!gravel&&!paved&&!pitShoulder(track,distance,side)){
          const mown=clipped||track.id==='US5'&&distance>=3750&&distance<=4130
          const setback=esses||toe&&side>0||chute&&side<0?.46:1.35
          const space=clipped?Math.max(0,5.52-Math.max(railInset(point,side),railInset(next,side))-setback-2.06):0
          const clumps=Math.round((high?11:5)*(0.54+growth)*(clipped?Math.sqrt(space/2.11):monza?1.34:1))
          for(let tuft=0;tuft<clumps;tuft++){
            const margin=clipped?2.06+space*(tuft+random())/clumps:tuft%3===0?4.77+random()*0.4:2.06+random()*2.9
            if(track.id==='US5'&&margin>5.15-Math.max(railInset(point,side),railInset(next,side)))continue
            if(mown||raidillon)bankPosition(point,next,side,random(),margin,clipped||raidillon?-.005:-.003,true)
            else locate(random(),margin,-.012)
            if(!free(position,0.315,false))continue
            const grassHeight=(raidillon?.039+.006*(margin-2):mown?.043:margin>4.64?0.21:0.093)*(0.69+growth*0.76)*(0.76+random()*0.67)
            const blooms=!mown&&margin>3.6&&growth>0.61&&random()<0.147
            plant(mown||raidillon?'lawn':blooms?'flowers':'meadow',0.32+random()*0.37,grassHeight,blooms?0xffffff:random()<0.18?0xe7cd8d:0xecf6c3,point.grade,-point.bank,-point.yaw+random()*0.54)
          }
          if(!clipped&&high&&random()<(monza?0.37:0.12)){
            locate(random(),2.35+random()*2.28,0.008)
            if(free(position,0.62,false))plant('litter',0.84,0.88,0xffecbf,point.grade,-point.bank,-point.yaw)
          }
        }
        if(widened||toe&&side>0)continue
        if(distance<(monza?255:track.id==='CN'?278:162)||distance>count*step-(monza?179:track.id==='CN'?206:116))continue
        const clearing=Math.sin(distance/33+side*1.86)+0.47*Math.sin(distance/16.7-side*0.29)<-0.83
        if(clearing)continue
        const density=monza?parkDensity(distance,side):0
        if(random()<(monza?.12+.49*density:0.26)){
          locate(random(),7.43+random()*2.74,-0.074)
          if(free(position,1.67,true)){
            const size=1.12+random()*1.46
            plant('shrub',size,size*0.94,random()<0.26?0xd4cb79:0xb6ca89)
          }
        }
        if(random()<(monza?.04+.23*density:0.128)){
          const pine=random()<(mountain?0.83:monza?0.133:0.258),height=(monza?8.9:7.4)+random()*5.4
          locate(random(),11.35+random()*4.85,-0.1)
          if(free(position,height*0.4+1.6,true)){
            const hue=pine?0xbac4a1:random()<0.32?0xfce3a9:0xc9deb6
            plant(pine?'pine':'oak',height*(0.78+0.23*random()),height,hue,0.056*random()-0.028,0.052*random()-0.026)
          }
        }
      }
    }
    chunk.objects=[]
    for(const kind of varieties){
      const batch=batches[kind]
      if(!batch.count)continue
      const mesh=new T.InstancedMesh(samples[kind]??=specimen(kind,high),material,batch.count)
      mesh.instanceMatrix.array.set(batch.matrices.subarray(0,batch.count*16))
      mesh.instanceColor=new T.InstancedBufferAttribute(batch.colors.slice(0,batch.count*3),3)
      batch.count=0
      mesh.name=`vegetation-${kind}-${chunk.index}`;mesh.receiveShadow=true
      mesh.castShadow=high&&(kind==='oak'||kind==='pine')
      mesh.computeBoundingSphere()
      const range=kind==='litter'||kind==='lawn'?47:kind==='meadow'||kind==='flowers'?75:kind==='shrub'?114:high?201:132
      const reach=kind==='lawn'?mesh.boundingSphere.center.distanceTo(chunk.center)+mesh.boundingSphere.radius:0
      chunk.objects.push({mesh,range:range+Math.max(span*step/2,reach)})
      scene.add(mesh)
    }
  }
  const last=new T.Vector3(Infinity,Infinity,Infinity),vehicle=new T.Vector3()
  function refresh(sim){
    vehicle.set(sim.x,sim.y,sim.z)
    if(vehicle.distanceToSquared(last)<9)return
    last.copy(vehicle)
    for(const chunk of chunks){
      const distance=vehicle.distanceTo(chunk.center)
      if(distance<(high?249:188)&&!chunk.objects)populate(chunk)
      if(!chunk.objects)continue
      if(distance>335){
        for(const {mesh} of chunk.objects){mesh.removeFromParent();mesh.dispose()}
        chunk.objects=null
      }else for(const {mesh,range} of chunk.objects)mesh.visible=distance<range
    }
  }
  const previous=scene.userData.update,release=scene.userData.dispose
  scene.userData.update=sim=>{previous?.(sim);refresh(sim)}
  scene.userData.dispose=()=>{
    release?.();atlas.dispose();material.dispose()
    for(const geometry of Object.values(samples))geometry.dispose()
    for(const chunk of chunks)if(chunk.objects)for(const {mesh} of chunk.objects){mesh.removeFromParent();mesh.dispose()}
  }
  refresh(get(0))
}
