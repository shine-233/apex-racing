import * as T from 'three'
import {texture} from './models.js'
import {generator} from './materials.js'
import {railInset,roadHeight} from './surface.js'

const tau=2*Math.PI
let atlas
let atlasUsers=0

export function* pineWhorls(levels,base,top){
  const random=generator(7837+levels*231)
  const phase=random()*tau
  for(let tier=0;tier<levels;tier++){
    const fraction=tier/(levels-1),heading=phase+tier*2.4
    const altitude=base+(top-base)*(fraction+.021*Math.sin(tier*2.81))
    const radius=(.19-.157*fraction**1.19)*(.9+random()*.18)
    const count=tier===levels-1?3:tier%2?5:4
    for(let index=0;index<count;index++){
      const angle=heading+tau*(index+random()*.28)/count
      const length=radius*(.81+random()*.32)
      const sag=.015*(1-fraction)**2+random()*.008
      const lift=.011+fraction**2*.033+random()*.013
      const level=altitude+(random()-.5)*.034
      const light=(.69+.68*fraction)*(.87+random()*.31)
      yield {angle,length,level,sag,lift,light,fraction}
    }
  }
}

function woodlandAtlas(){
  const random=generator(116513)
  const map=texture(2048,1024,ctx=>{
    function tile(index,paint){
      ctx.save();ctx.translate(index%4*512,index<4?0:512)
      ctx.beginPath();ctx.rect(5,5,502,502);ctx.clip();paint();ctx.restore()
    }
    function stroke(east,down,across,vertical,width,color){
      ctx.beginPath();ctx.moveTo(east,down);ctx.lineTo(east+across,down+vertical)
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
    }
    tile(0,()=>{
      ctx.fillStyle='#675d4e';ctx.fillRect(0,0,512,512)
      for(let flake=0;flake<5700;flake++){
        const east=random()*512,down=random()*512,lean=0.8*Math.sin(down*0.055+east*0.027)+random()-0.5
        const tint=Math.round(random()*48+47)
        stroke(east,down,lean*4,3+random()*28,1+random()*5,`hsl(${30+random()*18},11%,${tint*0.45}%)`)
      }
      for(let groove=0;groove<176;groove++){
        let east=random()*512,down=random()*533-28
        for(let segment=0;segment<13;segment++){
          const across=random()*7-3.5,depth=2+random()*9
          stroke(east,down,across,depth,1.5+random()*2,'#261f1cb3')
          stroke(east+2.6,down,across,depth,1.25,'#ecdcb975')
          east+=across;down+=depth
        }
      }
      for(let patch=0;patch<47;patch++){
        let east=random()*512,down=random()*512
        for(let spot=0;spot<71;spot++){
          east+=random()*5-2.5;down+=random()*6-3
          ctx.fillStyle=spot%3?'#b5b18c55':'#51533196';ctx.fillRect(east,down,1+random()*3,2)
        }
      }
    })
    for(const index of [1,2,3])tile(index,()=>{
      const fir=index===3
      const colors=Array.from({length:72},(_,value)=>{
        const ratio=value/72
        return fir?`rgb(${33+ratio*99},${57+ratio*109},${42+ratio*53})`:
          `rgb(${42+ratio*(index===1?146:122)},${65+ratio*132},${33+ratio*54})`
      })
      const sprays=[]
      for(let shoot=0;shoot<11;shoot++){
        const incline=(shoot-5)*0.173+random()*0.151-0.08
        const length=(379-189*Math.abs(incline))*(0.67+random()*0.33)
        let east=256,down=493
        for(let joint=0;joint<9;joint++){
          const angle=incline*(1-joint*0.043)+random()*0.34-0.17
          const across=Math.sin(angle)*length/9,depth=-Math.cos(angle)*length/9
          stroke(east,down,across,depth,5.5-joint*0.52,'#4a402d')
          east+=across;down+=depth
          if(joint<1)continue
          for(const sign of [-1,1]){
            const direction=angle+sign*(0.46+random()*0.81),reach=19+random()*32
            const lead=Math.sin(direction)*reach,rise=-Math.cos(direction)*reach
            stroke(east,down,lead,rise,1.6,'#4f5127')
            sprays.push({east:east+lead,down:down+rise,direction,light:random()*0.41+0.16-down*0.00085})
          }
        }
      }
      sprays.sort((first,second)=>second.down-first.down)
      for(const spray of sprays){
        for(let leaf=0;leaf<(fir?106:64);leaf++){
          const direction=spray.direction+random()*4.6-2.3,reach=Math.sqrt(random())*(fir?37:46)
          const across=Math.sin(direction)*reach,depth=-Math.cos(direction)*reach
          const east=spray.east+across,down=spray.down+depth
          const intensity=0.22+spray.light+random()*0.4+across*0.002-depth*0.0048
          const color=colors[Math.max(0,Math.min(71,Math.floor(intensity*72)))]
          if(fir)stroke(east,down,Math.sin(direction)*17,-Math.cos(direction)*19,1.7+random()*2.1,color)
          else{
            const length=4+random()*8
            ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(east,down,length,length*(0.33+random()*0.36),direction-Math.PI/2,0,tau);ctx.fill()
            if(leaf%8===1)stroke(east,down,Math.sin(direction)*length,-Math.cos(direction)*length,1,'#dce58170')
          }
        }
      }
      ctx.globalCompositeOperation='destination-in'
      for(const axis of [0,1]){
        const fade=ctx.createLinearGradient(0,0,512*axis,512*(1-axis))
        for(const [stop,color] of [[0,'#0000'],[0.083,'#000'],[0.917,'#000'],[1,'#0000']])fade.addColorStop(stop,color)
        ctx.fillStyle=fade;ctx.fillRect(0,0,512,512)
      }
    })
    for(const kind of [0,1,2,3])tile(4+kind,()=>{
      const fir=kind===2,bush=kind===3,lean=(random()-0.5)*0.068
      const center=down=>256+(495-down)*lean+Math.sin(down*0.023)*3
      for(let down=510;down>61;down-=7){
        const reach=down*0.025+1
        stroke(center(down),down,center(down-7)-center(down),-8,reach,'#473f35')
        stroke(center(down)+reach*0.31,down,center(down-7)-center(down),-8,reach*0.23,'#776956')
      }
      if(fir){
        const sprays=[]
        for(const {angle,length,level,sag,lift,fraction,light} of pineWhorls(8,.153,.881)){
          const projected=Math.sin(angle)*length*791
          const down=499-450*level,across=center(down),drop=sag*450
          const elbow=across+projected*.57
          stroke(across,down,projected*.57,drop,4-fraction*2,'#493c2b')
          stroke(elbow,down+drop,projected*.43,-lift*450,2.8-fraction*2,'#584931')
          for(const sign of [-1,1]){
            const direction=Math.sin(angle+sign*.49),rise=1.37-.79*fraction
            sprays.push({across:elbow,down:down+drop,heading:direction*rise,size:104-56*fraction,depth:Math.cos(angle),light})
          }
        }
        sprays.push({across:center(88),down:88,heading:0,size:76,depth:1,light:1.48})
        sprays.sort((first,second)=>first.depth-second.depth)
        for(const {across,down,heading,size,light} of sprays){
          ctx.save();ctx.translate(across,down);ctx.rotate(heading)
          ctx.globalAlpha=Math.min(1,.74+.21*light)
          ctx.drawImage(ctx.canvas,1536,0,512,512,-.62*size,-size,size*1.24,size)
          ctx.restore()
        }
      }else for(let tier=0;tier<62;tier++){
        const portion=tier/62,sign=tier%2?1:-1
        const down=(bush?499:kind===0?385:412)*(1-portion)+136*portion
        const width=Math.sin((0.27+portion*0.68)*Math.PI)*(bush?173:149)
        const horizontal=sign*(0.11+0.95*random())*width,rise=random()*71+15
        stroke(center(down),down,horizontal,-rise,1.5+3*(1-portion),'#514532')
        ctx.save();ctx.translate(center(down)+horizontal*0.74,down-rise*0.72)
        ctx.rotate(sign*(0.17+random()*1.02)*(1-portion**5))
        const height=110*(0.89+random()*0.51)*(1-0.26*portion)
        ctx.drawImage(ctx.canvas,(tier%2+1)*512,0,512,512,-height*0.59,-height,height*1.18,height)
        ctx.restore()
      }
      ctx.globalCompositeOperation='source-atop'
      const tint=ctx.createLinearGradient(0,13,0,510)
      tint.addColorStop(0,'#d9db8f18');tint.addColorStop(0.47,'#15272265');tint.addColorStop(1,'#0d191ac2')
      ctx.fillStyle=tint;ctx.fillRect(0,0,512,512)
    })
  })
  map.anisotropy=2
  return map
}

function specimen(kind,detail){
  const random=generator(3872+kind*6581),fir=kind===2,bush=kind===3
  const positions=[],colors=[],normals=[],uv=[],indices=[]
  function vertex(point,normal,shade,tile,east,up){
    positions.push(...point);normals.push(...normal);colors.push(shade,shade,shade)
    const pad=tile===0?0.038:0.013
    uv.push((tile%4+pad+east*(1-2*pad))/4,((tile<4?1:0)+pad+up*(1-2*pad))/2)
    return positions.length/3-1
  }
  function stem(points,radii,sides){
    let tangent
    for(let row=0;row<points.length;row++){
      const axis=points[Math.min(points.length-1,row+1)].clone().sub(points[Math.max(0,row-1)]).normalize()
      if(!tangent)tangent=new T.Vector3(0,0,1).cross(axis).normalize()
      tangent.addScaledVector(axis,-axis.dot(tangent)).normalize()
      const center=points[row],ratio=row/(points.length-1)
      for(let side=0;side<=sides;side++){
        const normal=tangent.clone().applyAxisAngle(axis,side/sides*tau)
        const position=center.clone().addScaledVector(normal,radii[row]*(1+Math.sin(side/sides*6*tau)*0.089))
        const shade=(row===0?0.49:0.85+Math.sin(side*3.2)*0.114)*(0.82+0.27*ratio)
        const corner=vertex(position,normal,shade,0,side/sides,ratio)
        if(row&&side)indices.push(corner-sides-2,corner-sides-1,corner,corner-sides-2,corner,corner-1)
      }
    }
  }
  function branch(base,yaw,pitch,width,height,tile,light){
    const east=new T.Vector3(Math.cos(yaw),0,Math.sin(yaw)).multiplyScalar(width/2)
    const rise=new T.Vector3(-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),Math.cos(yaw)*Math.sin(pitch)).multiplyScalar(height)
    const tip=base.clone().add(rise),normal=rise.clone().normalize()
    normal.y=Math.max(0.6,normal.y);normal.normalize()
    const left=normal.clone().addScaledVector(east,-0.49/width).normalize(),right=normal.clone().addScaledVector(east,0.49/width).normalize()
    const baseShade=tile>=4?light*0.65:light*0.36
    const start=vertex(base.clone().sub(east),normal,baseShade,tile,0,0)
    vertex(base.clone().add(east),normal,baseShade,tile,1,0)
    if(tile<4){
      const middle=base.clone().lerp(tip,0.56).addScaledVector(east,random()*0.28-0.14)
      middle.y-=height*(0.07+random()*0.18)
      const midLight=light*(0.63+random()*0.15)
      vertex(middle.clone().sub(east).addScaledVector(rise,random()*0.12),left,midLight,tile,0,0.56)
      vertex(middle.clone().add(east).addScaledVector(rise,random()*0.12),right,midLight,tile,1,0.56)
      vertex(tip.clone().sub(east).addScaledVector(rise,random()*0.21-0.105),left,light,tile,0,1)
      vertex(tip.clone().add(east).addScaledVector(rise,random()*0.21-0.105),right,light,tile,1,1)
      indices.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4,start+3,start+5,start+4)
    }else{
      vertex(tip.clone().add(east),right,light,tile,1,1)
      vertex(tip.clone().sub(east),left,light,tile,0,1)
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
  }
  if(detail){
    const trunk=[],radii=[],lean=(fir?0.015:0.086)*(random()-0.5),phase=random()*tau
    const rise=fir?0.955:0.753
    const center=up=>new T.Vector3(lean*up+Math.sin(up*11)*0.006,up,(Math.sin(phase+up*8)-Math.sin(phase))*0.008)
    for(const up of [-0.06,0.002,0.047,0.15,0.29,0.42,0.55,0.67,rise]){
      trunk.push(center(up))
      radii.push((fir?0.015:0.018)*(1-up/rise*0.915)*(up<0.01?1.75:1))
    }
    stem(trunk,radii,10)
    function attachment(height){
      const index=trunk.findIndex(point=>point.y>=height)
      if(index<0)return trunk.at(-1).clone()
      const lower=trunk[index-1],upper=trunk[index]
      return lower.clone().lerp(upper,(height-lower.y)/(upper.y-lower.y))
    }
    for(let root=0;root<6;root++){
      const angle=root*tau/6+random()*0.54
      const tip=new T.Vector3(Math.sin(angle)*0.054,-0.019,Math.cos(angle)*0.054)
      stem([center(0.046),tip.clone().multiplyScalar(0.54).setY(0.008),tip],[0.013,0.009,0.003],4)
    }
    if(fir)for(const {angle,length,level,sag,lift,light,fraction} of pineWhorls(8,.153,.881)){
      const base=attachment(level),direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const elbow=base.clone().addScaledVector(direction,length*.57);elbow.y-=sag
      const tip=base.clone().addScaledVector(direction,length);tip.y+=lift-sag
      const girth=.0056*(1-.73*fraction)
      stem([base,elbow,tip],[girth,girth*.63,.00086],3)
      const plume=.153-.077*fraction
      for(const side of [-1,1]){
        const pitch=1.38-.74*fraction+random()*.23
        const joint=elbow.clone().lerp(tip,random()*.47)
        branch(joint,-angle+side*.56,pitch,plume*1.12,plume,3,light)
      }
      branch(base.lerp(elbow,.43),-angle,1.16-.79*fraction,plume*1.42,plume*1.32,3,light*.78)
    }
    const total=17
    if(!fir)for(let limb=0;limb<total;limb++){
      const ratio=limb/total,angle=limb*2.4+random()*0.54
      const base=attachment((kind===1?0.244:0.173)*(1-ratio)+rise*ratio)
      const width=.236*Math.sin((0.28+ratio*0.69)*Math.PI)*(0.69+random()*0.46)
      const direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const across=new T.Vector3(direction.z,0,-direction.x)
      const tip=base.clone().addScaledVector(direction,width);tip.y+=.107+random()*0.084
      const elbow=base.clone().lerp(tip,0.54).addScaledVector(across,random()*0.04-0.02)
      elbow.y+=random()*0.082-0.041
      const girth=.0098*(1-ratio*0.68)
      stem([base,elbow,tip],[girth,girth*0.67,0.001],4)
      const length=(.268-.081*ratio)*(0.89+0.31*random())
      const brightness=0.62+ratio*0.72+random()*0.27
      for(const sign of [-1,1]){
        const joint=elbow.clone().lerp(tip,random()*0.45)
        const fork=joint.clone().addScaledVector(across,sign*(0.041+random()*0.061));fork.y+=0.039+random()*0.057
        stem([joint,fork],[girth*0.46,0.0012],3)
        branch(joint,-angle+sign*0.92,0.47+random()*0.67,length*1.46,length,sign===1?1:2,brightness)
        branch(fork,-angle+sign*1.7,random()*0.68,length*0.97,length*0.79,sign===1?2:1,brightness*1.08)
      }
      branch(tip,-angle,0.54+random()*0.84,length*1.24,length,1+limb%2,brightness)
    }
    branch(center(rise),phase,0.06,fir?0.105:0.29,fir?0.093:0.257,fir?3:2,1.4)
  }else{
    for(const yaw of [0,Math.PI/2])branch(new T.Vector3(0,bush?-0.24:-0.046,0),yaw,0,fir?0.54:bush?1.36:0.88,bush?1.26:1.06,kind+4,1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices);geometry.computeBoundingSphere()
  return geometry
}

export function woodland(track,wall,piece,clear){
  const lit=new T.MeshLambertMaterial({alphaTest:0.34,vertexColors:true,side:T.DoubleSide})
  lit.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      if(vMapUv.x>0.25) normal*=faceDirection;`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      if(vMapUv.x>0.25) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.075,0.105,0.155);`)
  }
  const flat=new T.MeshBasicMaterial({alphaTest:0.39,vertexColors:true,side:T.DoubleSide})
  const samples=new Map()
  function model(kind){
    if(samples.has(kind))return samples.get(kind)
    if(!samples.size){
      atlas??=woodlandAtlas()
      atlasUsers++
      lit.map=flat.map=atlas
    }
    const sample=specimen(kind,false)
    sample.userData.woodland=true
    sample.userData.drawDistance=kind===3?194:758
    if(kind!==3)sample.userData.near=specimen(kind,true)
    samples.set(kind,sample)
    return sample
  }
  const random=generator(27449+track.index*311)
  const monza=track.id==='IT',alpine=track.region==='hill',coast=track.region==='coast'
  const firRate=alpine?0.76:monza?0.068:coast?0.29:0.172
  function plant(point,side,dist){
    const edge=side*dist,margin=dist-wall
    if(!clear(point,edge,wall+4.4))return
    const kind=random()<firRate?2:random()<0.45?1:0
    const height=(monza?12.8:alpine?11.9:7.8)+random()*(alpine?11.6:8.9)
    const yaw=random()*tau,span=height*(kind===1?0.69:0.88)*(0.88+random()*0.34)
    const shade=new T.Color().setRGB(0.52+0.43*random(),0.68+0.31*random(),0.82+0.53*random())
    const inset=railInset(point,side),width=point.width??track.width
    if(margin+inset<.5)return
    const lateral=side*(width+5.52-inset),outer=side*(width+44-track.width)
    const innerHeight=roadHeight(point,lateral,wall)-.069,outerHeight=roadHeight(point,outer,wall)-3.82
    const descent=T.MathUtils.lerp(innerHeight,outerHeight,(margin+inset)/(44-wall+inset))-roadHeight(point,side*(width+dist-track.width),wall)
    piece(model(kind),flat,point,edge,descent,0,span,height,span,shade,yaw,0,0,margin<17)
    if(margin<20&&random()<(monza?0.84:0.52)){
      const width=2.2+random()*4.72,up=1.14+random()*2.36
      piece(model(3),flat,point,edge-side*1.72,descent+0.13,random()*3-1.5,width,up,width,shade,yaw+0.63)
    }
  }
  let disposed=false
  function dispose(){
    if(disposed)return
    disposed=true
    lit.dispose();flat.dispose()
    for(const sample of samples.values()){sample.userData.near?.dispose();sample.dispose()}
    if(samples.size&&--atlasUsers===0){atlas.dispose();atlas=undefined}
    samples.clear()
  }
  return {plant,lit,flat,dispose}
}
