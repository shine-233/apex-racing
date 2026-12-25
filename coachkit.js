import * as T from 'three'
import {carbonWeight} from './panel-layers.js'
import {bodyTube} from './body-tube.js'
import {transmission} from './transmission.js'
export {steeringAngle} from './steering.js'

// Once an end panel is in body space, fitting the overhang only moves Z.
// Preserve measured X/Y bounds and update Z during the vertex pass.
export function fitOverhang(geometries,fixed,forward,rear=1,measured=false){
  const normal=new T.Vector3()
  for(const geometry of geometries){
    const {position,normal:normals}=geometry.attributes
    let minimum=Infinity,maximum=-Infinity
    for(let index=0;index<position.count;index++){
      let depth=position.getZ(index)
      if(Math.abs(depth)>fixed){
        const amount=depth<0?forward:rear
        if(Number.isFinite(amount)&&amount>1e-6){
          position.setZ(index,Math.sign(depth)*(fixed+(Math.abs(depth)-fixed)*amount))
          normal.fromBufferAttribute(normals,index);normal.z/=amount;normal.normalize()
          normals.setXYZ(index,normal.x,normal.y,normal.z)
        }
        depth=position.getZ(index)
      }
      minimum=Math.min(minimum,depth)
      maximum=Math.max(maximum,depth)
    }
    if(measured){
      geometry.boundingBox.min.z=minimum
      geometry.boundingBox.max.z=maximum
    }else geometry.computeBoundingBox()
  }
}

export function carbonPanels(mesh,point,id){
  const {position}=mesh.geometry.attributes
  const weight=new Uint8Array(position.count)
  for(let index=0;index<position.count;index++){
    point.fromBufferAttribute(position,index).applyMatrix4(mesh.matrix)
    weight[index]=Math.round(255*carbonWeight(id,Math.abs(point.x),point.y,point.z))
  }
  mesh.geometry.setAttribute('panelCarbon',new T.BufferAttribute(weight,1,true))
  mesh.material.userData.panelCarbon=true
}

export const shiftPattern=id=>['ramp','center','split','center','ramp','split','ramp','split'][id-15]
export const shiftLightCount=id=>[1,2,4].includes(id)?15:17

export function shiftLights(lights,id,pattern=shiftPattern(id)){
  const paired=id===24||pattern==='center'||pattern==='split'
  const count=shiftLightCount(id),middle=(count-1)/2
  const onset=id===23?0.69:id===24?0.63:0.56
  const off=new T.Color(0x222631),flash=new T.Color(0x93caff)
  const lamps=Array.from({length:count},(_,index)=>{
    const rank=paired?(pattern==='split'?Math.abs(index-middle):middle-Math.abs(index-middle)):index
    const tint=paired?rank<4?0x39f6d8:rank<7?0xffcb40:0xff303b:rank<count-8?id===23?0xb7f248:0x46f3a1:rank<count-3?0xffcc00:0xff3221
    return {rank,color:new T.Color(tint)}
  })
  let previous=-1
  return (rev=0,clock=0)=>{
    const flashing=rev>0.957&&Math.floor(clock*13)%2===1
    const active=flashing?count+1:Math.floor(T.MathUtils.clamp((rev-onset)/(0.955-onset),0,1)*(paired?middle+1:count))
    if(previous===active)return
    const refreshAll=flashing||previous===count+1||previous<0
    for(let index=0;index<count;index++){
      const {rank,color}=lamps[index],on=rank<active
      if(refreshAll||on!==(rank<previous))lights.setColorAt(index,flashing?flash:on?color:off)
    }
    previous=active
    lights.instanceColor.needsUpdate=true
  }
}

export function revStrip(parent,id,point,radius=0.003){
  const count=shiftLightCount(id)
  const lights=new T.InstancedMesh(new T.SphereGeometry(radius,10,6),new T.MeshBasicMaterial({color:0xffffff}),count)
  const matrix=new T.Matrix4()
  for(let index=0;index<count;index++)lights.setMatrixAt(index,matrix.makeTranslation(...point(index-(count-1)/2)))
  const fixture=new T.Group()
  fixture.add(lights)
  parent.add(fixture)
  parent.userData.revLights=lights
  parent.userData.updateLights=shiftLights(lights,id)
  parent.userData.updateLights()
  return lights
}

export function beginSteering(parent,hub,tilt=0.25,group){
  const first=parent.children.length
  return ()=>{
    const parts=parent.children.slice(first)
    let pivot=group??parent.userData.steeringWheel
    if(!pivot){
      pivot=new T.Group()
      pivot.position.set(...hub)
      const axis=new T.Vector3(0,tilt,1).normalize()
      parent.userData.setSteering=angle=>pivot.quaternion.setFromAxisAngle(axis,angle)
      parent.userData.steeringWheel=pivot
      pivot.userData.tilt=tilt
      parent.add(pivot)
    }
    for(const part of parts){
      part.position.sub(pivot.position)
      pivot.add(part)
    }
  }
}

export function rearWing(parent,center,travel,deploy){
  const parts=[]
  parent.userData.mountWing=(fixed,rear)=>{
    const hinge=new T.Group()
    hinge.position.set(...center)
    if(center[2]>fixed)hinge.position.z=fixed+(center[2]-fixed)*rear
    for(const part of parts){
      part.position.sub(hinge.position)
      hinge.add(part)
    }
    parent.add(hinge)
    const bind=target=>trim=>{target.rotation.x=travel*clamp(trim)}
    const motion=deploy?deploy(hinge,depth=>depth>fixed?fixed+(depth-fixed)*rear:depth):{bind,update:bind(hinge)}
    parent.userData.activeWing=typeof motion==='function'?{hinge,update:motion}:{hinge,...motion}
    delete parent.userData.mountWing
  }
  return draw=>{
    const first=parent.children.length
    draw()
    parts.push(...parent.children.slice(first))
  }
}

export function wingShell(grid,material,name,cols,rows,surface){
  const section=(along,ratio,reach)=>{
    const point=surface(along,.5-.5*Math.cos(Math.PI*ratio),reach)
    point[2]+=.003*wave(reach)**2*(2*ratio-1)
    return point
  }
  for(const edge of [0,1]){
    grid(material,cols,rows,(along,ratio)=>section(along,ratio,edge)).name=name+'-skin'
    grid(material,cols,5,(along,reach)=>section(along,edge,reach)).name=name+'-edge'
    grid(material,5,rows,(reach,ratio)=>section(edge,ratio,reach)).name=name+'-tip'
  }
}

export function hingedWing(config,kit,pivot,travel,foot,eye,control=trim=>trim){
  const {parent,silver,low}=config
  const {line,oval,grate,carbon}=kit
  const axis=[0,pivot[1],pivot[2]]
  const rotate=(hinge,angle)=>{
    if(angle===hinge.rotation.x)return false
    hinge.rotation.x=angle
    return true
  }
  if(low){
    const bind=hinge=>(trim,speed,brake)=>rotate(hinge,travel*clamp(control(trim,speed,brake)))
    return rearWing(parent,axis,travel,hinge=>({bind,update:bind(hinge)}))
  }
  const deploy=(hinge,correct)=>{
    const carrier=new T.Group(),vertical=new T.Vector3(0,1,0),delta=new T.Vector3()
    const rods=[]
    parent.add(carrier)
    for(const side of [-1,1]){
      const base=new T.Vector3(side*foot[0],foot[1],correct(foot[2]))
      const end=new T.Vector3(side*eye[0],eye[1],correct(eye[2]))
      const sleeveLength=base.distanceTo(end)*0.541
      const shaft=new T.Mesh(new T.CylinderGeometry(0.0048,0.0048,1,14),silver)
      const sleeve=new T.Mesh(new T.CylinderGeometry(0.008,0.01,sleeveLength,17),carbon)
      const seal=new T.Mesh(new T.CylinderGeometry(0.009,0.009,0.006,17),grate)
      carrier.add(shaft,sleeve,seal)
      rods.push({base,joint:end.sub(hinge.position),shaft,sleeve,seal,sleeveLength})
    }
    parent.userData.wingRods=rods
    let previousAngle=NaN
    return (trim,speed,brake)=>{
      const angle=travel*clamp(control(trim,speed,brake))
      if(angle===previousAngle)return
      previousAngle=angle
      rotate(hinge,angle)
      for(const {base,joint,shaft,sleeve,seal,sleeveLength} of rods){
        delta.copy(joint).applyQuaternion(hinge.quaternion).add(hinge.position).sub(base)
        shaft.scale.y=delta.length()
        shaft.position.copy(base).addScaledVector(delta,0.5)
        shaft.quaternion.setFromUnitVectors(vertical,delta.normalize())
        sleeve.position.copy(base).addScaledVector(delta,sleeveLength*0.5)
        sleeve.quaternion.copy(shaft.quaternion)
        seal.position.copy(base).addScaledVector(delta,sleeveLength)
        seal.quaternion.copy(shaft.quaternion)
      }
    }
  }
  const moving=rearWing(parent,axis,travel,deploy)
  for(const side of [-1,1]){
    const clevis=point=>{
      const pin=offset=>[side*(point[0]+offset),point[1],point[2]]
      line(grate,0.011,pin(-0.015),pin(0.015))
      for(const edge of [-1,1])oval(silver,pin(edge*0.015),[0.002,0.007,0.007])
    }
    clevis(foot)
    moving(()=>clevis(eye))
  }
  return moving
}

// Anchors and deployment curves are fixed by the model. The hinge, rods
// and cached pose must belong to the car receiving the steering inputs.
function liftController(rest,anchors,rise,angle,start,incidence){
  return (hinge,supports)=>{
    const vertical=new T.Vector3(0,1,0),axis=new T.Vector3()
    const rods=anchors.map(({foot,joint},i)=>({foot,joint,shaft:supports.children[2*i],sleeve:supports.children[2*i+1]}))
    let lastY=NaN,lastZ=NaN,lastAngle=NaN
    return (trim,speed=0,brake=false,steer=0)=>{
      const deployment=ease((speed*3.6-start)/41)
      const y=rest.y+rise*deployment,z=rest.z+rise*0.191*deployment
      const lowDrag=1-0.887*clamp(trim)
      const pitch=incidence?incidence(brake,steer,lowDrag):lowDrag
      const tilt=-angle*deployment*pitch
      if(y===lastY&&z===lastZ&&tilt===lastAngle)return
      lastY=y;lastZ=z;lastAngle=tilt
      hinge.position.y=y
      hinge.position.z=z
      hinge.rotation.x=tilt
      for(const {shaft,sleeve,foot,joint} of rods){
        axis.copy(joint).applyQuaternion(hinge.quaternion).add(hinge.position).sub(foot)
        shaft.scale.y=axis.length()
        shaft.position.copy(foot).addScaledVector(axis,0.5)
        shaft.quaternion.setFromUnitVectors(vertical,axis.normalize())
        sleeve.position.copy(foot).addScaledVector(axis,.036)
        sleeve.quaternion.copy(shaft.quaternion)
      }
    }
  }
}

export function liftingWing(config,kit,surface,{rise,angle,start,spacing,edge,light,incidence}){
  const {parent,paint,low,silver}=config
  const {grid,trim,border,grate,carbon,line}=kit
  const mount=side=>surface(.5+spacing*side,.521)
  const housing=[[.018,-.036],[.028,-.036],[.029,-.034],[.029,-.029],[.026,-.027],[.025,.009],[.028,.011],[.028,.015],[.026,.017],[.026,.019],[.028,.021],[.028,.025],[.026,.027],[.022,.027],[.021,.025],[.021,.019],[.018,-.036]]
  const deploy=(hinge,correct)=>{
    const rest=hinge.position.clone()
    const supports=new T.Group()
    const anchors=[]
    parent.add(supports)
    for(const side of [-1,1]){
      const foot=new T.Vector3(...mount(side))
      foot.z=correct(foot.z)
      const joint=foot.clone().sub(rest)
      joint.y-=.034
      foot.y-=.115
      const shaft=new T.Mesh(new T.CylinderGeometry(.012,.015,1,low?6:18),low?carbon:silver)
      const tube=low?new T.CylinderGeometry(.027,.029,.063,6):new T.LatheGeometry(housing.map(([radius,height])=>new T.Vector2(radius,height)),24)
      const sleeve=new T.Mesh(tube,grate)
      shaft.name='lift-shaft'
      sleeve.name='lift-sleeve'
      supports.add(shaft,sleeve)
      anchors.push({foot,joint})
    }
    const bind=liftController(rest,anchors,rise,angle,start,incidence)
    return {supports,bind,update:bind(hinge,supports)}
  }
  const moving=rearWing(parent,surface(0.5,0.521),0,deploy)
  const underside=(along,ratio,amount=1)=>{
    const point=surface(along,ratio)
    point[1]-=amount*(0.007+0.014*wave(ratio))
    return point
  }
  moving(()=>{
    grid(paint,66,17,surface).name='lift-skin'
    border(edge,0.008,surface,58,14)
    grid(carbon,66,17,underside).name='lift-skin'
    for(const limit of [0,1]){
      grid(carbon,66,4,(along,ratio)=>underside(along,limit,ratio)).name='lift-edge'
      grid(carbon,4,17,(reach,ratio)=>underside(limit,ratio,reach)).name='lift-tip'
    }
    for(const side of [-1,1]){
      const center=mount(side)
      const pin=offset=>[center[0]+offset,center[1]-.034,center[2]]
      line(grate,.013,pin(-.026),pin(.026)).name='lift-pin'
      for(const hand of [-1,1]){
        const seat=(around,rise)=>{
          const phase=2*Math.PI*around,root=rise**3
          return [center[0]+hand*(.019+.004*root)+(.006+.005*root)*Math.cos(phase),center[1]-.042+.031*rise,center[2]+(.012+.01*root)*Math.sin(phase)]
        }
        grid(carbon,16,6,seat).name='lift-clevis'
        if(!low)line(silver,.007,pin(.025*hand),pin(.029*hand))
      }
    }
    if(light)trim(config.red,light[0],along=>surface(0.5+(along-0.5)*light[1],1),28)
  })
  return moving
}

export const mix=(start,end,ratio)=>start+(end-start)*ratio
export function mirrorMount(parent,side,anchor,center,lens,radiusX,radiusY,shape={}){
  const bonnet=parent.userData.bonnet
  if(!bonnet)return
  bonnet.mirrors??={}
  bonnet.mirrors[side]={anchor,center,lens,radiusX,radiusY,exponent:1,lean:0,size:1,...shape}
}

export function ovalMirror(tools,config,side,material,anchor,center,lens,housing,pane,{sweep=0.21,signal,...shape}={}){
  const {grid,trim,carbon,grate}=tools
  const {parent,silver,low}=config
  const [width,height,depth]=housing,[radiusX,radiusY]=pane
  mirrorMount(parent,side,anchor,center,lens,radiusX,radiusY,shape)
  const contour=shape.exponent?value=>Math.sign(value)*Math.abs(value)**shape.exponent:value=>value
  const ring=(around,wide,high,offset,bias=1)=>{
    const angle=Math.PI*2*around,run=wide*contour(Math.cos(angle))
    return [mix(center[0],lens[0],bias)+side*run,mix(center[1],lens[1],bias)+high*contour(Math.sin(angle)),lens[2]+offset+sweep*run*bias]
  }
  const shell=(around,along)=>{
    const scale=Math.sin(along*1.851),bias=ease(along)
    const offset=mix(center[2]-depth-lens[2],-0.006,along**1.49)
    return ring(around,width*scale,height*scale,offset,bias)
  }
  roundGrid(grid,material,44,16,shell,true).name='pod-shell'
  roundGrid(grid,carbon,44,5,(around,ratio)=>ring(around,mix(width*Math.sin(1.851),radiusX,ratio),mix(height*Math.sin(1.851),radiusY,ratio),mix(-0.006,-0.002,ratio)+0.005*wave(ratio))).name='pod-seal'
  roundGrid(grid,silver,44,10,(around,ratio)=>ring(around,radiusX*ratio,radiusY*ratio,-0.002*ratio**2),true).name='pod-pane'
  if(low)return
  trim(grate,0.0017,around=>ring(around,radiusX,radiusY,-0.001),43).name='pod-trim'
  trim(carbon,0.0022,around=>shell(around,0.993),43)
  if(signal)trim(signal,0.0038,ratio=>{
    const point=shell(0.021-0.018*ratio,0.134+0.584*ratio)
    point[0]+=side*0.001
    return point
  },24)
}

export function classicSpoiler(kit,config,surface,height,cols,rows){
  const {paint,low}=config
  const {grid,trim,grate}=kit
  const panel=(across,along,lower)=>{
    const point=surface(across,along)
    point[1]-=lower*(height*along**2+(low?.017:.009))
    return point
  }
  grid(paint,cols,rows,surface).name='classic-spoiler-skin'
  for(const edge of [0,1]){
    grid(paint,5,rows,(lower,along)=>panel(edge,along,lower)).name='classic-spoiler-side'
    grid(paint,cols,5,(across,lower)=>panel(across,edge,lower)).name='classic-spoiler-end'
  }
  trim(paint,.008,across=>surface(across,1),cols)
  if(!low){
    trim(grate,.0017,across=>surface(across,.039),cols)
    trim(paint,.004,across=>panel(across,1,.823),cols)
  }
}

export function lampScrews({parent,black,silver,low,car},surface){
  if(low)return
  const head=new T.Shape(),slot=new T.Path()
  head.absarc(0,0,.0043,0,Math.PI*2)
  slot.absarc(-.0028,0,.00055,Math.PI/2,3*Math.PI/2)
  slot.absarc(.0028,0,.00055,-Math.PI/2,Math.PI/2)
  slot.closePath();head.holes.push(slot)
  const top=new T.ExtrudeGeometry(head,{depth:.0013,curveSegments:8,bevelSize:.00016,bevelThickness:.00018,bevelSegments:2})
  const base=new T.CylinderGeometry(.0048,.0052,.003,24).rotateX(Math.PI/2).translate(0,0,-.0015)
  function fasten(curve,along,outward){
    const east=vector(curve(along+.001)).sub(vector(curve(along-.001))).normalize()
    const normal=new T.Vector3(0,1,0).addScaledVector(east,-east.y).normalize()
    const other=new T.Vector3().crossVectors(normal,east)
    const basis=new T.Matrix4().makeBasis(east,other,normal)
    const mount=vector(curve(along)).addScaledVector(normal,outward?.0067:.0078)
    if(outward)mount.addScaledVector(other,Math.sign(other.dot(outward))*.0035)
    for(const face of [false,true]){
      const mesh=new T.Mesh(face?top:base,face?silver:black)
      mesh.name=face?'lamp-screw':'lamp-washer'
      mesh.position.copy(mount)
      mesh.quaternion.setFromRotationMatrix(basis)
      mesh.rotateZ(1.76+along*7.32)
      parent.add(mesh)
    }
  }
  if(car.id===14){
    for(let screw=0;screw<11;screw++){
      const around=screw/11
      fasten(step=>surface(step,1),around,vector(surface(around,1)).sub(vector(surface(around,.99))))
    }
  }else for(const edge of [0,1]){
    if(car.id===12)for(const step of [.16,.5,.84])fasten(along=>surface(along,edge),step)
    else for(const step of [.055,.26,.5,.74,.945])fasten(along=>surface(edge,along),step)
  }
}

export function gt40Filler(kit,side,low=false){
  const {grid,cap,widthAt,grate,inlet,trim,line,oval}=kit
  const nickel=kit.fillerNickel??=steel(0xc4c2b9,.855,.229)
  const station=-1.062,center=widthAt(station)*.79
  const surface=(across,south,lift)=>cap(side,station+south,(center+across)/widthAt(station+south),lift)
  const ring=(around,radius,rise)=>surface(radius*Math.cos(2*Math.PI*around),radius*Math.sin(2*Math.PI*around),rise)
  const seat=(name,material,from,to)=>{
    const mesh=grid(material,56,2,(around,ratio)=>ring(around,mix(from[0],to[0],ratio),mix(from[1],to[1],ratio)))
    if(mesh)mesh.name='filler-'+name
  }
  seat('seal',inlet,[.074,low?-.008:-.003],[.072,.004])
  seat('flange',nickel,[.072,.004],[.054,.006])
  seat('collar',grate,[.054,.006],[.051,.014])
  seat('rim',nickel,[.051,.014],[.047,.018])
  seat('lid',nickel,[.047,.018],[0,.021])
  if(low)return
  trim(inlet,.0012,around=>ring(around,.044,.018),48)
  trim(nickel,.0015,around=>ring(around,.039,.0188),48)
  for(let index=0;index<8;index++){
    const around=(index+.5)/8
    oval(nickel,ring(around,.063,.005),[.0038,.0026,.0038])
    line(grate,.00051,ring(around,.061,.00735),ring(around,.065,.00735))
  }
  for(const edge of [-1,1]){
    line(nickel,.005,surface(edge*.013,-.056,.008),surface(edge*.013,-.044,.022))
    line(nickel,.005,surface(edge*.011,.057,.008),surface(edge*.011,.043,.022))
  }
  line(nickel,.0055,surface(-.022,-.05,.017),surface(.022,-.05,.017))
  line(grate,.0033,surface(-.024,-.05,.017),surface(.024,-.05,.017))
  const lever=(across,along,down=0)=>surface(.014*(2*across-1),.029+.036*along,.019+.008*wave(along)-.004*down)
  for(const face of [0,1]){
    grid(nickel,5,14,(across,along)=>lever(across,along,face))
    grid(nickel,5,1,(across,down)=>lever(across,face,down))
    grid(nickel,14,1,(along,down)=>lever(face,along,down))
  }
}

export function classicLouvers(kit,{car,paint,low},side){
  const {cap,grate,carbon,trim}=kit
  const porsche=car.id===12,ford=car.id===13
  if(!porsche&&!ford&&side<0)return
  const surface=(along,ratio)=>{
    if(porsche)return cap(side,-1.583+.27*along,.729+.183*ratio,.006)
    if(ford)return cap(side,-1.83+.439*along,.023+ratio*(.419-.069*along),.007)
    return cap(ratio<.5?-1:1,-1.848+.291*along,Math.abs(2*ratio-1)*(.378-.027*along),.007)
  }
  hoodLouvers(kit,{name:'classic',low,surface,count:ford?6:5,height:porsche?.016:ford?.021:.018,finish:porsche?paint:grate,frame:paint,rim:carbon,gauge:porsche?.004:.007})
  if(ford&&side===1)trim(paint,.018,along=>cap(side,-1.83+.439*along,0,.007),23)
}

export function hoodLouvers(kit,{name,low,surface,count,height,finish,frame,rim,gauge}){
  const {grid,border,trim,inlet,grate}=kit
  const panel=(part,...args)=>{
    const mesh=grid(...args)
    if(mesh)mesh.name=name+'-louver-'+part
    if(part==='wall'&&mesh?.geometry?.userData.gridColumns)collapseGridColumn(mesh.geometry,true)
  }
  panel('bed',inlet,27,16,surface)
  border(frame,gauge,surface)
  for(let index=0;index<count;index++){
    const fin=(along,ratio,thickness=1)=>{
      const station=(.135+index+.681*along)/count
      const point=surface(station,.028+.944*ratio)
      const arch=.83+.17*wave(ratio)
      point[1]+=arch*height*(1-along**1.55)*thickness-.0007
      return point
    }
    panel('top',finish,7,15,(along,ratio)=>fin(along,ratio))
    for(const edge of [0,1])panel('wall',grate,7,3,(along,rise)=>fin(along,edge,rise))
    if(!low){
      panel('bottom',grate,7,15,(along,ratio)=>fin(along,ratio,.877))
      panel('lip',finish,3,15,(rise,ratio)=>fin(0,ratio,.877+.123*rise))
      trim(rim,.0017,ratio=>fin(0,ratio),17)
    }
  }
}

export function hoodCatch(kit,silver,side,depth,level,vintage=false){
  const {cap,grid,trim,oval,carbon,grate,line}=kit
  const station=(east,along,lift)=>cap(side,depth+along,level+east,lift)
  const edge=(around,ratio,rise=0)=>{
    const angle=Math.PI*2*around
    const east=0.027*ratio*Math.cos(angle)*(vintage?1:1+0.16*Math.sin(angle))
    return station(east,(vintage?0.024:0.051)*ratio*Math.sin(angle),0.009+rise)
  }
  const plate=roundGrid(grid,vintage?silver:carbon,32,6,edge,true)
  const shell=roundGrid(grid,carbon,32,4,(around,reach)=>edge(around,1+.055*reach,.001*wave(reach)-.018*reach))
  if(plate)plate.name='hood-catch-plate'
  if(shell)shell.name='hood-catch-shell'
  trim(grate,0.0021,around=>edge(around,1),33)
  for(let fastener=0;fastener<4;fastener++){
    const center=edge(0.125+0.25*fastener,0.811,0.001)
    oval(vintage?grate:silver,center,[0.0023,0.0017,0.0023])
  }
  if(vintage){
    line(grate,0.006,station(0,0,0.009),station(0,0,0.025))
    oval(silver,station(0,0,.025),[.0061,.0018,.0061]).name='hood-catch-pin'
    trim(silver,0.0017,angle=>station(0.014*Math.cos(angle*Math.PI*2),0.018+0.018*Math.sin(angle*Math.PI*2),0.015),24)
    trim(grate,0.0011,along=>station(0.088*along+0.012*wave(along),0.029-0.089*along,0.016-0.01*wave(along)),18)
    oval(silver,station(0.088,-0.06,0.012),[0.004,0.003,0.004])
  }else{
    const lever=(along,ratio)=>station(0.012*(2*along-1)*(1+0.081*wave(ratio)),mix(-0.038,0.033,ratio),0.011+0.002*wave(ratio))
    const catchLever=grid(grate,5,10,lever)
    if(catchLever)catchLever.name='hood-catch-lever'
    for(const edge of [0,1]){
      grid(carbon,5,2,(along,reach)=>{const point=lever(along,edge);point[1]-=.004*reach;return point})
      grid(carbon,2,10,(reach,ratio)=>{const point=lever(edge,ratio);point[1]-=.005*reach;return point})
    }
    trim(silver,0.002,along=>lever(along,0.236),5)
    trim(carbon,0.0024,along=>lever(along,0.744),5)
    oval(silver,lever(0.5,0.843),[0.0045,0.0021,0.0051])
  }
}

export function towEye(kit,silver,anchor,end){
  const {grid,line,trim,oval,grate,carbon}=kit
  const enamel=kit.towEnamel??=steel(0xdd1c0e,0.33,0.207)
  const point=(east,up,push)=>[anchor[0]+east,anchor[1]+up,anchor[2]+end*push]
  const mount=(around,reach)=>{
    const angle=around*2*Math.PI,round=value=>Math.sign(value)*Math.abs(value)**.515
    const size=1+.134*reach**2
    return point(.042*size*round(Math.cos(angle)),.019*size*round(Math.sin(angle)),.02-.099*reach)
  }
  roundGrid(grid,carbon,40,6,mount).name='tow-base'
  roundGrid(grid,grate,40,4,(around,ratio)=>blend(point(0,0,.02),mount(around,0),ratio),true).name='tow-cap'
  trim(grate,.0019,around=>mount(around,.017),40)
  for(const side of [-1,1]){
    oval(silver,point(side*0.034,0,0.02),[0.0044,0.0044,0.0026])
    line(carbon,.0006,point(side*.034-.0021,-.001,.0224),point(side*.034+.0021,.001,.0224))
    line(enamel,0.007,point(side*0.023,0,0.018),point(side*0.023,0,0.052))
  }
  line(silver,0.005,point(-0.032,0,0.05),point(0.032,0,0.05))
  trim(enamel,0.0072,along=>{
    const angle=along*Math.PI*2,drop=0.039*(1-Math.cos(angle))
    return point(0.037*Math.sin(angle),-drop,0.05+0.223*drop)
  },40).name='tow-eye'
}

export const clamp=value=>Math.min(1,Math.max(0,value))
export const ease=value=>clamp(value)**2*(3-2*clamp(value))
export const wave=ratio=>Math.sin(Math.PI*ratio)
export const hump=value=>Math.exp(-value*value)
export const blend=(start,end,ratio)=>start.map((value,index)=>mix(value,end[index],ratio))

const stencil={
  A:'060210304246 0343',B:'06003041423303 033344453606',C:'401001051646',D:'06003041453606',
  E:'40000646 0333',F:'400006 0333',G:'401001051636454323',H:'0006 4046 0343',I:'0040 2026 0646',
  J:'00404536160504',K:'0006 400346',L:'000646',M:'0600234046',N:'06004640',O:'103041453616050110',
  P:'06003041423303',Q:'103041453616050110 2346',R:'06003041423303 2346',S:'40100102133344453606',T:'0040 2026',U:'000516364540',
  V:'002640',W:'0006234640',X:'0046 4006',Y:'002340 2326',Z:'00400646',' ':'','-':'0343',
  0:'103041453616050110 4006',1:'022026 0646',2:'0201103041420646',3:'003041423323 3344453606',
  4:'300444 3036',5:'4000033344453606',6:'40100105163645443303',7:'004016',8:'103041423313020110 1304051636454433',9:'4333130201103041453606'
}

export function marking(grid,material,text,project,weight=0.942){
  const width=6*text.length-2
  for(const [index,character] of [...text].entries()){
    for(const stroke of stencil[character].split(' '))for(let step=0;step<stroke.length-2;step+=2){
      const [start,top,end,base]=Array.from(stroke.slice(step,step+4),Number)
      const east=end-start,down=base-top,length=Math.hypot(east,down)
      if(length===0)continue
      grid(material,1,Math.ceil(length*1.5),(along,ratio)=>{
        const extended=ratio+(ratio-0.5)*weight*0.621/length,offset=(along-0.5)*weight/length
        return project((6*index+start+east*extended-down*offset)/width,(top+down*extended+east*offset)/6)
      })
    }
  }
}

export function coupeWing(kit,config,surface,{span,tip,camber,post,base,chord,depth}){
  const {grid,carbon,grate,cap,widthAt,inlet}=kit
  const {low,silver}=config
  const underside=(across,along)=>{
    const point=surface(across,along)
    point[1]-=tip+camber*wave(along)
    return point
  }
  grid(carbon,80,18,surface).name='coupe-foil-top'
  grid(carbon,80,18,underside).name='coupe-foil-bottom'
  for(const edge of [0,1]){
    grid(carbon,80,6,(across,reach)=>{
      const point=blend(surface(across,edge),underside(across,edge),reach)
      point[2]+=(edge?.003:-.007)*wave(reach)
      return point
    }).name='coupe-foil-edge'
    grid(carbon,6,18,(reach,along)=>blend(surface(edge,along),underside(edge,along),reach)).name='coupe-foil-tip'
  }
  const fasten=socketScrew(grid,silver,grate,inlet)
  for(const side of [-1,1]){
    const foot=(along,offset,lift)=>{
      const station=mix(...depth,along)
      return cap(side,station,(base+offset)/widthAt(station),lift)
    }
    const support=(along,ratio,face)=>{
      const edge=face*2-1,thickness=.011+.009*(1-ratio)**5+.003*wave(along)
      const start=foot(along,thickness*edge,-.006)
      const end=underside(.5+side*(post+.01*edge)/(span*2),mix(...chord,along))
      end[1]+=.004
      const point=blend(start,end,ratio)
      point[0]=mix(start[0],end[0],ease(ratio))
      point[2]+=.012*wave(ratio)*(1-2*along)
      return point
    }
    for(const edge of [0,1]){
      grid(carbon,22,16,(along,ratio)=>support(along,ratio,edge)).name='coupe-foil-post'
      grid(carbon,6,16,(reach,ratio)=>{
        const point=support(edge,ratio,reach)
        point[2]+=(edge?.005:-.008)*wave(reach)
        return point
      }).name='coupe-foil-web'
    }
    if(low)continue
    const pad=(along,ratio,lift=0)=>foot(along,(.04*(ratio*2-1)+Math.min(0,post-base)*.24*(1-ratio))*(.83+.17*wave(along)**.4),.006+lift)
    grid(carbon,24,8,pad).name='coupe-foil-pad'
    for(const edge of [0,1]){
      grid(grate,24,4,(along,reach)=>pad(along,edge,-.011*reach))
      grid(grate,4,8,(reach,ratio)=>pad(edge,ratio,-.011*reach))
    }
    for(const along of [.135,.865])for(const ratio of [.116,.884]){
      const center=pad(along,ratio)
      const forward=vector(pad(along+.001,ratio)).sub(vector(center))
      const east=vector(pad(along,ratio+.001)).sub(vector(center)).multiplyScalar(side)
      fasten(center,forward.cross(east).normalize().toArray(),.0048)
    }
  }
}

export function wingEndplate({grid,border},name,side,surface,skin,rim,cols,rows,gauge,low){
  const label=name+'-endplate'
  grid(skin,cols,rows,surface).name=label
  if(low){
    border(rim,.005,surface,cols,rows)
    return
  }
  const center=surface(.5,.5)
  const section=(along,ratio,reach)=>{
    const point=surface(along,ratio)
    const roll=Math.sin(reach*Math.PI)*gauge*.36
    const rise=point[1]-center[1],depth=point[2]-center[2]
    const scale=roll/Math.max(.001,Math.hypot(rise,depth))
    point[0]+=side*gauge*reach
    point[1]+=rise*scale
    point[2]+=depth*scale
    return point
  }
  grid(skin,cols,rows,(along,ratio)=>section(along,ratio,1)).name=label+'-skin'
  for(const edge of [0,1]){
    grid(rim,cols,5,(along,reach)=>section(along,edge,reach)).name=label+'-lip'
    grid(rim,5,rows,(reach,ratio)=>section(edge,ratio,reach)).name=label+'-cap'
  }
}

export function wingLettering(tools,material,text,foil,span,lip=.015,maxWidth=.775){
  const {grid,trim,grate,carbon}=tools
  const width=Math.min(maxWidth,text.length*0.098/span)
  for(const surface of [0,1]){
    marking(grid,material,text,(along,ratio)=>{
      const point=foil(0.5+(along-0.5)*width,0.511+(surface?-1:1)*(ratio-0.5)*0.654,surface)
      point[1]+=surface?-0.0028:0.0028
      return point
    },0.889)
  }
  const trailing=(along,ratio)=>{
    const point=foil(along,0.989)
    point[1]+=lip*ratio;point[2]+=lip*4/15*ratio
    return point
  }
  grid(carbon,67,3,trailing)
  return trim(grate,Math.min(.0027,lip*.217),along=>trailing(along,1),49)
}

export function intakeTrumpet(kit,config,profile,rise,seat){
  const {grid,grate,inlet,trim}=kit
  const segments=32,depth=rise-seat
  const shell=(around,ratio,inside=0)=>profile(around,.757+.243*ratio**3-.104*inside,seat+depth*ratio)
  roundGrid(grid,config.silver,segments,8,shell).name='stack-bell'
  roundGrid(grid,config.silver,segments,6,(around,ratio)=>profile(around,.948+.052*Math.cos(Math.PI*ratio),rise+.0027*Math.sin(Math.PI*ratio))).name='stack-lip'
  roundGrid(grid,grate,segments,7,(around,ratio)=>shell(around,1-.833*ratio,1)).name='stack-throat'
  const floor=(around,ratio,lift=0)=>profile(around,ratio*(.653+.243*.167**3),seat+.167*depth+lift)
  roundGrid(grid,inlet,segments,2,floor,true).name='stack-screen'
  for(const axis of [0,.25])trim(grate,.00083,along=>floor(axis,2*along-1,.001+axis*.004),8)
}

export function raceRoundel(kit,config,enamel,ink,side=0){
  const {grid,cap,widthAt,wall}=kit,{car,low}=config
  const [number,depth,radius,center,level,width,height]=[
    ['7',-1.711,.226,-.184,.312,.154,.142],
    ['2',-1.223,.146,-.096,.433,.188,.187],
    ['11',-1.332,.194,-.254,.35,.151,.144]
  ][car.id-12]
  const prefix=side?'race-door-':'race-nose-'
  const surface=(east,south,lift=0)=>{
    if(side)return wall(side,center-side*east*width,level-south*height,(low?.011:.002)+lift)
    const station=depth-south*radius
    const base=low?.011:car.id===12?.0075:car.id===13?.0048:.0015
    return cap(east>0?-1:1,station,radius*Math.abs(east)/widthAt(station),base+lift)
  }
  const field=(around,reach)=>surface(Math.cos(around*2*Math.PI)*reach,Math.sin(around*2*Math.PI)*reach)
  const backing=roundGrid(grid,enamel,64,20,field,true)
  if(backing)backing.name=prefix+'field'
  const pen=(rows,project)=>{
    const stroke=grid(ink,6,rows,(along,ratio)=>{
      const [east,south]=project(along,ratio)
      return surface(east-.071*south,south,low?.005:.0014)
    })
    if(stroke)stroke.name=prefix+'ink'
  }
  if(number==='2'){
    pen(30,(across,along)=>{
      const angle=Math.PI*(1-along)
      return [Math.cos(angle)*mix(.188,.421,across),-.231-Math.sin(angle)*mix(.192,.393,across)]
    })
    pen(33,(across,along)=>{
      const east=mix(.188,.421,across),end=mix(-.394,-.097,across)
      const reach=1.5*along**2-.5*along**3
      return [mix(east,end,reach),mix(-.231,.405,along)]
    })
    pen(6,(across,along)=>[mix(-.394,.426,across),mix(.405,.612,along)])
  }else if(number==='7'){
    pen(6,(across,along)=>[mix(-.414,.427,across),mix(-.615,-.402,along)])
    pen(29,(across,along)=>[mix(.152,.427,across)-.436*along-.072*wave(along),mix(-.402,.612,along)])
  }else{
    for(const center of [-.263,.263]){
      pen(27,(across,along)=>[center+mix(-.057,.156,across),mix(-.592,.429,along)])
      pen(7,(across,along)=>[center+mix(-.237,-.057,across),mix(-.592,-.357,along)+.143*(1-across)])
      pen(6,(across,along)=>[center+mix(-.185,.233,across),mix(.429,.594,along)])
    }
  }
}

const plateNames={
  25:'SENNA',26:'JESKO',28:'LAFERRARI',29:'918 SPYDER',30:'HUAYRA BC',31:'F1',32:'NEVERA',35:'REVUELTO',
  36:'GT-R',37:'GR SUPRA',38:'NSX-R',39:'MX-5',40:'GR YARIS',41:'IMPREZA',42:'QUATTRO',43:'DELTA',
  44:'M3',45:'RS 6',46:'CT5-V',48:'TAYCAN',49:'PLAID',51:'IONIQ 5 N',52:'URUS',53:'CAYENNE',
  54:'SPORT SV',55:'TYPE R',56:'GTI',57:'COOPER S',58:'FIT',59:'COROLLA'
}

export function wiperLayout(car,back=0){
  const single=back||['P','C'].includes(car.type)||[0,23].includes(car.id)
  const direction=roadEye(car.id)>0?-1:1
  const pivots=back?[0]:single?[0.116*direction]:[-0.176*direction,0.711*direction]
  const startAngle=back?0.126:single?0.113:0.081,angleSpan=back?2.663:single?2.377:1.347
  const eastScale=back?[-back*0.873]:single?[0.907*direction]:[0.879*direction,1.001*direction]
  return {pivots,startAngle,angleSpan,eastScale,direction}
}

export function roofSamples(surface){
  return [-1,1].map(side=>[.22,.78].map(progress=>{
    const point=surface(side,progress,.57)
    const tangent=(along,across)=>new T.Vector3().fromArray(surface(side,progress+along,.57+across))
      .sub(new T.Vector3().fromArray(surface(side,progress-along,.57-across)))
    const normal=tangent(.004,0).cross(tangent(0,.004)).normalize()
    if(normal.y<0)normal.negate()
    return [...point,normal.x,normal.y,normal.z]
  }))
}

export function windscreenArms(parent,car,roof,base,top,back=0,roofEnd){
  if(!back){
    const bonnet=parent.userData.bonnet??={}
    bonnet.screenSample=(east,progress)=>roof(Math.sign(east)||1,mix(base,top,progress),Math.abs(east))
    if(roofEnd>top)bonnet.roofPoints=roofSamples((side,progress,across)=>roof(side,mix(top,roofEnd,progress),across))
  }
  const {pivots,startAngle,angleSpan,eastScale}=wiperLayout(car,back)
  const pivotHeight=0.049,minRadius=0.134,maxRadius=back?0.779:0.868
  const blades=new T.InstancedMesh(new T.BoxGeometry(),steel(0x191c23,0.29,0.389),pivots.length*46)
  const fixture=new T.Group()
  fixture.add(blades);parent.add(fixture)
  blades.frustumCulled=false
  blades.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const armTint=new T.Color(0xdddddd),bladeTint=new T.Color(0x999999)
  const metal=new T.Color(0xffffff),axis=new T.Vector3(0,1,0)
  const direction=new T.Vector3(),center=new T.Vector3(),scale=new T.Vector3()
  const rotation=new T.Quaternion(),matrix=new T.Matrix4()
  const segments=Array.from({length:pivots.length},()=>Array.from({length:21},()=>new T.Vector3()))
  const contact=(target,east,progress,lift)=>{
    const point=roof(Math.sign(east)||1,mix(base,top,progress),Math.abs(east))
    if(back){
      const {fixed,rear}=parent.userData.bonnet??{}
      if(point[2]>fixed)point[2]=fixed+(point[2]-fixed)*rear
      return target.set(point[0],point[1]+0.512*lift,point[2]+0.859*lift)
    }
    return target.set(point[0],point[1]+0.729*lift,point[2]-0.699*lift)
  }
  const hinges=pivots.map(east=>contact(new T.Vector3(),east,0.041,0.017))
  const arm=new T.Vector3(),stem=new T.Vector3(),eye=new T.Vector3(),offset=new T.Vector3()
  let count=0,previous=-1
  function segment(start,end,width,tint){
    const length=direction.subVectors(end,start).length()
    rotation.setFromUnitVectors(axis,direction.normalize())
    center.lerpVectors(start,end,0.5)
    scale.set(width,length+0.001,width)
    blades.setMatrixAt(count,matrix.compose(center,rotation,scale))
    if(previous<0)blades.setColorAt(count,tint)
    count++
  }
  function update(sweep=0){
    if(sweep===previous)return
    count=0
    for(let index=0;index<pivots.length;index++){
      const samples=segments[index],pivot=hinges[index]
      const angle=startAngle+angleSpan*sweep
      const reach=eastScale[index]*Math.cos(angle),rise=Math.sin(angle)
      for(let step=0;step<=20;step++){
        const radius=mix(minRadius,maxRadius,step/20)
        const east=pivots[index]-radius*reach
        const height=pivotHeight+radius*rise
        contact(samples[step],east,height,0.009)
      }
      for(const [width,tint] of [[0.009,bladeTint],[0.012,metal]]){
        if(tint===metal)for(const point of samples){point.y+=0.008;point.z+=back?0.009:-0.009}
        for(let step=0;step<20;step++)segment(samples[step],samples[step+1],width,tint)
      }
      eye.copy(samples[10]);eye.y+=0.026;eye.z+=back?0.019:-0.019
      arm.lerpVectors(pivot,eye,0.41);arm.y+=0.026;arm.z+=back?0.021:-0.021
      stem.copy(pivot);stem.y-=0.023;stem.z+=back?-0.016:0.016
      segment(stem,pivot,0.029,armTint)
      segment(pivot,arm,0.018,armTint)
      segment(arm,eye,0.012,metal)
      segment(eye,samples[4],0.007,armTint)
      segment(eye,samples[16],0.007,armTint)
      offset.copy(eye);offset.y+=0.011
      segment(samples[10],offset,0.016,metal)
    }
    blades.instanceMatrix.needsUpdate=true
    blades.boundingBox=null;blades.boundingSphere=null
    previous=sweep
  }
  const sample=(target,east,height)=>contact(target,east,height,0)
  const rig={blades,update,hinges,sample,pivots,startAngle,angleSpan,scale:eastScale,pivotHeight,minRadius,maxRadius,get sweep(){return previous}}
  if(back){
    parent.userData.rearWiper=rig
    rig.fit=()=>{
      contact(hinges[0],0,0.041,0.017)
      previous=-1
      update()
    }
  }else parent.userData.wipers=rig
  update()
}

export function aperture(grid,material,outer,opening,surface,columns,rows,reverseHeader=false){
  for(const edge of [0,1]){
    grid(material,columns,12,(along,ratio)=>surface(...blend(opening(along,edge),outer(along,edge),ratio)),reverseHeader&&edge===0)
    grid(material,rows,17,(along,ratio)=>surface(...blend(opening(edge,along),outer(edge,along),ratio)))
  }
}

export function roadScreen({grid,trim,grate,inlet,carbon,lens},roof,base,header,rear=false,sensors=true,heated=true){
  const span=Math.abs(header-base)
  for(const side of [-1,1]){
    const pane=(across,height,offset=-0.003)=>{
      const depth=mix(base,header,height),point=roof(side,depth,across)
      const before=roof(side,depth-0.001,across),after=roof(side,depth+0.001,across)
      const up=after[1]-before[1],along=after[2]-before[2],length=Math.hypot(up,along)
      point[1]+=offset*along/length
      point[2]-=offset*up/length
      return point
    }
    const frame=(along,ratio)=>pane(1-0.038*ratio,along)
    grid(inlet,44,4,frame)
    trim(carbon,0.0047,along=>pane(1,along,0.001),42)
    for(const edge of [0,1]){
      const border=(across,ratio)=>{
        const corner=0.035*across**12,width=rear?0.048:edge?0.029:0.054
        return pane(0.963*across,edge+(1-2*edge)*(width+corner)*ratio,-0.0026)
      }
      grid(inlet,33,5,border)
      trim(carbon,0.004,across=>pane(across,edge,0.001),34)
    }
    if(rear){
      if(!heated)continue
      const count=Math.max(7,Math.round(13*span))
      trim(grate,0.0022,height=>pane(0.936,0.078+0.844*height,-0.003),32)
      for(let index=0;index<count;index++){
        const height=0.083+0.834*index/(count-1)
        trim(grate,0.00072,along=>pane(0.936*along,height,-0.003),24)
      }
    }else if(sensors){
      const housing=(across,ratio)=>pane(across*(0.073+0.092*ratio),0.837+0.149*ratio+0.021*across**6*(1-ratio),-0.006)
      grid(carbon,13,11,housing)
      trim(inlet,0.003,along=>housing(along,0),12)
      const sensor=(around,radius)=>pane(0.041+0.014*radius*Math.cos(2*Math.PI*around),0.893+0.009*radius*Math.sin(2*Math.PI*around),-0.003)
      grid(lens,22,4,sensor);trim(grate,0.0012,around=>sensor(around,1),20)
    }
  }
}

export function roadDoors(config,{grid,trim},{cap,wall,deck,arches,roof,pillar,reach,windowUV}){
  const {paint,black,low}=config
  const front=windowUV(0,1)[0],rear=windowUV(1,1)[0]
  const limit=(arch,level)=>{
    const clearance=arch.size+0.026,rise=Math.max(0,level-arch.level)
    return arch.center-Math.sign(arch.center)*Math.sqrt(Math.max(0,clearance**2-rise**2))
  }
  return (side,sill,joints)=>{
    const height=typeof sill==='function'?sill:()=>sill
    const feet=[]
    for(const [bottom,top,post,bow=0.018,profile] of joints){
      const foot=Math.min(limit(arches[1],height(bottom)),Math.max(limit(arches[0],height(bottom)),bottom))
      feet.push(foot)
      const door=(along,offset=0,push=0.0017)=>{
        if(profile){
          const point=profile(along)
          point[0]+=side*push
          point[2]+=offset
          return point
        }
        const level=mix(height(foot),deck(top,1),along)
        const natural=mix(foot,top,along)+bow*wave(along)
        const depth=Math.min(limit(arches[1],level),Math.max(limit(arches[0],level),natural))+offset
        const up=mix(height(foot),deck(depth,1),along)
        if(config.car.id===52&&depth>0){
          const arch=arches[1]
          const arc=Math.acos(clamp((arch.center-depth)/arch.size))/Math.PI
          const base=arch.level+arch.size*wave(arc)+arch.relief(arc)
          push+=arch.spread(arc)*(1-ease((up-base)/(deck(depth,1)-base)))
        }
        return wall(side,depth,up,push)
      }
      trim(black,0.00245,along=>door(along),42).name='door-edge'
      if(!low)for(const edge of [-1,1])grid(paint,3,41,(across,along)=>{
        const rise=0.001+0.0011*wave(across)
        return door(along,edge*mix(0.0024,0.0058,across),rise)
      })
      const [station,belt]=windowUV(clamp((post-front)/(rear-front)),1)
      const landing=roof(side,station,1)[2],width=reach(station)
      const shoulder=along=>{
        const point=cap(side,mix(top,landing,ease(along)),mix(1,width,along**1.72),0.0017*along)
        point[0]+=side*0.0017*(1-along)
        return point
      }
      trim(black,0.00245,shoulder,21).name='door-shoulder'
      const join=along=>{
        const point=pillar(side,station,mix(1,belt,along),0.002*along)
        point[1]+=0.0017*(1-along)
        return point
      }
      trim(black,0.00245,join,10).name='door-frame'
    }
    for(let index=1;index<feet.length;index++)trim(black,0.00245,along=>{
      const depth=mix(feet[index-1],feet[index],along)
      return wall(side,depth,height(depth),0.0017)
    },32).name='door-sill'
  }
}

export function roadHandle(config,{grid,trim,grate,inlet},wall,side,start,level,span,finish,style='pull'){
  const {paint,black,low}=config
  const flush=style==='flush',hidden=style==='recess'
  const point=(along,up,push)=>wall(side,start+span*along,level+0.008*(along-0.5)+up,push)
  if(low){
    trim(black,0.015,along=>point(along,0,0.004),15)
    trim(finish,0.012,along=>point(along,0.003,flush?0.008:0.018),15)
    return
  }
  const profile=(around,radius,lift=0)=>{
    const turn=2*Math.PI*around,shape=value=>Math.sign(value)*Math.abs(value)**(flush?0.393:hidden?0.551:0.877)
    const along=0.5+radius*(flush?0.526:0.572)*shape(Math.cos(turn))
    const raised=radius*(flush?0.02:hidden?0.036:0.042)*shape(Math.sin(turn))
    return point(along,raised-(hidden?0.013:0),0.002+lift)
  }
  roundGrid(grid,flush||hidden?inlet:grate,40,6,profile,true)
  trim(flush?black:paint,0.0022,around=>profile(around,1,0.0007),41)
  if(flush){
    const paddle=(around,radius)=>profile(around,0.884*radius,0.005-0.002*radius**2)
    roundGrid(grid,finish,40,7,paddle,true).name='door-handle'
    trim(grate,0.0011,around=>paddle(around,1),41)
    trim(black,0.0009,ratio=>point(0.788+0.009*ratio,-0.016+0.032*ratio,0.007),7)
    return
  }
  const grip=(around,along)=>{
    const turn=2*Math.PI*around,taper=Math.sqrt(1-.75*(2*along-1)**10)
    const arch=wave(along)**0.671
    const raised=0.016*taper*Math.sin(turn)+0.006*arch
    const push=(hidden?0.006:0.026)*arch+0.007+0.012*taper*Math.cos(turn)
    return point(along,raised,push)
  }
  roundGrid(grid,finish,14,29,grip).name='door-handle'
  trim(grate,0.0011,around=>grip(around,0.809),19)
  for(const end of [0,1]){
    const collar=(around,reach)=>{
      const base=point(end+(2*end-1)*.009*Math.cos(2*Math.PI*around)/span,.01*Math.sin(2*Math.PI*around),-.003)
      return blend(grip(around,end),base,reach)
    }
    roundGrid(grid,finish,14,6,collar).name='door-handle-collar'
  }
  for(let ridge=0;ridge<3;ridge++)trim(grate,0.00068,along=>grip(0.924+0.155*along,0.697+0.017*ridge),7)
}
export const steel=(color,metalness=0.45,roughness=0.275)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
export function shoulderDuct(kit,config,side){
  const {car,paint,low}=config
  const [start,length,offset,width,height,power,taper]=[
    [.577,.541,.753,.096,.104,2,.083],
    [.727,.316,.886,.083,.126,2.13,.111],
    [.716,.518,.875,.081,.089,1.87,.076]
  ][car.id-12]
  const shoulder=(direction,depth,across,rise)=>kit.cap(side,depth,offset+direction*across,rise)
  roofDuct(kit,shoulder,low,{start,length,width,height,power,taper,paint,accent:paint,ribs:[],shoulderSide:side})
}

export function roofDuct(kit,roof,low,{start,length,width,height,power,taper,paint,accent,ribs,bonnet=false,shoulderSide=0}){
  const {grid,trim,inlet,carbon,grate}=kit
  const name=shoulderSide?'shoulder-scoop-'+shoulderSide:bonnet?'hood-scoop':'roof-scoop'
  const surface=(across,along,lift)=>roof(across<0?-1:1,start+length*along+(bonnet?.019*across**6:0),Math.abs(across)*width*(1-taper*along),lift)
  const cover=(across,along)=>{
    const dome=Math.sqrt(Math.max(0,1-.971*Math.abs(across)**power))
    const taper=bonnet?(1-along)**1.21:(1-along**1.45)**1.31
    return surface(across,along,(.004+height*dome)*taper-.002*along)
  }
  const mouth=(across,rise)=>blend(surface(across,0,-.003),cover(across,0),rise)
  const port=(along,up,reach)=>{
    const across=(2*along-1)*(.923-.092*reach)
    const row=.205+.098*reach+(.673-.198*reach)*up
    const point=mouth(across,row)
    point[2]+=(shoulderSide?.037:.047)*reach-.003
    return point
  }
  const piece=(label,material,columns,rows,sample)=>{
    const mesh=grid(material,columns,rows,sample)
    if(!mesh)return
    mesh.name=name
    mesh.userData.part=label
  }
  const cols=shoulderSide?32:48,rows=12,depth=27
  piece('cover',paint,cols,depth,(along,ratio)=>cover(2*along-1,ratio))
  const screen=low?inlet:honeycomb(bonnet?81:116)
  if(bonnet)screen.userData.panelFollower=true
  piece('screen',screen,cols,rows,(along,ratio)=>port(along,ratio,1))
  for(const edge of [0,1]){
    const side=2*edge-1
    piece('cheek',paint,depth,rows,(along,ratio)=>{
      const point=blend(surface(side,along,-.003),cover(side,along),ratio)
      point[0]+=side*(shoulderSide||1)*.012*wave(ratio)*wave(along)
      return point
    })
    for(const vertical of [false,true]){
      const outer=along=>vertical?mouth(side,along):mouth(2*along-1,edge)
      const inner=(along,reach)=>vertical?port(edge,along,reach):port(along,edge,reach)
      const lip=(along,reach)=>{
        const point=blend(outer(along),inner(along,0),reach)
        point[2]-=.002*wave(reach)
        return point
      }
      const panel=(label,material,sample)=>{
        if(vertical)piece(label,material,6,rows,(ratio,along)=>sample(along,ratio))
        else piece(label,material,cols,6,sample)
      }
      panel('lip',accent,lip)
      panel('wall',carbon,inner)
      if(!low)trim(grate,.0013,along=>inner(along,.025),vertical?rows:cols).name=name
    }
  }
  if(!low)for(const rib of ribs){
    piece('rib',grate,6,rows,(along,ratio)=>port(rib,ratio,along))
    trim(carbon,.0018,ratio=>port(rib,ratio,0),rows).name=name
  }
}

export function serviceCover(kit,paint,side,depth,height,halfLength,halfHeight,roundness,slope=0){
  const {grid,wall,inlet,grate}=kit
  const profile=(around,size,lift)=>{
    const angle=around*Math.PI*2
    const corner=value=>Math.sign(value)*Math.abs(value)**roundness
    const lateral=size*corner(Math.cos(angle)),vertical=size*corner(Math.sin(angle))
    const station=depth+halfLength*lateral+slope*vertical,level=height+halfHeight*vertical
    const arch=kit.arches?.find(arch=>Math.abs(station-arch.center)<arch.size)
    if(arch){
      const along=Math.acos((arch.center-station)/arch.size)/Math.PI
      const base=arch.level+arch.size*wave(along)+arch.relief(along)
      const ratio=(level-base)/(kit.deck(station,1)-base)
      lift+=arch.spread(along)*(1-ease(ratio))
    }
    return wall(side,station,level,lift)
  }
  roundGrid(grid,paint,64,15,(around,reach)=>profile(around,.945*reach,.0032+.0008*(1-reach**3)),true).name='service-cover'
  roundGrid(grid,paint,64,4,(around,reach)=>profile(around,.945+.021*reach,.0032-.0022*reach**2)).name='service-bevel'
  roundGrid(grid,inlet,64,4,(around,reach)=>profile(around,.966+.034*reach,.001+.0011*reach)).name='service-gasket'
  roundGrid(grid,grate,64,4,(around,reach)=>profile(around,1+.014*reach,.0021-.009*reach)).name='service-seat'
}

export function lampGlass(color,opacity){
  const cover=steel(color,.392,.065)
  Object.assign(cover,{transparent:true,opacity,depthWrite:false,forceSinglePass:true})
  return cover
}

// A polar grid duplicates the meridian and, on disks, every vertex at the pole.
// Give those vertices a shared highlight and omit the collapsed half of each fan cell.
export function roundGrid(grid,material,segments,rows,surface,disk=false){
  const mesh=grid(material,segments,rows,surface)
  // Bonnet views also supply a callback that records surfaces or builds a PlaneGeometry.
  if(!mesh?.geometry?.userData.gridColumns)return mesh
  const geometry=mesh.geometry,stride=geometry.userData.gridColumns
  const {normal}=geometry.attributes,direction=new T.Vector3(),other=new T.Vector3()
  const store=index=>normal.setXYZ(index,direction.x,direction.y,direction.z)
  if(disk){
    for(let index=0;index<stride;index++)direction.add(other.fromBufferAttribute(normal,index))
    direction.normalize()
    for(let index=0;index<stride;index++)store(index)
    const indices=geometry.index.array,skip=3*(stride-1)
    // Keep the winding and the stride marker in the first triangle's third index.
    for(let col=0;col<stride-1;col++){
      indices[col*3]=stride+col
      indices[col*3+1]=col
      indices[col*3+2]=stride+col+1
    }
    indices.copyWithin(skip,2*skip)
    geometry.setIndex(new T.BufferAttribute(indices.subarray(0,indices.length-skip),1))
  }
  for(let start=disk?stride:0;start<normal.count;start+=stride){
    const end=start+stride-1
    direction.fromBufferAttribute(normal,start).add(other.fromBufferAttribute(normal,end)).normalize()
    store(start);store(end)
  }
  return mesh
}

export function smokedPane(mesh,low,side=false){
  const {geometry,material}=mesh,cols=geometry.userData.gridColumns
  const {position}=geometry.attributes,rows=position.count/cols
  const colors=new T.Uint8BufferAttribute(position.count*3,3,true)
  for(let vertex=0;vertex<position.count;vertex++){
    const across=vertex%cols/(cols-1),ratio=Math.floor(vertex/cols)/(rows-1)
    const clearance=side?Math.min(across,1-across,ratio*.39,(1-ratio)*.39):Math.min(across,1-across,1-ratio)
    const edge=ease(clearance/(low?.072:.034))
    const crown=side?1-ratio:across
    const tint=low?.37+.43*wave(.094+.757*crown):.82+.17*wave(.12+.791*crown)
    const shade=mix(.112,tint,edge)
    colors.setXYZ(vertex,shade*.89,shade,shade*(.91+.08*edge))
  }
  geometry.setAttribute('color',colors)
  material.vertexColors=true
  mesh.name=side?'tinted-door':'tinted-screen'
}

// Preserve row order at the mating edge when the opposite column converges to a point.
function collapseGridColumn(geometry,last){
  const stride=geometry.userData.gridColumns,indices=geometry.index.array
  const {normal}=geometry.attributes,axis=new T.Vector3(),sample=new T.Vector3()
  const start=last?stride-1:0
  for(let index=start;index<normal.count;index+=stride)axis.add(sample.fromBufferAttribute(normal,index))
  axis.normalize()
  for(let index=start;index<normal.count;index+=stride)normal.setXYZ(index,axis.x,axis.y,axis.z)
  // The two triangles per cell are ordered top-right then bottom-left.
  const rowLength=(stride-1)*6,skip=last?rowLength-6:3
  let cursor=0
  for(let row=0;row<indices.length;row+=rowLength){
    indices.copyWithin(cursor,row,row+skip)
    indices.copyWithin(cursor+skip,row+skip+3,row+rowLength)
    cursor+=rowLength-3
  }
  geometry.setIndex(new T.BufferAttribute(indices.subarray(0,cursor),1))
}

export function lightPipe(grid,red,segments,profile,{joined=false,loop=false}={}){
  const section=(along,around,radius=1)=>{
    const angle=Math.PI*2*around
    const axis=value=>radius*Math.sign(value)*Math.abs(value)**.68
    return profile(along,axis(Math.cos(angle)),axis(Math.sin(angle)))
  }
  grid(red,segments,12,section).name='tail-light-pipe'
  if(loop)return
  for(const end of joined?[1]:[0,1]){
    const cap=grid(red,1,12,(radius,around)=>section(end,around,radius))
    cap.name='tail-light-cap'
    collapseGridColumn(cap.geometry,false)
  }
}

export function coveredProjector(parent,tools,material,light,ring,depth,period=false){
  const first=parent.children.length
  tools.headlamp(ring,light,period)
  for(const mesh of parent.children.slice(first))mesh.name='covered-optic'
  roundGrid(tools.grid,material,38,3,(around,ratio)=>ring(around,1,-depth*ratio)).name='covered-head-barrel'
}

export function lampHousing(tools,name,cols,rows,material,lamp,seat,{round=false,joined=false,bead=.004,frame=tools.carbon}={}){
  const {grid,carbon,trim}=tools
  const lens=round?roundGrid(grid,material,cols,rows,lamp,true):grid(material,cols,rows,lamp)
  lens.name=name+'-lens'
  for(const edge of [0,1])for(const vertical of [false,true]){
    if(round&&(!edge||vertical)||joined&&vertical&&!edge)continue
    const enclosure=(along,reach)=>{
      const across=vertical?edge:along,up=vertical?along:edge
      return blend(seat(across,up),lamp(across,up),reach)
    }
    const wall=round?roundGrid(grid,carbon,cols,4,enclosure):vertical?grid(carbon,4,rows,(reach,along)=>enclosure(along,reach)):grid(carbon,cols,4,enclosure)
    wall.name=name+'-wall'
    trim(frame,bead,along=>enclosure(along,1),vertical?rows:cols)
  }
}

export function roofSpoiler(kit,config,profile,finish,brakeWidth){
  const {grid,trim,carbon,grate}=kit
  const lower=(along,chord)=>{
    const point=profile(along,chord)
    point[1]-=.021+.01*wave(chord)+.003*wave(along)
    return point
  }
  grid(finish,64,16,profile).name='hatch-spoiler'
  grid(carbon,64,16,lower).name='hatch-liner'
  const edge=(along,chord,reach)=>{
    const point=blend(lower(along,chord),profile(along,chord),reach)
    point[2]+=.003*wave(reach)*(2*chord-1)
    point[0]+=.002*wave(reach)*(2*along-1)
    return point
  }
  for(const end of [0,1]){
    grid(finish,64,7,(along,reach)=>edge(along,end,reach)).name='hatch-edge'
    grid(finish,16,7,(chord,reach)=>edge(end,chord,reach)).name='hatch-tip'
  }
  const triangle=config.car.id===51
  const stop=(along,ratio,push=0)=>{
    if(triangle){
      const point=edge(.5+brakeWidth*(along-.5)*(.093+.907*ratio),1,.89)
      point[1]-=.075*(1-ratio)
      point[2]+=.003+push
      return point
    }
    const point=edge(.5+brakeWidth*(along-.5),1,.16+.68*ratio)
    point[2]+=.002+push
    return point
  }
  grid(grate,32,7,stop).name='hatch-brake-seat'
  if(triangle){
    grid(config.red,24,8,(along,ratio)=>stop(.068+.864*along,.119+.793*ratio,.003+.002*wave(along))).name='hatch-stop'
    for(const side of [0,1])grid(carbon,16,6,(ratio,reach)=>stop(side,ratio,-.054*reach))
    grid(carbon,32,7,(along,ratio)=>stop(along,ratio,-.054))
    grid(carbon,12,4,(along,reach)=>stop(along,0,-.054*reach))
  }else trim(config.red,.005,along=>stop(.028+.944*along,.5,.003),32).name='hatch-stop'
  if(config.low)return
  const cover=lampGlass(0xab132a,.19)
  grid(cover,88,8,(along,ratio)=>stop(along,ratio,.009+.001*wave(22*along)**2)).name='hatch-stop-lens'
  for(const end of [0,1]){
    grid(carbon,32,3,(along,reach)=>stop(along,end,.009*reach))
    grid(carbon,8,3,(ratio,reach)=>stop(end,ratio,.009*reach))
  }
}

export function wrappedTail(kit,{lamp,sideLamp,ruby,red,garnet,frame,inner=.837,outer=.759,start=0,secondary=null}){
  const {grid,trim}=kit
  const elbow=(along,ratio,push=0)=>{
    const start=sideLamp(1,ratio,push),end=lamp(1,ratio,push)
    const bend=[start[0],start[1],end[2]]
    return blend(blend(start,bend,along),blend(bend,end,along),along)
  }
  grid(ruby,41,16,lamp).name='compact-rear-lamp'
  grid(ruby,26,16,sideLamp).name='compact-side-lamp'
  grid(ruby,16,16,elbow).name='compact-elbow-lamp'
  trim(red,.011,along=>lamp(mix(start,1,along),inner,.009),36).name='compact-rear-guide'
  trim(red,.009,along=>sideLamp(along,outer,.009),23).name='compact-side-guide'
  trim(red,.009,along=>elbow(along,mix(outer,inner,along),.009),16).name='compact-elbow-guide'
  if(secondary!==null)for(const [surface,segments] of [[lamp,36],[sideLamp,23],[elbow,16]]){
    trim(red,.009,along=>surface(along,secondary,.009),segments).name='secondary-tail-guide'
  }
  if(!garnet)return
  const rise=ratio=>.023+.005*wave(ratio)
  const cover=(along,ratio)=>lamp(along,ratio,rise(ratio)+.008*wave(along))
  lampHousing(kit,'compact-tail',72,18,garnet,cover,(along,ratio)=>lamp(along,ratio,-.027),{bead:.0027,frame})
  const sideCover=(along,ratio)=>sideLamp(along,ratio,rise(ratio)+.003*wave(along))
  const bendCover=(along,ratio)=>elbow(along,ratio,rise(ratio))
  grid(garnet,36,18,sideCover).name='compact-side-lens'
  grid(garnet,16,18,bendCover).name='compact-elbow-lens'
  grid(frame,18,3,(ratio,reach)=>blend(sideLamp(0,ratio),sideCover(0,ratio),reach))
  trim(frame,.0027,ratio=>sideCover(0,ratio),18)
  for(const edge of [0,1])for(const [surface,front] of [[sideCover,sideLamp],[bendCover,elbow]]){
    grid(frame,36,3,(along,reach)=>blend(front(along,edge),surface(along,edge),reach))
    trim(frame,.0027,along=>surface(along,edge),32)
  }
}

export function classicMarker(kit,config,side,amber,center,height,width,radius){
  const {silver,low}=config
  const {trim,oval,face,grate}=kit
  const profile=(around,reach,push)=>{
    const angle=around*2*Math.PI
    return face(-1,side*(center+width*reach*Math.cos(angle)),height+radius*reach*Math.sin(angle),push)
  }
  const seat=(around,reach)=>profile(around,reach,low?-.012:-.004)
  const lens=(around,reach)=>{
    const ripple=low?0:.0014*wave(reach*5)**2+.0011*reach*wave(around*18)**2
    return profile(around,reach,.012+.016*(1-reach**2)+ripple)
  }
  lampHousing(kit,'classic-marker',54,15,amber,lens,seat,{round:true,bead:.003,frame:silver})
  if(low)return
  trim(grate,.0037,around=>profile(around,1.052,.003),54)
  for(const angle of [0,.5])oval(silver,profile(angle,.864,.016),[.0034,.0034,.003]).name='marker-pin'
}

export function classicTail(kit,config,lamp,backing,signal,depth,bead){
  const {grid,trim,grate}=kit
  const {silver,red,low}=config
  const amber=signal!==red
  const seat=(around,ratio)=>lamp(around,ratio,-depth-(low?.014:.005))
  lampHousing(kit,'classic-tail',48,9,backing,lamp,seat,{round:true,frame:silver,bead})
  const center=amber?.387:.459
  const pane=(around,reach)=>{
    const ridge=low?0:.0014*wave(around*24)**2+.0012*wave(reach*6)**2
    return lamp(around,center*reach,.008+.008*(1-reach**2)+ridge)
  }
  const ring=(around,ratio)=>{
    const facets=low?0:.0022*wave(around*36)**2+.001*wave(ratio*5)**2
    return lamp(around,.517+.371*ratio,.005+.008*wave(ratio)+facets)
  }
  grid(signal,72,12,pane).name='classic-lamp-core'
  grid(red,108,15,ring).name='classic-lamp-guide'
  trim(grate,.003,around=>lamp(around,center+.021,.007),48)
  trim(grate,.003,around=>lamp(around,.913,.003),48)
  if(low)return
  for(const reach of [.161,.447,.721])trim(signal,.0011,around=>pane(around,reach),42)
  for(const reach of [.094,.331,.68,.927])trim(red,.0012,around=>ring(around,reach),64)
  for(const angle of [.25,.75])kit.oval(silver,lamp(angle,.471,.006),[.003,.003,.002])
}

export function classicGrille(kit,config,profile,frame,bars,rails,depth,verticalRib){
  const {grid,inlet,grate,trim}=kit
  const {low,paint}=config
  const screen=low?inlet:honeycomb(bars<10?102:76)
  screen.userData.panelFollower=true
  const direction=Math.sign(profile(1,.5,0)[0]-profile(0,.5,0)[0])
  const mouth=(along,ratio,reach)=>{
    const inset=1-reach
    return profile(mix(.013*inset,1-.013*inset,along),mix(.047*inset,1-.047*inset,ratio),depth*reach)
  }
  const shoulder=(lip,edge,vertical,along,ratio)=>{
    const across=vertical?edge:along,up=vertical?along:edge
    const base=profile(across,up,low?-.037:-.026)
    base[0]+=(2*across-1)*.01*direction
    base[1]+=(2*up-1)*.008
    const point=blend(lip,base,ease(ratio))
    point[2]-=.003*wave(ratio)
    return point
  }
  const columns=bars<10?20:60,rows=bars<10?10:20
  sideDuct(kit,'classic-duct-',columns,rows,screen,mouth,shoulder,()=>paint,frame)
  if(low)return
  const [across,down]=bars<10?[21,7]:bars===31?[75,16]:bars===24?[67,9]:[81,11]
  wovenScreen(kit,mouth,across,down,depth,-1,'grille-')
  for(const vertical of [true,false]){
    const count=vertical?bars:rails
    for(let index=1;index<count;index++){
      const station=index/count
      const rib=vertical&&verticalRib?verticalRib(mouth,station,depth):(along,reach)=>vertical?mouth(station,along,reach*.58):mouth(along,station,.53+.23*reach)
      grid(grate,vertical?rows:columns,2,rib).name=vertical?'classic-upright':'classic-rib'
      trim(grate,vertical?.0017:.0013,along=>rib(along,1),vertical?rows:columns).name='classic-rib'
    }
  }
}

function wovenScreen(kit,mouth,across,down,depth,direction,prefix){
  const {grid}=kit
  const wire=kit.grilleWire??=steel(0x555456,.761,.396)
  wire.userData.panelFollower=true
  for(const vertical of [true,false]){
    const count=vertical?across:down,span=vertical?down:across
    for(let strand=1;strand<count;strand++){
      const mesh=grid(wire,2*span,2,(along,ratio)=>{
        const step=strand+.058*(ratio-.5)
        const over=Math.cos(Math.PI*(along*span+strand))*(vertical?1:-1)
        const point=mouth(vertical?step/count:along,vertical?along:step/count,.00285/depth)
        point[2]+=direction*(.00059*over+.00033*wave(ratio))
        return point
      })
      mesh.name=prefix+(vertical?'warp':'weft')
    }
  }
}

export function classicRearGrille(kit,{car,paint,low},surface){
  const {grid,trim,inlet,grate}=kit
  const ford=car.id===13,depth=ford?.018:.025
  const mouth=(along,up,reach)=>{
    const taper=1-reach
    return surface(.5+(along-.5)*(1-.018*taper),.5+(up-.5)*(1-.057*taper),reach*depth)
  }
  const frame=(rim,edge,vertical,along,reach)=>{
    const across=vertical?edge:along,up=vertical?along:edge
    const point=blend(rim,surface(across,up,-.021),reach)
    point[0]+=.009*(2*across-1)*reach
    point[1]+=.008*(2*up-1)*reach
    point[2]+=.005*wave(reach)
    return point
  }
  const finish=ford?grate:paint
  sideDuct(kit,'classic-rear-',80,28,inlet,mouth,frame,()=>finish,finish)
  if(ford)trim(grate,.011,along=>mouth(along,.396,.77),64)
  if(low)return
  wovenScreen(kit,mouth,ford?82:65,ford?24:18,depth,1,'classic-rear-')
  for(const up of [.029,.971])for(const station of [.053,.236,.5,.764,.947]){
    const pad=(around,radius,offset)=>mouth(station+radius*Math.cos(2*Math.PI*around)*.004,up+radius*Math.sin(2*Math.PI*around)*.015,offset)
    roundGrid(grid,grate,12,3,(around,radius)=>pad(around,radius,.54+.12*wave(radius)),true).name='classic-rear-fastener'
    roundGrid(grid,grate,12,1,(around,along)=>pad(around,1,.54*along))
  }
}

// Roll the outer face of an intake lip back into the bumper. The two edges of a
// corner must land on the same point even on a tapered or swept opening.
export function intakeFlange(grid,material,cols,rows,lip,seat,name){
  const flange=(across,up,ratio)=>{
    const front=lip(across,up),back=seat(across,up)
    const spread=1-(1-ratio)**2
    return [mix(front[0],back[0],spread),mix(front[1],back[1],spread),mix(front[2],back[2],ratio**1.4)]
  }
  for(const edge of [0,1]){
    grid(material,cols,3,(along,ratio)=>flange(along,edge,ratio)).name=name
    grid(material,3,rows,(ratio,along)=>flange(edge,along,ratio)).name=name
  }
  return (fastener,along,up,gauge)=>{
    const span=.001
    const horizontal=vector(lip(along+span,up)).sub(vector(lip(along-span,up)))
    const vertical=vector(lip(along,up+span)).sub(vector(lip(along,up-span)))
    const normal=horizontal.cross(vertical).normalize()
    if(normal.z>0)normal.negate()
    const center=vector(lip(along,up)).addScaledVector(normal,gauge-.0005)
    fastener(center.toArray(),normal.toArray(),.0036)
  }
}

export function sideDuct(tools,prefix,cols,rows,screen,mouth,shoulder,finish,bead=tools.carbon){
  const {grid,trim,carbon}=tools
  grid(screen,cols,rows,(along,ratio)=>mouth(along,ratio,0)).name=prefix+'screen'
  for(const edge of [0,1])for(const vertical of [false,true]){
    const lining=(along,ratio)=>vertical?mouth(edge,along,ratio):mouth(along,edge,ratio)
    const panel=(name,material,shape)=>{
      const part=vertical?grid(material,5,rows,(ratio,along)=>shape(along,ratio)):grid(material,cols,5,shape)
      part.name=prefix+name
    }
    panel('lining',carbon,lining)
    panel('flare',finish(edge,vertical),(along,ratio)=>shoulder(lining(along,1),edge,vertical,along,ratio))
    trim(bead,.005,along=>lining(along,1),vertical?rows:cols).name=prefix+'bead'
  }
}

export function panelOutlets(kit,panel,profile,holes,finish,screen,low){
  const geometry=panel.geometry,columns=geometry.userData.gridColumns-1
  const rows=geometry.attributes.position.count/(columns+1)-1
  const cells=new Uint8Array(columns*rows)
  for(const {shape,axis,depth,bounds} of holes){
    const [left,right,bottom,top]=bounds.map((value,index)=>Math.round(value*(index<2?columns:rows)))
    for(let row=bottom;row<top;row++)cells.fill(1,row*columns+left,row*columns+right)
    const width=right-left,height=top-bottom
    const outer=(along,rise)=>profile(mix(left,right,along)/columns,mix(bottom,top,rise)/rows)
    const mouth=(along,rise,reach)=>{
      const taper=1-reach
      const point=shape(.5+(along-.5)*(1-.178*taper),.5+(rise-.5)*(1-.168*taper))
      point[axis]-=Math.sign(point[axis])*depth*taper
      return point
    }
    const flare=(rim,edge,vertical,along,reach)=>{
      const start=outer(vertical?edge:along,vertical?along:edge)
      const point=blend(rim,start,reach)
      point[axis]+=Math.sign(point[axis])*.006*wave(reach)
      return point
    }
    const cols=low?Math.floor(width/.345):width,lines=low?Math.floor(height/.365):height
    sideDuct(kit,'quarter-outlet-',cols,lines,screen,mouth,flare,()=>finish)
    const meshes=panel.userData.ports??=[]
    meshes.push({left,right,bottom,top,axis})
  }
  const indices=[]
  for(let cell=0;cell<cells.length;cell++)if(!cells[cell]){
    for(let corner=0;corner<6;corner++)indices.push(geometry.index.array[6*cell+corner])
  }
  geometry.setIndex(indices)
}

export function roadDuct(kit,screen,profile,cols,rows,depth,width,height,paint,bead){
  screen.userData.panelFollower=true
  const mouth=(along,ratio,reach)=>{
    const taper=1-ease(reach)
    return profile(.5+(along-.5)*(1-width*taper),.5+(ratio-.5)*(1-height*taper),depth*reach)
  }
  const shoulder=(lip,edge,vertical,along,reach)=>{
    const across=vertical?edge:along,up=vertical?along:edge
    const base=profile(.5+(across-.5)*(1+1.33*width),.5+(up-.5)*(1+1.33*height),-.025)
    const point=blend(lip,base,reach)
    point[2]-=.005*wave(reach)
    return point
  }
  sideDuct(kit,'road-duct-',cols,rows,screen,mouth,shoulder,()=>paint,bead)
  return mouth
}

export function flankDuct(kit,profile,cols,rows,depth,finish,low){
  const screen=low?kit.inlet:honeycomb(88,'zy')
  screen.userData.panelFollower=true
  const mouth=(along,rise,reach)=>{
    const taper=1-ease(reach)
    return profile(.5+(along-.5)*(1-.124*taper),.5+(rise-.5)*(1-.09*taper),depth*reach)
  }
  const shoulder=(lip,edge,vertical,along,reach)=>{
    const span=vertical?edge:along,rise=vertical?along:edge
    const base=profile(.5+(span-.5)*1.09,.5+(rise-.5)*1.068,-.026)
    const point=blend(lip,base,reach)
    point[0]+=Math.sign(point[0])*.006*wave(reach)
    return point
  }
  sideDuct(kit,'flank-duct-',cols,rows,screen,mouth,shoulder,edge=>edge?finish:kit.carbon)
  return mouth
}

export function honeycomb(scale=51,projection='xy'){
  const netting=steel(0x3c4147,0.422,0.451)
  netting.grille={scale,projection}
  netting.customProgramCacheKey=()=>`hexagonal-grille-${projection}-${scale}`
  netting.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 gridCell;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      gridCell=position.${projection}*${scale.toFixed(3)};`)
    shader.fragmentShader='varying vec2 gridCell;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 period=vec2(1.,1.7320508);
      vec2 first=mod(gridCell,period)-.5*period;
      vec2 second=mod(gridCell+.5*period,period)-.5*period;
      vec2 cell=abs(dot(first,first)<dot(second,second)?first:second);
      float radius=max(cell.x,dot(cell,vec2(.5,.8660254)));
      float width=max(fwidth(gridCell.x),fwidth(gridCell.y));
      float screen=mix(smoothstep(.443-.49*width,.443+.49*width,radius),.213,smoothstep(.3,.81,width));
      diffuseColor.rgb*=.03+screen;`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor*=screen;
      roughnessFactor+=.481*(1.-screen);`)
  }
  return netting
}
const vector=point=>new T.Vector3(...point)
export function at(stations,depth,key){
  let index=0
  while(index<stations.length-2&&depth>stations[index+1][0])index++
  const start=stations[index],end=stations[index+1],before=stations[Math.max(0,index-1)],after=stations[Math.min(index+2,stations.length-1)]
  const span=end[0]-start[0],ratio=clamp((depth-start[0])/span)
  const entry=(end[key]-before[key])/(end[0]-before[0]),exit=(after[key]-start[key])/(after[0]-start[0])
  return mix(start[key],end[key],ease(ratio))+span*ratio*(1-ratio)*mix(entry,-exit,ratio)
}
// Panel grids always use packed Float32 positions and distinct triangle indices.
// Keep Three's face order and Float32 accumulation for identical shading at seams.
function panelNormals(positions,indices){
  const normals=new Float32Array(positions.length)
  for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
    const ux=positions[c]-positions[b],uy=positions[c+1]-positions[b+1],uz=positions[c+2]-positions[b+2]
    const vx=positions[a]-positions[b],vy=positions[a+1]-positions[b+1],vz=positions[a+2]-positions[b+2]
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
    normals[a]+=x;normals[a+1]+=y;normals[a+2]+=z
    normals[b]+=x;normals[b+1]+=y;normals[b+2]+=z
    normals[c]+=x;normals[c+1]+=y;normals[c+2]+=z
  }
  for(let i=0;i<normals.length;i+=3){
    const x=normals[i],y=normals[i+1],z=normals[i+2]
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
    normals[i]=x*scale
    normals[i+1]=y*scale
    normals[i+2]=z*scale
  }
  return new T.BufferAttribute(normals,3)
}
export function panelGrid(cols,rows,project,reverseDiagonal=false){
  const count=(cols+1)*(rows+1)
  const positions=new Float32Array(count*3)
  const indices=count>65535?new Uint32Array(6*cols*rows):new Uint16Array(6*cols*rows)
  let cursor=0
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
    const current=row*(cols+1)+col,prev=current-cols-1
    positions.set(project(col/cols,row/rows),current*3)
    if(!col||!row)continue
    indices[cursor++]=prev-1
    indices[cursor++]=prev
    indices[cursor++]=reverseDiagonal?current-1:current
    indices[cursor++]=reverseDiagonal?current-1:current
    indices[cursor++]=reverseDiagonal?prev:current-1
    indices[cursor++]=reverseDiagonal?current:prev-1
  }
  const geometry=new T.BufferGeometry()
  geometry.userData.gridColumns=cols+1
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.setAttribute('normal',panelNormals(positions,indices))
  return geometry
}

// Rivets, trim buttons, LEDs and joints use just three sphere meshes. Build
// each tessellation once and copy its packed arrays for the local sculptor.
// A caller can still trim a lens or change its normals independently.
const unitOvals=new Map()
function ovalGeometry(columns,rows){
  let source=unitOvals.get(columns)
  if(!source){
    source=new T.SphereGeometry(1,columns,rows)
    unitOvals.set(columns,source)
  }
  // SphereGeometry.clone() tessellates the default 32 by 16 shell first.
  const geometry=new T.BufferGeometry().copy(source)
  geometry.type=source.type
  geometry.parameters={...source.parameters}
  return geometry
}

export function coachTools({parent,silver,low}){
  const carbon=steel(0x1c2026,0.54,0.248),inlet=steel(0x040509,0.03,0.86),lens=steel(0x26333f,0.631,0.112),grate=steel(0x323740,0.41,0.378)
  carbon.userData.panelFollower=inlet.userData.panelFollower=true
  function add(material,geometry,center){
    const mesh=new T.Mesh(geometry,material)
    if(center)mesh.position.set(...center)
    parent.add(mesh);return mesh
  }
  function oval(material,center,size){
    const small=Math.max(...size)<=.008
    const mesh=add(material,ovalGeometry(low?10:small?16:26,low?6:small?8:14),center)
    mesh.scale.set(...size);return mesh
  }
  const block=(material,center,size)=>add(material,new T.BoxGeometry(...size),center)
  const line=(material,gauge,start,end)=>add(material,new T.TubeGeometry(new T.LineCurve3(vector(start),vector(end)),1,gauge,low?4:7))
  function trim(material,gauge,project,detail=24){
    const count=low?Math.max(3,Math.ceil(detail/3)):detail
    const path=new T.CatmullRomCurve3(Array.from({length:count+1},(_,index)=>vector(project(index/count))))
    return add(material,bodyTube(path,count,gauge,low?4:gauge<0.006?5:8))
  }
  function path(material,gauge,points,detail=28){
    const curve=new T.CatmullRomCurve3(points.map(vector))
    return add(material,bodyTube(curve,low?Math.ceil(detail/3):detail,gauge,low?4:8))
  }
  function grid(material,width,height,project,reverseDiagonal=false){
    const cols=low?Math.max(1,Math.ceil(width*0.345)):width,rows=low?Math.max(1,Math.ceil(height*0.365)):height
    return add(material,panelGrid(cols,rows,project,reverseDiagonal))
  }
  function border(material,gauge,project,cols=26,rows=14){
    for(const edge of [0,1]){
      trim(material,gauge,along=>project(along,edge),cols)
      trim(material,gauge,ratio=>project(edge,ratio),rows)
    }
  }
  function duct(project,cols,rows,lip=carbon,gauge=0.011){
    grid(inlet,34,14,project);border(lip,gauge,(along,ratio)=>project(along,ratio,gauge))
    if(low)return
    for(let col=1;col<cols;col++)trim(grate,0.0017,ratio=>project(col/cols,ratio,0.002),6)
    for(let row=1;row<rows;row++)trim(grate,0.0018,along=>project(along,row/rows,0.002),12)
  }
  function headlamp(project,light,period=false,depth=0){
    const rim=period?0.007:0.004
    roundGrid(grid,inlet,38,5,project,true)
    if(depth)roundGrid(grid,carbon,38,3,(around,ratio)=>project(around,1,-depth*ratio)).name='headlamp-collar'
    trim(silver,rim,around=>project(around,1),39)
    if(low){
      roundGrid(grid,light,24,4,(around,ratio)=>project(around,ratio*0.718,rim),true)
      return
    }
    const facets=period?24:16
    const cup=(around,ratio,lift=0)=>project(around,0.21+0.653*ratio,0.002+rim*(1.3*ratio**2+0.326*wave(around*facets)**2)+lift)
    const start=period?.226:(.711-.21)/.653
    const sections=period?7:4
    roundGrid(grid,silver,facets*6,sections,(around,ratio)=>cup(around,mix(start,1,ratio))).name='headlamp-reflector'
    roundGrid(grid,grate,facets*6,2,(around,ratio)=>{
      const seat=project(around,period?.914:.947,0)
      return blend(cup(around,1),seat,ratio)
    }).name='headlamp-return'
    trim(grate,0.0022,around=>cup(around,1,0.0006),46)
    if(period){
      const pane=(east,up)=>{
        const distance=Math.hypot(east,up)
        return project(Math.atan2(up,east)/(Math.PI*2),distance*0.861,0.013+0.003*(1-distance**2))
      }
      for(let bar=-6;bar<=6;bar++){
        const across=bar/6.7,height=Math.sqrt(1-across**2)
        trim(silver,bar%3===0?0.00083:0.00053,ratio=>pane(across,height*(2*ratio-1)),12)
      }
      roundGrid(grid,grate,36,1,(around,ratio)=>blend(cup(around,start),project(around,.358,.013),ratio)).name='headlamp-socket'
      roundGrid(grid,light,36,5,(around,ratio)=>project(around,0.358*ratio,0.013+0.005*(1-ratio**2)),true)
      trim(light,0.0023,around=>cup(around,0.623,0.0065),48)
    }else{
      roundGrid(grid,grate,48,1,(around,ratio)=>blend(cup(around,start),project(around,.711,.008),ratio)).name='headlamp-socket'
      roundGrid(grid,lens,48,9,(around,ratio)=>project(around,0.711*ratio,0.008+0.007*(1-ratio**2)),true)
      roundGrid(grid,silver,36,1,(around,ratio)=>project(around,.443,.011+.004*ratio)).name='headlamp-emitter-seat'
      const emitter=roundGrid(grid,light,36,7,(around,ratio)=>project(around,0.443*ratio,0.015+0.003*(1-ratio**2)),true)
      if(depth)emitter.name='headlamp-emitter'
      trim(silver,0.0016,around=>project(around,0.694,0.009),38)
      trim(light,0.0018,along=>project(0.116+0.265*along,0.574,0.011),17)
    }
  }
  let weldMetal
  function outlet(center,wide,high,outer=silver,finish,tieIn=0,welded=false){
    const ring=(around,size,offset)=>[center[0]+wide*size*Math.cos(2*Math.PI*around),center[1]+high*size*Math.sin(2*Math.PI*around),center[2]+offset]
    const gauge=Math.min(0.006,0.082*Math.min(wide,high))
    const reach=low?.082:.069+gauge*1.9
    if(tieIn){
      const seat=low?1.06:1.054,segments=low?38:64
      const section=(around,ratio)=>ring(around,seat+.018*wave(ratio),mix(-reach,-tieIn,ratio))
      roundGrid(grid,grate,segments,5,section).name='outlet-sleeve'
      if(!low){
        roundGrid(grid,outer,segments,6,(around,ratio)=>ring(around,seat+.013+.046*wave(ratio),-reach-.004-.009*ratio)).name='outlet-band'
        trim(grate,.0018,around=>ring(around,seat+.018,-reach-.004),64)
        trim(grate,.0018,around=>ring(around,seat+.018,-reach-.013),64)
      }
    }
    if(!low){
      if(welded){
        weldMetal??=[steel(0x5b5049,.73,.438),steel(0x89705e,.778,.401),steel(0x736462,.767,.365),steel(0x968377,.781,.348)]
        finish=[...weldMetal,outer]
      }
      const metal=finish?.at(-1)??outer
      const shell=(around,ratio,lift=0)=>ring(around,1.054-.054*ratio+lift,-reach+ratio*(reach-.026))
      roundGrid(grid,welded?weldMetal[0]:carbon,64,7,shell).name='outlet-shell'
      if(welded){
        const welds=wide>.06?66:54
        roundGrid(grid,weldMetal[3],welds*5,7,(around,ratio)=>{
          const ridge=wave(ratio),pattern=Math.cos(2*Math.PI*around*welds+ridge*2.1)
          return shell(around,.59+.137*ratio,(-.0006+(.0023+.00057*pattern)*ridge)/wide)
        }).name='outlet-weld'
      }
      const sleeve=finish??[outer]
      for(const [index,material] of sleeve.entries())roundGrid(grid,material,64,4,(around,ratio)=>{
        const position=(index+ratio)/sleeve.length
        return ring(around,1+0.037*wave(position),-0.026*(1-position))
      })
      roundGrid(grid,metal,64,12,(around,ratio)=>ring(around,0.944+0.056*Math.cos(Math.PI*ratio),gauge*wave(ratio))).name='outlet-rim'
      roundGrid(grid,grate,64,6,(around,ratio)=>ring(around,0.888-0.091*ratio,-0.016*ratio))
      roundGrid(grid,inlet,64,7,(around,ratio)=>ring(around,0.797-0.083*ratio,-0.016-0.019*ratio))
      roundGrid(grid,inlet,64,4,(around,ratio)=>ring(around,0.714*ratio,-0.042+0.007*ratio),true).name='outlet-bore'
      trim(grate,0.0013,around=>ring(around,1.008,-0.026),51)
      return
    }
    roundGrid(grid,carbon,38,4,(around,ratio)=>ring(around,1.06-ratio*0.07,-reach+ratio*reach)).name='outlet-shell'
    roundGrid(grid,inlet,38,3,(around,ratio)=>ring(around,.796*ratio,-.026+ratio*.009),true).name='outlet-bore'
    roundGrid(grid,grate,38,3,(around,ratio)=>ring(around,.933-.137*ratio,-.017*ratio))
    trim(outer,gauge,around=>ring(around,1,0),42)
  }
  const steering=(hub,tilt)=>low?()=>{}:beginSteering(parent,hub,tilt)
  const lights=(id,point,radius)=>revStrip(parent,id,point,radius)
  function pointer(material,axis,length,turns=0.75,maxKph=0,gauge){
    const pivot=new T.Group()
    const needle=new T.Mesh(new T.CylinderGeometry(0.0007,0.0021,1.19*length,8),material)
    pivot.position.set(...axis)
    needle.position.y=0.405*length
    pivot.add(needle)
    parent.add(pivot)
    oval(grate,[axis[0],axis[1],axis[2]+0.001],[0.0053,0.0053,0.003])
    const pointers=parent.userData.pointers??=[]
    const update=(rev,speed,sim)=>{
      if(gauge){
        const panel=sim?.car?.id===gauge.carId?classicGauges.get(sim)?.[gauge.index]:null
        const value=panel
          ?panel.sampleClock===sim.clock&&Number.isFinite(panel.fraction)?panel.fraction:panel.read(sim)/panel.max
          :gauge.index===0?rev*gauge.redline:maxKph?Math.abs(speed)*3.6/maxKph:0
        pivot.rotation.z=-gauge.angle(clamp(value))
        return
      }
      const level=maxKph?Math.abs(speed)*3.6/maxKph:rev
      pivot.rotation.z=Math.PI*turns*(1-2*clamp(level))
    }
    pointers.push({pivot,update,maxKph,gauge})
    update(0,0)
  }
  return {carbon,inlet,lens,grate,grid,trim,line,oval,block,path,border,duct,outlet,headlamp,steering,lights,pointer}
}
const boltProfile=[[0,0.04],[0.382,0.04],[0.431,0.38],[0.837,0.38],[1,0.06],[1,-0.53]]

export function socketScrew(grid,metal,inner,base){
  return (center,normal,radius)=>{
    const axis=vector(normal).normalize()
    const tangent=new T.Vector3(Math.abs(axis.y)>.95?1:0,Math.abs(axis.y)>.95?0:1,0).cross(axis).normalize()
    const bitangent=new T.Vector3().crossVectors(axis,tangent)
    const ring=(around,width,rise)=>{
      const angle=around*2*Math.PI
      const point=vector(center).addScaledVector(axis,radius*(rise+.36))
      return point.addScaledVector(tangent,radius*width*Math.cos(angle)).addScaledVector(bitangent,radius*width*Math.sin(angle)).toArray()
    }
    const socket=(around,rise)=>{
      const angle=(around*6%1-.5)*Math.PI/3
      return ring(around,.374/Math.cos(angle),rise)
    }
    roundGrid(grid,metal,18,3,(around,ratio)=>ring(around,1-.16*ratio**3,-.58+1.02*ratio)).name='socket-head'
    roundGrid(grid,metal,18,1,(around,ratio)=>blend(ring(around,.84,.44),socket(around,.44),ratio)).name='socket-lip'
    roundGrid(grid,inner,6,1,(around,ratio)=>socket(around,.44-.56*ratio)).name='socket-wall'
    roundGrid(grid,base,6,1,(around,ratio)=>blend(ring(around,0,-.12),socket(around,-.12),ratio),true).name='socket-floor'
  }
}

export function roofScoop({grid,trim,grate,carbon,inlet},profile,accent,low){
  const skin=(along,ratio)=>profile(along,ratio,1)
  const base=(along,ratio)=>profile(along,ratio,0)
  grid(carbon,44,54,skin).name='roof-scoop-skin'
  grid(inlet,44,54,base).name='roof-scoop-base'
  for(const edge of [0,1]){
    grid(carbon,4,54,(rise,ratio)=>profile(edge,ratio,rise)).name='roof-scoop-wall'
  }
  grid(carbon,44,6,(along,rise)=>profile(along,1,rise)).name='roof-scoop-end'
  const lip=(along,rise)=>profile(along,0,rise)
  const inside=(along,rise,depth)=>{
    const inset=.024+.064*depth
    const point=lip(mix(inset,1-inset,along),mix(.18+.055*depth,.86-.09*depth,rise))
    point[2]+=.073*depth-.004
    return point
  }
  const screen=(along,rise)=>inside(along,rise,1)
  grid(low?inlet:honeycomb(139),44,8,screen).name='roof-scoop-screen'
  for(const edge of [0,1]){
    grid(grate,44,4,(along,reach)=>blend(lip(along,edge),inside(along,edge,0),reach)).name='roof-scoop-rim'
    grid(grate,4,8,(reach,rise)=>blend(lip(edge,rise),inside(edge,rise,0),reach)).name='roof-scoop-jamb'
    grid(carbon,44,11,(along,depth)=>inside(along,edge,depth)).name='roof-scoop-duct'
    grid(carbon,11,8,(depth,rise)=>inside(edge,rise,depth)).name='roof-scoop-return'
  }
  trim(accent,.0038,along=>skin(along,0),44)
  trim(grate,.003,along=>base(along,0),44)
}

export function tailVane({grid,carbon,grate},profile,gauge){
  const surface=(along,rise,reach)=>{
    const point=profile(along,rise)
    const flare=1+.58*(1-along)**5-.19*along**5+.12*wave(rise)
    point[0]+=(reach-.5)*gauge*flare
    const crown=wave(reach)**2
    point[1]+=.0016*(2*rise-1)*crown
    point[2]+=.0021*(2*along-1)*crown
    return point
  }
  for(const edge of [0,1]){
    grid(carbon,17,18,(along,rise)=>surface(along,rise,edge)).name='tail-vane-skin'
    grid(edge?carbon:grate,17,4,(along,reach)=>surface(along,edge,reach)).name='tail-vane-edge'
    grid(edge?grate:carbon,4,18,(reach,rise)=>surface(edge,rise,reach)).name='tail-vane-tip'
  }
}

export function diffuserBlade({grid,carbon,grate},profile,thickness,low,floor){
  const probe=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,.05)
  const offset=(along,rise,face)=>{
    const point=profile(along,rise)
    const root=.0019*ease((rise-.72)/.28)
    const width=.5*thickness*(1-.243*along**4)+root
    point[0]+=width*face
    if(rise===1&&along>0&&along<1){
      probe.ray.origin.set(...point).y+=.025
      const hit=probe.intersectObject(floor,false)[0]
      if(hit)point[1]=hit.point.y
    }
    point[1]+=rise**5*.0026
    return point
  }
  const columns=low?18:28,rows=low?6:9
  for(const edge of [0,1]){
    grid(carbon,columns,rows,(along,rise)=>offset(along,rise,edge*2-1)).name='diffuser-vane'
    grid(edge?grate:carbon,3,rows,(across,rise)=>offset(edge,rise,across*2-1)).name='diffuser-tip'
  }
  grid(carbon,columns,3,(along,across)=>offset(along,0,across*2-1)).name='diffuser-sole'
}

export function roadDiffuser(kit,low,fascia,{stations,depth,thickness,accent}){
  const {arches,grid,carbon,grate,tail,floor,wall,border,trim}=kit
  const start=arches[1].center+arches[1].size+.033
  for(const side of [-1,1]){
    const skirt=(across,rise)=>fascia(side*across,rise)
    grid(carbon,32,13,skirt).name='road-diffuser-face'
    const underside=(along,across)=>{
      const stop=skirt(across,0)
      return [mix(side*.697*across,stop[0],along),mix(floor-.009,stop[1],along**1.86),mix(start,stop[2],along)]
    }
    const tray=grid(carbon,28,32,underside)
    tray.name='diffuser-floor'
    grid(carbon,28,8,(along,reach)=>blend(underside(along,1),wall(side,mix(start,tail,along),floor+.128*along),reach))
    if(accent)trim(accent,.009,across=>fascia(side*across,.099,.007),39)
    for(const station of stations){
      if(station===0&&side<0)continue
      const vane=(along,rise)=>{
        const point=underside(along*(1-.064*(1-rise)),station)
        if(station)point[0]+=side*.015*along*(1-rise)
        point[1]=mix(floor-depth+.018*along**5-.009*wave(along),point[1],rise)
        return point
      }
      diffuserBlade(kit,vane,thickness,low,tray)
    }
  }
  border(grate,.009,(along,ratio)=>fascia(along*2-1,ratio),64,13)
}

function socketHead(grid,material,center,angle,gauge){
  const normal=Math.sin(angle),vertical=Math.cos(angle)
  return roundGrid(grid,material,6,5,(around,row)=>{
    const [radius,height]=boltProfile[Math.round(5*row)]
    const phase=-2*Math.PI*around,run=radius*Math.sin(phase)
    return [center[0]+gauge*radius*Math.cos(phase),center[1]+gauge*(run*vertical-height*normal),center[2]+gauge*(run*normal+height*vertical)]
  },true)
}

export function sillTray({grid,trim},material,fastener,side,wall,floor,start,end,low){
  const skin=(along,ratio,drop=0)=>{
    const point=wall(side,mix(start,end,along),floor)
    const lip=ease((ratio-0.87)/0.13),rib=wave(3*ratio)**8
    point[0]=mix(side*0.392,point[0],ratio)
    point[1]-=(1-lip)*(0.021+0.005*rib*wave(along))+drop
    return point
  }
  grid(material,30,24,skin).name='sill-tray'
  if(low)return
  trim(material,0.004,along=>skin(along,0.958,0.002),36).name='sill-flange'
  for(const along of [0.053,0.198,0.349,0.5,0.651,0.802,0.947]){
    const center=skin(along,0.902,0.002)
    socketHead(grid,fastener,center,Math.PI/2,0.007).name='sill-bolt'
  }
}

export function coachCap(car,options,radius=car.wheelRadius??0.35){
  const {body,front=0.218,back=0.142,crease=()=>0}=options
  const nose=body[0][0],tail=body.at(-1)[0],axle=car.base/2
  const widthAt=depth=>at(body,depth,1)
  const frontSweep=Math.min(0.67,-nose-axle-(car.wheels?.[0]?.[2]??radius)-0.061)
  const rearSweep=Math.min(0.675,tail-axle-(car.wheels?.[1]?.[2]??radius)-0.061)
  const frontBend=Math.min(front,frontSweep*0.591),rearBend=Math.min(back,rearSweep*0.591)
  const roll=options.tailRoll
  const corner=(depth,ratio)=>roll?roll*clamp(1-(tail-depth+widthAt(tail)*(1-ratio))/(roll*5))**2:0
  const sweep=(depth,ratio)=>depth+(frontBend*ease((nose+frontSweep-depth)/frontSweep)-rearBend*ease((depth-tail+rearSweep)/rearSweep))*(0.57*ratio**2+0.43*ratio**7)-corner(depth,ratio)
  const deck=(depth,ratio)=>{
    const drop=1-Math.sqrt(1-clamp((ratio-0.791)/0.209)**2)
    return mix(at(body,depth,2),at(body,depth,3),ease((ratio-0.345)/0.464))-drop*at(body,depth,4)+crease(depth,ratio)
  }
  const cap=(side,depth,ratio,lift=0)=>[side*(widthAt(depth)*ratio-corner(depth,ratio)),deck(depth,ratio)+lift,sweep(depth,ratio)]
  return {nose,tail,axle,widthAt,sweep,deck,cap,corner}
}

export function stitchQuarter(side,quarter,fascia,front=false,topFirst=false){
  const cols=quarter.geometry.userData.gridColumns,width=fascia.geometry.userData.gridColumns
  const {position,normal}=quarter.geometry.attributes,other=fascia.geometry.attributes
  const rows=other.position.count/width,first=new T.Vector3(),second=new T.Vector3()
  const direction=side*(front?-1:1)*(topFirst?-1:1)
  for(let row=0;row<rows;row++){
    const slot=row*cols+(front?0:cols-1)
    const edge=(topFirst?row:rows-1-row)*width+(side>0?width-1:0)
    first.fromBufferAttribute(other.position,edge)
    position.setXYZ(slot,first.x,first.y,first.z)
    first.fromBufferAttribute(normal,slot).multiplyScalar(direction)
    second.fromBufferAttribute(other.normal,edge).add(first).normalize()
    other.normal.setXYZ(edge,second.x,second.y,second.z)
    normal.setXYZ(slot,direction*second.x,direction*second.y,direction*second.z)
  }
}

export function coachkit(config,options){
  const {parent,car,paint,black,silver,radius}=config
  const {floor=0.121,scallop=()=>0,opening=()=>0,fascia=()=>0,roofShape=()=>0}=options
  const glazing=config.low?null:options.glazing
  if(glazing){
    const {color,opacity,metalness,roughness}=glazing
    Object.assign(config.glass,{transparent:true,depthWrite:false,forceSinglePass:true,opacity,metalness,roughness})
    config.glass.color.set(color)
  }
  const {nose,tail,axle,widthAt,sweep,deck,cap,corner}=coachCap(car,options,radius)
  if(!config.low)parent.userData.bonnet={nose,cap,widthAt,opening}
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>2.5)
  const frontInside=car.id===14||car.id===43?0.437:0.456
  if(chassis){chassis.scale.z=0.906;chassis.scale.x=2*frontInside/chassis.geometry.parameters.width;chassis.position.y=floor+0.015}
  const tools=coachTools(config),{carbon,inlet,grid,trim,path,oval}=tools
  const wallWidth=(depth,level)=>{
    const ratio=clamp((deck(depth,1)-level)/(deck(depth,1)-floor)),arch=hump((Math.abs(depth)-axle)/0.44)
    const detail=scallop(depth,level)*ease(6*ratio)
    const taper=(0.067-0.054*arch)*ratio**2-detail*(detail>0?1-0.59*arch:1)
    return widthAt(depth)-taper
  }
  const wall=(side,depth,level,push=0)=>{
    const point=[side*(wallWidth(depth,level)-corner(depth,1)+push),level,sweep(depth,1)]
    return options.bumperShape?options.bumperShape(point,depth,1):point
  }
  const face=(end,across,level,push=0)=>{
    const depth=end<0?nose:tail,ratio=Math.abs(across)
    const edge=wallWidth(depth,level),crown=deck(depth,ratio)
    const bow=fascia(end,level,ratio)*ease((crown-level)*12)*(1-ratio**5)
    const point=[across*edge-Math.sign(across)*corner(depth,ratio),level,sweep(depth,ratio)+end*(push+bow)]
    return options.bumperShape?options.bumperShape(point,depth,ratio):point
  }
  let frontPanel,rearPanel
  const joinCorners=(car.type==='G'||options.joinCorners)&&!config.low
  const deckSpan=ratio=>1-(1-ratio)**1.625
  for(const end of [-1,1]){
    const depth=end<0?nose:tail
    const fasciaPanel=(along,ratio)=>{
      let across=along*2-1
      if(joinCorners){
        const edge=deckSpan(Math.abs(across))
        if(ratio===1)return cap(Math.sign(across),depth,edge)
        across=mix(across,Math.sign(across)*edge,ease((ratio-.6)/.4))
      }
      const base=end===1&&options.rearFloor?options.rearFloor(across):floor
      return face(end,across,mix(base,deck(depth,Math.abs(across)),ratio))
    }
    const panel=grid(paint,joinCorners?88:102,42,fasciaPanel)
    if(end===1)options.rearOutlets?.(panel,fasciaPanel,{...tools,face})
    if(end===1)rearPanel=panel
    else frontPanel=panel
    panel.userData[end===1?'rearPanel':'frontPanel']=true
    if(end===1&&[12,13,14].includes(car.id))panel.name='classic-valance'
    if(end===1&&car.type==='G')panel.name='gt-valance'
    if(car.type==='R')panel.name=end===1?'rally-valance':'rally-nose'
    if(end<0&&options.frontLip===false)continue
    if(end===1&&(options.rearFloor||[44,45,55].includes(car.id)))continue
    if(options.wrapLip&&!config.low){
      const blade=(along,depth,under)=>{
        const across=along*2-1
        const point=face(end,across,floor,.042-.152*depth)
        point[0]+=across*(.036-.084*depth**2)
        point[1]+=.007+.01*depth-.019*under
        return point
      }
      for(const edge of [0,1]){
        grid(carbon,88,9,(along,depth)=>blade(along,depth,edge)).name='hatch-lip-skin'
        grid(carbon,88,2,(along,under)=>blade(along,edge,under)).name='hatch-lip-edge'
        grid(carbon,2,9,(under,depth)=>blade(edge,depth,under)).name='hatch-lip-side'
      }
      trim(tools.grate,.003,along=>blade(along,0,.179),88)
      continue
    }
    const lip=(along,ratio)=>{
      const across=along*2-1,point=face(end,across,floor,0.042-0.152*ratio)
      point[0]+=0.054*across;point[1]+=0.015*ratio-0.015;return point
    }
    grid(carbon,74,4,lip);trim(carbon,0.017,along=>lip(along,0),62)
  }
  const shoulderRise={
    0:[9,22],12:[9],24:[18],25:[18],26:[18],27:[29],29:[8],30:[14],37:[22],39:[12],40:[33],41:[18],42:[35,5],
    43:[9,6],46:[22],48:[15],50:[45,10],51:[31],52:[46,29],53:[34],54:[19],55:[34,5],58:[15],59:[15]
  }[car.id]
  const arches=[-1,1].map((end,index)=>{
    const level=car.wheels?.[index]?.[2]??radius
    const lift=(shoulderRise?.[index]??0)/1000
    const relief=along=>lift*ease(wave(along)/0.64)*(1-0.39*ease((wave(along)-0.84)/0.16))
    const taper=index===0&&[27,37,42,46,51,52,55].includes(car.id)
    const crown=car.id===52&&index===1?.008:0
    const spread=along=>mix(crown,Math.min(lift*.54,.019),ease((1-wave(along))/.19))*ease(wave(along)/.49)*(taper?ease((along-.186)/.486):1)
    return {center:end*axle,level,size:level+0.037,relief,spread}
  })
  const wellAllowance=car.type==='R'?0.135:car.type==='U'?0.111:['G','C'].includes(car.type)?0.029:car.id===50?0.074:0.069
  const startDoor=arches[0].center+arches[0].size,endDoor=arches[1].center-arches[1].size
  for(const side of [-1,1]){
    const skin=grid(paint,196,44,(along,ratio)=>{
      const depth=mix(nose,tail,along)
      return cap(side,depth,mix(opening(depth),1,deckSpan(ratio)))
    })
    skin.name='coach-deck'
    options.deckVents?.(skin.geometry,tools,side,cap)
    for(const [start,end] of [[nose,-axle-arches[0].size],[startDoor,endDoor],[axle+arches[1].size,tail]]){
      if(start===startDoor&&options.doorPanel){
        options.doorPanel({side,start,end,deck,wall,floor,grid})
        continue
      }
      const rolled=options.tailRoll&&end===tail
      const sidePanel=(along,ratio)=>{
        const depth=mix(start,end,along)
        return wall(side,depth,mix(deck(depth,1),floor,ratio))
      }
      const panel=grid(paint,Math.ceil((end-start)*(rolled?86:48)),rolled||joinCorners&&start!==startDoor?42:30,sidePanel)
      if(rolled||joinCorners&&end===tail)stitchQuarter(side,panel,rearPanel)
      if(rolled)panel.name='rolled-quarter'
      if(joinCorners&&start===nose)stitchQuarter(side,panel,frontPanel,true)
      if(end===tail)options.quarterOutlets?.(panel,sidePanel,{...tools,wall},side)
      if(start===nose&&car.type==='G')panel.name='gt-dive-mount'
      if(start===startDoor&&car.type==='G')panel.name='gt-side-panel'
      if(start===startDoor&&car.type==='C')panel.name='classic-door'
      if(start===startDoor&&[24,25,26,27,35,44,46,55].includes(car.id))panel.name='flank-mount'
      if(start===axle+arches[1].size&&[44,45].includes(car.id))panel.name='touring-quarter'
      if([44,45,46,48,51,52,53,54,55,56,57,58,59].includes(car.id))panel.userData.servicePanel=true
    }
    for(const {center,level,size,relief,spread} of arches){
      const inside=center<0?frontInside:0.456
      const height=(along,extra=0)=>level+(size+extra)*wave(along)+relief(along)
      const arc=(along,extra=0,push=0)=>wall(side,center-(size+extra)*Math.cos(along*Math.PI),height(along,extra),push+spread(along))
      grid(paint,62,12,(along,ratio)=>{
        const depth=center-size*Math.cos(along*Math.PI)
        return wall(side,depth,mix(height(along),deck(depth,1),ratio),spread(along)*(1-ease(ratio)))
      }).name='wheel-fender'
      const lip=(along,ratio)=>arc(along,0.024*ratio,0.002+0.005*wave(ratio))
      grid(paint,62,6,lip).name='wheel-lip'
      const lining=(along,ratio)=>{
        const point=lip(along,0),depth=center-size*Math.cos(along*Math.PI)
        point[0]=mix(point[0],inside*side,ratio)
        const ceiling=deck(depth,Math.abs(point[0])/widthAt(depth))-0.009
        const clearance=Math.max(0,wellAllowance*wave(along)**0.57-relief(along))
        point[1]+=Math.min(clearance,ceiling-point[1])*ease(ratio/0.022)
        return point
      }
      const linerRows=config.low&&car.id===12&&center>0?32:15
      grid(inlet,62,linerRows,(along,ratio)=>lining(along,ratio**2.35)).name='wheel-liner'
      if(!config.low){
        const fastener=(along,ratio,rise=0)=>{
          const point=lining(along,ratio)
          point[1]-=rise*wave(along)
          point[2]+=rise*Math.cos(Math.PI*along)
          return point
        }
        for(const band of [0.083,0.673])trim(black,0.0035,along=>fastener(along,band,0.001),46).name='wheel-rib'
        for(const index of [0.044,0.167,0.299,0.707,0.836,0.961]){
          grid(black,5,12,(along,ratio)=>fastener(index+0.016*along,0.083+0.59*ratio,0.004*wave(along))).name='wheel-rib'
          const bolt=fastener(index+0.008,0.096,0.004)
          socketHead(grid,tools.grate,bolt,Math.PI*(index+0.008),0.006).name='wheel-bolt'
        }
      }
      grid(inlet,62,2,(along,ratio)=>{
        const point=lining(along,1);point[1]=mix(floor,point[1],ratio);return point
      }).name='wheel-back'
      for(const edge of [-1,1]){
        const depth=center+size*edge
        grid(inlet,linerRows,7,(along,ratio)=>{
          const slide=along**2.35,point=wall(side,depth,mix(floor,level,ratio),0.002*ratio)
          point[0]=mix(point[0],inside*side,slide);return point
        }).name='wheel-throat'
        trim(paint,0.007,ratio=>wall(side,depth,mix(floor,level,ratio)),9)
      }
    }
    sillTray(tools,carbon,tools.grate,side,wall,floor,startDoor,endDoor,config.low)
    const sill=(along,ratio)=>{
      const depth=mix(startDoor,endDoor,along),point=wall(side,depth,floor+0.077*(1-ratio)+0.027*along**4,0.004)
      point[0]+=side*(0.043*ratio+0.019*wave(ratio));point[1]-=0.01*ratio;return point
    }
    const skirt=grid(carbon,54,9,sill)
    if(options.sillTrim){
      skirt.name='accent-skirt'
      grid(options.sillTrim,54,3,(along,up)=>{
        const point=sill(along,.673+.105*up)
        point[0]+=side*(.0016+.001*wave(up))
        return point
      }).name='skirt-stripe'
    }
    trim(carbon,0.012,along=>sill(along,1),44)
  }
  let reflectiveGlass
  function mirror(side,anchor,center,size=1,material=paint){
    const [east,up,south]=center
    const race=car.type==='G'||car.type==='R',tall=[44,45,46,51,52,53,54,55,56,57,58,59].includes(car.id)
    const round=car.id===13||car.id===31||car.id===39||car.id===57||car.id===58
    const exponent=round?0.981:tall?0.681:race?0.621:0.759
    const radiusX=round?0.102:tall?0.122:0.113,radiusY=round?0.069:tall?0.074:race?0.046:0.053
    const lean=tall?0.047:race?0.093:0.131
    const signed=value=>Math.sign(value)*Math.abs(value)**exponent
    const local=(out,rise,depth)=>[east+side*size*out,up+size*(rise+lean*out),south+size*(depth+0.211*out)]
    const profile=(around,scale,depth)=>{
      const angle=around*Math.PI*2,out=signed(Math.cos(angle)),rise=signed(Math.sin(angle))
      return local(radiusX*out*scale,radiusY*rise*scale*(1-(round?0:0.102)*out),depth)
    }
    const support=local(-0.051,-radiusY*0.556,0.009)
    const elbow=blend(anchor,local(-0.043,-radiusY-0.047,-0.028),0.594)
    mirrorMount(parent,side,anchor,center,local(0,0,0.052),radiusX*size*0.852,radiusY*size*0.852,{size,exponent,lean,elbow,support})
    path(carbon,race?0.014:0.019,[anchor,elbow,support],16)
    const shell=(around,along)=>profile(around,Math.sin(1.828*along),-0.071+0.119*along**1.497)
    roundGrid(grid,material,44,18,shell,true).name='pod-shell'
    roundGrid(grid,black,44,5,(around,ratio)=>profile(around,mix(Math.sin(1.828),0.881,ratio),0.048+0.012*ratio)).name='pod-seal'
    reflectiveGlass??=steel(0xabbfc8,0.941,0.072)
    roundGrid(grid,reflectiveGlass,44,8,(around,ratio)=>profile(around,0.852*ratio,0.047+0.005*(1-ratio**2)),true).name='pod-pane'
    roundGrid(grid,inlet,44,3,(around,ratio)=>profile(around,mix(0.881,0.852,ratio),0.06-0.013*ratio)).name='pod-inset'
    if(config.low)return
    trim(carbon,0.003,around=>profile(around,0.881,0.06),43)
    trim(black,0.0014,around=>profile(around,0.845,0.047),43).name='pod-trim'
    trim(tools.grate,0.002,around=>shell(around,0.831),43)
    oval(carbon,anchor,[0.029,0.027,0.054])
    oval(carbon,support,[0.032,0.022,0.027])
    if(race){
      path(carbon,0.007,[anchor,blend(elbow,local(-0.086,0,-0.044),0.374),local(-0.069,-0.008,-0.033)],13)
      for(const sign of [-1,1])oval(silver,local(-0.052+0.013*sign,-radiusY*0.556-0.018,0.009),[0.003,0.003,0.003])
    }else if(tall&&!round){
      trim(tools.lens,0.007,along=>shell(0.538+0.433*along,0.451+0.413*along),26)
      trim(silver,0.0025,along=>{
        const point=shell(0.549+0.414*along,0.461+0.393*along)
        point[1]-=0.006
        return point
      },25)
    }
  }
  function cabin(stations,bands,warp,reach=()=>0.861,curve=0.054){
    const roof=(side,depth,ratio,lift=0)=>[side*ratio*at(stations,depth,2),at(stations,depth,1)-curve*(0.65*ratio**2+0.35*ratio**8)+lift+roofShape(depth,ratio),depth+ratio**2*warp(depth)]
    const pillar=(side,depth,ratio,push=0)=>{
      const start=roof(side,depth,1),end=cap(side,start[2],reach(depth))
      const point=blend(start,end,ratio);point[0]+=side*(push+0.023*wave(ratio));point[1]+=0.013*wave(ratio);return point
    }
    const doorJoints=options.glazing?.road?roadDoors(config,tools,{cap,wall,deck,arches,roof,pillar,reach,windowUV:options.glazing.windowUV}):null
    for(const side of [-1,1]){
      for(const [start,end,material] of bands){
        const panel=grid(material,Math.max(4,Math.ceil((end-start)*46)),26,(along,ratio)=>roof(side,mix(start,end,along),ratio))
        if(material===config.glass&&options.glazing?.tinted)smokedPane(panel,config.low)
        if(car.type==='R'&&material===paint)panel.name='rally-roof'
        if([45,51,52,53,54,56,57,58].includes(car.id)&&start<0&&end>0)panel.name='hatch-roof'
      }
      const boundary=(along,ratio)=>[mix(stations[0][0],stations.at(-1)[0],along),ratio]
      if(glazing){
        const {windowUV,columns,rows,skylight}=glazing
        aperture(grid,glazing.frame??paint,boundary,windowUV,(depth,ratio)=>pillar(side,depth,ratio),columns,rows,glazing.reverseHeader)
        if(skylight)aperture(grid,carbon,(along,ratio)=>[mix(skylight.start,skylight.end,along),ratio],skylight.project,(depth,ratio)=>roof(side,depth,ratio),skylight.columns,skylight.rows)
      }else grid(paint,126,18,(along,ratio)=>pillar(side,...boundary(along,ratio)))
    }
    const panes=bands.filter(band=>band[2]===config.glass),screen=panes[0],rear=panes.length>1?panes.at(-1):null
    if(glazing?.road){
      roadScreen(tools,roof,screen[0],screen[1],false,glazing.sensors)
      if(rear&&!glazing.engineCover)roadScreen(tools,roof,rear[1],rear[0],true,false,glazing.heatedRear)
    }
    if(!config.low&&screen){
      const roofEnd=rear?.[0]??bands.find(([start,end,material])=>start>=screen[1]&&end>0&&material===paint)?.[1]
      windscreenArms(parent,car,roof,screen[0],screen[1],0,roofEnd)
    }
    if(!config.low&&rear&&[45,51,54,56,57,58].includes(car.id))windscreenArms(parent,car,roof,rear[1],rear[0],[54,58].includes(car.id)?-1:1)
    return {roof,pillar,doorJoints}
  }
  let enamel
  function plateInk(){
    if(!enamel){
      enamel=steel(0xe9ece7,.119,.369)
      enamel.userData.panelFollower=true
      enamel.name='plate-enamel'
    }
    return enamel
  }
  function showPlate(profile,frame,bead){
    const contact=(east,height)=>{
      let up=height,across=east/wallWidth(tail,up)
      let point=face(1,across,up)
      for(let step=0;step<4&&Math.abs(point[0]-east)+Math.abs(point[1]-height)>.0001;step++){
        up+=height-point[1]
        across+=(east-point[0])/wallWidth(tail,up)
        point=face(1,across,up)
      }
      return point[2]
    }
    let lift=0
    for(let row=0;row<=5;row++)for(let column=0;column<=4;column++){
      const [east,height,depth]=profile(column/4,row/5)
      lift=Math.max(lift,contact(east,height)+.012-depth)
    }
    const surface=(along,ratio)=>{
      const point=profile(along,ratio)
      point[2]+=lift
      return point
    }
    rearPanel.userData.platePanel=true
    grid(black,26,8,surface).name='plate-front'
    for(const edge of [0,1])for(const vertical of [false,true]){
      const section=along=>vertical?surface(edge,along):surface(along,edge)
      const side=(along,reach)=>{
        const point=section(along)
        if(reach===0)return point
        point[2]=contact(point[0],point[1])-(config.low?.006:.002)
        return point
      }
      const wall=vertical?grid(carbon,1,8,(reach,along)=>side(along,reach)):grid(carbon,26,1,side)
      wall.name='plate-wall'
      trim(frame,bead,section,vertical?8:26)
    }
    if(config.low)return
    const text=plateNames[car.id]
    const point=(east,height,offset=0)=>{
      const result=surface(east,height)
      result[2]+=0.002+offset
      return result
    }
    const width=Math.min(0.743,text.length*0.124-0.036)
    marking(grid,plateInk(),text,(along,ratio)=>point(0.5+width*(along-0.5)+0.025*(0.5-ratio),0.732-0.464*ratio,0.002),0.913)
    tools.border(silver,0.0019,(along,ratio)=>point(0.029+0.942*along,0.126+0.748*ratio),23,7)
    for(const east of [0.073,0.927]){
      oval(silver,point(east,0.5),[0.007,0.007,0.004])
      tools.line(carbon,0.001,point(east-0.006,0.481,0.004),point(east+0.006,0.519,0.004))
    }
  }
  let prismRed
  function reflector(center,gauge){
    prismRed??=steel(0xab1421,0.43,0.19)
    const panel=(along,ratio)=>{
      const point=center(along)
      const rim=2*ratio-1,edge=1-0.29*Math.abs(2*along-1)**10
      point[1]+=gauge*rim*edge
      point[2]+=gauge*(0.38+0.29*wave(ratio))
      if(!config.low)point[2]+=0.0017*wave(20*along)**2*wave(ratio)
      return point
    }
    grid(prismRed,config.low?20:40,6,panel).name='bumper-reflector'
    tools.border(carbon,0.0022,panel,22,4)
  }
  return {...tools,cap,deck,widthAt,wall,face,mirror,cabin,showPlate,plateInk,reflector,nose,tail,floor,startDoor,endDoor,arches}
}

export function engineBank(kit,surface,{count=6,cover,alloy,wire,lettering,side}){
  const {grid,trim,carbon,grate,border}=kit
  const shoulder=count===8?0.386:0.341
  const lid=(along,ratio,lift=0)=>{
    const span=0.424-0.084*(2*along-1)**8
    return surface(0.061+0.878*along,shoulder+0.212+span*(ratio-0.5),0.031+0.011*wave(ratio)+0.005*wave(along)+lift)
  }
  grid(cover,39,14,lid)
  border(grate,0.0046,lid,37,14)
  for(const edge of [0,1]){
    grid(carbon,38,4,(along,ratio)=>{
      const point=lid(along,edge)
      point[1]-=0.032*ratio
      return point
    })
    grid(grate,14,4,(along,ratio)=>{
      const point=lid(edge,along)
      point[1]-=0.032*ratio
      return point
    })
    for(const band of [0.162,0.225])trim(alloy,0.0018,along=>lid(0.033+0.934*along,edge?1-band:band,0.002),28)
  }
  const script=(along,ratio)=>lid(0.344+0.312*(side<0?along:1-along),0.331+0.338*(side<0?1-ratio:ratio),0.003)
  marking(grid,alloy,lettering,script)
  const rail=(along,rise=0)=>surface(0.036+0.928*along,0.862,0.019+rise)
  trim(grate,0.012,rail,36)
  trim(wire,0.0034,along=>surface(0.036+0.928*along,0.932,0.012),39)
  for(let port=0;port<count;port++){
    const offset=(port+0.5)/count,station=0.061+0.878*offset
    const pipe=(ratio,rise=0)=>surface(station-0.029*wave(ratio),0.023+0.397*ratio,0.019+0.017*wave(ratio)+rise)
    trim(alloy,count===8?0.019:0.022,pipe,16)
    trim(cover,0.024,along=>pipe(0.176+0.202*along),6)
    for(const strip of [0.183,0.358])trim(grate,0.0248,along=>pipe(strip+0.052*along),4)
    trim(wire,0.0036,ratio=>surface(station+0.027*wave(ratio),0.73+0.202*ratio,0.016+0.016*wave(ratio)),12)
    for(const lip of [0.091,0.908]){
      const bolt=(around,ratio)=>lid(offset+0.009*Math.cos(around*2*Math.PI)*ratio,lip+0.041*Math.sin(around*2*Math.PI)*ratio,0.004+0.002*(1-ratio))
      grid(alloy,12,3,bolt)
      grid(carbon,6,2,(around,ratio)=>bolt(around,0.498*ratio).map((axis,index)=>index===1?axis+0.0004:axis))
    }
  }
}

export const classicGauges=new WeakMap()
export const classicGaugeLayout={
  12:[[0,0,.064],[-.144,-.026,.034],[.133,-.026,.034]],
  13:[[0,-.002,.048],[-.145,.012,.028],[.081,.023,.024],[.148,.014,.024],[-.081,.023,.024],[-.345,.01,.024],[-.414,.01,.024],[-.483,.01,.024]],
  14:[[0,0,.061],[.123,0,.04],[-.114,.004,.033],[-.193,-.034,.033],[.202,-.04,.034]]
}

function classicPanel({car,white,silver,black},kit,center,dash,depth){
  const {grid,trim,line,inlet,grate}=kit
  const porsche=car.id===12,ford=car.id===13
  const scale=Math.ceil(car.rpm/1000)+1
  const divisions=porsche?[scale,4,10]:ford?[scale,11,6,4,12,6,6,4]:[scale,9,5,4,12]
  const needle=steel(car.id===14?0xf4cf8f:0xf8f2ce,.093,.351)
  const warning=steel(0xc33521,.047,.429)
  for(const [index,[across,up,size]] of classicGaugeLayout[car.id].entries()){
    const radius=size*.83,east=center+across*.83,level=dash-.066+up*.83
    const angle=value=>{
      if(index===4)return 2*Math.PI*value
      if(!porsche)return (value-.5)*1.46*Math.PI
      const degrees=index===0?105+280*value:index===1?-52+104*value:-138+276*value
      return degrees*Math.PI/180
    }
    const ring=(around,ratio,south)=>[east+radius*ratio*Math.sin(around),level+radius*ratio*Math.cos(around),depth+south]
    const dial=(value,ratio,south)=>ring(angle(value),ratio,south)
    grid(grate,48,2,(around,ratio)=>ring(around*Math.PI*2,1.055,-.043+.056*ratio)).name='classic-meter'
    grid(inlet,48,2,(around,ratio)=>ring(around*Math.PI*2,ratio*1.055,.013))
    trim(silver,.0017,around=>ring(around*Math.PI*2,1.044,.014),48)
    trim(black,.0012,around=>ring(around*Math.PI*2,.956,.014),48)
    const subdivisions=index===0?5:2,total=subdivisions*divisions[index]
    const redline=car.rpm/(scale*1000)
    for(let tick=0;tick<=total-Number(index===4);tick++){
      const value=tick/total,major=tick%subdivisions===0
      line(index===0&&value>=redline?warning:white,major?.00069:.00041,dial(value,major?.69:.79,.014),dial(value,.88,.014))
    }
    const maxKph=index===1&&!porsche?ford?220*1.609344:360:0
    kit.pointer(needle,ring(0,0,.017),radius*.776,.73,maxKph,{index,angle,redline,carId:car.id})
  }
}

export function gateSlot(gear,count,pushDown=false){
  if(gear===0)return pushDown?-.045:count===4?.04:count===5?.03:.045
  return (Math.floor((gear-1)/2)-(Math.ceil(count/2)-1)/2)*.03
}

export function gateGeometry(count){
  const body=new T.Shape(),half=.056,depth=.062,corner=.005
  body.moveTo(-half+corner,depth);body.lineTo(half-corner,depth)
  body.quadraticCurveTo(half,depth,half,depth-corner);body.lineTo(half,-depth+corner)
  body.quadraticCurveTo(half,-depth,half-corner,-depth);body.lineTo(-half+corner,-depth)
  body.quadraticCurveTo(-half,-depth,-half,-depth+corner);body.lineTo(-half,depth-corner)
  body.quadraticCurveTo(-half,depth,-half+corner,depth)
  const throat=new T.Path(),radius=.0065,reverse=gateSlot(0,count)
  throat.moveTo(gateSlot(1,count)-radius,radius)
  for(let gear=1;gear<=count;gear+=2){
    const offset=gateSlot(gear,count)
    throat.lineTo(offset-radius,radius);throat.lineTo(offset-radius,.036)
    throat.absarc(offset,.036,radius,Math.PI,0,true);throat.lineTo(offset+radius,radius)
  }
  throat.lineTo(reverse+radius,radius)
  const lower=[0]
  for(let gear=count-count%2;gear>=2;gear-=2)lower.push(gear)
  for(const gear of lower){
    const offset=gateSlot(gear,count)
    if(gear!==0)throat.lineTo(offset+radius,-radius)
    throat.lineTo(offset+radius,-.036);throat.absarc(offset,-.036,radius,0,-Math.PI,true)
    throat.lineTo(offset-radius,-radius)
  }
  throat.closePath();body.holes.push(throat)
  return new T.ExtrudeGeometry(body,{depth:.005,curveSegments:10,bevelSize:.00045,bevelThickness:.00045,bevelSegments:2})
}

function classicShift({parent,car,silver,black},kit,skin,depth){
  const {grid,block,grate,inlet}=kit
  const count=transmission(car).gears.length
  const base=new T.Vector3(.514,.372,depth)
  block(skin,[base.x,.279,depth],[.122,.18,.352])
  block(inlet,[base.x,.3705,depth],[.115,.003,.13])
  const plate=new T.Mesh(gateGeometry(count),silver)
  plate.name='classic-gate'
  plate.position.copy(base);plate.rotation.x=-Math.PI/2
  parent.add(plate)
  const fasten=socketScrew(grid,silver,grate,inlet)
  for(const east of [-.046,.046])for(const south of [-.052,.052])fasten([base.x+east,base.y+.00545,depth+south],[0,1,0],.0038)
  const lever=new T.Group()
  parent.add(lever);lever.position.copy(base)
  function part(geometry,material,up){
    const mesh=new T.Mesh(geometry,material)
    mesh.position.y=up;lever.add(mesh)
    return mesh
  }
  part(new T.CylinderGeometry(.0047,.0047,.097,20),silver,.0485).name='shift-stem'
  part(new T.CylinderGeometry(.009,.005,.011,32),silver,.081)
  if(car.id===12){
    const woods=[steel(0xb37744,.06,.35),steel(0xd29c67,.06,.32)]
    for(let band=0;band<15;band++){
      const start=Math.acos(1-2*band/15),end=Math.acos(1-2*(band+1)/15)
      part(new T.SphereGeometry(.021,32,5,0,2*Math.PI,start,end-start),woods[band%2],.103)
    }
  }else{
    part(new T.SphereGeometry(.021,32,24),car.id===13?black:grate,.103)
    part(new T.CylinderGeometry(.009,.009,.0025,32),silver,.123)
    part(new T.CylinderGeometry(.007,.007,.001,32),black,.124)
  }
  manualLever(parent,car,lever,base)
}

export function roadShifter({parent,car,silver},kit,{base,leather,seam,finish,side=1}){
  const {grid,trim,inlet,oval,line}=kit
  const sequential=car.id===40||car.id===41
  const first=parent.children.length
  const knob=base.clone();knob.y+=.103
  line(silver,.009,base.toArray(),knob.toArray())
  oval(finish,knob.toArray(),sequential?[.017,.043,.017]:[.025,.026,.025])
  if(sequential){
    trim(seam,.002,around=>[knob.x+.015*Math.cos(around*2*Math.PI),knob.y+.022,knob.z+.015*Math.sin(around*2*Math.PI)],24)
  }else if(car.id===31||car.id===11){
    oval(silver,[knob.x,knob.y-.027,knob.z],[.012,.014,.012])
    trim(inlet,.0013,around=>[knob.x+.011*Math.cos(around*2*Math.PI),knob.y-.033,knob.z+.011*Math.sin(around*2*Math.PI)],24)
  }else{
    const detail=(east,south)=>[knob.x+east,knob.y+.024+.003*Math.sqrt(1-(east**2+south**2)/.017**2),knob.z+south]
    oval(silver,[knob.x,knob.y+.024,knob.z],[.017,.003,.017])
    for(let slot=-1;slot<=1;slot++)trim(inlet,.00065,along=>detail(slot*.008,.018*along-.009),8)
    trim(inlet,.00065,along=>detail(.016*along-.008,0),8)
  }
  const lever=new T.Group()
  lever.position.copy(base)
  for(const part of parent.children.slice(first)){
    part.position.sub(base);lever.add(part)
  }
  parent.add(lever)
  if(sequential){
    kit.block(kit.grate,base.toArray(),[.083,.009,.127])
    kit.block(inlet,[base.x,base.y+.004,base.z],[.026,.005,.094])
    manualLever(parent,car,lever,base,side,null,true)
    return
  }
  const boot=(around,ratio)=>{
    const angle=around*2*Math.PI,radius=.012+.063*ratio+.006*Math.cos(6*angle)*wave(ratio)
    return [base.x+radius*Math.cos(angle),base.y+.065*(1-ratio),base.z+1.12*radius*Math.sin(angle)]
  }
  trim(silver,.004,around=>boot(around,1),38)
  const gaiter=new T.Group(),layers=[grid(leather,42,12,boot)]
  for(let index=0;index<3;index++)layers.push(trim(seam,.0012,ratio=>boot(index/3,ratio),12))
  gaiter.add(...layers);parent.add(gaiter)
  const rest=layers.map(part=>part.geometry.attributes.position.clone()),offset=new T.Vector3(),previous=new T.Vector3()
  const flex=()=>{
    offset.set(0,.065,0).applyQuaternion(lever.quaternion).add(lever.position).sub(base);offset.y-=.065
    if(previous.distanceToSquared(offset)<1e-13)return
    previous.copy(offset)
    for(const [layer,mesh] of layers.entries()){
      const original=rest[layer],position=mesh.geometry.attributes.position
      for(let index=0;index<position.count;index++){
        const up=original.getY(index),weight=ease((up-base.y)/.065)
        position.setXYZ(index,original.getX(index)+offset.x*weight,up+offset.y*weight,original.getZ(index)+offset.z*weight)
      }
      position.needsUpdate=true
      mesh.geometry.computeVertexNormals()
    }
  }
  manualLever(parent,car,lever,base,side,flex)
  parent.userData.shiftLever.boot=layers[0]
}

export function manualLever(parent,car,lever,base,side=1,flex,sequential=false){
  const {gears,shiftTime}=transmission(car),count=gears.length,press=car.id===39
  let gear=null,prior=0,start=0,fromEast=0,fromSouth=0,reachStart=0,fromGrip=0
  let east=0,south=0,pressure=0,fromPressure=0
  let pull=0,direction=0,priorPull=0
  let resetSerial,player
  const shift=parent.userData.shiftLever={lever,update,weight:0,side,knob:new T.Vector3()}
  function pose(){
    lever.position.copy(base)
    if(sequential)lever.rotation.x=pull
    else if(flex||car.type==='F'){
      lever.rotation.set(south*5,0,-east*5)
      lever.position.addScaledVector(lever.up,-.008*pressure)
      flex?.()
    }else{
      lever.position.x+=east;lever.position.z+=south
    }
    shift.knob.set(0,.103,0).applyQuaternion(lever.quaternion).add(lever.position)
  }
  pose()
  function update(sim){
    if(!Number.isFinite(sim?.clock)||!Number.isFinite(sim?.gear)){
      if(gear===null)return
      gear=null;player=undefined;shift.weight=0;east=south=pressure=pull=0;pose()
      return
    }
    const next=sim.reversing?0:T.MathUtils.clamp(sim.gear,1,count)
    if(gear===null||sim.clock<prior||resetSerial!==sim.resetSerial||player!==sim.player){
      start=sim.clock-shiftTime-.15;reachStart=start;fromGrip=0
      direction=priorPull=0
      fromPressure=fromSouth=fromEast=0
    }else if(next!==gear){
      fromGrip=shift.weight;reachStart=sim.clock
      start=reachStart+.105*(1-fromGrip)
      fromEast=east;fromSouth=south;fromPressure=pressure
      direction=Math.sign(next-gear);priorPull=pull
    }else if(prior>=start+shiftTime+.14){
      // The last frame already reached the slot and released the grip.
      // Keep tracking time so a replay seek still resets the lever.
      prior=sim.clock
      return
    }
    prior=sim.clock;gear=next;resetSerial=sim.resetSerial;player=sim.player
    const grip=sim.clock>=start?1:mix(fromGrip,1,T.MathUtils.smoothstep(sim.clock,reachStart,start))
    shift.weight=grip*(1-T.MathUtils.smoothstep(sim.clock,start+shiftTime,start+shiftTime+.14))
    const phase=(sim.clock-start)/shiftTime
    const across=T.MathUtils.smoothstep(phase,.31,.69)
    const out=1-T.MathUtils.smoothstep(phase,0,.31),into=T.MathUtils.smoothstep(phase,.69,1)
    if(sequential)pull=mix(direction*.235*wave(clamp(phase)),priorPull,out)
    east=mix(fromEast,gateSlot(gear,count,press),across)
    south=fromSouth*out+(gear%2||gear===0&&press?-.034:.034)*into
    if(press)pressure=gear===0?mix(fromPressure,1,T.MathUtils.smoothstep(phase,.08,.31)):fromPressure*(1-T.MathUtils.smoothstep(phase,.31,.59))
    pose()
  }
}

export function gt40Spoke(){
  const arm=new T.Shape(),slot=new T.Path()
  arm.moveTo(.02,.022)
  arm.bezierCurveTo(.063,.018,.128,.011,.167,.013)
  arm.lineTo(.167,-.013)
  arm.bezierCurveTo(.128,-.011,.063,-.018,.02,-.022)
  arm.closePath()
  slot.absarc(.051,0,.005,Math.PI/2,3*Math.PI/2)
  slot.absarc(.125,0,.005,-Math.PI/2,Math.PI/2)
  slot.closePath()
  arm.holes.push(slot)
  return new T.ExtrudeGeometry(arm,{curveSegments:12,depth:.004,bevelSize:.0005,bevelThickness:.0005,bevelSegments:2})
}

function classicSpoke(id){
  if(id===13)return gt40Spoke().scale(.875,.875,.875)
  const arm=new T.Shape()
  arm.moveTo(.021,.019)
  arm.bezierCurveTo(.045,.015,.091,.011,.146,.014)
  arm.lineTo(.146,-.014)
  arm.bezierCurveTo(.091,-.011,.045,-.015,.021,-.019)
  arm.closePath()
  const bores=id===12?[[.062,.009],[.092,.008]]:[[.059,.0083],[.084,.0074],[.107,.0062]]
  for(const [distance,radius] of bores){
    const bore=new T.Path()
    bore.absarc(distance,0,radius,0,Math.PI*2,true)
    arm.holes.push(bore)
  }
  return new T.ExtrudeGeometry(arm,{curveSegments:12,depth:.0034,bevelSize:.0005,bevelThickness:.0005,bevelSegments:2})
}

function classicIntake(config){
  const {car}=config
  const [startBase,startTop,endBase,endTop,base,height,rise,depth,lip]=[
    [.242,.404,.72,.736,.19,.167,.042,.044,.013],
    [.461,.296,.794,.652,.302,.259,.043,.074,.037],
    [.237,.506,.749,.684,.191,.27,.046,.066,.029]
  ][car.id-12]
  const opening=(along,up)=>{
    const station=mix(mix(startBase,startTop,up),mix(endBase,endTop,up),along)
    const rounding=.017*(2*along-1)**9*(2*up-1)**8
    return [station-rounding,base+height*up+rise*along-.009*(2*up-1)**9*(2*along-1)**8]
  }
  return ductedDoor(config,{opening,depth,lip,split:.129,blades:car.id===13?6:2,vertical:car.id===13,prefix:'classic'})
}

export function ductedDoor({paint,low},{opening,depth,lip,split,blades,vertical,prefix='side',finish,scale=85}){
  const columns=60,rows=32
  function doorPanel({side,start,end,deck,wall,floor,grid}){
    grid(paint,47,rows,(along,up)=>{
      const position=mix(start,split,along)
      return wall(side,position,mix(floor,deck(position,1),up))
    }).name=prefix+'-door'
    for(const edge of [0,1])for(const upright of [false,true]){
      const bridge=(along,reach)=>{
        const station=upright?edge:along,up=upright?along:edge
        const [inner,level]=opening(station,up),outer=mix(split,end,station)
        const position=mix(inner,outer,reach)
        return wall(side,position,mix(level,mix(floor,deck(position,1),up),reach))
      }
      grid(paint,upright?rows:columns,23,bridge).name=prefix+'-door'
    }
  }
  const screen=low?null:honeycomb(scale,'zy')
  if(screen)screen.userData.panelFollower=true
  function intake(kit,side){
    const {wall,grid,grate,trim,inlet}=kit
    const mouth=(along,up,reach)=>{
      const inset=1-reach
      const station=mix(.052+.168*inset,.949-.043*inset,along)
      const level=mix(.069+.075*inset,.932-.075*inset,up)
      const [position,height]=opening(station,level)
      return wall(side,position,height,lip*(.26+.74*along)*reach-depth*inset)
    }
    const shoulder=(rim,edge,vertical,along,reach)=>{
      const station=vertical?edge:along,up=vertical?along:edge
      const point=blend(rim,wall(side,...opening(station,up)),reach)
      point[0]+=side*(.002+.006*station)*wave(reach)
      return point
    }
    const trimMaterial=finish?finish(kit):paint
    sideDuct(kit,prefix+'-intake-',columns,rows,screen??inlet,mouth,shoulder,()=>trimMaterial,trimMaterial)
    if(!low)for(let index=1;index<=blades;index++){
      const blade=(along,reach)=>{
        const station=index/(blades+1)
        return vertical?mouth(station-.056*reach,along,.09+.785*reach):mouth(along,station+.028*reach,.035+.317*reach)
      }
      grid(grate,vertical?rows:columns,6,blade).name=prefix+'-intake-blade'
      trim(grate,.002,along=>blade(along,1),32)
    }
    return mouth
  }
  return {doorPanel,intake}
}

export function historicInterior(config,windowUV,columns,rows){
  const {car,low,black,white,silver}=config
  const {id}=car
  const [cowl,bulkhead,dash,seatDepth,center,upper,openingWidth]=[
    [-0.914,0.307,0.521,-0.198,0.233,0.768,0.816],
    [-0.68,0.457,0.641,-0.001,0.254,0.851,0.826],
    [-0.717,0.376,0.567,-0.04,0.242,0.792,0.871]
  ][id-12]
  const bayEnd=id===13?1.28:1.356
  const opening=depth=>{
    if(low)return 0
    const cabin=openingWidth*ease((depth-cowl+0.091)/0.091)*ease((bulkhead-depth+0.093)/0.093)
    const bay=id===12?0:0.624*ease((depth-bulkhead+0.034)/0.068)*ease((bayEnd-depth)/0.087)
    return Math.max(cabin,bay)
  }
  const glazing={windowUV,columns,rows,road:true,sensors:false,heatedRear:false,engineCover:id!==12,color:0x314552,opacity:0.272,metalness:0.191,roughness:0.116}
  const frames=roadWindow(config,windowUV,columns,rows)
  function latch(kit,side,depth,height,span){
    const {wall,grid,trim,oval,inlet,grate}=kit
    const recess=(around,radius,push=0)=>wall(side,depth+span*0.561*radius*Math.cos(2*Math.PI*around),height+0.021*radius*Math.sin(2*Math.PI*around),0.003+push)
    grid(inlet,30,6,recess)
    trim(grate,0.0017,around=>recess(around,1,0.001),27)
    const lever=(along,around)=>{
      const angle=2*Math.PI*around
      return wall(side,depth+span*(along-0.5),height+0.007*Math.sin(angle)+0.009*along,0.011+0.006*Math.cos(angle)+0.007*wave(along))
    }
    grid(silver,18,12,lever).name='door-handle'
    if(!low)for(const edge of [0,1]){
      const seat=wall(side,depth+span*(edge-0.5),height+0.009*edge,0.007)
      oval(grate,seat,[0.009,0.011,0.008])
      oval(silver,[seat[0]+side*0.009,seat[1],seat[2]],[0.002,0.003,0.003])
    }
  }
  function slider(kit,pane){
    const {border,trim,oval,grate,inlet}=kit
    border(silver,0.0035,pane,24,14)
    if(low)return
    border(inlet,0.003,(along,ratio)=>pane(along,ratio,-0.013),24,14)
    for(const edge of [0,1]){
      trim(grate,0.002,along=>pane(along,edge,0.003),22)
      for(const stop of [0.04,0.96])oval(silver,pane(stop,edge,0.004),[0.002,0.004,0.004])
    }
    trim(grate,0.003,ratio=>pane(0.643,ratio,0.002),14)
    trim(silver,0.004,ratio=>pane(0.563,0.343+0.307*ratio,0.006),9)
  }
  function fit(kit,roof,pillar){
    if(low)return
    frames.frame(kit,pillar)
    const {grid,trim,line,block,oval,border,grate,inlet}=kit
    const fabric=steel(id===14?0x96201c:id===12?0x8d2423:0x1a1b1d,0.04,0.804),belt=steel(id===13?0x2e4f91:0x24262a,0.077,0.639)
    const skin=steel(0x303131,0.171,0.619)
    block(inlet,[0,0.174,(bulkhead+cowl)/2],[1.046,0.031,bulkhead-cowl+0.049])
    const dashDepth=cowl+0.263
    for(const side of [-1,1]){
      if(id!==12){
        const panel=(along,ratio)=>{
          const depth=mix(bulkhead,bayEnd,along)
          return blend([side*0.409,0.212,depth],kit.cap(side,depth,0.651,-0.009),ratio)
        }
        grid(inlet,29,8,panel);trim(grate,0.011,along=>panel(along,0.938),27)
        grid(inlet,28,9,(along,ratio)=>[side*0.427*ratio,0.212,mix(bulkhead,bayEnd,along)])
        grid(grate,12,11,(along,ratio)=>[side*0.443*along,mix(0.209,kit.deck(bayEnd,0),ratio),bayEnd-0.052])
      }
      grid(skin,29,12,(along,ratio)=>{
        const depth=mix(cowl,bulkhead,along)
        return blend([side*0.514,0.161,depth],pillar(side,depth,1,-0.024),ratio)
      })
      grid(inlet,19,9,(along,ratio)=>blend([side*0.517*along,0.157,bulkhead],roof(side,bulkhead,along,-0.013),ratio))
      grid(black,19,11,(along,ratio)=>[0.53*side*along,mix(0.164,dash,ratio),cowl+0.033])
      const shell=(along,ratio,push=0)=>{
        const across=2*along-1
        return [side*center+across*(0.198-0.087*ease((ratio-0.632)/0.284)),mix(0.207,upper,ratio),seatDepth+0.297*ratio-0.089*across**4*(1-0.76*ratio)-push]
      }
      grid(black,22,27,shell);border(skin,0.009,shell,18,19)
      const pleat=(along,ratio)=>id===14?.008*wave(7*along)**2*ease(ratio*9)*ease((1-ratio)*9):0
      const pad=(along,ratio)=>shell(0.04+along*0.92,0.039+0.931*ratio,0.018+0.017*wave(along)*wave(ratio)+pleat(along,ratio))
      grid(fabric,id===14?56:32,30,pad).name='classic-seat-back';border(fabric,0.009,pad,24,26)
      if(id===13)for(let row=0;row<7;row++)for(let col=0;col<4;col++){
        const grommet=(around,scale,push)=>{
          const angle=2*Math.PI*around
          const point=pad(.169+.221*col+.035*scale*Math.cos(angle),.134+.099*row+.022*scale*Math.sin(angle))
          point[2]-=push
          return point
        }
        grid(inlet,18,2,(around,ratio)=>grommet(around,.787*ratio,.0015)).name='seat-vent'
        grid(silver,18,6,(around,ratio)=>grommet(around,.787+.324*ratio,.0015+.0028*wave(ratio)-.0028*ratio**6)).name='seat-rim'
      }
      else for(let seam=1;seam<7;seam++)trim(fabric,id===14?.0013:.005,ratio=>pad(seam/7,ratio*(id===14?.961:.727)),18)
      const cushion=(along,ratio)=>[side*center+0.389*(along-0.5),0.229+0.088*ratio+0.067*(2*along-1)**4+pleat(along,ratio),seatDepth-0.332*ratio]
      grid(fabric,id===14?56:25,18,cushion).name='classic-seat-pad';border(fabric,0.011,cushion,22,11)
      for(const edge of [-1,1]){
        const strap=(along,ratio)=>shell(0.5+edge*(0.112+0.143*along),0.768-0.668*ratio,0.053)
        grid(belt,5,20,strap);block(silver,strap(0.5,0.382),[0.047,0.021,0.013])
        grid(belt,4,2,(along,ratio)=>blend(strap(along,0),[side*center+edge*(0.05+0.045*along),dash-0.048,bulkhead],ratio))
      }
      line(grate,0.018,[side*.608,.209,cowl+.062],[side*.596,dash-.039,bulkhead])
      trim(grate,0.016,ratio=>roof(side,bulkhead-0.093,0.927*ratio,-0.047),23)
    }
    const board=(along,ratio)=>[0.529*(along*2-1),dash-0.14*ratio-0.028*(along*2-1)**4,dashDepth-0.042*ratio]
    grid(skin,43,9,board);border(black,0.009,board,28,7)
    grid(black,37,12,(along,ratio)=>{const point=board(along,0);point[2]-=0.273*ratio;point[1]+=0.018*wave(ratio);return point})
    classicPanel(config,kit,center,dash,dashDepth)
    for(let toggle=0;toggle<6;toggle++){
      const east=-0.411+0.039*toggle
      line(silver,0.004,[east,dash-0.088,dashDepth-0.029],[east,dash-0.079,dashDepth+0.019]);oval(black,[east,dash-0.079,dashDepth+0.019],[0.007,0.008,0.009])
    }
    const hub=[center,dash-0.009,dashDepth+0.171]
    const wheel=angle=>[center+0.146*Math.sin(2*Math.PI*angle),hub[1]+0.144*Math.cos(2*Math.PI*angle),hub[2]-0.037*Math.cos(2*Math.PI*angle)]
    line(black,0.026,hub,[center,dash-0.073,dashDepth-0.052])
    const finishWheel=kit.steering(hub,0.037/0.144)
    trim(black,0.013,wheel,57)
    const armGeometry=classicSpoke(id)
    const tilt=Math.atan(.037/.144),sin=Math.sin(tilt),cos=Math.cos(tilt)
    for(const angle of [.079,Math.PI-.079,-Math.PI/2]){
      const spoke=new T.Mesh(armGeometry,id===12?black:silver)
      spoke.name='classic-spoke'
      spoke.rotation.set(-tilt,0,angle)
      spoke.position.set(...hub)
      config.parent.add(spoke)
    }
    const boss=(around,radius,depth)=>{
      const angle=2*Math.PI*around,up=radius*Math.sin(angle)
      return [hub[0]+radius*Math.cos(angle),hub[1]+up*cos+depth*sin,hub[2]-up*sin+depth*cos]
    }
    const pad=id===13?[[0,-.009],[.054,-.009],[.059,-.004],[.059,.012],[.057,.017],[.053,.021],[.046,.023],[.028,.025],[0,.026]]
      :[[0,-.009],[.036,-.009],[.038,-.007],[.038,.012],[.036,.014],[.024,.014],[.023,.018],[.016,.018],[.015,.021],[0,.021]]
    grid(black,56,pad.length-1,(around,ratio)=>boss(around,...pad[Math.round(ratio*(pad.length-1))])).name='classic-steering-pad'
    if(id!==13){
      trim(silver,.00048,around=>boss(around,.021,.018),52)
      const fasten=socketScrew(grid,silver,grate,inlet)
      for(let bolt=0;bolt<6;bolt++)fasten(boss(bolt/6,.030,.014),[0,sin,cos],.0032)
    }
    finishWheel()
    classicShift(config,kit,skin,seatDepth-.137)
  }
  return {opening,glazing,fit,post:frames.post,latch,slider,...classicIntake(config)}
}

export function roadWindow({black,low},windowUV,columns,rows){
  function post({grid,trim,carbon,inlet},pillar,side,upper,lower,width,finish=black){
    const surface=(along,ratio,offset=0)=>{
      const start=windowUV(0,ratio)[0],end=windowUV(1,ratio)[0]
      const center=Math.min(end-width/2-0.006,Math.max(start+width/2+0.006,mix(upper,lower,ratio)))
      const station=(center+width*(along-0.5)-start)/(end-start)
      return pillar(side,...windowUV(station,ratio),offset)
    }
    const outside=(along,ratio)=>surface(along,ratio,(low?0.022:0.009)+0.002*wave(along))
    grid(finish,8,rows,outside).name='window-post'
    if(low)return
    const inside=(along,ratio)=>surface(along,ratio,-0.027-0.009*wave(along))
    grid(carbon,8,rows,inside).name='window-liner'
    for(const edge of [0,1]){
      grid(inlet,rows,4,(along,ratio)=>blend(inside(edge,along),outside(edge,along),ratio))
      grid(carbon,8,4,(along,ratio)=>blend(inside(along,edge),outside(along,edge),ratio))
      trim(inlet,0.0043,ratio=>outside(edge,ratio),rows)
      trim(black,0.0038,ratio=>inside(edge,ratio),rows)
    }
    if(width>0.077)trim(inlet,0.002,ratio=>surface(0.5,ratio,0.012),rows)
  }
  function frame(kit,pillar){
    if(low)return
    for(const side of [-1,1])for(const edge of [0,1]){
      const liner=(along,ratio)=>{
        const [depth,height]=windowUV(along,edge)
        return pillar(side,depth,mix(height,edge,ratio),-0.019-0.008*wave(ratio))
      }
      kit.grid(kit.carbon,columns,6,liner)
      kit.grid(kit.inlet,columns,4,(along,ratio)=>pillar(side,...windowUV(along,edge),-0.019*ratio))
      kit.trim(black,0.0047,along=>liner(along,0),columns)
      kit.grid(kit.carbon,rows,4,(along,ratio)=>pillar(side,...windowUV(edge,along),-0.019*ratio))
      kit.trim(black,0.0047,along=>pillar(side,...windowUV(edge,along),-0.019),rows)
    }
  }
  return {post,frame}
}

export function roadInterior(config,windowUV,columns,rows){
  const {car,black,silver,white,low}=config
  const {id}=car
  const [cowl,divider,seatDepth,dashLevel,center,frontHeader,rearHeader,rearEnd,highlight]=roadProfiles[id]
  const opening=depth=>low?0:0.877*ease((depth-cowl+0.081)/0.081)*ease((divider-depth+0.081)/0.081)
  const glazing={windowUV,columns,rows,road:true,color:id===50?0x162d40:0x203846,opacity:id===50?0.402:0.337,metalness:0.328,roughness:0.084}
  const {post,frame}=roadWindow(config,windowUV,columns,rows)
  function fit(kit,roof,pillar){
    if(low)return
    frame(kit,pillar)
    const height=Math.min(car.height-0.131,roof(1,seatDepth+0.327,0.697)[1]-0.078)
    const accent=steel(highlight,0.173,0.488),digital=![57,58,59].includes(id)
    const instrument=[47,49,50].includes(id)?'wide':id===57?'round':[44,51].includes(id)?'joined':[45,48,52].includes(id)?'stack':digital?'panel':'classic'
    coupeCabin(kit,{config,roof,pillar,black,silver,white,cowl,divider,seatDepth,center,height,dashLevel,frontHeader,rearHeader,rearEnd,rearSeats:id!==50,digital,midEngine:false,accent,road:id,instrument})
  }
  return {opening,glazing,fit,post}
}

const roadProfiles={
  44:[-0.681,1.317,-0.099,0.872,0.345,-0.157,1.029,1.859,0x3069aa],
  45:[-0.707,1.432,-0.067,0.897,0.354,-0.147,2.118,2.369,0x8f2833],
  46:[-0.701,1.343,-0.103,0.87,0.349,-0.129,0.973,1.864,0x8e4432],
  47:[-0.866,1.376,-0.126,0.868,0.36,-0.268,1.026,2.022,0xc59725],
  48:[-0.805,1.283,-0.147,0.823,0.359,-0.178,0.939,1.993,0x998670],
  49:[-0.798,1.356,-0.109,0.834,0.348,-0.172,0.983,2.087,0xe2ded3],
  50:[-0.87,0.582,-0.21,0.676,0.326,-0.343,0.519,1.453,0x2bbacd],
  51:[-0.854,1.427,-0.051,0.944,0.342,-0.153,1.728,2.138,0x66b4d8],
  52:[-0.837,1.451,-0.044,1.014,0.369,-0.11,1.566,2.196,0xc48124],
  53:[-0.775,1.426,-0.052,1.032,0.354,-0.129,1.485,2.103,0x984535],
  54:[-0.753,1.479,0.013,1.123,0.373,-0.072,1.963,2.268,0x96684a],
  55:[-0.646,1.254,-0.082,0.863,0.331,-0.129,0.934,1.949,0xd32129],
  56:[-0.644,1.302,-0.063,0.901,0.323,-0.127,1.742,1.982,0xa81427],
  57:[-0.501,1.208,0.021,0.851,0.309,-0.291,1.658,1.841,0x9b6853],
  58:[-0.887,1.262,-0.062,0.899,0.298,-0.282,1.604,1.932,0x4a738e],
  59:[-0.719,1.252,-0.096,0.874,0.321,-0.163,0.89,1.732,0x66737f]
}

const driverOffsets=[
  -0.342,0,0,0,0,0,
  0.05,-0.049,0.063,-0.051,0.042,0.107,
  0.233,0.254,0.242,
  -0.309,-0.309,-0.309,-0.309,-0.309,-0.309,-0.309,-0.309,
  -0.199,-0.315,-0.336,-0.352,-0.354,-0.326,-0.343,-0.337,0,-0.351,-0.362,-0.343,-0.353,-0.361,-0.342,0.331,-0.357,
  -0.337,-0.337,-0.326,-0.326
]

export function roadEye(id){
  if(roadProfiles[id])return -roadProfiles[id][4]
  return driverOffsets[id===60||id===61?33:id]??-0.342
}

export function coupeCabin(kit,options){
  const {roof,pillar,black,white,silver,cowl,divider,center,height,dashLevel,frontHeader,rearHeader,rearEnd,rearSeats,digital,midEngine,accent}=options
  const seatDepth=Math.max(options.seatDepth,cowl+0.802)
  const {road,instrument}=options,driver=options.rightHand?center:-center
  const {grid,trim,border,block,line,oval,path,carbon,grate,lens,inlet}=kit
  const suede=steel(0x23252a,0.056,0.761),leather=steel(0x37383b,0.093,0.623)
  const seatProfile=[
    [0,0.234,0.094,0.136],[0.231,0.228,0.113,0.142],[0.419,0.211,0.146,0.093],
    [0.592,0.231,0.202,0.081],[0.683,0.212,0.236,0.063],[0.76,0.137,0.263,0.029],
    [0.916,0.126,0.299,0.034],[0.973,0.104,0.317,0.019],[1,0.061,0.325,0.008]
  ]
  const seatMaterial=midEngine||road===55?accent:suede,dashDepth=cowl+0.351,baseLevel=dashLevel-0.396
  block(inlet,[0,baseLevel-0.061,(cowl+divider)/2],[1.303,0.049,divider-cowl+0.019])
  for(const side of [-1,1]){
    const lining=(along,ratio)=>{
      const depth=mix(cowl,divider,along),point=blend([side*0.647,baseLevel-0.052,depth],pillar(side,depth,1,-0.006),ratio)
      point[0]-=side*(0.021*wave(ratio)+0.071*wave(along)*hump((ratio-0.642)*12));return point
    }
    grid(leather,39,18,lining)
    for(const edge of [0,1])grid(inlet,13,7,(along,ratio)=>{
      const point=lining(edge,ratio);point[0]*=along;return point
    })
    trim(suede,0.021,along=>lining(along,0.933),31)
    trim(accent,0.0023,along=>lining(along,0.865),29)
    trim(suede,0.019,along=>lining(0.216+0.489*along,0.644),24)
    trim(silver,0.008,along=>lining(0.219+0.238*along,0.711+0.06*wave(along)),17)
    const seat=(along,ratio,lift=0)=>{
      const span=2*along-1,depth=at(seatProfile,ratio,2)+seatDepth
      const bolster=at(seatProfile,ratio,3)*(midEngine?1.1:digital?0.773:0.941)
      return [side*center+span*at(seatProfile,ratio,1),mix(baseLevel,height,ratio),depth-span**4*bolster-lift]
    }
    grid(carbon,26,39,seat);border(carbon,0.012,seat,21,33)
    for(const [bottom,top,span] of [[0.063,0.331,0.312],[0.343,0.609,0.306],[0.771,0.968,0.41]]){
      const insert=(along,ratio)=>seat(0.5+span*(2*along-1),mix(bottom,top,ratio),0.021+0.036*wave(along)*wave(ratio)+0.004*wave(ratio*4)**2)
      grid(seatMaterial,14,17,insert);border(seatMaterial,0.008,insert,9,11)
      if(top<0.76)for(let rib=1;rib<4;rib++)trim(seatMaterial,0.004,along=>insert(along,rib/4),11)
      if(road===56&&top<0.76){
        const plaid=(along,ratio)=>{const point=insert(along,ratio);point[2]-=0.005;return point}
        for(const offset of [0.13,0.42,0.71]){
          grid(accent,3,13,(along,ratio)=>plaid(offset+0.071*along,ratio))
          grid(grate,14,3,(along,ratio)=>plaid(along,offset+0.103*ratio))
          trim(silver,0.0017,along=>plaid(along,offset+0.127),13)
          trim(silver,0.0017,ratio=>plaid(offset+0.107,ratio),13)
        }
      }
      if(top>0.76&&[44,45,47,50,52,55].includes(road)){
        const mark=(along,ratio)=>{const point=insert(0.379+0.242*along+0.041*ratio,0.433+0.126*ratio);point[2]-=0.004;return point}
        grid(road===55?black:accent,7,3,mark);border(grate,0.002,mark,7,3)
      }
    }
    for(const edge of [-1,1]){
      const bolster=(along,ratio)=>seat(0.5+edge*(0.33+0.144*along),0.067+0.566*ratio,0.014+0.044*wave(along)*wave(ratio))
      grid(rearSeats||midEngine?accent:leather,9,19,bolster);border(suede,0.008,bolster,7,14)
      trim(midEngine?grate:accent,0.002,ratio=>bolster(0.748,ratio),18)
      if(!digital||[44,50,55].includes(road)){
        const port=(along,ratio)=>seat(0.5+edge*(0.086+0.242*along),0.648+0.062*ratio+0.014*wave(along),0.009)
        grid(inlet,11,6,port);border(grate,0.005,port,8,4)
      }
    }
    const base=(along,ratio)=>[side*center+0.224*(2*along-1),baseLevel+0.023+0.059*ratio+0.121*(2*along-1)**4,seatDepth+0.113-0.428*ratio]
    grid(seatMaterial,24,14,base);border(carbon,0.012,base,19,12)
    trim(accent,0.002,along=>base(along,0.918),21)
    const belt=(along,ratio)=>[side*(0.579+0.047*along-0.461*ratio),mix(height-0.134,baseLevel+0.071,ratio),seatDepth+0.286-0.365*ratio-0.143*wave(ratio)]
    grid([47,50,55].includes(road)?accent:inlet,4,22,belt);trim(grate,0.002,ratio=>belt(0.135,ratio),18)
    block(silver,belt(0.5,1),[0.041,0.035,0.027])
    if(rearSeats&&road){
      const rearLevel=baseLevel+0.051,depth=divider-0.266
      const top=Math.min(height-0.048,roof(side,depth+0.161,0.69)[1]-0.128)
      const back=(along,ratio)=>[side*0.593*along,mix(rearLevel,top-0.098,ratio),depth+0.174*ratio-0.018*wave(along*3)**2-0.058*along**6]
      grid(suede,28,21,back);border(leather,0.012,back,17,13)
      const pad=(along,ratio)=>[side*0.593*along,rearLevel+0.021+0.052*ratio+0.038*wave(along*3)**2,depth+0.029-0.431*ratio]
      grid(leather,27,15,pad);border(suede,0.012,pad,18,11)
      for(const stop of [0.286,0.828])trim(accent,0.002,ratio=>back(stop,ratio),14)
      for(const offset of [-1,1])line(silver,0.007,back(0.558+0.094*offset,0.947),[side*0.334+0.057*offset,top,depth+0.175])
      oval(leather,[side*0.334,top,depth+0.175],[0.127,0.078,0.057])
      if(side<0)oval(suede,[0,top-0.029,depth+0.189],[0.117,0.063,0.05])
      if(road!==57)trim(silver,0.008,along=>lining(0.623+0.171*along,0.702+0.054*wave(along)),14)
      grid(inlet,4,17,(along,ratio)=>[side*(0.552-0.462*ratio+0.042*along),mix(top-0.063,rearLevel+0.041,ratio),depth+0.111-0.216*ratio])
    }else if(rearSeats){
      const back=(along,ratio)=>[side*0.318+0.216*(2*along-1),0.537+0.516*ratio,0.847+0.211*ratio-0.069*(2*along-1)**4]
      grid(suede,19,15,back);border(leather,0.017,back,14,13)
      oval(leather,[side*0.318,1.084,1.033],[0.122,0.082,0.062])
      oval(suede,[side*0.318,0.55,0.718],[0.221,0.052,0.192])
      trim(accent,0.002,ratio=>back(0.852,ratio),16)
    }
    if(midEngine)grid(suede,21,9,(along,ratio)=>{
      const point=pillar(side,divider,ratio);point[0]*=along;point[1]+=0.048*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    if(options.engineBay)continue
    const shelf=(along,ratio)=>{
      const depth=mix(divider,rearEnd,along),point=pillar(side,depth,1,-0.003)
      point[0]*=ratio;point[1]+=0.006+0.014*wave(ratio)
      if(road)point[1]=Math.min(point[1]-0.027*ratio**3,roof(side,depth,ratio,-0.049)[1])
      return point
    }
    grid(suede,33,16,shelf);trim(carbon,0.015,ratio=>shelf(0,ratio),22)
    if(midEngine){
      const lid=(along,ratio)=>roof(side,mix(0.553,1.435,along),ratio,-0.025-0.123*(1-along)**2)
      grid(carbon,32,16,lid);border(grate,0.011,lid,21,12)
      for(let rib=0;rib<8;rib++)trim(grate,0.007,ratio=>lid(0.164+rib*0.072,0.063+0.761*ratio),14)
    }else if(!road&&!options.heatedGlass){
      for(let wire=1;wire<10;wire++)trim(grate,0.0009,ratio=>roof(side,mix(rearHeader,rearEnd,wire/10),ratio,-0.002),17)
    }
  }
  const dash=(along,ratio)=>{
    const span=2*along-1
    const width=road===undefined?0.701:0.637
    const corner=options.engineBay?0.165*span**4:-0.071*span**4
    return [width*span,dashLevel+0.051*wave(ratio)+0.036*hump((span-Math.sign(driver)*0.493)*4.601),cowl+0.351*ratio+corner]
  }
  grid(suede,49,16,dash)
  grid(carbon,49,8,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.163*ratio;point[2]-=0.061*ratio;return point
  })
  trim(grate,0.014,along=>dash(along,1),41);trim(accent,0.002,along=>dash(along,0.928),39)
  const hub=[driver,dashLevel-0.052,dashDepth+0.172]
  const wheel=around=>{
    const angle=2*Math.PI*around,level=Math.max(midEngine?-1:-0.881,Math.cos(angle))
    return [hub[0]+0.17*Math.sin(angle),hub[1]+0.165*level,hub[2]-0.047*level]
  }
  line(black,0.041,hub,[driver,dashLevel-0.12,dashDepth-0.075])
  const finishWheel=kit.steering(hub,0.047/0.165)
  oval(carbon,hub,[0.062,0.058,0.041])
  if(road===49||road===50)trim(suede,0.018,along=>wheel(0.181+0.638*along),39)
  else trim(suede,0.018,wheel,56)
  for(const side of [-1,1]){
    line(grate,0.021,hub,wheel(side*0.25))
    if(!midEngine){
      line(silver,0.012,hub,wheel(side*0.448))
      path(grate,0.011,[[driver+0.123*side,hub[1]-0.062,hub[2]-0.029],[driver+0.143*side,hub[1],hub[2]-0.047],[driver+0.114*side,hub[1]+0.103,hub[2]-0.072]],14)
    }
  }
  if(midEngine)line(grate,0.017,hub,wheel(0.5))
  finishWheel()
  for(const side of [-1,1]){
    block(grate,[side*0.596,dashLevel-0.039,dashDepth-0.038],[0.122,0.06,0.023])
    for(let rib=0;rib<4;rib++)block(inlet,[side*0.596,dashLevel-0.059+0.014*rib,dashDepth-0.024],[0.111,0.006,0.007])
  }
  if(instrument!=='joined')oval(suede,[driver,dashLevel+0.049,dashDepth-0.042],[0.187,0.091,0.092])
  if(digital){
    if(instrument==='joined'){
      const display=(along,ratio,push=0)=>[driver-0.17+0.689*along,dashLevel+0.147*ratio-0.013,dashDepth+0.034-0.031*ratio+(road===44?0.069:0.014)*(along-0.449)**2+push]
      grid(lens,43,9,display);border(road===51?silver:grate,0.011,display,37,9)
      trim(grate,0.006,ratio=>display(0.479,ratio,0.004),8)
      for(const offset of [0.148,0.343])trim(accent,0.0027,around=>display(offset+0.064*Math.cos(around*4.88-0.832),0.529+0.289*Math.sin(around*4.88-0.832),0.003),28)
      for(let index=0;index<5;index++)grid(index===1?accent:grate,4,3,(along,ratio)=>display(0.521+index*0.093+along*0.067,0.299+ratio*0.383,0.003))
    }else{
      block(lens,[driver,dashLevel+0.038,dashDepth+0.038],[0.292,0.099,0.019])
      trim(accent,0.003,around=>[driver+0.045*Math.cos(around*4.88-0.832),dashLevel+0.034+0.04*Math.sin(around*4.88-0.832),dashDepth+0.051],24)
      const wide=instrument==='wide',stacked=instrument==='stack'
      const span=wide?0.347:0.241,level=wide?dashLevel+0.026:stacked?dashLevel-0.066:dashLevel+0.08,size=wide?0.209:stacked?0.129:0.099
      const depth=dashDepth+(stacked?0.028:-0.058)
      block(grate,[0,level,depth],[span,size,0.039])
      block(lens,[0,level,depth+0.021],[span-0.015,size-0.016,0.006])
      if(stacked){
        block(grate,[0,level-0.139,depth+0.049],[0.222,0.11,0.033]).rotation.x=-0.527
        block(lens,[0,level-0.128,depth+0.064],[0.205,0.094,0.009]).rotation.x=-0.527
        for(const side of [-1,1])trim(white,0.002,angle=>[side*0.066+0.021*Math.cos(2*Math.PI*angle),level-0.121+0.018*Math.sin(2*Math.PI*angle),depth+0.072-0.011*Math.sin(2*Math.PI*angle)],22)
      }
      if(wide)for(let icon=-3;icon<=3;icon++)block(icon===0?accent:grate,[0.042*icon,level-0.073,depth+0.026],[0.022,0.017,0.004])
      if(road===48||road===50){
        block(grate,[center,dashLevel-0.042,dashDepth+0.019],[0.265,0.122,0.022])
        block(lens,[center,dashLevel-0.042,dashDepth+0.033],[0.249,0.102,0.008])
      }
    }
  }else{
    for(const offset of [-1,0,1]){
      const size=offset?0.045:0.063
      const gauge=(around,ratio)=>[driver+0.106*offset+size*ratio*Math.sin(2*Math.PI*around),dashLevel+0.034+size*ratio*Math.cos(2*Math.PI*around),dashDepth+0.054]
      oval(inlet,gauge(0,0),[size,size,0.008]);trim(silver,0.004,around=>gauge(around,1),31)
      for(let mark=-9;mark<=9;mark++){
        const start=gauge(mark/24,0.881),end=gauge(mark/24,mark%3===0?0.71:0.819)
        start[2]+=0.009;end[2]+=0.009;line(white,0.001,start,end)
      }
      const axis=gauge(0,0),needle=gauge(-0.371+offset*0.094,0.764)
      axis[2]+=0.011;needle[2]+=0.011
      if(offset<0)line(accent,0.0017,axis,needle)
      else kit.pointer(accent,axis,0.764*size,0.75,offset?(midEngine?300:rearSeats&&road===undefined?340:240):0)
    }
    if(instrument==='round'){
      oval(lens,[0,dashLevel-0.019,dashDepth+0.011],[0.108,0.108,0.017])
      trim(silver,0.007,angle=>[0.11*Math.sin(2*Math.PI*angle),dashLevel-0.019+0.11*Math.cos(2*Math.PI*angle),dashDepth+0.019],38)
    }else if(rearSeats)block(lens,[0,dashLevel-0.048,dashDepth+0.016],[0.197,0.108,0.027])
  }
  block(carbon,[0,baseLevel+0.047,dashDepth+0.352],[0.162,0.19,0.76])
  block(leather,[0,baseLevel+0.153,dashDepth+0.553],[0.149,0.039,0.292])
  if(instrument==='wide'||road===48||road===51){
    for(const depth of [0.169,0.296]){
      oval(inlet,[0,baseLevel+0.143,dashDepth+depth],[0.049,0.005,0.049])
      trim(silver,0.003,angle=>[0.05*Math.sin(2*Math.PI*angle),baseLevel+0.145,dashDepth+depth+0.05*Math.cos(2*Math.PI*angle)],23)
    }
  }else if(midEngine||road===46||road===55){
    roadShifter(options.config,kit,{base:new T.Vector3(0,baseLevel+.143,dashDepth+.226),leather,seam:accent,finish:road===46?leather:silver,side:midEngine?-1:1})
  }else{
    line(grate,0.013,[0,baseLevel+0.131,dashDepth+0.239],[0,baseLevel+0.246,dashDepth+0.216])
    oval(leather,[0,baseLevel+0.254,dashDepth+0.216],[0.031,0.036,0.031])
  }
  const anchor=roof(1,frontHeader,0,-0.011),mirror=[0,anchor[1]-0.079,anchor[2]-0.057]
  line(black,0.008,anchor,mirror);oval(black,mirror,[0.121,0.035,0.014]);oval(silver,[0,mirror[1],mirror[2]+0.009],[0.113,0.029,0.009])
}
