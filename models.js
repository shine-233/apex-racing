import * as T from 'three'
import {sculpt,hasSpecialBody} from './sculpt.js'
import {steeringAngle} from './coachkit.js'
import {forgedWheel,lowWheel,mergeWheel} from './rims.js'
import {jeskoCover} from './jesko.js'
import {slick} from './slick.js'
import {formulaCar} from './formula.js'
import {vehicleFinish} from './vehicle-finish.js'
import {underbody} from './underbody.js'

export const basic=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide})
export const touringSpoiler=speed=>T.MathUtils.smoothstep(speed*3.6,78,104)
export const metal=(color,metalness=0.34,roughness=0.36)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
function carbonWeave(material){
  material.customProgramCacheKey=()=> 'diagonal-twill'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 fiberUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 sheet=vec2(position.x+position.y*0.67,position.z+position.y*0.72);
      fiberUV=mat2(0.866,-0.5,0.5,0.866)*sheet*330.;`)
    shader.fragmentShader='varying vec2 fiberUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 footprint=fwidth(fiberUV);
      float proximity=1.-smoothstep(.23,.85,max(footprint.x,footprint.y));
      vec2 strand=fract(fiberUV);
      float wrapDir=step(2.,mod(floor(fiberUV.x)-floor(fiberUV.y),4.));
      float across=mix(strand.x,strand.y,wrapDir);
      float twill=sin(3.14159*across)*(.56+.33*wrapDir)-.44;
      diffuseColor.rgb*=1.+twill*proximity;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor-=twill*proximity*.133;`)
  }
}
export function add(parent,geometry,material,east=0,up=0,south=0){
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(east,up,south);parent.add(mesh);return mesh
}
const box=(parent,mat,east,up,south,width,height,depth)=>add(parent,new T.BoxGeometry(width,height,depth),mat,east,up,south)
export function texture(width,height,paint){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
  paint(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}
const contact=new T.MeshBasicMaterial({map:texture(128,128,ctx=>{
  const fade=ctx.createRadialGradient(64,64,1,64,64,63)
  fade.addColorStop(0,'#000');fade.addColorStop(0.35,'#000e');fade.addColorStop(1,'#0000')
  ctx.fillStyle=fade;ctx.fillRect(0,0,128,128)
}),transparent:true,depthWrite:false})
function merge(parent){
  const groups=new Map()
  const inset=parent.children.some(mesh=>mesh.name==='pod-inset')
  for(const mesh of [...parent.children]){
    if(!mesh.isMesh||mesh.isInstancedMesh)continue
    mesh.updateMatrix()
    if(!groups.has(mesh.material))groups.set(mesh.material,{parts:[],count:0})
    const batch=groups.get(mesh.material)
    batch.count+=mesh.geometry.index?.count??mesh.geometry.attributes.position.count
    batch.parts.push(mesh)
    parent.remove(mesh)
  }
  for(const [material,{parts,count}] of groups){
    const merged=new T.BufferGeometry(),slice=new T.BufferGeometry()
    for(const [name,attribute] of Object.entries(parts[0].geometry.attributes)){
      if(name==='uv')continue
      const {array,itemSize,normalized,gpuType}=attribute
      const target=new T.BufferAttribute(new array.constructor(count*itemSize),itemSize,normalized)
      target.gpuType=gpuType
      merged.setAttribute(name,target)
    }
    const channels=Object.entries(merged.attributes)
    let offset=0
    for(const {geometry,matrix,name:partName} of parts){
      const {index,attributes}=geometry,length=index?.count??attributes.position.count
      if(partName==='window-post')(merged.userData.windowPosts??=[]).push({offset,count:length})
      if(partName==='pod-floor')(merged.userData.podFloors??=[]).push({offset,count:length})
      const pane=partName==='pod-pane'||partName==='fender-mirror-pane',trim=partName==='pod-trim'
      if(pane||trim||partName==='fender-mirror-seal'||partName===(inset?'pod-inset':'pod-seal')){
        let flex
        if(!pane&&!trim){
          const columns=geometry.userData.gridColumns
          const rows=attributes.position.count/columns-1
          flex=Float32Array.from(index.array,vertex=>Math.floor(vertex/columns)/rows)
        }
        (merged.userData.mirrorParts??=[]).push({offset,count:length,flex,trim})
      }
      for(const [name,target] of channels){
        const source=attributes[name],size=target.itemSize
        const span=target.array.subarray(offset*size,(offset+length)*size)
        if(!index&&!source.isInterleavedBufferAttribute)span.set(source.array)
        else{
          const stride=source.data?.stride??size,base=source.offset??0,values=source.array
          let cursor=0
          for(let vertex=0;vertex<length;vertex++){
            const start=base+(index?index.array[vertex]:vertex)*stride
            for(let channel=0;channel<size;channel++)span[cursor++]=values[start+channel]
          }
        }
        slice.setAttribute(name,new T.BufferAttribute(span,size,target.normalized))
      }
      slice.applyMatrix4(matrix)
      offset+=length
      geometry.dispose()
    }
    parts.length=0
    add(parent,merged,material)
  }
}
function combineCrew(parts){
  const surface=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  surface.customProgramCacheKey=()=> 'driver-materials'
  surface.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 crewFinish; varying vec2 crewSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      crewSurface=crewFinish;`)
    shader.fragmentShader='varying vec2 crewSurface;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      roughnessFactor=crewSurface.x;
      metalnessFactor=crewSurface.y;`)
  }
  for(const group of parts){
    for(const item of group.children){
      const {material,geometry}=item
      if(!item.isMesh||!material.isMeshStandardMaterial||material.isMeshPhysicalMaterial||material.map||material.transparent||material.emissive.getHex()!==0)continue
      const count=geometry.attributes.position.count
      const tint=new T.BufferAttribute(new Uint16Array(count*3),3,true)
      const finish=new T.BufferAttribute(new Uint8Array(count*2),2,true)
      const color=material.color
      for(let index=0;index<count;index++){
        tint.setXYZ(index,color.r,color.g,color.b)
        finish.setXY(index,material.roughness,material.metalness)
      }
      geometry.setAttribute('color',tint)
      geometry.setAttribute('crewFinish',finish)
      item.material=surface
    }
    merge(group)
  }
}
function openWheel(body,car,paint,black,glass,stripe,red){
  const nose=car.length/2
  const shell=(mat,offset,rows)=>{
    const path=new T.CatmullRomCurve3(rows.map(([south,half,level])=>new T.Vector3(half,level,south)))
    const vertices=[],indices=[]
    for(let row=0;row<=68;row++){
      const point=path.getPoint(row/68)
      for(let step=0;step<32;step++){
        const angle=step*Math.PI/16,shape=value=>Math.sign(value)*Math.abs(value)**0.65
        const rise=(shape(Math.sin(angle))+1)*0.5
        vertices.push(offset+point.x*shape(Math.cos(angle))*(1-rise*0.15),0.125+(point.y-0.125)*rise,point.z)
        const here=row*32+step,next=row*32+(step+1)%32
        if(row)indices.push(here-32,next-32,here,here,next-32,next)
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();add(body,geo,mat)
  }
  shell(paint,0,[[-nose,0.01,0.16],[-nose+0.11,0.115,0.255],[-1.57,0.17,0.412],[-0.6,0.34,0.58],[0.14,0.38,0.56],[0.5,0.278,0.98],[1.47,0.25,0.604],[2.26,0.11,0.41]])
  box(body,black,0,0.12,0.62,1.71,0.045,2.22)
  add(body,new T.SphereGeometry(0.228,24,14),black,0,0.525,-0.085).scale.set(1,0.44,1.59)
  add(body,new T.SphereGeometry(0.155,24,14),stripe,0,0.653,0.005)
  box(body,glass,0,0.678,-0.12,0.26,0.064,0.072)
  add(body,new T.TorusGeometry(0.265,0.023,10,40),black,0,0.741,-0.058).rotation.x=Math.PI/2
  box(body,black,0,0.633,-0.325,0.033,0.234,0.038).rotation.x=0.17
  for(let layer=0;layer<4;layer++)box(body,layer===1?paint:black,0,0.096+layer*0.06,-nose+0.12+layer*0.1,1.96,0.034,0.182).rotation.x=-0.22
  for(const side of [-1,1]){
    shell(paint,side*0.448,[[-0.299,0.16,0.348],[-0.149,0.36,0.49],[0.344,0.362,0.526],[0.896,0.286,0.362],[1.435,0.085,0.194]])
    box(body,paint,0.96*side,0.18,-nose+0.2,0.039,0.23,0.44)
    box(body,black,0.53*side,0.38,-0.255,0.36,0.136,0.061)
    box(body,paint,0.53*side,0.59,-0.45,0.23,0.105,0.137)
    box(body,black,0.408*side,0.54,-0.447,0.21,0.032,0.038).rotation.z=side*0.42
    for(const end of [-1,1])for(const slope of [-1,1])for(const level of [0.224,0.407])box(body,black,side*0.43,level,end*car.base/2+slope*0.16,0.806,0.038,0.072).rotation.y=slope*side*0.46
  }
  box(body,red,0,0.28,2.279,0.105,0.163,0.038)
}
export function vehicle(car,color,low=false){
  const root=new T.Group(),wheels=[],body=new T.Group(),deckOffsets=new Float32Array(4)
  root.add(body)
  const {type,length,width,height,base}=car,half=width/2,nose=length/2,formula=type==='F'
  const paint=new T.MeshPhysicalMaterial({color,metalness:0.47,roughness:0.211,clearcoat:1,clearcoatRoughness:0.091,side:T.DoubleSide})
  const black=metal(0x11131a,0.22,0.48),glass=metal(0x122133,0.64,0.119),silver=metal(0xafbac4,0.76,0.231)
  body.userData.glazing=glass
  body.userData.lowDetail=low
  if(!low)vehicleFinish(paint,glass)
  const red=basic(formula?0x39050a:0xd41020),white=basic(0xf3feff),rubber=metal(0x171719,0,0.84)
  body.userData.stopLens=red
  const stripe=basic(car.id%2?0xffc324:0xf2f5fd)
  const radius=car.wheelRadius??(formula?0.36:type==='U'?0.404:type==='B'?0.312:0.35)
  const modern=[1,2,4].includes(car.id)
  for(const side of [-1,1])for(const end of [-1,1]){
    const custom=car.wheels?.[end<0?0:1]
    const depth=custom?.[1]??(formula?(end===1?0.4:0.32):0.262),east=(custom?custom[0]/2:half-depth/2-(formula?0:0.031))*side
    const pivot=new T.Group(),axle=new T.Group()
    const rest=custom?.[2]??radius
    if(!low){
      const patch=add(root,new T.PlaneGeometry(depth*2.45,0.67,6,6),contact.clone(),east,0.018,end*base/2)
      patch.rotation.x=-Math.PI/2
      patch.name='wheel-contact'
      pivot.userData.getContactShadow=()=>patch
    }
    root.add(pivot);pivot.position.set(east,rest,end*base/2);pivot.add(axle)
    wheels.push({pivot,axle,rest,front:end<0,index:(end>0?2:0)+(side>0?1:0)})
    if(low){
      lowWheel(pivot,axle,side,depth,rest,end<0,car.id,{rubber})
      continue
    }
    if(modern){
      slick(pivot,axle,side,depth,rest,end<0,car)
      mergeWheel(axle);continue
    }
    if(custom){
      forgedWheel(pivot,axle,side,depth,rest,end<0,car.id,{silver,black,rubber})
      if(car.id===26&&end>0)jeskoCover(axle,side,depth,rest)
      mergeWheel(axle);continue
    }
    const disc=(mat,size,thick,offset)=>{
      const item=add(axle,new T.CylinderGeometry(size,size,thick,58),mat,side*offset)
      item.rotation.z=Math.PI/2
    }
    disc(rubber,rest,depth,0);disc(black,rest*0.76,0.01,depth/2);disc(silver,rest*0.54,0.015,depth/2+0.003)
    disc(black,radius*0.19,0.038,depth/2+0.008);disc(stripe,0.024,0.016,depth/2+0.025)
    if(!low){
      for(let vent=0;vent<24;vent++){
        const angle=vent*Math.PI/12
        add(axle,new T.SphereGeometry(0.009,6,4),black,side*(depth/2+0.011),Math.cos(angle)*radius*0.469,Math.sin(angle)*radius*0.469)
      }
      for(const groove of [-0.34,-0.14,0.14,0.34])add(axle,new T.TorusGeometry(radius,0.003,5,48),black,groove*depth).rotation.y=Math.PI/2
      box(pivot,red,side*(depth/2+0.014),0,-0.126,0.013,0.123,0.057)
      for(const edge of [0.74,0.92])add(axle,new T.TorusGeometry(radius*edge,0.007,6,48),edge===0.74?silver:formula?stripe:black,side*depth/2).rotation.y=Math.PI/2
      const spokes=5+car.id%6
      for(let spoke=0;spoke<spokes;spoke++)for(const split of [-1,1]){
        const angle=spoke*Math.PI*2/spokes+split*0.05
        box(axle,car.id%2?silver:black,side*(depth/2+0.026),Math.cos(angle)*radius*0.412,Math.sin(angle)*radius*0.412,0.012,0.68*radius,0.024).rotation.x=angle+split*0.091
      }
    }
    merge(axle)
  }
  const genericFormula=formula&&!modern&&!hasSpecialBody(car.id)
  if(!formula||genericFormula)box(body,black,0,0.11,0,width*(formula?0.26:0.77),0.085,length*(formula?0.84:0.94))
  if(modern)formulaCar(body,car,paint,black,glass,stripe,red,low)
  else if(genericFormula)openWheel(body,car,paint,black,glass,stripe,red)
  else sculpt({parent:body,car,paint,black,glass,silver,red,white,radius,low})
  if('FGPR'.includes(type)&&!modern&&!body.userData.hasRearWing){
    const span=formula?1.14:width*0.955,level=height*(formula?0.965:type==='R'?1.02:0.942)
    box(body,black,0,level,nose-0.177,span,0.061,0.327).rotation.x=-0.105
    for(const side of [-1,1]){
      box(body,paint,side*span/2,level-0.042,nose-0.177,0.035,0.217,0.425)
      box(body,black,side*span*0.225,level*0.747,nose-0.21,0.037,level*0.5,0.11).rotation.x=0.22
    }
  }
  const flap=body.userData.flap
  if(flap){
    if(!low)carbonWeave(flap.children[0].material)
    merge(flap)
  }
  if(body.userData.spoiler)merge(body.userData.spoiler)
  if(body.userData.formulaWing)merge(body.userData.formulaWing.hinge)
  if(body.userData.activeWing)merge(body.userData.activeWing.hinge)
  if(body.userData.cornerAero)for(const panel of body.userData.cornerAero.panels)merge(panel.hinge)
  if(body.userData.steeringWheel)merge(body.userData.steeringWheel)
  if(body.userData.shiftLever)merge(body.userData.shiftLever.lever)
  if(body.userData.coolingFan)merge(body.userData.coolingFan.rotor)
  const {driver,navigator,driverTorso,grip,helmet,shiftLever}=body.userData
  if(driver)combineCrew([driverTorso,grip,helmet,...(shiftLever?[shiftLever.palm]:[]),...(navigator?[navigator.head,navigator.suit,navigator.page]:[])])
  if(body.userData.suspension)for(const part of body.userData.suspension.frame.children)if(part.isGroup)merge(part)
  merge(body)
  if(driver)driver.visible=false
  underbody(root,body,car,low)
  let triangles=0
  root.traverse(node=>{
    if(!node.isMesh)return
    triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*(node.isInstancedMesh?node.count:1)
    node.castShadow=!node.material.transparent;node.receiveShadow=node.material.isMeshStandardMaterial===true
    if(node.material.userData?.wheelDepth)node.customDepthMaterial=node.material.userData.wheelDepth()
  })
  return {root,body,wheels,deckOffsets,triangles,finish:[glass,paint],paint(value){paint.color.set(value)},animate(spin,steer,brake,states,trim=0,airbrake=0,speed=0,rev=0,clock=0,sweep=0,sim){
    body.userData.setSteering?.(steeringAngle(car,steer))
    body.userData.shiftLever?.update(sim)
    if(driver)driver.visible=root.visible&&Boolean(states)
    if(driver?.visible){
      body.userData.driverArms.update()
      const turn=T.MathUtils.clamp(steer*speed*0.053,-0.182,0.182)
      body.userData.helmet.rotation.set(0,-turn,-turn*0.271)
      navigator?.update(clock)
    }
    body.userData.updateLights?.(rev,clock)
    body.userData.mp44Panel?.update(rev,speed,sim)
    body.userData.coolingFan?.update(rev,clock)
    body.userData.wipers?.update(sweep)
    body.userData.rearWiper?.update(sweep)
    if(body.userData.pointers)for(const pointer of body.userData.pointers)pointer.update(rev,speed,sim)
    body.userData.formulaWing?.update(trim)
    body.userData.activeWing?.update(trim,speed,car.id===31?sim?.brake??Number(brake):brake,steer)
    body.userData.cornerAero?.update(speed,steer,brake,clock)
    body.userData.deploy?.(touringSpoiler(speed))
    if(flap){flap.rotation.x=0.35*trim-0.48*airbrake;body.userData.updateStrut?.(flap.rotation.x)}
    for(const {pivot,axle,front,index,rest} of wheels){
      const state=states?.[index]
      pivot.userData.updateWheel?.(state)
      axle.rotation.x=state?.spin??spin
      pivot.rotation.y=-(state?.steer??(front?steer:0))
      pivot.position.y=(state?.rollingRadius??rest)+(state?.bump??0)+(state?deckOffsets[index]:0)
    }
    body.userData.suspension?.update(wheels)
    const lit=formula?states?.[0]?.wetTyre&&clock%0.5<0.18:brake
    red.color.set(lit?0xff3611:formula?0x39050a:0xb40916)
  }}
}
export function dispose(object){
  object.removeFromParent()
  object.traverse(child=>{
    if(!child.isMesh)return
    if(child.isInstancedMesh)child.dispose()
    child.geometry.dispose()
    if(child.material.map?.userData.owned)child.material.map.dispose()
    child.material.dispose()
  })
}
