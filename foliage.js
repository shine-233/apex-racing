import * as T from 'three'
import {lagunaGravel,pitShoulder,railInset,roadHeight} from './surface.js'
import {lagunaShoulder} from './laguna.js'
import {kerbZones} from './tyres.js'
import {generator} from './materials.js'
import {rainfallWind} from './weather-cover.js'
import {updatePlantWind} from './visual-race-wind.js'
import {pineWhorls,crownRadius,parkDensity,plantAtlas,prewarmWoodland,leafTransmission,plantMatrix,nativeLeafLight} from './woodland.js'
import {canopyFlex,canopyFlexGLSL,plantPhaseAxis,plantTemplate} from './terrain-plants.js'
import {shadeStand} from './canopy-habitat.js'
import {groveClimate,landmarkGrowth,mistwoodCover,standMixture,treeForm,vergeHabitat} from './terrain-ecology.js'
import {meadowDetail,needleLitter} from './terrain-verge.js'

const turn=Math.PI*2
const mix=(start,end,ratio)=>start+(end-start)*ratio
const cellKey=(east,south)=>Math.floor(east/20)*100000+Math.floor(south/20)

const leafAtlas=plantAtlas(1024,1024,paintLeaves)
export async function prewarmVegetation(background=false){
  const results=await Promise.all([prewarmWoodland(background),leafAtlas.warm(background)])
  return results.every(Boolean)
}

function paintLeaves(ctx,generator){
  const turn=Math.PI*2
  const mix=(start,end,ratio)=>start+(end-start)*ratio
  const random=generator(48795)
  // Canvas stores these colors as bytes. Avoid parsing three long decimal
  // strings for every needle in the atlas.
  const rgb=(red,green,blue)=>{
    const packed=Math.round(red)*65536+Math.round(green)*256+Math.round(blue)
    return '#'+packed.toString(16).padStart(6,'0')
  }
  const line=(east,up,endX,endY,color,width)=>{
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(east,up);ctx.lineTo(endX,endY);ctx.stroke()
  }
  const stroke=(start,end,color,width)=>line(start[0],start[1],end[0],end[1],color,width)
  const twig=(east,up,angle,length,depth)=>{
    const tip=[east+Math.cos(angle)*length,up+Math.sin(angle)*length]
    stroke([east,up],tip,'#443d29',1.5+depth*1.35)
    for(let branch=0;branch<4;branch++){
      const fraction=0.39+0.19*branch,base=[mix(east,tip[0],fraction),mix(up,tip[1],fraction)]
      if(depth>0){
        twig(...base,angle+(branch%2?1:-1)*(0.24+random()*0.81),length*(0.41+random()*0.32),depth-1)
      }else for(let leaf=0;leaf<9;leaf++){
        const offset=random()*turn,distance=random()*22
        const light=.31+random()*.47+.39*(1-base[1]/512)+.075*Math.cos(offset)
        const center=[base[0]+Math.cos(offset)*distance,base[1]+Math.sin(offset)*distance]
        if(distance>11)stroke(base,center,'#617037',1.6)
        ctx.fillStyle=rgb(55+91*light,78+102*light,39+46*light)
        const radius=4+random()*7,span=2+random()*3
        const dx=Math.cos(offset),dy=Math.sin(offset),x=center[0],y=center[1]
        // Alternate pointed and rounded leaves. The midrib runs from the
        // petiole to the far tip, with a second tone on the folded half.
        if(leaf%3===2){
          ctx.beginPath();ctx.ellipse(x,y,radius,span,offset,0,turn);ctx.fill()
        }else{
          const left=x-radius*dx,down=y-radius*dy,right=x+radius*dx,up=y+radius*dy
          const backing=span*1.88
          ctx.beginPath();ctx.moveTo(left,down)
          ctx.quadraticCurveTo(x+dy*backing,y-dx*backing,right,up)
          ctx.quadraticCurveTo(x-dy*backing,y+dx*backing,left,down);ctx.fill()
          ctx.fillStyle=dx<0?'#363d2745':'#d9ea8d33'
          ctx.beginPath();ctx.moveTo(left,down)
          ctx.quadraticCurveTo(x-dy*backing,y+dx*backing,right,up);ctx.fill()
          if(leaf%3===0)line(left,down,right,up,'#e5ef9080',.76)
        }
      }
    }
  }
  ctx.save();ctx.beginPath();ctx.rect(6,6,500,500);ctx.clip()
  for(let index=0;index<6;index++)twig(254,506,-2.36+index*.321,156+random()*48,2)
  ctx.restore()
  ctx.save();ctx.translate(768,506);ctx.beginPath();ctx.rect(-248,-498,496,500);ctx.clip()
  line(0,0,0,-450,'#493e2b',8)
  // Reuse a compact needle palette across the 16,184 individual strokes.
  const needles=Array.from({length:24},(_,bud)=>Array.from({length:64},(_,level)=>{
    const light=.5+level/80,tip=bud/23
    return rgb((92+39*tip)*light,(126+26*tip)*light,(78+5*tip)*light)
  }))
  for(let layer=0;layer<28;layer++)for(const side of [-1,1]){
    const level=-34-layer*14,reach=side*(0.68+random()*0.31)*(215-layer*6.2),height=-49-random()*43
    stroke([0,level],[reach,level+height],'#413825',3.6)
    for(let shoot=0;shoot<17;shoot++){
      const fraction=shoot/17,east=reach*fraction,up=level+height*fraction
      const slope=side*(0.3+random()*0.82),rise=-32-random()*14,axis=Math.atan(slope)
      stroke([east,up],[east-slope*rise,up+rise],'#384725',2.8)
      for(let needle=0;needle<17;needle++){
        const ratio=(needle+random())/17,x=east-slope*rise*ratio,y=up+rise*ratio
        const light=.55+random()*.39+.19*ratio+.12*fraction+.045*side
        const color=needles[Math.round(ratio*fraction*23)][Math.round((light-.5)*80)]
        const angle=axis+(needle%2?1:-1)*(1.03-.58*ratio+random()*.33)
        const size=(15+random()*15)*(1-.26*ratio*ratio)
        line(x,y,x+Math.sin(angle)*size,y-Math.cos(angle)*size,color,(1.1+random()*1.85)*(1-.28*ratio))
      }
    }
  }
  ctx.restore()
  ctx.save();ctx.beginPath();ctx.rect(6,518,500,500);ctx.clip()
  for(let tuft=0;tuft<10;tuft++){
    const center=77+tuft*39+Math.sin(tuft*4.17)*11
    const vigor=(1-.0021*Math.abs(center-256))*(.79+.21*Math.sin(4.63*tuft))
    for(let blade=0;blade<23;blade++){
      const fan=random()*2-1,east=center+fan*14
      const high=(153+random()*321)*vigor*(1-.27*Math.abs(fan))
      const lean=(.22*fan+.00048*(center-256)+random()*.08-.04)*high
      const light=.69+random()*.33,base=1014-random()*33,width=4+random()*5
      const shade=ctx.createLinearGradient(east,base,east+lean,base-high)
      shade.addColorStop(0,'#607637');shade.addColorStop(1,rgb(184*light,199*light,103*light))
      ctx.fillStyle=shade;ctx.beginPath();ctx.moveTo(east,base)
      ctx.quadraticCurveTo(east+lean*.23,base-high*.74,east+lean,base-high)
      ctx.quadraticCurveTo(east+lean*.23+width*.69,base-high*.74,east+width,base);ctx.fill()
    }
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
  ctx.save();ctx.beginPath();ctx.rect(514,566,34,448);ctx.clip()
  ctx.fillStyle='#efe6d9';ctx.fillRect(514,566,34,448)
  for(let ridge=0;ridge<98;ridge++){
    const east=514+random()*34,up=550+random()*460,length=9+random()*89,bend=random()*5-2.5
    const shade=ridge%4===0?'#fff9eaaf':ridge%3===0?'#65544173':'#9c886d5f'
    ctx.strokeStyle=shade;ctx.lineWidth=.65+random()*1.9
    ctx.beginPath();ctx.moveTo(east,up)
    ctx.quadraticCurveTo(east+bend,up+length*.44,east+.63*bend,up+length);ctx.stroke()
  }
  for(let knot=0;knot<5;knot++){
    const east=519+random()*22,up=590+random()*388
    ctx.strokeStyle='#624d3d7f';ctx.lineWidth=1.3
    ctx.beginPath();ctx.ellipse(east,up,2.4,8+random()*9,.04,0,turn);ctx.stroke()
    line(east,up-5,east-.68,up+2,'#73593eaa',2)
  }
  ctx.restore()
}

const vergeTemplates=new Map()
function scenePlants(kind,detail,limits,habitat,variant){
  const form=kind==='litter'?habitat.conifers:kind==='meadow'||kind==='flowers'?habitat.form:''
  const key=[kind,detail,detail?form:'',detail?variant:0].join('/')
  const create=vergeTemplates.get(key)
  if(create)return create()
  const levels=specimen(kind,detail,limits,habitat,variant)
  vergeTemplates.set(key,plantTemplate(levels))
  return levels
}

function specimen(kind,detail,{range,near,middle},habitat,variant){
  const random=generator(6117+kind.length*97),positions=[],colors=[],coords=[],indices=[],ranges=[]
  const grass=kind==='meadow'||kind==='flowers'||kind==='lawn'
  let limit=range,foldStart=Infinity
  // Use separate texels in the white swatch for grass and opaque surfaces.
  const point=(position,shade,horizontal=grass?.533:.52,vertical=.478)=>{
    positions.push(...position);colors.push(shade.r,shade.g,shade.b);coords.push(horizontal,vertical)
    ranges.push(limit)
    return positions.length/3-1
  }
  const card=(center,angle,tilt,width,height,tile,bright)=>{
    const right=new T.Vector3(Math.cos(angle),0,Math.sin(angle)).multiplyScalar(width/2)
    const tip=new T.Vector3(-Math.sin(angle)*Math.sin(tilt),Math.cos(tilt),Math.cos(angle)*Math.sin(tilt)).multiplyScalar(height).add(center)
    const lower=new T.Color().setScalar(bright*(tile===2?.82:tile===3?.57:.69))
    const upper=new T.Color().setScalar(bright)
    if(tile<2){
      const warmth=.1*Math.sin(angle*2.13+center.y*41)
      upper.r*=1+warmth
      upper.b*=1-warmth
      lower.r*=.94
      lower.b*=1.08
    }
    const east=tile===3?0.542:tile%2*0.5,up=tile<2?0.5:0
    const rightEdge=tile%2*0.5+0.496
    // The outer near-detail sprays fork along a curved midrib. Keep the
    // existing front and back silhouettes and atlas coordinates at the ends.
    if(tile<2&&detail&&limit===near){
      const roll=Math.sin(angle*3.7+center.y*53)
      const middle=center.clone().lerp(tip,.55).addScaledVector(right,.13*roll)
      middle.y+=height*(tile===1?-.09:.058+.05*roll)
      const across=right.clone();across.y=height*.088*roll
      const shade=lower.clone().lerp(upper,.55)
      const index=point(center.clone().sub(right),lower,east+.004,up+.004)
      point(center.clone().add(right),lower,rightEdge,up+.004)
      point(middle.clone().sub(across),shade,east+.004,up+.275)
      point(middle.clone().add(across),shade,rightEdge,up+.275)
      point(tip.clone().sub(right),upper,east+.004,up+.496)
      point(tip.clone().add(right),upper,rightEdge,up+.496)
      indices.push(index,index+1,index+2,index+1,index+3,index+2,index+2,index+3,index+4,index+3,index+5,index+4)
      return
    }
    const index=point(center.clone().sub(right),lower,east+0.004,up+0.004)
    point(center.clone().add(right),lower,rightEdge,up+0.004)
    point(tip.clone().add(right),upper,rightEdge,up+0.496)
    point(tip.clone().sub(right),upper,east+0.004,up+0.496)
    indices.push(index,index+1,index+2,index,index+2,index+3)
  }
  const limb=(base,tip,width,endWidth,sides)=>{
    const direction=tip.clone().sub(base).normalize(),normal=new T.Vector3(1,0,0).cross(direction).normalize()
    const first=positions.length/3,bark=width>=.019
    for(let index=0;index<sides;index++){
      const radial=normal.clone().applyAxisAngle(direction,turn*index/sides)
      const shade=new T.Color(0x655542).multiplyScalar(0.51+random()*0.64)
      const across=bark?.506+.017*(index%2):.52
      if(bark)shade.multiplyScalar(1.47)
      point(base.clone().addScaledVector(radial,width),shade,across,bark?.023:.478)
      point(tip.clone().addScaledVector(radial,endWidth),shade,across,bark?.44:.478)
      const here=first+index*2,next=first+(index+1)%sides*2
      indices.push(here,next,here+1,next,next+1,here+1)
    }
  }
  const bladeTip=(base,east,up,south,width,angle,leanEast,leanSouth,shade)=>{
    const tip=[east+leanEast,up,south+leanSouth]
    if(limit!==near||!detail){
      point(tip,shade)
      indices.push(base,base+1,base+2)
      return
    }
    const bend=[east+leanEast*.24,up*.68,south+leanSouth*.24]
    point(bend,shade.clone().multiplyScalar(.69))
    point([bend[0]+width*.7*Math.cos(angle),bend[1],bend[2]+width*.7*Math.sin(angle)],shade)
    point(tip,shade.multiplyScalar(1.13))
    indices.push(base,base+1,base+2,base+2,base+1,base+3,base+2,base+3,base+4)
  }
  if(kind==='lawn'){
    for(let blade=0;blade<(detail?22:9);blade++){
      limit=blade<(detail?6:4)?range:blade<(detail?13:7)?middle:near
      const angle=random()*turn,radius=.37*Math.sqrt(random()),across=Math.cos(angle)*radius,along=Math.sin(angle)*radius
      const width=.009+random()*.014,lean=random()*turn,up=.52+random()*.55
      const base=point([across,-.06,along],new T.Color(0x687638))
      point([across+width*Math.cos(lean),-.06,along+width*Math.sin(lean)],new T.Color(0x768644))
      bladeTip(base,across,up,along,width,lean,-.043*Math.sin(lean),.043*Math.cos(lean),new T.Color(blade%4?0xbbc865:0xd9c688))
    }
  }else if(kind==='meadow'||kind==='flowers'){
    const total=detail?4:2
    for(let index=0;index<total;index++){
      limit=detail&&index%2?middle:range
      const angle=Math.PI*index/total+.25*Math.sin(index*4.17)
      const offset=index%2?-.13:.09
      const root=new T.Vector3(-Math.sin(angle)*offset,-.068,Math.cos(angle)*offset)
      card(root,angle,random()*.58-.29,.71+random()*.29,.69+random()*.37,2,.76+random()*.31)
      if(kind==='flowers'&&index<2)card(root,angle+.62,.084,.53,1.27-index*.24,3,1.22)
    }
    if(detail)for(let blade=0;blade<5;blade++){
      limit=middle
      const east=random()*0.64-0.32,south=random()*0.51-0.255,up=.32+random()*.7
      const angle=blade*2.4,width=.012+.008*Math.sin(blade*1.74)**2
      const base=point([east,-.06,south],new T.Color(0x596e30))
      point([east+width*Math.cos(angle),-.06,south+width*Math.sin(angle)],new T.Color(0x6a7f39))
      bladeTip(base,east,up,south,width,angle,east*.33-.047*Math.sin(angle),south*.29+.047*Math.cos(angle),
        new T.Color(blade%4?0xa7b961:0xcbbe69))
    }
    if(detail){
      limit=near
      foldStart=positions.length/3
      meadowDetail(point,indices,habitat.form,variant,kind==='flowers')
    }
  }else if(kind==='litter'){
    for(let leaf=0;leaf<12;leaf++){
      limit=leaf<4?range:leaf<8?middle:near
      const center=new T.Vector3(random()-0.5,0.002,random()-0.5),angle=random()*turn
      if(habitat.conifers&&detail&&leaf>=8&&leaf!==10){
        needleLitter(point,indices,random,center,angle)
        continue
      }
      const axis=new T.Vector3(Math.cos(angle),0,Math.sin(angle)),cross=new T.Vector3(-axis.z,0,axis.x)
      const color=new T.Color([0xab8643,0x906336,0x75602e,0xbd963c,0x73802b][leaf%5])
      const length=.066+.013*Math.cos(angle*3),width=.023+.005*Math.sin(angle*2)
      const curl=.004+.008*Math.sin(angle)**2
      const start=point(center.clone().addScaledVector(axis,-.7*length),color)
      point(center.clone().addScaledVector(cross,width),color)
      point(center.clone().addScaledVector(axis,length).setY(center.y+curl),color)
      point(center.clone().addScaledVector(cross,-width),color)
      point(center.clone().addScaledVector(axis,.21*length).setY(center.y+.006+curl*.63),color.multiplyScalar(1.36))
      for(let edge=0;edge<4;edge++)indices.push(start+edge,start+(edge+1)%4,start+4)
    }
  }else if(kind==='pine'){
    const foot=new T.Vector3(0,-.085,0),top=new T.Vector3(.016,.951,-.026)
    limb(foot,top,.019,.003,detail?8:5)
    for(const {angle,length,level,sag,lift,light,fraction} of pineWhorls(6,.236,.882)){
      const direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const base=foot.clone().lerp(top,(level-foot.y)/(top.y-foot.y))
      const elbow=base.clone().addScaledVector(direction,.59*length);elbow.y-=sag
      const tip=base.clone().addScaledVector(direction,length);tip.y+=lift-sag
      const radius=.0051*(1-.74*fraction),spread=.184-.077*fraction
      limit=fraction<.35?range:middle
      if(detail){
        limb(base,elbow,radius,.66*radius,3)
        limb(elbow,tip,.66*radius,.0008,3)
      }else{
        limb(base,tip,radius,.001,3)
        elbow.lerpVectors(base,tip,.59)
      }
      const pitch=1.24-.71*fraction+.14*Math.sin(angle*1.72+level*27)
      for(const side of [-1,1]){
        limit=side===1&&fraction<.86?middle:range
        const fork=elbow.clone().lerp(tip,random()*.62)
        card(fork,-angle+side*.57,pitch+random()*.22,spread*1.09,spread,1,light)
      }
      limit=near
      if(detail)card(base.lerp(elbow,.31),-angle,pitch-.42,spread*1.34,spread*1.42,1,light*.83)
    }
    limit=range
    const leader=top.clone().lerp(foot,.047)
    for(const yaw of [0,Math.PI/2])card(leader,yaw,.061,.107,.137,1,1.46)
  }else{
    const shrub=kind==='shrub'
    const foot=new T.Vector3(0,-.085,0),top=new T.Vector3(0.016,0.76,-0.026)
    limb(foot,top,shrub?0.025:0.019,0.004,detail?8:5)
    const branches=shrub?9:15
    for(let index=0;index<branches;index++){
      const angle=index*2.399+random()*.31,fraction=index/branches
      // Taper the leader and its lateral shoots together so the highest
      // clumps overlap the main crown instead of hanging beyond its outline.
      const taper=shrub?0:T.MathUtils.smoothstep(fraction,.49,1)
      const spread=(.66+.41*random())*(shrub?.39:.244-.166*taper)*(shrub?1:1+.2*Math.sin(angle+.52))
      const level=top.y*(shrub?0.064+fraction*0.26:0.302+fraction*0.684)
      const base=foot.clone().lerp(top,(level-foot.y)/(top.y-foot.y))
      const rise=.161+.07*random()+(shrub?0:.044*Math.sin(1.36*angle))
      const tip=base.clone().add(new T.Vector3(Math.cos(angle)*spread,rise,Math.sin(angle)*spread))
      limit=!shrub&&index<5?range:middle
      limb(base,tip,0.011,0.002,4)
      const size=(shrub?.696:.35-.118*taper)*(1+.086*Math.sin(3.67*index))
      const light=.76+.46*fraction+.13*random()
      for(let layer=0;layer<(detail?3:2);layer++){
        limit=layer===2?near:layer===1&&index%3?middle:range
        // Orient the central spray along the limb and splay both side shoots.
        const yaw=angle-Math.PI/2+(layer===0?0:layer===1?1.01:-1.16)
        const tilt=.34+random()*.72-.23*taper
        const start=base.clone().lerp(tip,layer===0?0.42:0.762)
        card(start,yaw,tilt,size*1.29,size,0,light)
      }
      if(detail){
        limit=near
        const fork=tip.clone().add(new T.Vector3(-0.079*Math.sin(angle),0.086,0.079*Math.cos(angle)))
        limb(base.clone().lerp(tip,0.74),fork,0.004,0.001,3)
        card(fork,angle+.6,-.34,size*.77,size*.57,0,light*(1.05-.13*taper))
      }
    }
  }
  if(detail&&(kind==='oak'||kind==='pine')){
    limit=near
    const roots=kind==='oak'?6:5
    for(let root=0;root<roots;root++){
      const angle=root*turn/roots+.31*Math.sin(root*7.6),reach=.055+.015*Math.cos(angle*4.2)
      const ridge=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const start=ridge.clone().multiplyScalar(.009).setY(.044+.012*Math.sin(angle*2.3))
      const elbow=ridge.clone().multiplyScalar(reach*.62).setY(.012)
      const end=ridge.multiplyScalar(reach).setY(-.041)
      limb(start,elbow,.011,.007,4)
      limb(elbow,end,.007,.002,3)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('plantRange',new T.Uint8BufferAttribute(ranges,1))
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere()
  const {position,normal,uv}=geometry.attributes,axis=new T.Vector3(),facet=new T.Vector3()
  const tones=geometry.attributes.color
  for(let index=0;index<position.count;index++){
    if(!grass&&uv.getY(index)<.5)continue
    const elevation=grass?.72:.17+.29*position.getY(index)
    axis.set(position.getX(index),elevation,position.getZ(index)).normalize()
    if(index>=foldStart){
      // Retain the crease while keeping both sides lit from the upper sky.
      facet.fromBufferAttribute(normal,index)
      if(facet.y<0)facet.negate()
      axis.lerp(facet,.37).normalize()
    }
    normal.setXYZ(index,axis.x,axis.y,axis.z)
    if(!grass){
      const spread=Math.hypot(position.getX(index),position.getZ(index))
      const distance=spread*(kind==='pine'?3.5:kind==='shrub'?1.44:2.48)
      const cover=1-T.MathUtils.smoothstep(distance+position.getY(index)*.68,.18,1.13)
      tones.setXYZ(index,tones.getX(index)*(1-.34*cover),tones.getY(index)*(1-.24*cover),tones.getZ(index)*(1-.13*cover))
    }
  }
  if(detail&&grass)geometry.boundingSphere.radius+=.19
  if(detail&&!grass&&kind!=='litter')geometry.boundingSphere.radius+=.045
  const levels=[geometry,geometry,geometry]
  for(let level=1;level>=0;level--){
    const visible=[]
    for(let offset=0;offset<indices.length;offset+=3){
      const distance=ranges[indices[offset]]
      if(distance===range||level===1&&distance===middle)visible.push(indices[offset],indices[offset+1],indices[offset+2])
    }
    const previous=levels[level+1]
    if(visible.length===previous.index.count){levels[level]=previous;continue}
    const subset=new T.BufferGeometry()
    Object.assign(subset.attributes,geometry.attributes)
    subset.setIndex(visible)
    subset.boundingSphere=geometry.boundingSphere
    levels[level]=subset
  }
  return levels
}

function occupancy(scene,path){
  const cells=new Map(),matrix=new T.Matrix4(),scale=new T.Vector3()
  function reserve(east,south,radius){
    const key=cellKey(east,south)
    let cell=cells.get(key)
    if(!cell)cells.set(key,cell={values:[],roadEnd:0})
    cell.values.push(east,south,radius)
  }
  for(const point of path.points)reserve(point.x,point.z,(point.width??path.track.width)+1.61)
  // Roads precede structures in each cell. Verge blades only need the road prefix.
  for(const cell of cells.values())cell.roadEnd=cell.values.length
  scene.traverse(item=>{
    if(!item.isInstancedMesh||item.geometry.type!=='BoxGeometry')return
    for(let index=0;index<item.count;index++){
      item.getMatrixAt(index,matrix)
      scale.setFromMatrixScale(matrix)
      if(scale.x<1.9||scale.z<1.9)continue
      reserve(matrix.elements[12],matrix.elements[14],Math.hypot(scale.x,scale.z)*0.5+0.48)
    }
  })
  for(const cell of cells.values())cell.values=new Float64Array(cell.values)
  // A verge row plants many blades in the same 20 m cell. Cache the road
  // and structure neighbourhoods separately so sparse trees cannot evict it.
  function neighborhood(extent){
    let lastCell
    const nearby=[]
    return center=>{
      if(center===lastCell)return nearby
      lastCell=center
      nearby.length=0
      for(let across=-extent;across<=extent;across++)for(let forward=-extent;forward<=extent;forward++){
        const cell=cells.get(center+across*100000+forward)
        if(cell&&(extent>1||cell.roadEnd))nearby.push(cell)
      }
      return nearby
    }
  }
  const roads=neighborhood(1),structures=neighborhood(2)
  return (position,radius,outer)=>{
    const center=cellKey(position.x,position.z)
    const nearby=outer?structures(center):roads(center)
    for(const {values,roadEnd} of nearby){
      const end=outer?values.length:roadEnd
      for(let index=0;index<end;index+=3){
        if((position.x-values[index])**2+(position.z-values[index+1])**2<(radius+values[index+2])**2)return false
      }
    }
    return true
  }
}

// The ribbon bake hands the tree index to the streamer once the banks have
// settled. Do not embed it in serializable scene data or rebuild it per tuft.
const canopyBake=new WeakMap()
export function vergeCanopy(scene,wet){
  const previous=canopyBake.get(scene)
  if(previous&&previous.wet===wet)return previous.sample
  const sample=canopyIndex(scene,wet)
  canopyBake.set(scene,{wet,sample})
  return sample
}

function canopyIndex(scene,wet){
  const sun=scene.userData.sunOffset
  if(!sun||sun.y<=0)return null
  const reach=(wet?.035:.19)/sun.y
  const cells=new Map()
  for(const mesh of scene.children){
    if(!mesh.isInstancedMesh)continue
    const {woodlandKind:kind,crownRadius:radius}=mesh.geometry.userData
    if(kind===undefined)continue
    // Surveyed trees supply a measured radius. The remaining circuits use
    // the same crown envelope as the static stand's inter-tree occlusion.
    const reachFactor=radius??(kind===2?.205:kind===3?.49:kind>=4?.45:.34)
    const transforms=mesh.instanceMatrix.array
    for(let i=0;i<mesh.count*16;i+=16){
      const height=transforms[i+5]
      if(height<1)continue
      const span=reachFactor*Math.hypot(transforms[i],transforms[i+2])
      const size=2.4+1.28*span
      const x=transforms[i+12]-sun.x*height*reach,z=transforms[i+14]-sun.z*height*reach
      const right=Math.floor((x+size)/20),bottom=Math.floor((z+size)/20)
      for(let col=Math.floor((x-size)/20);col<=right;col++){
        for(let row=Math.floor((z-size)/20);row<=bottom;row++){
          const key=col*100000+row
          let list=cells.get(key)
          if(!list)cells.set(key,list=[])
          list.push(x,transforms[i+13],z,1/(size*size),Math.min(1,height/8))
        }
      }
    }
  }
  if(!cells.size)return null
  for(const [key,list] of cells)cells.set(key,new Float32Array(list))
  return (x,y,z)=>{
    const list=cells.get(cellKey(x,z))
    if(!list)return 0
    let cover=0
    for(let i=0;i<list.length;i+=5){
      const radius=(x-list[i])**2+.45*(y-list[i+1])**2+(z-list[i+2])**2
      const weight=1-radius*list[i+3]
      if(weight>0)cover+=(1-cover)*weight*weight*list[i+4]
    }
    return cover
  }
}

function crossingHeight(scene){
  const banks=scene.getObjectByName('suzuka-crossing-banks')
  if(!banks)return null
  const ray=new T.Ray(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3()
  ray.direction.set(0,-1,0)
  const {position}=banks.geometry.attributes,indices=banks.geometry.index.array
  const bounds=new T.Box3().setFromBufferAttribute(position)
  // Only visit the few faces under each tree while streaming past the bridge.
  const column=east=>Math.floor((east-bounds.min.x)/4)
  const row=south=>Math.floor((south-bounds.min.z)/4)
  const stride=column(bounds.max.x)+1,cells=[]
  function triangle(index){
    a.fromBufferAttribute(position,indices[index])
    b.fromBufferAttribute(position,indices[index+1])
    c.fromBufferAttribute(position,indices[index+2])
  }
  for(let index=0;index<indices.length;index+=3){
    triangle(index)
    const left=column(Math.min(a.x,b.x,c.x)),right=column(Math.max(a.x,b.x,c.x))
    const top=row(Math.min(a.z,b.z,c.z)),bottom=row(Math.max(a.z,b.z,c.z))
    for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++){
      const bucket=cells[z*stride+x]??=[]
      bucket.push(index)
    }
  }
  // The bridge embankment is split into transverse strips. Either winding
  // occurs, so a top-down query must include the back faces as well.
  return (point,upper)=>{
    if(point.x<bounds.min.x||point.x>bounds.max.x||point.z<bounds.min.z||point.z>bounds.max.z)return point.y
    const candidates=cells[row(point.z)*stride+column(point.x)]
    if(!candidates)return point.y
    ray.origin.copy(point);ray.origin.y=bounds.max.y+1
    for(const index of candidates){
      triangle(index)
      // The upper road replaces its regular bank. On the lower road both
      // surfaces exist and the higher one hides stems planted under it.
      if(ray.intersectTriangle(a,b,c,false,hit))return upper?hit.y:Math.max(point.y,hit.y)
    }
    return point.y
  }
}

// Keep contiguous runs of grass in road order. A 54 m strip can contain
// several hundred tufts, with only its near end in a mirror's narrow view.
// Ranges are local to a pass and never change the root data seen by the
// clearance and shadow systems. WebGL can omit the suffix, WebGPU both ends.
const clumpsPerBlock=16
function grassWindows(viewer,state){
  const clip=new T.Frustum(),projection=new T.Matrix4(),inverse=new T.Matrix4()
  const transform=new T.Matrix4(),identity=new T.Matrix4()
  let coordinates
  function before(renderer,scene,camera){
    const patch=this.grassPatch
    if(!camera?.isPerspectiveCamera||camera.isArrayCamera||!this.frustumCulled||
      !this.matrixWorld.equals(identity)||this.layers.firstInstance||this.layers.tailCount)return
    if(coordinates!==camera.coordinateSystem||!projection.equals(camera.projectionMatrix)||!inverse.equals(camera.matrixWorldInverse)){
      coordinates=camera.coordinateSystem
      projection.copy(camera.projectionMatrix);inverse.copy(camera.matrixWorldInverse)
      clip.setFromProjectionMatrix(transform.multiplyMatrices(projection,inverse),coordinates)
    }
    const {blocks,limit}=patch,range=limit*state.x+.5
    let start=0,end=this.count
    while(end){
      const index=Math.floor((end-1)/clumpsPerBlock),bounds=blocks[index]
      if(clip.intersectsBox(bounds)&&bounds.distanceToPoint(viewer)<range)break
      end=index*clumpsPerBlock
    }
    if(renderer.backend?.instanceRanges){
      while(start<end){
        const bounds=blocks[start/clumpsPerBlock]
        if(clip.intersectsBox(bounds)&&bounds.distanceToPoint(viewer)<range)break
        start+=clumpsPerBlock
      }
    }
    if(!start&&end===this.count)return
    patch.original=this.count
    this.count=end-start
    if(start)this.layers.firstInstance=start
  }
  function after(){
    const patch=this.grassPatch
    if(patch.original===undefined)return
    this.count=patch.original
    patch.original=undefined
    delete this.layers.firstInstance
  }
  return {before,after}
}

function nativeFoliage({source,renderer,tsl},vehicle,state){
  const material=renderer.library.fromMaterial(source)
  const {Fn,attribute,positionLocal,positionView,screenCoordinate,texture,uniform,uv,varyingProperty,wgslFn}=tsl
  const viewer=uniform(vehicle),motion=uniform(state),coord=uv(),range=attribute('plantRange','float')
  const fade=varyingProperty('float','plantFade')
  const canopy=canopyFlex(tsl)
  const age=wgslFn(`fn plantDistance(basis:mat4x4f,point:vec3f,coord:vec2f,viewer:vec3f,state:vec4f,reach:f32)->vec4f{
    let root=basis[3].xyz;
    let depth=distance(root,viewer);
    let limit=reach*state.x;
    if(depth>=limit){return vec4f(0.,0.,0.,1.);}
    let blend=smoothstep(limit-min(23.,limit*.32),limit,depth);
    var moved=point;
    if(depth<46.&&point.y>0.&&coord.y<.5&&(coord.x<.5||coord.x>.527)&&dot(state.zw,state.zw)>0.){
      let phase=dot(root.xz,vec2f(${plantPhaseAxis}))*.64-state.y*2.66;
      let seed=fract(dot(root.xz,vec2f(.1347,.2583)));
      let gust=.67+.4*sin(phase)+.17*cos(phase*2.71+seed*4.9);
      let sway=.15*sin(phase*3.1+seed*12.4+dot(point.xz,vec2f(1.3,.8)));
      let flow=(state.zw*gust+vec2f(-state.w,state.z)*sway)*(1.-smoothstep(18.,46.,depth));
      let wind=vec2f(dot(basis[0].xz,flow),dot(basis[2].xz,flow));
      let size=max(vec2f(.0001),vec2f(dot(basis[0].xyz,basis[0].xyz),dot(basis[2].xyz,basis[2].xyz)));
      let bend=wind/size*length(basis[1].xyz)*point.y*point.y;
      let droop=point.y*(1.-sqrt(max(0.,1.-dot(flow,flow)*point.y*point.y)));
      moved+=vec3f(bend.x,-droop,bend.y);
    }else if(point.y>0.&&depth<141.&&(coord.y>.5||(coord.x>=.5&&coord.x<=.527))){
      moved+=canopyOffset(basis,point,state.zw,state.y,depth);
    }
    return vec4f(moved,blend);
  }`,[canopy])
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    const plant=age(plantMatrix(builder),positionLocal,coord,viewer,motion,range).toVar()
    fade.assign(plant.w)
    return plant.xyz
  })()
  const paint=wgslFn(`fn plantPaint(point:vec2f,texel:vec4f,depth:f32,pixel:vec2f,fade:f32)->vec4f{
    let leaf=point.y>.5;
    let mip=select(smoothstep(18.,65.,depth),smoothstep(42.,156.,depth),leaf);
    let threshold=fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715))));
    let visible=texel.a>=.37-.085*mip&&threshold>=fade;
    let gain=select(1.+.82*(1.-texel.a),1./max(.5,mix(1.,texel.a,.88)),leaf);
    return vec4f(texel.rgb*gain,select(0.,1.,visible));
  }`)
  material.colorNode=paint(coord,texture(source.map),positionView.z.negate(),screenCoordinate.xy,fade)
  const leaf=coord.y.greaterThan(.5)
  const twoSided=leaf.or(coord.x.lessThan(.5)).or(coord.x.greaterThan(.527))
  nativeLeafLight(material,tsl,leaf,twoSided)
  return material
}

export function foliage(scene,path,settings){
  const {track,step,count,get}=path
  if(track.city||track.desert)return
  const monza=track.id==='IT',mountain=track.region==='hill',high=settings.quality>0.8
  if(high)shadeStand(scene,settings.wet)
  const streamed=track.id!=='US7'&&track.id!=='US8'
  let canopy=streamed&&high?vergeCanopy(scene,settings.wet):null
  canopyBake.delete(scene)
  if(!streamed)return
  const climate=groveClimate(track,settings.wet)
  const form=treeForm(track)
  const view=landmarkGrowth(path)
  const habitat=vergeHabitat(track,settings.wet)
  const firRate=mountain?.83:monza?.133:.258
  const mixture=standMixture(track,firRate)
  const markedGravel=track.id==='JP'||track.id==='DE2'
  const wall=track.width+5.52
  let free=occupancy(scene,path)
  let bridgeFloor=track.id==='JP'?crossingHeight(scene):null
  const shoulder=track.id==='US9'?lagunaShoulder:1.56
  const clearance=scene.userData.woodlandClearance
  const aprons=(kerbZones[track.id]??[]).map(zone=>{
    const turn=track.landmarks[zone.turn-1]
    return {side:zone.side,start:turn.distance+zone.start,end:zone.end===undefined?turn.exit+zone.exit:turn.distance+zone.end}
  })
  const atlas=leafAtlas.acquire()
  const material=new T.MeshLambertMaterial({map:atlas,alphaTest:0.37,side:T.DoubleSide,vertexColors:true})
  const vehicle=new T.Vector3()
  const requestedScale=()=>Number.isFinite(settings.detailScale)?T.MathUtils.clamp(settings.detailScale,.4,1):1
  const state=new T.Vector4(requestedScale(),0,0,0),windSample={}
  const windows=grassWindows(vehicle,state)
  material.createNativeMaterial=params=>nativeFoliage(params,vehicle,state)
  material.onBeforeCompile=shader=>{
    shader.uniforms.plantViewer={value:vehicle}
    shader.uniforms.plantState={value:state}
    shader.vertexShader=`uniform vec3 plantViewer;
      uniform vec4 plantState;
      attribute float plantRange;
      varying float plantFade;
      ${canopyFlexGLSL}
    `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      plantFade=0.;
      #ifdef USE_INSTANCING
        vec3 plantRoot=instanceMatrix[3].xyz;
        float distanceToRoot=distance(plantViewer,plantRoot);
        float plantLimit=plantRange*plantState.x;
        if(distanceToRoot>=plantLimit){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        plantFade=smoothstep(plantLimit-min(23.,plantLimit*.32),plantLimit,distanceToRoot);
        if(distanceToRoot<46.&&position.y>0.&&uv.y<.5&&(uv.x<.5||uv.x>.527)&&dot(plantState.zw,plantState.zw)>0.){
          float phase=dot(plantRoot.xz,vec2(${plantPhaseAxis}))*.64-plantState.y*2.66;
          float seed=fract(dot(plantRoot.xz,vec2(.1347,.2583)));
          float gust=.67+.4*sin(phase)+.17*cos(phase*2.71+seed*4.9);
          float sway=.15*sin(phase*3.1+seed*12.4+dot(position.xz,vec2(1.3,.8)));
          vec2 flow=(plantState.zw*gust+vec2(-plantState.w,plantState.z)*sway)*(1.-smoothstep(18.,46.,distanceToRoot));
          vec2 wind=vec2(dot(instanceMatrix[0].xz,flow),dot(instanceMatrix[2].xz,flow));
          vec2 size=max(vec2(.0001),vec2(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));
          transformed.xz+=wind/size*length(instanceMatrix[1].xyz)*position.y*position.y;
          transformed.y*=sqrt(max(0.,1.-dot(flow,flow)*position.y*position.y));
        }else if(position.y>0.&&distanceToRoot<141.&&(uv.y>.5||(uv.x>=.5&&uv.x<=.527))){
          transformed+=canopyOffset(instanceMatrix,position,plantState.zw,plantState.y,distanceToRoot);
        }
      #endif`)
    shader.fragmentShader='varying float plantFade;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`
      // Thin blades and needles lose coverage as the atlas is minified.
      float grassMip=smoothstep(18.,65.,vViewPosition.z);
      float leafMip=smoothstep(42.,156.,vViewPosition.z);
      float coverage=vMapUv.y>.5?leafMip:grassMip;
      if(diffuseColor.a<alphaTest-.085*coverage)discard;
      if(plantFade>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<plantFade)discard;
    `).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      // Keep blade and leaf lighting two-sided, but preserve bark and litter normals.
      if(vMapUv.y>.5||vMapUv.x<.5||vMapUv.x>.527)normal*=faceDirection;
      if(vMapUv.y>.5)diffuseColor.rgb/=max(.5,mix(1.,diffuseColor.a,.88));
      else diffuseColor.rgb*=1.+.82*(1.-diffuseColor.a);`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      if(vMapUv.y>.5){${leafTransmission}}`)
  }
  const varieties=['meadow','flowers','litter','shrub','oak','pine']
  // Packed pending plant: position, tilt/yaw/bank or slope X/yaw/Z,
  // three scale components, sRGB swatch and brightness. All integer swatches
  // fit exactly in Float32. Expansion never advances the placement RNG.
  const stride=11
  if(track.id==='US5'||track.id==='BE')varieties.push('lawn')
  const samples={},palette=new Map()
  const batches={}
  function models(kind,variant=0){
    const key=variant?kind+'-alternate':kind
    return samples[key]??=scenePlants(kind,high,batches[kind],habitat,variant)
  }
  const sample=(kind,variant)=>models(kind,variant)[2]
  function releaseSamples(){
    for(const geometry of new Set(Object.values(samples).flat()))geometry.dispose()
  }
  atlas.addEventListener('dispose',releaseSamples)
  for(const kind of varieties){
    const woody=kind==='oak'||kind==='pine'||kind==='shrub'
    const [near,middle,range]=kind==='litter'||kind==='lawn'?[16,31,47]:!woody?[25,48,75]:
      kind==='shrub'?[40,74,114]:high?[67,126,201]:[46,86,132]
    batches[kind]={woody,near,middle,range,count:0,transforms:new Float32Array(0)}
  }
  const span=Math.max(5,Math.round(54/step)),chunks=[]
  const fadeSpan=18,preloadMargin=28
  for(let index=0;index<count;index+=span){
    const end=Math.min(index+span,count)
    chunks.push({index,end,center:get(Math.floor((index+end)/2)),objects:null})
  }
  const position=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion(),orientation=new T.Euler(),transform=new T.Matrix4()
  const firstInner=new T.Vector3(),nextInner=new T.Vector3(),firstOuter=new T.Vector3(),nextOuter=new T.Vector3()
  const strip={point:null,side:0,verge:false,narrow:false}
  const normal=new T.Vector3(),vertical=new T.Vector3(0,1,0),slopeRotation=new T.Quaternion()
  const bladeBounds=new T.Sphere()
  function materialize(entry){
    const {kind,count,transforms}=entry
    const mesh=new T.InstancedMesh(sample(kind,entry.variant),material,0)
    mesh.matrixAutoUpdate=false
    mesh.count=count
    const matrices=new Float32Array(count*16)
    if(entry.parked){
      for(let from=0,to=0;from<transforms.length;from+=3,to+=4){
        matrices[to]=transforms[from]
        matrices[to+1]=transforms[from+1]
        matrices[to+2]=transforms[from+2]
        if(to%16===12)matrices[to+3]=1
      }
    }else{
      const colors=new Float32Array(count*3)
      const bounds=new T.Sphere(),woody=batches[kind].woody
      const blocks=!woody&&count>=clumpsPerBlock*2?[]:null
      let block,radius
      const variation=kind!=='flowers'&&kind!=='litter'
      const shadeWeight=(settings.wet?.18:.26)*(woody?.66:1)
      entry.roots=new T.Box3()
      for(let index=0;index<count;index++){
        const offset=index*stride
        position.fromArray(transforms,offset)
        entry.roots.expandByPoint(position)
        const x=transforms[offset+3],yaw=transforms[offset+4],z=transforms[offset+5]
        if(woody)rotation.setFromEuler(orientation.set(x,yaw,z,'YXZ'))
        else{
          // Rotation from +Y to an upward verge normal has zero Y term.
          slopeRotation.set(x,0,z,Math.sqrt(Math.max(0,1-x*x-z*z)))
          rotation.setFromAxisAngle(vertical,yaw).premultiply(slopeRotation)
        }
        scale.fromArray(transforms,offset+6)
        const tint=transforms[offset+9],brightness=transforms[offset+10]
        let shade=palette.get(tint)
        if(!shade){shade=new T.Color(tint);palette.set(tint,shade)}
        const warmth=variation?.56*Math.sin(.32*position.x+.09*position.z)+.44*Math.cos(.14*position.x-.37*position.z):0
        const cover=canopy&&(!woody||kind==='shrub')?canopy(position.x,position.y,position.z):0
        const soil=variation?climate(position.x,position.z):0
        const dry=kind==='pine'?soil*.46-.25:kind==='meadow'&&high?
          habitat.stress(position,slopeRotation,cover,soil):woody?soil:soil*(1-.71*cover)
        if(kind==='meadow')scale.y*=1-.14*dry
        const indirect=brightness*(1-cover*shadeWeight)
        colors[index*3]=shade.r*indirect*(1+.13*warmth-.12*cover+.19*dry)
        colors[index*3+1]=shade.g*indirect*(1+.026*warmth-.047*dry)
        colors[index*3+2]=shade.b*indirect*(1-.16*warmth+.11*cover-.21*dry)
        transform.compose(position,rotation,scale).toArray(matrices,index*16)
        bounds.union(bladeBounds.copy(mesh.geometry.boundingSphere).applyMatrix4(transform))
        if(blocks){
          if(index%clumpsPerBlock===0){block=new T.Box3();blocks.push(block);radius=0}
          block.expandByPoint(position).expandByPoint(bladeBounds.center)
          radius=Math.max(radius,bladeBounds.radius)
          if((index+1)%clumpsPerBlock===0||index+1===count)block.expandByScalar(radius+.15)
        }
      }
      entry.colors=colors
      entry.bounds=bounds
      entry.blocks=blocks
    }
    mesh.instanceMatrix=new T.InstancedBufferAttribute(matrices,16)
    mesh.instanceColor=new T.InstancedBufferAttribute(entry.colors,3)
    mesh.name=`vegetation-${kind}-${entry.index}`;mesh.receiveShadow=true
    if(entry.blocks){
      mesh.grassPatch={blocks:entry.blocks,limit:batches[kind].range}
      mesh.onBeforeRender=windows.before
      mesh.onAfterRender=windows.after
    }
    mesh.castShadow=high&&(kind==='oak'||kind==='pine')
    if(mesh.castShadow)mesh.farShadowGeometry=models(kind,entry.variant)[1]
    mesh.boundingSphere=entry.bounds
    entry.mesh=mesh
    entry.level=-1
    entry.transforms=null
    scene.add(mesh)
  }
  // A driver can turn back before this section leaves the tree draw range.
  // Retain the compact transforms for that case, with no GPU buffers attached.
  function parkPatch(entry){
    const {mesh,count}=entry
    // Omit only the constant affine row. Repeated turnarounds remain bit-exact
    // even for grass that tapers to zero at a closed verge.
    const matrices=mesh.instanceMatrix.array,transforms=new Float32Array(count*12)
    for(let from=0,to=0;from<matrices.length;from+=4,to+=3){
      transforms[to]=matrices[from]
      transforms[to+1]=matrices[from+1]
      transforms[to+2]=matrices[from+2]
    }
    mesh.removeFromParent();mesh.dispose()
    entry.mesh=null;entry.parked=true
    entry.transforms=transforms
  }
  function bankVertex(target,point,side,far){
    const toe=far&&scene.userData.bankToe?.(point,side)
    if(toe){
      target.set(toe.east,toe.height,toe.south)
      return toe.span-(point.width??track.width)
    }
    const inset=far?0:railInset(point,side)
    const margin=far?44-track.width:Math.max(.04,5.52-inset)
    const lateral=side*((point.width??track.width)+margin)
    target.set(point.x+point.rx*lateral,roadHeight(point,lateral,wall)-(far?3.82:.069),point.z+point.rz*lateral)
    return margin
  }
  function vergeVertex(target,point,side,far,narrow){
    const trap=narrow&&side>0
    const loop=narrow&&side<0&&point.grassEdge
    const limit=loop&&point.accessEdge||5.52-(track.id==='US5'?railInset(point,side):0)
    const margin=far?limit:trap?point.gravelOuter:loop||shoulder
    const lateral=side*((point.width??track.width)+margin)
    const lift=trap?(far?.006:point.gravelHeight):far||loop?-.016:-.008
    target.set(point.x+point.rx*lateral,roadHeight(point,lateral,wall)+lift,point.z+point.rz*lateral)
    return margin
  }
  const lowerSlope=new T.Quaternion(),upperSlope=new T.Quaternion()
  function alignSlope(rotation,corner){
    T.Triangle.getNormal(nextInner,firstOuter,corner,normal)
    if(normal.y<0)normal.negate()
    if(normal.y<.001)normal.copy(vertical)
    rotation.setFromUnitVectors(vertical,normal)
  }
  function bankPosition(point,next,side,along,margin,up,verge=false,narrow=false){
    if(point!==strip.point||side!==strip.side||verge!==strip.verge||narrow!==strip.narrow){
      strip.point=point;strip.side=side;strip.verge=verge;strip.narrow=narrow
      const vertex=verge?vergeVertex:bankVertex
      const firstEdge=vertex(firstInner,point,side,false,narrow)
      strip.firstEnd=vertex(firstOuter,point,side,true,narrow)
      strip.nextEdge=vertex(nextInner,next,side,false,narrow)
      const nextEnd=vertex(nextOuter,next,side,true,narrow)
      strip.firstSpan=Math.max(.0001,strip.firstEnd-firstEdge)
      strip.nextSpan=Math.max(.0001,nextEnd-strip.nextEdge)
      if(verge){alignSlope(lowerSlope,firstInner);alignSlope(upperSlope,nextOuter)}
    }
    let ratio=margin
    if(!narrow){
      // The strip is split from the first outer point to the next inner point.
      // Only one cross-section contributes width on each side of that diagonal.
      const diagonal=mix(strip.firstEnd,strip.nextEdge,along)
      const width=margin<diagonal?strip.firstSpan:strip.nextSpan
      ratio=T.MathUtils.clamp(1-along+(margin-diagonal)/width,0,1)
    }
    if(along+ratio<=1){
      position.copy(firstInner).multiplyScalar(1-along-ratio).addScaledVector(nextInner,along).addScaledVector(firstOuter,ratio)
      if(verge)slopeRotation.copy(lowerSlope)
    }else{
      position.copy(nextOuter).multiplyScalar(along+ratio-1).addScaledVector(nextInner,1-ratio).addScaledVector(firstOuter,1-along)
      if(verge)slopeRotation.copy(upperSlope)
    }
    if(bridgeFloor&&!verge)position.y=bridgeFloor(position,strip.crossing)
    position.y+=up
  }
  function populate(chunk,squared){
    const random=generator(13647+(track.index??0)*19417+chunk.index*317)
    const plant=(kind,width,height,tint,tilt=0,bank=0,yaw=random()*turn,depth)=>{
      const batch=batches[kind]
      const brightness=0.76+0.42*random()
      // Keep each crown within the radial clearance below while allowing
      // narrow profiles and small groups of broader, shorter oaks.
      if(kind==='oak'||kind==='pine'){
        const shape=Math.sin(position.x*.39+position.z*.23)
        width*=form.spread*(1+.135*shape)
        height*=form.height*(1-.083*shape)
        if(view){
          const scale=view(position.x,position.y,position.z,height,width)
          width*=.15+.85*scale
          height*=scale
        }
        depth=width*(.86+.14*Math.cos(2.3*yaw))
      }
      if(batch.woody&&track.id==='A04'){
        const cover=mistwoodCover(position.x,position.z)
        const roll=(brightness-.76)/.42
        if(roll>cover*(kind==='shrub'?1.6:1))return
        height*=.66+.34*cover
      }
      if(clearance&&batch.woody){
        const geometry=sample(kind)
        const reach=crownRadius(geometry)*width+height*1.2*Math.hypot(tilt,bank)
        const ratio=clearance(position.x,position.z)/reach
        if(ratio<.63)return
        if(ratio<1){width*=ratio;height*=ratio;if(depth!==undefined)depth*=ratio}
      }
      if(batch.count*stride===batch.transforms.length){
        const capacity=Math.max(8,batch.count*2)
        const transforms=new Float32Array(capacity*stride)
        transforms.set(batch.transforms)
        batch.transforms=transforms
      }
      const offset=batch.count*stride,values=batch.transforms
      position.toArray(values,offset)
      values[offset+3]=batch.woody?tilt:slopeRotation.x
      values[offset+4]=yaw
      values[offset+5]=batch.woody?bank:slopeRotation.z
      values[offset+6]=width;values[offset+7]=height;values[offset+8]=depth??width
      values[offset+9]=tint;values[offset+10]=brightness
      batch.count++
    }
    for(let index=chunk.index;index<chunk.end;index++){
      const point=get(index),next=get(index+1),distance=index*step
      strip.crossing=bridgeFloor&&Math.abs(distance-4691)<53+step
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
            bankPosition(point,next,side,.12+random()*.76,fraction,-.006,true,true)
            const height=.038*(.7+random()*.52)*(1+fraction*.36)
            plant('lawn',.32+random()*.26,height,random()<.45?0xe6d78a:0xdbe5ae)
          }
        }
        if(widened&&!clipped)continue
        const growth=0.5+0.28*Math.sin(distance*0.085+side)+0.22*Math.cos(distance*0.174-side*1.35)
        const gravel=markedGravel?point.gravelSide===side||next.gravelSide===side||get(index-1).gravelSide===side:
          track.id==='US9'?lagunaGravel(path,index,side):clipped?point.gravelSide===side:point.curve*side<-.004
        const hardstand=(point.apronMask|next.apronMask|get(index-1).apronMask)&(side<0?1:2)
        const paved=hardstand||point.paverSide===side||next.paverSide===side||get(index-1).paverSide===side||aprons.some(zone=>zone.side===side&&distance+step+.5>=zone.start&&distance-.5<=zone.end)
        if(!gravel&&!paved&&!pitShoulder(track,distance,side)){
          const mown=clipped||track.id==='US5'&&distance>=3750&&distance<=4130
          const setback=esses||toe&&side>0||chute&&side<0?.46:1.35
          const space=clipped?Math.max(0,5.52-Math.max(railInset(point,side),railInset(next,side))-setback-2.06):0
          const available=5.52-shoulder-Math.max(railInset(point,side),railInset(next,side))
          const taper=track.id==='CA'?T.MathUtils.clamp(available/3.96,0,1):1
          // At the Nordschleife both verges can carry grass on a tight bend.
          // Share the original row budget across the two sides of the asphalt.
          const doubleVerge=track.id==='DE2'&&Math.abs(point.curve)>.004&&!point.gravelSide&&!point.paverSide
          const density=clipped?Math.sqrt(space/2.11):monza?1.34:doubleVerge?.5:1
          const clumps=Math.round((high?11:5)*(0.54+growth)*density)
          for(let tuft=0;tuft<clumps;tuft++){
            const margin=clipped?2.06+space*(tuft+random())/clumps:tuft%3===0?4.77+random()*0.4:2.06+random()*2.9
            if(track.id==='US5'&&margin>5.15-Math.max(railInset(point,side),railInset(next,side)))continue
            const offset=shoulder+taper*mix(margin-shoulder,1.98,.23*(1-taper))
            bankPosition(point,next,side,random(),offset,clipped||raidillon?-.005:mown?-.003:-.009,true)
            if(!free(position,.315*taper,false))continue
            const grassHeight=(raidillon?.039+.006*(margin-2):mown?.043:margin>4.64?0.21:0.093)*(0.69+growth*0.76)*(0.76+random()*0.67)
            const blooms=!mown&&margin>3.6&&growth>0.61&&random()<0.147
            const width=.32+random()*.37
            const tint=blooms?0xffffff:random()<.18?0xe7cd8d:0xecf6c3
            const heading=-point.yaw+random()*(mown||raidillon?.54:turn*taper)
            plant(mown||raidillon?'lawn':blooms?'flowers':'meadow',width*taper,grassHeight*(.36+.64*taper),tint,0,0,heading,width*Math.sqrt(taper))
          }
          if(!clipped&&high&&random()<(monza?0.37:0.12)){
            const fraction=Math.min(1,available/3.96)
            bankPosition(point,next,side,random(),shoulder+fraction*(.79+random()*2.28),.001,true)
            if(available>.18&&free(position,.62*fraction,false))plant('litter',.84*fraction,.88,0xffecbf,0,0,-point.yaw,.84)
          }
        }
        if(widened||toe&&side>0)continue
        if(distance<(monza?255:track.id==='CN'?278:162)||distance>count*step-(monza?179:track.id==='CN'?206:116))continue
        const clearing=Math.sin(distance/33+side*1.86)+0.47*Math.sin(distance/16.7-side*0.29)<-0.83
        if(clearing)continue
        const density=monza?parkDensity(distance,side):0
        if(random()<(monza?.12+.49*density:0.26)){
          bankPosition(point,next,side,random(),7.43+random()*2.74,-.074)
          if(free(position,1.67,true)){
            const size=1.12+random()*1.46
            plant('shrub',size,size*0.94,random()<0.26?0xd4cb79:0xb6ca89)
          }
        }
        if(random()<(monza?.04+.23*density:0.128)){
          const roll=random(),height=(monza?8.9:7.4)+random()*5.4
          bankPosition(point,next,side,random(),11.35+random()*4.85,-.1)
          if(free(position,height*0.4+1.6,true)){
            const pine=mixture(position.x,position.z,roll)===2
            // Keep the seed advances tied to the original distribution.
            const tone=roll<firRate?roll/firRate:random()
            const hue=pine?0xd5ddc9:tone<.32?0xf8e6bb:0xd5e9d3
            plant(pine?'pine':'oak',height*(0.78+0.23*random()),height,hue,0.056*random()-0.028,0.052*random()-0.026)
          }
        }
      }
    }
    chunk.objects=[]
    for(const kind of varieties){
      const batch=batches[kind]
      if(!batch.count)continue
      const margin=span*step/2
      // Pick a silhouette per patch, preserving a single draw for each kind.
      const variant=high&&(kind==='meadow'||kind==='flowers')?habitat.variation(chunk.center):0
      const entry={kind,variant,index:chunk.index,center:chunk.center,margin,count:batch.count,mesh:null,parked:false,
        transforms:batch.transforms}
      // Visible sections can expand straight from the shared staging arrays.
      // Only deferred entries own a copy past the end of this call.
      if(kind==='lawn'||squared<=(margin+batch.range*state.x+preloadMargin)**2)materialize(entry)
      else entry.transforms=batch.transforms.slice(0,batch.count*stride)
      chunk.objects.push(entry)
      batch.count=0
    }
  }
  function releaseChunk(chunk){
    for(const {mesh} of chunk.objects)if(mesh){mesh.removeFromParent();mesh.dispose()}
    chunk.objects=null
  }
  const last=new T.Vector3(Infinity,Infinity,Infinity)
  // Mirrors and reflection probes choose the same level of detail as the driver.
  scene.userData.woodlandViewer=vehicle
  scene.userData.woodlandMotion=state
  const active=[]
  let disposed=false,pending=false,swaps=0
  function updateLevel(entry,batch,distance){
    const current=entry.level,near=batch.near*state.x,middle=batch.middle*state.x
    const next=distance<near+(current===2?15:7)?2:distance<middle+(current>=1?18:8)?1:0
    if(next===current)return
    const geometry=models(entry.kind,entry.variant)[next]
    if(current>=0&&geometry!==entry.mesh.geometry){
      const urgent=next>current&&distance<(next===2?near:middle)+3
      if(!urgent&&swaps<=0){pending=true;return}
      swaps--
    }
    entry.mesh.geometry=geometry
    entry.level=next
  }
  function refresh(sim){
    if(disposed)return
    vehicle.set(sim.x,sim.y??sim.road?.y??0,sim.z)
    state.y=sim.clock??0
    if(high)updatePlantWind(state,windSample,sim,settings.wet,rainfallWind)
    const target=requestedScale(),movement=vehicle.distanceToSquared(last)
    if(movement<9&&!pending&&target===state.x)return
    const jump=movement>42**2
    state.x=jump?target:T.MathUtils.clamp(target,state.x-.018,state.x+.018)
    last.copy(vehicle)
    pending=false
    swaps=high?4:2
    let expansions=2,nearest=null
    const loadRange=(high?48:56)+batches.oak.range*state.x
    active.length=0
    for(const chunk of chunks){
      const squared=chunk.squared=vehicle.distanceToSquared(chunk.center)
      if(chunk.objects){
        if(squared>(loadRange+42)**2){releaseChunk(chunk);continue}
      }else{
        if(squared>=loadRange**2)continue
        if(jump&&squared<156**2)populate(chunk,squared)
        else{
          if(nearest)pending=true
          if(!nearest||squared<nearest.squared)nearest=chunk
          continue
        }
      }
      active.push(chunk)
    }
    if(nearest){
      populate(nearest,nearest.squared)
      active.push(nearest)
    }
    for(const chunk of active){
      const squared=chunk.squared
      for(const entry of chunk.objects){
        const batch=batches[entry.kind]
        const range=entry.margin+batch.range*state.x
        if(!entry.mesh){
          if(squared>(range+preloadMargin)**2)continue
          if(!jump&&expansions<=0&&squared>(range+fadeSpan+3)**2){pending=true;continue}
          materialize(entry)
          expansions--
        }
        const distance=entry.roots.distanceToPoint(vehicle)
        updateLevel(entry,batch,distance)
        if(!batch.woody&&entry.kind!=='lawn'&&squared>(range+66)**2){
          parkPatch(entry)
          continue
        }
        // The shader fades each blade at its own root. Avoid a second fade
        // tied to the chunk centre, especially on hairpins and steep banks.
        entry.mesh.visible=distance<batch.range*state.x+3
      }
    }
  }
  const previous=scene.userData.update,release=scene.userData.dispose
  scene.userData.update=sim=>{previous?.(sim);refresh(sim)}
  scene.userData.dispose=()=>{
    if(disposed)return
    disposed=true
    delete scene.userData.woodlandViewer
    delete scene.userData.woodlandMotion
    release?.()
    for(const chunk of chunks)if(chunk.objects)releaseChunk(chunk)
    atlas.removeEventListener('dispose',releaseSamples)
    releaseSamples()
    leafAtlas.release()
    material.map=null
    material.dispose()
    for(const kind of varieties){
      delete samples[kind]
      delete batches[kind]
    }
    free=null
    canopy=null
    bridgeFloor=null
    active.length=0
    chunks.length=0
  }
  refresh(get(0))
}
