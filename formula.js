import * as T from 'three'
import {formulaRainLamp,wingRainLamp} from './formula-rain-lamp.js'
import {formulaSensors} from './formula-sensors.js'
import {wingPin,wingSleeve,wingReturnLine} from './formula-wing-joints.js'
import {frontEndplates,rearWingSections,rearWingSupports,w11Endplate} from './formula-wing-packages.js'
import {cameraSaddle,cameraLens} from './formula-camera.js'
import {formulaEngineCover} from './formula-engine-cover.js'
import {beginSteering,coachTools,honeycomb,mirrorMount,revStrip,steel,wave} from './coachkit.js'

export function driverHead(body,center,low,key='helmet'){
  const first=body.children.length
  return ()=>{
    if(low)return
    const head=new T.Group()
    head.position.set(...center)
    for(const part of body.children.slice(first)){
      part.position.sub(head.position)
      head.add(part)
    }
    body.add(head)
    body.userData[key]=head
    return head
  }
}

function gloves({oval,path,grid,trim},shirt,leather,stitch,hand,tilt,side){
  oval(shirt,hand(0.007,0,0.029),[0.036,0.048,0.031]).rotation.x=-Math.atan(tilt)
  const fingertip=(material,tube)=>{
    const {parameters,normals,binormals,tangents}=tube.geometry
    const {path:spine,tubularSegments:end,radialSegments,radius}=parameters
    const center=spine.getPointAt(1),point=new T.Vector3()
    grid(material,radialSegments,5,(around,along)=>{
      const angle=around*2*Math.PI,arc=along*Math.PI/2
      const edge=radius*Math.cos(arc)
      return point.copy(center).addScaledVector(normals[end],-edge*Math.cos(angle))
        .addScaledVector(binormals[end],edge*Math.sin(angle)).addScaledVector(tangents[end],radius*Math.sin(arc)).toArray()
    }).name='glove-tip'
  }
  for(let digit=0;digit<4;digit++){
    const up=0.031-digit*0.019
    const finger=(east,south)=>hand(east,up+0.104*east,south)
    const radius=0.011-digit*0.00048
    const knuckle=path(shirt,radius,[finger(0.018,0.027),finger(0.03,0.005),finger(0.022,-0.021),finger(-0.003,-0.027),finger(-0.016,-0.017)],12)
    fingertip(shirt,knuckle)
    fingertip(leather,path(leather,0.0079,[finger(0.024,-0.016),finger(0.012,-0.027),finger(-0.004,-0.032),finger(-0.016,-0.022)],8))
    const spine=knuckle.geometry.parameters.path,point=new T.Vector3(),tangent=new T.Vector3()
    const outward=new T.Vector3(),across=new T.Vector3(),palmAxis=new T.Vector3(0,1,-tilt).normalize()
    const pad=(along,ratio,lift=0)=>{
      const at=.124+.357*along
      spine.getPointAt(at,point);spine.getTangentAt(at,tangent)
      outward.crossVectors(tangent,palmAxis).normalize().multiplyScalar(side)
      across.crossVectors(outward,tangent).normalize().multiplyScalar(side)
      const angle=(ratio*2-1)*(.42+.39*wave(along))
      const height=radius-.00055+.00244*wave(along)**.53*(.5+.5*wave(ratio))+lift
      return point.addScaledVector(outward,height*Math.cos(angle)).addScaledVector(across,height*Math.sin(angle)).toArray()
    }
    grid(leather,10,6,pad).name='glove-pad'
    trim(stitch,.00085,along=>pad(along,.36,.00033),10)
  }
  fingertip(shirt,path(shirt,0.014,[hand(-0.013,-0.018,0.034),hand(-0.026,0.006,0.017),hand(-0.021,0.037,0.005)],11))
  path(stitch,.001,[hand(-.025,-.013,.035),hand(-.039,.005,.017),hand(-.037,.025,.007),hand(-.034,.037,.005)],10)
  path(stitch,0.0025,[hand(0.029,0.025,0.047),hand(0.012,0.006,0.06),hand(-0.008,-0.007,0.056)],10)
}

export function drivingSuit(body,{shoulder,reach,tilt,fabric,stitch,low,road=false,lap}){
  const first=body.children.length
  const tools=coachTools({parent:body,low}),{oval,grid,trim}=tools
  const [level,depth,center=0]=shoulder
  const shirt=steel(fabric,0.026,0.796),leather=steel(0x22232b,0.086,0.627)
  oval(shirt,[center,level-0.069,depth],[0.168,0.148,0.094]).rotation.x=0.319
  oval(leather,[center,level+0.041,depth],[0.091,0.064,0.081])
  if(road){
    const hip=lap??level-0.276,torso=level-hip
    oval(shirt,[center,level-0.5*torso-0.078,depth-0.041],[0.148,0.5*torso+0.023,0.096]).rotation.x=0.218
    for(const side of [-1,1]){
      oval(shirt,[center+side*0.084,hip,depth-0.197],[0.077,0.074,0.225]).rotation.x=0.081
      oval(shirt,[center+side*0.097,hip-0.086,depth-0.439],[0.068,0.067,0.183]).rotation.x=-0.657
    }
  }
  for(const side of [-1,1]){
    oval(shirt,[center+side*0.125,level-0.018,depth],[0.062,0.066,0.071])
    if(low||road)continue
    const strap=(along,ratio)=>[center+side*(0.098+0.042*along-0.055*ratio),level+0.042-0.152*ratio,depth-0.051-0.066*wave(0.57*ratio)]
    grid(leather,6,12,strap)
    for(const edge of [0.1,0.9])trim(stitch,0.0012,ratio=>strap(edge,ratio),12)
  }
  if(low)return
  if(body.userData.bonnet)body.userData.bonnet.suit=fabric
  const torso=new T.Group()
  torso.add(...body.children.slice(first))
  body.add(torso)
  body.userData.driverTorso=torso
  const steering=body.userData.steeringWheel
  const wheel=new T.Group()
  body.add(wheel)
  wheel.position.copy(steering.position)
  body.userData.grip=wheel
  const turn=body.userData.setSteering,axis=new T.Vector3(0,tilt,1).normalize()
  body.userData.setSteering=angle=>{
    turn(angle)
    if(road)wheel.quaternion.setFromAxisAngle(axis,1.383*Math.tanh(angle/1.383))
    else wheel.quaternion.copy(steering.quaternion)
  }
  const finishGloves=beginSteering(body,undefined,tilt,wheel)
  const shift=body.userData.shiftLever
  const arms=[]
  for(const side of [-1,1]){
    const hand=(east,up,south)=>[wheel.position.x+side*(reach+east),wheel.position.y+up+south*tilt,wheel.position.z+south-up*tilt]
    const start=body.children.length
    gloves(tools,shirt,leather,stitch,hand,tilt,side)
    const wrist=new T.Vector3(...hand(0.003,-0.012,0.044)).sub(wheel.position)
    if(shift&&side===shift.side){
      const palm=new T.Group(),rest=new T.Vector3(...hand(0,0,0))
      for(const part of body.children.slice(start)){
        part.position.sub(rest)
        palm.add(part)
      }
      wheel.add(palm);rest.sub(wheel.position)
      const offset=wrist.clone().sub(rest),target=new T.Vector3()
      const hold=new T.Quaternion().setFromEuler(new T.Euler(-.46,-.39*side,.08*side))
      const inverse=new T.Quaternion()
      shift.palm=palm
      shift.moveWrist=()=>{
        inverse.copy(wheel.quaternion).invert()
        target.copy(shift.knob)
        target.sub(wheel.position).applyQuaternion(inverse)
        palm.position.lerpVectors(rest,target,shift.weight)
        palm.position.z+=.047*4*shift.weight*(1-shift.weight)
        palm.quaternion.identity().slerp(inverse.multiply(hold),shift.weight)
        wrist.copy(offset).applyQuaternion(palm.quaternion).add(palm.position)
      }
    }
    const anchor=new T.Vector3(center+side*0.131,level-0.021,depth)
    arms.push({side,wrist,anchor,elbow:new T.Vector3()})
  }
  finishGloves()
  const forearmDirection=new T.Vector3(),bendDirection=new T.Vector3()
  let reachLimit=0.49
  if(road)for(const {anchor,wrist} of arms){
    for(let sample=-16;sample<=16;sample++){
      forearmDirection.copy(wrist).applyAxisAngle(axis,sample*1.383/16).add(wheel.position)
      reachLimit=Math.max(reachLimit,forearmDirection.distanceTo(anchor)+0.012)
    }
  }
  const upper=reachLimit*0.513,lower=reachLimit-upper
  const fabricCuff=shirt.clone()
  fabricCuff.vertexColors=true;fabricCuff.color.setHex(0xffffff)
  const sleeve=forearm=>{
    const divisions=forearm?48:29
    const profile=[[.704,.034],[.716,.037],[.726,.038],[.738,.037],[.757,.037],[.787,.036],[.798,.035],[.808,.033],[.818,.033],[.826,.036],[.839,.037],[.847,.037],[.856,.035],[.904,.034],[.918,.035],[.927,.035],[.936,.033],[.957,.032],[.984,.029],[1,.025]]
    const mesh=grid(forearm?fabricCuff:shirt,24,divisions,(along,ratio)=>{
      const angle=along*Math.PI*2
      if(forearm&&ratio>.59){
        const [up,size]=profile[Math.round(ratio*divisions)-29]
        const radius=size+.00076*Math.cos(angle*8+up*11)
        return [radius*Math.cos(angle),up,radius*Math.sin(angle)]
      }
      const up=forearm?ratio*1.17:ratio
      const size=forearm?.045-.016*up:.05-.006*up
      const fold=.003*Math.sin(1.2*Math.cos(angle)+up*38)*(forearm?up:1-up)
      const radius=(size+fold)*(.768+.232*Math.min(1,11*wave(up)))
      return [radius*Math.cos(angle),up,radius*Math.sin(angle)]
    })
    if(forearm){
      const geometry=mesh.geometry
      const colors=new T.BufferAttribute(new Uint8Array(geometry.attributes.position.count*3),3,true)
      const stride=geometry.userData.gridColumns
      const end=colors.count-stride,indices=Array.from(geometry.index.array)
      for(let column=1;column<stride-2;column++)indices.push(end,end+column+1,end+column)
      geometry.setIndex(indices)
      for(let index=0;index<colors.count;index++){
        const row=Math.floor(index/stride)
        const color=[31,32,44].includes(row)?stitch.color:row>=38&&row<=45?leather.color:shirt.color
        colors.setXYZ(index,color.r,color.g,color.b)
      }
      geometry.setAttribute('color',colors)
    }
    return mesh
  }
  for(const arm of arms){
    const pieces=[sleeve(false),sleeve(true),oval(shirt,[0,0,0],[0.043,0.044,0.042])]
    const group=new T.Group()
    group.add(...pieces)
    body.add(group)
    arm.pieces=pieces
  }
  const up=new T.Vector3(0,1,0),direction=new T.Vector3(),wrist=new T.Vector3()
  const stretch=(part,base,end)=>{
    part.position.copy(base)
    part.scale.y=direction.subVectors(end,base).length()
    part.quaternion.setFromUnitVectors(up,direction.normalize())
  }
  body.userData.driverArms={arms,update(){
    shift?.moveWrist()
    for(const {anchor,elbow,side,wrist:local,pieces} of arms){
      wrist.copy(local).applyQuaternion(wheel.quaternion).add(wheel.position)
      if(road){
        const span=forearmDirection.subVectors(wrist,anchor).length()
        forearmDirection.normalize()
        const projection=(span*span+upper*upper-lower*lower)/(2*span)
        const bend=Math.sqrt(Math.max(0,upper*upper-projection*projection))
        bendDirection.set(side*0.314,-1,0)
        bendDirection.addScaledVector(forearmDirection,-bendDirection.dot(forearmDirection)).normalize()
        elbow.copy(anchor).addScaledVector(forearmDirection,projection).addScaledVector(bendDirection,bend)
      }else{
        elbow.lerpVectors(anchor,wrist,0.425)
        elbow.y-=Math.max(0.049,0.153-0.398*(wrist.distanceTo(anchor)-0.205))
        elbow.x=center+side*Math.min(0.158,Math.abs(elbow.x-center)+0.033)
      }
      stretch(pieces[0],anchor,elbow)
      stretch(pieces[1],elbow,wrist)
      pieces[2].position.copy(elbow)
    }
  }}
  body.userData.driverArms.update()
  const driver=new T.Group()
  driver.add(torso,wheel,...arms.map(arm=>arm.pieces[0].parent))
  if(body.userData.helmet)driver.add(body.userData.helmet)
  body.add(driver)
  body.userData.driver=driver
}

function driveSleeves(material){
  const boot=0x29292c,clamp=0xa8a9a4,shaft=0x56575a,hub=0x73716f
  const profile=[
    [-.5,1.45,hub],[-.466,1.78,hub],[-.397,1.78,hub],[-.39,1.73,boot],
    [-.382,1.76,clamp],[-.372,1.76,clamp],[-.369,1.68,boot],
    [-.352,1.42,boot],[-.341,1.68,boot],[-.327,1.36,boot],[-.315,1.56,boot],
    [-.301,1.24,boot],[-.29,1.44,boot],[-.275,1.13,boot],[-.268,1.14,clamp],
    [-.256,1.14,clamp],[-.248,1,shaft]
  ]
  const sections=profile.concat(profile.slice().reverse().map(([station,radius,tint])=>[-station,radius,tint]))
  const geometry=new T.LatheGeometry(sections.map(([station,radius])=>new T.Vector2(radius,station)),16)
  const colors=new T.BufferAttribute(new Uint8Array(geometry.attributes.position.count*3),3,true)
  const palette=sections.map(section=>new T.Color(section[2]))
  for(let index=0;index<colors.count;index++){
    const color=palette[index%palette.length]
    colors.setXYZ(index,color.r,color.g,color.b)
  }
  geometry.deleteAttribute('uv')
  geometry.setAttribute('color',colors)
  const finish=material.clone()
  finish.color.setHex(0xffffff)
  finish.roughness=.41
  finish.vertexColors=true
  return new T.InstancedMesh(geometry,finish,2)
}

export function articulatedSuspension(body,car,metal){
  const frame=new T.Group(),uprights=[],links=[],followers=[]
  const wheels=body.parent?.children.filter(node=>node.userData.brakeFit)
  const geometry=new T.CylinderGeometry(1,1,1,16)
  const carbon=new T.InstancedMesh(geometry,metal.carbon,16)
  const struts=new T.InstancedMesh(geometry,metal.black,8)
  const drives=[1,2,4].includes(car.id)?driveSleeves(metal.titanium):new T.InstancedMesh(geometry,metal.titanium,car.drive==='AWD'?4:2)
  for(const instance of [carbon,struts,drives]){
    instance.instanceMatrix.setUsage(T.DynamicDrawUsage)
    instance.frustumCulled=false
    instance.count=0
    frame.add(instance)
  }
  body.add(frame)
  const inverse=new T.Matrix4(),target=new T.Vector3(),axis=new T.Vector3(),midpoint=new T.Vector3()
  const across=new T.Vector3(),normal=new T.Vector3(),matrix=new T.Matrix4(),depth=new T.Vector3(0,0,1)
  function update(wheels){
    body.updateMatrix()
    inverse.copy(body.matrix).invert()
    for(const {index,pivot} of wheels){
      pivot.updateMatrix()
      uprightPose(index,pivot.matrix)
    }
    for(const {start,relative,upright,thickness,chord,instance,index} of links){
      target.copy(relative).applyMatrix4(upright.matrix)
      midpoint.lerpVectors(start,target,0.5)
      axis.subVectors(target,start)
      const length=axis.length()
      axis.normalize()
      across.crossVectors(depth,axis).normalize()
      normal.crossVectors(across,axis).multiplyScalar(chord)
      matrix.makeBasis(across.multiplyScalar(thickness),axis.multiplyScalar(length),normal)
      matrix.setPosition(midpoint)
      instance.setMatrixAt(index,matrix)
    }
    for(const instance of [carbon,struts,drives])instance.instanceMatrix.needsUpdate=true
    for(const follow of followers)follow()
  }
  function uprightPose(index,wheelMatrix){
    const upright=uprights[index]
    upright.matrix.multiplyMatrices(inverse,wheelMatrix)
    upright.matrixWorldNeedsUpdate=true
  }
  function corner(side,end){
    const index=(end>0?2:0)+(side>0?1:0)
    const [track,,radius]=car.wheels[end<0?0:1]
    const center=new T.Vector3(side*track/2,radius,end*car.base/2)
    const upright=new T.Group()
    upright.matrixAutoUpdate=false
    upright.matrix.makeTranslation(center.x,center.y,center.z)
    frame.add(upright)
    uprights[index]=upright
    function attach(material,from,to,thickness,chord=thickness){
      const instance=material===metal.carbon?carbon:material===metal.black?struts:drives
      const link={instance,index:instance.count++,start:new T.Vector3(...from),relative:new T.Vector3(...to).sub(center),upright,thickness,chord}
      links.push(link)
      if(end<0&&body.userData.bonnet)body.userData.bonnet.frontSuspension[index].push({start:link.start,relative:link.relative,thickness,chord,rod:material===metal.black})
    }
    const first=body.children.length
    function bearing(edge,classic=false){
      const wheel=wheels?.find(node=>Math.abs(node.position.x-center.x)<.001&&Math.abs(node.position.z-center.z)<.001)
      const brake=wheel?.userData.brakeFit
      const back=brake?brake.plane-brake.thickness-(classic?.018:.052):classic?-.037:0
      const span=track*.5+back-edge
      const section=[
        [classic?.023:.026,-.011],[.039,-.011],[.045,-.005],[.045,.012],
        [.052,.016],[.052,.022],[.045,.024],[.037,.036],[.032,span-.013],
        [.035,span-.009],[.035,span-.001],[.03,span+.001],[.018,span+.001]
      ]
      const profile=section.map(([radius,distance])=>new T.Vector2(radius,distance))
      const casing=new T.Mesh(new T.LatheGeometry(profile,20),metal.titanium)
      casing.rotation.z=-side*Math.PI/2
      casing.position.set(side*edge,radius,center.z)
      casing.name='upright-bearing'
      body.add(casing)
    }
    function finish(){
      for(const mesh of body.children.slice(first)){
        mesh.position.sub(center)
        upright.add(mesh)
      }
    }
    function flex(anchor,endpoint,inside,ratio,draw){
      const first=body.children.length
      draw()
      const assembly=new T.Group()
      assembly.matrixAutoUpdate=false
      for(const mesh of body.children.slice(first))assembly.add(mesh)
      frame.add(assembly)
      const start=new T.Vector3(...anchor),socket=new T.Vector3(...inside),pin=new T.Vector3(...endpoint)
      const relative=pin.clone().sub(center),rest=socket.clone().lerp(pin,ratio).sub(start)
      const length=rest.length(),restAxis=rest.normalize(),rotation=new T.Quaternion(),scale=new T.Vector3(1,1,1)
      const local=new T.Matrix4().makeTranslation(-start.x,-start.y,-start.z)
      const stretch=new T.Matrix4(),direction=new T.Vector3()
      const {x:east,y:up,z:south}=restAxis
      followers.push(()=>{
        direction.copy(relative).applyMatrix4(upright.matrix).lerp(socket,1-ratio).sub(start)
        const extension=direction.length()/length-1
        rotation.setFromUnitVectors(restAxis,direction.normalize())
        stretch.set(
          1+east*east*extension,east*up*extension,east*south*extension,0,
          up*east*extension,1+up*up*extension,up*south*extension,0,
          south*east*extension,south*up*extension,1+south*south*extension,0,
          0,0,0,1
        )
        assembly.matrix.compose(start,rotation,scale).multiply(stretch).multiply(local)
        assembly.matrixWorldNeedsUpdate=true
      })
    }
    return {attach,finish,flex,bearing}
  }
  body.userData.suspension={uprights,update,frame}
  if(body.userData.bonnet){
    body.userData.bonnet.frontSuspension=[[],[]]
    body.userData.bonnet.frontUprights=uprights
  }
  return corner
}

export function formulaNumber(id,monocoque,grid,ink,frontOnly=false){
  const numbers=id===1?'1':id===2?'16':'44'
  const numerals={'1':'012024 0444','4':'300343 3034','6':'40100103143443321203'}
  for(const [index,digit] of [...numbers].entries()){
    for(const path of numerals[digit].split(' '))for(let offset=0;offset<path.length-2;offset+=2){
      const [left,top,right,bottom]=[...path.slice(offset,offset+4)].map(Number)
      const horizontal=right-left,vertical=bottom-top,magnitude=Math.hypot(horizontal,vertical)
      for(const surface of frontOnly?[0]:[-1,0,1])grid(ink,2,10,(across,along)=>{
        const distance=(across-0.5)*1.08/magnitude,travel=along+(along-0.5)*0.75/magnitude
        const column=left+horizontal*travel-distance*vertical-2+(index+0.5-numbers.length/2)*6
        const row=top+vertical*travel+distance*horizontal
        if(surface)return [surface*0.013,0.819-row*0.025,1.192-surface*column*0.025+row*0.007]
        const [east,up,south]=monocoque(0.25+column*0.009,0.213+row*0.019)
        return [east,up+0.004,south]
      })
    }
  }
}

// A copied rival needs its own motion state. The two pivots are stored in
// chassis space on the template, so another car opening DRS cannot alter them.
export function bindRivalFormulaWing(body){
  const hinge=body.getObjectByName('formula-drs-hinge')
  const actuator=body.getObjectByName('formula-drs-actuator')
  const {mount,eye,legacy}=hinge.userData
  bindWingMotion(body,hinge,actuator,new T.Vector3(...mount),new T.Vector3(...eye),legacy)
}

function bindWingMotion(body,hinge,movingParts,wingMount,eye,legacy,moveReturnLine){
  const [ram,socket]=movingParts.children
  const localEye=eye.clone().sub(hinge.position),axis=new T.Vector3(),vertical=new T.Vector3(0,1,0)
  const restLength=eye.distanceTo(wingMount)
  let lastTrim=NaN
  const update=trim=>{
    trim=T.MathUtils.clamp(trim,0,1)
    if(trim===lastTrim)return
    lastTrim=trim
    hinge.rotation.x=trim*(legacy?0.316:0.309)
    axis.copy(localEye).applyQuaternion(hinge.quaternion).add(hinge.position).sub(wingMount)
    ram.position.copy(wingMount).addScaledVector(axis,0.5)
    ram.scale.y=axis.length()/restLength
    ram.quaternion.setFromUnitVectors(vertical,axis.normalize())
    socket.position.copy(wingMount).addScaledVector(axis,0.039)
    socket.scale.y=0.078/restLength
    socket.quaternion.copy(ram.quaternion)
    moveReturnLine?.(axis)
  }
  body.userData.formulaWing={hinge,ram,socket,update}
  update(0)
}

export function formulaCar(body,car,paint,black,glass,stripe,red,low){
  const legacy=car.id===4,italia=car.id===2,bull=car.id===1
  const color=(value,metalness=0.28,roughness=0.25)=>new T.MeshStandardMaterial({color:value,metalness,roughness,side:T.DoubleSide})
  const carbon=color(0x1e232c,0.52,0.37),titanium=color(0xa6b0b6,0.8,0.225)
  const graphic=color(bull?0xef253b:italia?0xffce1c:0x00fbd4),white=color(0xf7f8fa)
  const accent=legacy?paint:bull?stripe:graphic,shell=legacy?carbon:paint
  const place=(geometry,material,center=[0,0,0])=>{
    const mesh=new T.Mesh(geometry,material)
    mesh.position.set(...center)
    body.add(mesh)
    return mesh
  }
  const block=(material,center,size)=>place(new T.BoxGeometry(...size),material,center)
  const bulb=(material,center,radii)=>place(new T.SphereGeometry(1,low?10:24,low?6:16),material,center).scale.set(...radii)
  const tube=(material,radius,points)=>{
    const path=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
    return place(new T.TubeGeometry(path,(points.length-1)*(low?2:5),radius,low?5:10),material)
  }
  const rod=(material,start,end,thickness,chord=thickness)=>{
    const from=new T.Vector3(...start),to=new T.Vector3(...end),axis=to.clone().sub(from)
    const mesh=place(new T.CylinderGeometry(thickness,thickness,axis.length(),low?5:12),material,from.lerp(to,0.5).toArray())
    const width=new T.Vector3(0,0,1).cross(axis).normalize()
    if(width.lengthSq()<0.01)width.set(1,0,0)
    axis.normalize()
    mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(width,axis,width.clone().cross(axis)))
    mesh.scale.z=chord/thickness
    return mesh
  }
  function grid(material,across,along,sample,wrap=false){
    const columns=across+(wrap?0:1),count=columns*(along+1)
    const vertices=new Float32Array(count*3)
    const indices=count>65535?new Uint32Array(across*along*6):new Uint16Array(across*along*6)
    let face=0
    for(let row=0;row<=along;row++)for(let column=0;column<columns;column++){
      const left=row*columns+column,point=sample(column/across,row/along)
      vertices[3*left]=point[0]
      vertices[3*left+1]=point[1]
      vertices[3*left+2]=point[2]
      if(row<along&&column<across){
        const right=row*columns+(column+1)%columns
        indices[face++]=left;indices[face++]=right;indices[face++]=left+columns
        indices[face++]=right;indices[face++]=right+columns;indices[face++]=left+columns
      }
    }
    const geometry=new T.BufferGeometry()
    geometry.userData.gridColumns=columns
    geometry.setAttribute('position',new T.BufferAttribute(vertices,3))
    geometry.setIndex(new T.BufferAttribute(indices,1))
    geometry.computeVertexNormals()
    return place(geometry,material)
  }
  // A loft reuses the same immutable cross-section for every column in a
  // row. Keep only the last interpolation, local to this car.
  let lastRows,lastStation,lastSection
  function section(rows,progress){
    if(rows===lastRows&&progress===lastStation)return lastSection
    lastRows=rows;lastStation=progress
    const position=progress*(rows.length-1),index=Math.min(Math.floor(position),rows.length-2),weight=position-index
    const before=rows[Math.max(0,index-1)],start=rows[index],end=rows[index+1],after=rows[Math.min(index+2,rows.length-1)]
    return lastSection=start.map((value,key)=>{
      const span=end[key]-value
      const first=(end[key]-before[key])*0.5,last=(after[key]-value)*0.5
      const offset=weight*(first+weight*(3*span-2*first-last+weight*(first+last-2*span)))
      return value+T.MathUtils.clamp(offset,Math.min(0,span),Math.max(0,span))
    })
  }
  function loft(material,rows,power=0.7,side=1,name='',first=0,sections=low?12:40,draw){
    const signed=value=>Math.sign(value)*Math.abs(value)**power
    const profile=(fraction,progress)=>{
      const [south,width,bottom,top,center=0,undercut=0]=section(rows,progress)
      const angle=fraction*Math.PI*2,vertical=signed(Math.sin(angle))
      return [side*(center+width*signed(Math.cos(angle))*(1+vertical*undercut)),bottom+(top-bottom)*(vertical+1)*0.5,south]
    }
    const steps=rows.length-1
    if(draw)draw(profile,sections,(steps-first)*4)
    else grid(material,sections,(steps-first)*(low?1:4),(around,along)=>profile(around,T.MathUtils.lerp(first/steps,1,along)),true).name=name
    return profile
  }
  function panel(material,east,contour,thickness=0.012){
    const shape=new T.Shape(contour.map(([south,up])=>new T.Vector2(-south,up)))
    const geometry=new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false})
    geometry.rotateY(Math.PI/2)
    return place(geometry,material,[east-thickness*0.5,0,0])
  }
  function wingSkin([south,up,chord,rise,thickness,camber],fraction,face){
    const skin=face*2*Math.sqrt(fraction*(1-fraction))*thickness*(1.35-fraction)
    return [south+chord*fraction,up+rise*fraction-camber*Math.sin(Math.PI*fraction)+skin]
  }
  function wing(material,span,curve,stations=low?12:52){
    let profile
    return grid(material,low?10:28,stations,(angle,station)=>{
      const lateral=station*2-1,fraction=(1-Math.cos(angle*2*Math.PI))*0.5
      if(angle===0)profile=curve(Math.abs(lateral))
      const [south,up]=wingSkin(profile,fraction,angle<0.5?1:-1)
      return [lateral*span,up,south]
    },true)
  }
  const nose=car.length/2,axle=car.base/2
  const noseWidth=legacy?0.062:italia?0.085:0.096
  const chassisSections=[
    [-nose+0.028,0.007,0.14,0.151],[-nose+0.055,noseWidth*0.71,0.105,0.194],[-nose+0.122,noseWidth,0.096,0.23],
    [-2.393,noseWidth+0.023,0.139,0.279],[-2.07,0.149,0.196,0.367],[-axle,0.173,0.208,0.45],
    [-1.46,0.202,0.195,0.51],[-1.175,0.243,0.137,0.561],[-0.86,0.273,0.068,0.602],
    [-0.52,0.292,0.057,0.607],[-0.235,0.313,0.055,0.527],[0.18,0.316,0.055,0.547],
    [0.413,0.318,0.063,0.64],[0.821,0.29,0.066,0.551],[1.212,0.225,0.08,0.436],
    [1.697,0.149,0.147,0.412],[2.18,0.119,0.179,0.392],[2.338,0.065,0.212,0.335],[2.37,0.001,0.25,0.29]
  ]
  const monocoque=loft(shell,chassisSections,0.63)
  if(!low)body.userData.bonnet={monocoque,coaming:{}}
  if(bull)grid(accent,24,18,(arc,progress)=>{
    const [east,up,south]=monocoque(arc,progress*0.146)
    return [east*1.023,up+0.003,south-0.004]
  },true)
  for(const side of [-1,1]){
    grid(accent,3,low?10:55,(fraction,progress)=>{
      const [east,up,south]=monocoque(0.25+side*(0.095+fraction*0.014),0.104+progress*0.39)
      return [east*1.008,up+0.002,south]
    })
  }
  const setbacks=legacy?[0,0.109,0.181,0.253,0.325]:[0,0.117,0.213,0.309]
  const chords=legacy?[0.141,0.092,0.092,0.092,0.091]:[0.149,0.117,0.117,0.105]
  const frontSpan=0.982
  const corner=low?null:articulatedSuspension(body,car,{carbon,black,titanium})
  const frontSections=setbacks.map((setback,layer)=>{
    const level=layer/(setbacks.length-1)
    const profile=extent=>{
      const crest=Math.sin(extent*Math.PI),shoulder=Math.exp(-(((extent-(legacy?0.71:italia?0.62:0.57))/0.13)**2))
      const sweep=0.118*extent**1.8+(italia?0.054:legacy?0.027:0.038)*crest
      // Keep SF-24's HD tape on its original sections. W11 carries more
      // height inboard of the tip, while RB19 flattens near the endplate.
      const lift=(bull?.026:.041)*crest+.019*extent+(legacy?.022:bull?-.009:0)*Math.sin(Math.PI*extent**2)**2
      const twist=1-extent**3*(italia?0.46:legacy?0.31:0.39)+(bull?0.12:legacy?0.08:0.04)*shoulder
      const tip=extent**6,cutback=level*tip*(italia?0.032:legacy?0.004:0.016)
      const chord=chords[layer]+level*(0.007*shoulder-0.004*tip)
      const rise=(layer===0?0.029:legacy?0.027:0.036)*twist
      return [-nose+setback+sweep-cutback,0.075+lift+0.163*level*twist,chord,rise,(layer===0?0.011:0.0058)*(1-0.24*tip),layer===0?0.009:0.005]
    }
    const foil=wing(layer===0?carbon:level===1?shell:black,frontSpan,profile,low?16:48)
    foil.name='front-foil'
    return profile
  })
  const wingTools={grid,panel,tube,wingSkin,low,carbon,black,shell,accent}
  frontEndplates(car.id,nose,wingTools)
  function gapBrackets(side,extent){
    const east=side*extent*frontSpan
    for(let layer=1;layer<frontSections.length;layer++){
      const lower=frontSections[layer-1](extent),upper=frontSections[layer](extent)
      const foot=wingSkin(lower,0.885,1),head=wingSkin(upper,0.154,-1)
      const link=panel(carbon,east,[[foot[0]-0.008,foot[1]-0.003],[foot[0]+0.007,foot[1]-0.003],[head[0]+0.009,head[1]+0.003],[head[0]-0.005,head[1]+0.003]],0.004)
      link.name='front-foil-link'
      if(extent!==0.25)continue
      const adjuster=wingSkin(upper,0.154,1)
      rod(titanium,[east,foot[1]-0.001,foot[0]],[east,adjuster[1]+0.004,adjuster[0]],0.0024)
      rod(carbon,[east,adjuster[1]-0.001,adjuster[0]],[east,adjuster[1]+0.003,adjuster[0]],0.0065)
      rod(titanium,[east,adjuster[1]+0.003,adjuster[0]],[east,adjuster[1]+0.006,adjuster[0]],0.0039)
    }
  }
  for(const side of [-1,1]){
    if(!low){
      for(const extent of [0.25,0.5,0.75])gapBrackets(side,extent)
      for(const profile of frontSections){
        const [south,up]=wingSkin(profile(1),0.62,0)
        rod(carbon,[side*0.986,up,south],[side*0.99,up,south],0.0075)
        rod(titanium,[side*0.99,up,south],[side*0.992,up,south],0.0035)
      }
      const lip=frontSections.at(-1)
      tube(accent,0.0028,Array.from({length:22},(_,index)=>{
        const extent=0.125+index/24
        const [south,up]=wingSkin(lip(extent),0.968,1)
        return [side*extent*frontSpan,up+0.0008,south]
      }))
    }
    for(const end of [-1,1]){
      const hub=end*axle,[track,width,radius]=car.wheels[end<0?0:1],edge=(track-width)*0.5+0.017
      const upright=corner?.(side,end),attach=upright?.attach??rod
      const drop=radius-0.36,front=end<0,mounts=[]
      function mount(material,station,arc,joint,thickness,chord){
        const [east,up,south]=monocoque(arc,station/(chassisSections.length-1))
        const start=[side*(east-(low?.024:.01)),up,south]
        if(!low)mounts.push({start,joint,thickness,chord})
        attach(material,start,joint,thickness,chord)
      }
      for(const layer of [0,1]){
        const height=(layer?0.451:0.218)+drop
        for(const shift of [-1,1]){
          const joint=[side*edge,height,hub+shift*0.031]
          const station=front?5+shift*(layer?.79:1.04):15.18+shift*(layer?.54:.7)
          const arc=layer?(front&&shift>0?(bull?.026:.057):.112):-.102
          mount(carbon,station,arc,joint,.013,.039)
          if(!low)bulb(titanium,joint,[0.023,0.019,0.023])
        }
      }
      const pull=front===bull,rockerReach=low?.024:front?.051:.075
      const rockerEnd=[side*(edge-rockerReach),(pull?.373:.29)+drop,hub+(pull?.133:.059)]
      mount(black,front?5.47:15.52,pull?-.105:.129,rockerEnd,.014,.027)
      const trackEnd=low?[side*edge,radius-.033,hub-.116]:[side*(edge-.038),radius-.061,hub-.116]
      mount(black,front?4.54:14.91,front?.012:.051,trackEnd,.011,.022)
      if(end>0)attach(titanium,[side*0.096,0.333,hub],[side*edge,radius,hub],0.023)
      bulb(black,[side*edge,radius,hub],[0.057,0.151,0.142])
      if(!low){
        upright.bearing(edge)
        panel(carbon,side*(edge-0.026),[[hub-0.185,0.249],[hub-0.155,0.446],[hub-0.065,0.519],[hub+0.097,0.469],[hub+0.181,0.308],[hub+0.129,0.198],[hub-0.097,0.185]].map(([depth,level])=>[depth,level+drop]))
        const eye=offset=>[rockerEnd[0],rockerEnd[1],rockerEnd[2]+offset]
        for(const offset of [-.027,.027]){
          const base=[side*(edge-.026),rockerEnd[1]+(pull?-.018:.018),rockerEnd[2]+offset-.01]
          rod(carbon,base,eye(offset),.012,.005).name='rocker-fork'
        }
        rod(titanium,eye(-.035),eye(.035),.008).name='rocker-pin'
        rod(titanium,eye(.033),eye(.039),.011).name='rocker-cap'
        for(const offset of [-.016,.016]){
          const seat=[side*(edge-.025),trackEnd[1]+offset,trackEnd[2]+.019]
          const fork=[trackEnd[0],trackEnd[1]+offset,trackEnd[2]]
          rod(carbon,seat,fork,.005,.011).name='track-rod-fork'
        }
        const pin=offset=>[trackEnd[0],trackEnd[1]+offset,trackEnd[2]]
        rod(titanium,pin(-.023),pin(.023),.006).name='track-rod-pin'
        rod(titanium,pin(-.026),pin(-.021),.009).name='track-rod-cap'
        const scoop=(around,along,offset=0)=>{
          const angle=around*Math.PI*2
          const across=Math.sign(Math.cos(angle))*Math.abs(Math.cos(angle))**0.64
          const vertical=Math.sign(Math.sin(angle))*Math.abs(Math.sin(angle))**0.64
          const span=(end<0?0.036:0.029)*(1+0.13*vertical)
          return [side*(edge-0.072+0.034*along**2+(span+offset)*across),radius+0.026+0.021*along+(0.051+0.013*along+offset)*vertical,hub-0.183+0.121*along+0.011*vertical**2]
        }
        grid(carbon,36,14,scoop,true)
        const throat=(around,along)=>scoop(around,along*.51,-.005)
        grid(black,36,9,throat,true).name='brake-duct-liner'
        grid(carbon,36,4,(around,across)=>scoop(around,0,-0.005*across),true)
        grid(black,36,7,(around,scale)=>{
          const point=scoop(around,0.51,-0.005)
          return [T.MathUtils.lerp(side*(edge-0.063),point[0],scale),T.MathUtils.lerp(radius+0.037,point[1],scale),point[2]]
        },true)
        for(const marker of [-2,0,2]){
          const divider=(across,along)=>{
            const station=(1+along*8)/9
            const left=throat((18-marker)/36,station)
            const right=throat((36+marker)%36/36,station)
            return [T.MathUtils.lerp(left[0],right[0],across),left[1],left[2]]
          }
          grid(carbon,1,8,divider).name='brake-duct-divider'
          rod(carbon,divider(0,0),divider(1,0),.0011).name='brake-duct-lip'
        }
        for(const height of [-0.068,0.068]){
          const bolt=[side*(edge-0.032),radius+height,hub+0.064]
          rod(titanium,bolt,[bolt[0]-side*0.008,bolt[1],bolt[2]],0.009)
          rod(black,[bolt[0]-side*0.008,bolt[1],bolt[2]],[bolt[0]-side*0.01,bolt[1],bolt[2]],0.004)
        }
        for(let vane=0;vane<(end<0?2:4);vane++){
          const spacing=front||pull?.021:.015
          grid(carbon,11,17,(across,along)=>[side*(edge-0.023-(0.032+0.041*Math.sin(Math.PI*along))*across),radius-0.153+vane*spacing+0.036*along**2+0.014*across**3,hub-0.041+along*0.172+0.035*across])
        }
        if(end<0&&!legacy){
          const inside=(track-width)*.5
          const crown=(around,across,offset=0)=>{
            const angle=(italia?-.293:-.324)+(italia?.683:.721)*around+.046*across
            const reach=radius+.031+.003*Math.sin(Math.PI*around)+.006*across+offset
            const chord=.061+.046*Math.sin(Math.PI*around)**.81
            return [side*(inside-.026+chord*across),radius+reach*Math.cos(angle),hub+reach*Math.sin(angle)]
          }
          const support=(along,rise,offset=0)=>{
            const point=crown(.039+.922*along,0)
            const root=[side*(inside-.026),radius+.121-.044*(along-.5)**2,hub-.066+.117*along]
            const blend=point.map((value,index)=>T.MathUtils.lerp(root[index],value,rise))
            blend[0]+=side*(offset-.012*Math.sin(Math.PI*rise))
            return blend
          }
          for(const offset of [0,-.003]){
            grid(carbon,32,8,(along,across)=>crown(along,across,offset)).name='wheel-deflector'
            grid(carbon,28,10,(along,rise)=>support(along,rise,offset)).name='wheel-deflector'
          }
          for(const boundary of [0,1]){
            grid(carbon,32,2,(along,depth)=>crown(along,boundary,-.003*depth)).name='wheel-deflector'
            grid(carbon,8,2,(across,depth)=>crown(boundary,across,-.003*depth)).name='wheel-deflector'
            grid(carbon,10,2,(rise,depth)=>support(boundary,rise,-.003*depth)).name='wheel-deflector'
            tube(black,.0032,Array.from({length:11},(_,index)=>support(boundary,index/10))).name='wheel-deflector'
          }
          for(const extent of [.211,.784]){
            const [east,up,south]=support(extent,.061)
            rod(carbon,[side*(edge-.026),up-.019,south],[east,up,south],.0092,.012).name='wheel-deflector-seat'
            rod(titanium,[east,up,south],[east-side*.008,up,south],.0049).name='wheel-deflector'
          }
        }
        upright.finish()
        for(const {start,joint,thickness,chord} of mounts){
          const seat=distance=>start.map((value,index)=>T.MathUtils.lerp(value,joint[index],distance/Math.abs(joint[0]-start[0])))
          rod(carbon,seat(-.012),seat(.027),thickness+.007,chord+.006).name='suspension-socket'
          rod(titanium,seat(.027),seat(.03),thickness+.005,chord+.004).name='suspension-collar'
        }
      }
    }
  }
  body.userData.suspension?.update([])
  const inlet=legacy?-0.315:italia?-0.471:-0.553
  const peak=legacy?0.582:italia?0.563:0.525
  const netting=low?black:honeycomb(129)
  const rearThroat=(car.wheels[1][0]-car.wheels[1][1])/2-0.038
  const floorSections=[[-1.047,0.286,0.099],[-0.846,0.713,0.143],[-0.684,0.832,0.103],[-0.38,0.859,0.068],[0.429,0.884,0.061],[1.203,0.879,0.069],[1.396,rearThroat+0.024,0.085],[1.821,rearThroat,0.149],[2.257,rearThroat+0.01,0.247]]
  for(const side of [-1,1]){
    const firstPod=body.children.length
    const sections=low?16:64
    const pod=loft(shell,[
      [inlet-0.049,0.147,0.357,0.386,0.479,0], [inlet-0.008,0.218,0.319,peak-0.067,0.486,0.055],
      [inlet+0.07,0.249,0.24,peak,0.48,0.175],[inlet+0.223,0.288,0.142,peak+0.018,0.485,0.203],
      [0.142,0.31,0.111,peak,0.49,0.192],[0.456,0.307,0.095,peak-(italia?0.022:0.056),0.457,0.206],
      [0.705,0.263,0.088,legacy?0.439:0.367,0.421,0.182],[1.005,0.198,0.076,legacy?0.319:0.233,0.348,0.105],
      [1.278,0.134,0.073,0.173,0.274,0.109],[1.485,0.066,0.1,0.133,0.193,0],[1.549,0.003,0.109,0.113,0.177,0]
    ],italia?0.53:0.62,side,'formula-pod-body',2,sections)
    const intakeHeight=legacy?0.074:bull?0.043:0.054
    const mouth=(around,reach,scale=1,lift=0)=>{
      const phase=2*Math.PI*around
      const across=Math.sign(Math.cos(phase))*Math.abs(Math.cos(phase))**0.47*scale
      const height=Math.sign(Math.sin(phase))*Math.abs(Math.sin(phase))**0.58*scale
      const sweep=0.024*across**2+(bull?0.023:0.006)*height
      const half=0.201+0.009*height-0.023*reach
      return [side*(0.488+half*across),peak-0.086+intakeHeight*height*(1-.124*reach)-0.009*across-0.007*across**2-0.003*reach,inlet-0.119+sweep*(1-reach)+0.066*reach+lift]
    }
    grid(carbon,sections,low?3:11,mouth,true).name='formula-duct-throat'
    grid(shell,sections,low?3:9,(around,reach)=>mouth(around,0,1+reach*0.074,-0.004*Math.sin(Math.PI*reach)),true).name='formula-duct-rim'
    grid(shell,sections,low?4:14,(around,reach)=>{
      const inner=mouth(around,0,1.074+.035*Math.sin(Math.PI*reach))
      const outer=pod(around,.2)
      return inner.map((value,axis)=>T.MathUtils.lerp(value,outer[axis],axis===2?reach:reach**1.55))
    },true).name='formula-duct-cowl'
    grid(netting,sections,low?3:12,(around,scale)=>mouth(around,1,scale),true).name='formula-duct-screen'
    if(!low){
      for(let rib=-12;rib<=12;rib++){
        const shift=rib/13
        const angle=Math.acos(Math.sign(shift)*Math.abs(shift)**(1/.47))/(2*Math.PI)
        rod(carbon,mouth(1-angle,.91),mouth(angle,.91),.0014).name='formula-duct-rib'
      }
      for(const marker of [0.236,0.396,0.599,0.762]){
        const point=mouth(marker,0,1.041,-0.004)
        bulb(titanium,point,[0.0023,0.0023,0.0016])
      }
    }
    tube(shell,0.017,[[side*0.283,peak-0.078,inlet-0.041],[side*0.317,peak-0.025,inlet-0.022],[side*0.571,peak-0.022,inlet-0.028],[side*0.681,peak-0.04,inlet-0.024],[side*0.71,peak-0.101,inlet-0.008]])
    tube(shell,0.015,[[side*0.26,0.337,inlet-0.055],[side*0.49,0.355,inlet-(bull?0.128:0.06)],[side*0.7,0.366,inlet-0.035]])
    const band=(material,start,finish,arc,width)=>grid(material,3,low?12:48,(fraction,progress)=>{
      const [east,up,south]=pod(arc+fraction*width+0.056*Math.sin(Math.PI*progress),start+(finish-start)*progress)
      return [east+side*0.003,up+0.002,south]
    })
    band(bull?graphic:accent,0.231,0.861,0.018,legacy?0.031:0.016)
    if(!low){
      band(bull?accent:white,0.252,0.795,0.04,0.006)
      for(let vent=0;vent<(italia?13:7);vent++){
        const louver=(fraction,progress,lift=0)=>{
          const station=(legacy?0.386:0.316)+vent*(italia?0.017:0.023)+0.012*fraction+progress*0.017
          const angle=(italia?0.136:0.173)+(italia?0.092:0.063)*progress
          const [east,up,south]=pod(angle,station)
          const height=0.002+lift*Math.sin(progress*Math.PI)**0.418
          return [east+side*height*0.21,up+height,south]
        }
        grid(black,4,14,louver)
        grid(shell,7,14,(fraction,progress)=>louver(0.62*fraction,progress,0.011*fraction**1.47))
        for(const edge of [0.02,0.98])grid(carbon,6,3,(fraction,depth)=>louver(0.62*fraction,edge,0.011*fraction**1.47*depth))
      }
    }
    for(const mesh of body.children.slice(firstPod))mesh.name||='formula-pod'
    const firstFloor=body.children.length
    grid(carbon,low?5:16,low?14:46,(fraction,progress)=>{
      const [south,width,height]=section(floorSections,progress)
      return [side*width*fraction,height+0.014*fraction**7-0.027*Math.sin(fraction*Math.PI)**2,south]
    })
    block(black,[side*0.398,0.051,0.312],[0.795,0.023,2.054])
    tube(carbon,0.013,[[side*0.823,0.12,-0.703],[side*0.855,0.083,-0.381],[side*0.879,0.074,0.403],[side*0.881,0.082,1.158],[side*0.831,0.091,1.268]])
    for(let fence=0;fence<4;fence++){
      const edge=0.294+fence*0.142
      grid(black,1,8,(fraction,progress)=>[side*(edge+0.112*progress),0.044+fraction*(0.134-0.109*progress),-0.933+0.047*fence+progress*0.469])
    }
    if(legacy)for(let vane=0;vane<4;vane++)panel(carbon,side*(0.476+0.072*vane),[[-0.904,0.134],[-0.853,0.362-vane*0.023],[-0.744,0.333],[-0.662,0.091]],0.009)
    for(const extent of [0.145,0.318,rearThroat-0.009])panel(black,side*extent,[[1.515,0.073],[1.78,0.154],[2.26,0.262],[2.26,0.097],[2.122,0.055],[1.591,0.042]])
    for(const mesh of body.children.slice(firstFloor))mesh.name||='formula-floor'
    const anchor=[side*0.227,0.556,-0.43],support=[side*0.525,0.66,-0.432]
    const mirror=[side*0.561,0.658,-0.428],lens=[side*0.561,0.657,-0.369]
    const brace=[[side*0.645,peak-0.041,inlet+0.067],[side*0.602,0.65,-0.428]]
    mirrorMount(body,side,anchor,mirror,lens,0.095,0.029,{support,brace,exponent:0.584})
    rod(carbon,anchor,support,0.012,0.025)
    rod(carbon,...brace,0.008,0.018)
    const outer=(angle,scale,depth,level=mirror[1])=>{
      const power=value=>Math.sign(value)*Math.abs(value)**0.584
      const across=power(Math.cos(angle*2*Math.PI))*scale
      return [mirror[0]+side*0.112*across,level+0.034*scale*power(Math.sin(angle*2*Math.PI)),mirror[2]+depth+0.021*across]
    }
    const edge=Math.sin(1.718)
    grid(shell,low?16:42,low?6:15,(angle,ratio)=>outer(angle,Math.sin(ratio*1.718),-0.061+0.122*ratio**1.536),true).name='pod-shell'
    grid(black,low?16:42,3,(angle,ratio)=>outer(angle,edge+(0.848-edge)*ratio,0.061-0.008*ratio),true).name='pod-seal'
    grid(titanium,low?16:42,low?3:8,(angle,ratio)=>outer(angle,0.848*ratio,0.059-0.006*ratio**2,lens[1]+(mirror[1]-lens[1])*ratio**2),true).name='pod-pane'
  }
  loft(shell,[[0.199,0.138,0.485,0.629],[0.288,0.202,0.41,0.742],[0.39,0.177,0.422,0.938],[0.507,0.169,0.41,0.943],[0.871,0.176,0.391,0.857],[1.23,0.158,0.337,0.73],[1.572,0.127,0.322,0.614],[1.957,0.095,0.323,0.518],[2.176,0.066,0.359,0.489],[2.21,0.004,0.378,0.445]],0.79,1,'engine-cowl',0,low?12:40,
    low?null:(profile,columns,rows)=>formulaEngineCover(body,car.id,profile,{shell,black,carbon,titanium},columns,rows))
  panel(shell,0,[[0.357,0.809],[0.501,0.96],[0.862,0.92],[1.694,legacy?0.833:0.751],[1.818,0.541],[1.689,0.429],[0.762,0.494]],0.024)
  tube(bull?graphic:accent,0.012,[[0,0.961,0.499],[0,0.922,0.862],[0,legacy?0.835:0.754,1.694]])
  const intakeWidth=italia?.092:legacy?.123:.111,intakeRise=italia?.086:legacy?.071:.079
  const intakeLevel=italia?.855:legacy?.863:.857
  const airbox=(around,scale,reach=0)=>{
    const angle=2*Math.PI*around
    const signed=value=>Math.sign(value)*Math.abs(value)**(italia?.819:legacy?.832:.941)
    const vertical=scale*signed(Math.sin(angle))
    const taper=1-(italia?.426:legacy?.073:.181)*vertical
    const lateral=scale*signed(Math.cos(angle))*taper
    return [intakeWidth*lateral,intakeLevel+intakeRise*vertical,.205+.013*vertical+.019*lateral**2+.012*Math.max(0,-vertical)+reach]
  }
  const ringCount=low?20:64
  const inletTone=bull?accent:shell
  grid(inletTone,ringCount,low?3:12,(around,ratio)=>airbox(around,1+.197*ratio,-.008*Math.sin(Math.PI*ratio)),true).name='airbox-rim'
  const cowlSurface=(around,ratio)=>{
    const [east,up,south]=airbox(around,1.197+.053*Math.sin(Math.PI*ratio))
    return [east*(1-.274*ratio**2),up-.123*ratio**2-.061*ratio*(intakeLevel-up),T.MathUtils.lerp(south,.551,ratio)]
  }
  grid(inletTone,ringCount,low?5:21,cowlSurface,true).name='airbox-cowl'
  const passage=(around,ratio)=>airbox(around,1-.089*ratio,.083*ratio)
  grid(carbon,ringCount,low?3:12,passage,true).name='airbox-throat'
  grid(netting,ringCount,low?2:8,(around,ratio)=>airbox(around,.911*ratio,.083),true).name='airbox-screen'
  const vanes=italia?[.25]:legacy?[.163,.337]:[.191,.309]
  for(const station of vanes){
    grid(carbon,low?4:16,low?3:9,(across,along)=>{
      const top=passage(station,along),base=passage(1-station,along)
      return top.map((value,index)=>T.MathUtils.lerp(value,base[index],across))
    },false)
    rod(carbon,passage(station,0),passage(1-station,0),.0038,.005)
  }
  if(!low){
    for(const station of [.0625,.375,.53125,.6875,.8125,.96875]){
      const center=airbox(station,1.098,-.008)
      bulb(titanium,center,[.0023,.0023,.0016])
    }
    tube(carbon,.0022,Array.from({length:65},(_,index)=>airbox(index/64,.996,.002)))
  }
  cameraSaddle(body,{carbon,titanium},cowlSurface,low)
  for(const side of [-1,1]){
    const housing=(around,ratio,offset=0)=>{
      const angle=2*Math.PI*around
      const radius=1-.185*ratio-.413*ratio**9
      return [side*.161*ratio,.955+(.021*radius+offset)*Math.sin(angle),.421+(.043*radius+offset)*Math.cos(angle)+.018*ratio**2]
    }
    grid(carbon,low?10:36,low?6:22,housing,true)
    grid(accent,low?6:18,low?4:15,(around,ratio)=>housing(.044+.412*around,ratio,.0009))
    const cap=housing(0,1)
    bulb(carbon,[cap[0],.955,.439],[.003,.009,.018])
    if(!low){
      cameraLens(body,{black,glass,titanium},side)
      tube(black,.0014,Array.from({length:33},(_,index)=>housing(index/32,.819,.0007)))
    }
  }
  if(low)bulb(black,[0,0.534,-0.046],[0.263,0.065,0.411])
  else{
    const coaming=[
      [-0.477,0.057,0.591,0.066,0.012],[-0.416,0.121,0.593,0.176,0.026],
      [-0.342,0.155,0.562,0.228,0.038],[-0.23,0.164,0.543,0.246,0.05],
      [-0.151,0.152,0.558,0.253,0.054],[-0.062,0.152,0.578,0.263,0.053],
      [0.031,0.155,0.596,0.265,0.051],[0.134,0.142,0.621,0.263,0.046],
      [0.188,0.097,0.629,0.248,0.032],[0.208,0.013,0.632,0.198,0.027]
    ]
    const foam=color(0x15161b,0.046,0.791)
    for(const side of [-1,1]){
      const lip=(along,ratio,lift=0)=>{
        const [depth,inner,level,outer,rise]=section(coaming,along)
        const across=0.5-0.5*Math.cos(ratio*Math.PI)
        return [side*T.MathUtils.lerp(inner,outer,across),level+rise*Math.sin(ratio*Math.PI)-0.013*across+lift,depth]
      }
      body.userData.bonnet.coaming[side]=lip
      grid(foam,51,19,lip)
      for(const limit of [0,1])grid(carbon,51,7,(along,ratio)=>{
        const point=lip(along,limit)
        point[0]*=1-0.085*ratio
        point[1]-=0.147*ratio
        return point
      })
      grid(carbon,51,9,(along,ratio)=>lip(along,0.737+0.257*ratio,0.001))
      grid(accent,38,4,(along,ratio)=>lip(0.117+0.762*along,0.601+0.031*ratio,0.001))
      grid(black,51,17,(along,ratio)=>{
        const [depth,inner,level]=section(coaming,along)
        return [side*inner*ratio,level-0.021-0.018*Math.sin(ratio*Math.PI),depth]
      })
      for(const link of [0.313,0.547,0.748,0.884]){
        const point=lip(link,0.805,0.001)
        bulb(titanium,point,[0.006,0.003,0.006])
        bulb(black,[point[0],point[1]+0.0016,point[2]],[0.0023,0.0019,0.0023])
      }
    }
    bulb(foam,[0,0.63,0.202],[0.162,0.091,0.057])
    bulb(carbon,[0,0.606,-0.439],[0.178,0.036,0.042])
  }
  const finishHelmet=driverHead(body,[0,0.685,0.009],low)
  const helmetProfile=[
    [0.544,0.086,0.139,0.072],[0.557,0.097,0.177,0.085],[0.589,0.113,0.194,0.114],
    [0.626,0.128,0.184,0.136],[0.659,0.136,0.171,0.147],[0.695,0.138,0.163,0.153],
    [0.729,0.135,0.156,0.157],[0.758,0.125,0.143,0.148],[0.785,0.108,0.116,0.126],
    [0.807,0.084,0.085,0.095],[0.822,0.053,0.052,0.061],[0.829,0.021,0.021,0.024],
    [0.831,0.001,0.001,0.001]
  ]
  const helmet=(angle,station,lift=0)=>{
    const [height,width,front,rear]=section(helmetProfile,station)
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const cheek=Math.max(0,cosine)**4*Math.max(0,1-2*station)
    return [(width+lift)*sine*(1+0.31*cheek),height+lift*station**3,0.009-(lift+(cosine>0?front:rear))*cosine]
  }
  const hardShell=legacy?graphic:white
  const visor=(along,ratio,lift=0)=>{
    const span=2*along-1
    return helmet(1.497*span,0.316+0.18*ratio+0.041*span**4*(1-1.31*ratio)+0.025*Math.exp(-64*span**2)*(1-ratio),0.004+lift)
  }
  const shield=low?glass:color(bull?0x244367:legacy?0x33354d:0x783d28,0.83,0.081)
  grid(hardShell,low?18:72,low?10:48,(along,ratio)=>helmet(2*Math.PI*along,ratio),true)
  grid(shield,low?14:54,low?4:15,visor)
  const paintBand=(material,start,end,curve,thickness)=>grid(material,low?18:72,low?2:6,(along,ratio)=>{
    const angle=2*Math.PI*along
    return helmet(angle,T.MathUtils.lerp(start,end,ratio)+curve(angle),thickness)
  },true)
  paintBand(accent,0.526,0.693,angle=>0.043*Math.cos(angle*2),0.002)
  if(!low){
    const piping=(material,radius,sample,count)=>tube(material,radius,Array.from({length:count+1},(_,index)=>sample(index/count)))
    paintBand(graphic,0.511,0.518,angle=>0.043*Math.cos(angle*2),0.0026)
    paintBand(carbon,0.032,0.061,angle=>0.025*Math.cos(angle),0.002)
    for(const edge of [0,1]){
      piping(black,0.004,along=>visor(along,edge),38)
      piping(carbon,0.003,ratio=>visor(edge,ratio),9)
    }
    grid(black,36,4,(along,ratio)=>visor(along,0.82+0.16*ratio,0.001))
    for(const side of [-1,1]){
      const cheek=(angle,station,lift)=>helmet(side*angle,station,lift)
      const screw=cheek(1.422,0.411,0.005)
      bulb(carbon,screw,[0.008,0.018,0.018])
      bulb(titanium,[screw[0]+side*0.007,screw[1],screw[2]],[0.004,0.008,0.008])
      rod(black,cheek(1.422,0.411,0.017),cheek(1.422,0.411,0.018),0.003)
      grid(graphic,31,6,(along,ratio)=>cheek(0.354+2.787*along,0.174+0.045*ratio+0.249*along**1.73,0.002))
      grid(carbon,33,5,(along,ratio)=>cheek(0.297+2.844*along,0.139+0.029*ratio+0.246*along**1.73,0.0021))
      grid(carbon,9,15,(along,ratio)=>cheek(0.349+0.235*along,0.621+0.142*ratio,0.003+0.008*Math.sin(along*Math.PI)*(1-ratio)))
      grid(black,9,3,(along,ratio)=>cheek(0.349+0.235*along,0.621,0.002+ratio*(0.001+0.008*Math.sin(along*Math.PI))))
      for(let vent=0;vent<4;vent++){
        const start=0.053+vent*0.078
        grid(black,4,8,(along,ratio)=>cheek(start+0.036*along+0.056*ratio,0.212+0.064*ratio,0.0027))
      }
      piping(carbon,0.004,along=>cheek(1.479+0.922*along,0.268-0.107*along,0.004),14)
    }
    grid(hardShell,34,9,(along,ratio)=>helmet(Math.PI+(2*along-1)*0.747,0.547+0.119*ratio,0.003+0.017*(1-ratio)*Math.sin(Math.PI*along)))
    piping(carbon,0.003,along=>helmet(Math.PI+(2*along-1)*0.747,0.547,0.003+0.017*Math.sin(Math.PI*along)),26)
  }
  finishHelmet()
  const haloFrame={}
  for(const side of [-1,1]){
    const frame=[[0,0.773,-0.389],[side*0.18,0.774,-0.294],[side*0.258,0.762,-0.075],[side*0.265,0.705,0.166],[side*0.231,0.606,0.311]]
    haloFrame[side]=frame
    tube(legacy?paint:carbon,0.028,frame).name='halo-tube'
    if(!low)tube(legacy?carbon:shell,0.009,frame.map(([east,up,south])=>[east,up+0.022,south]))
    bulb(black,[side*0.229,0.593,0.316],[0.05,0.04,0.083])
  }
  const haloStem=[[0,0.579,-0.453],[0,0.775,-0.389]]
  if(!low&&body.userData.bonnet)body.userData.bonnet.halo={frame:haloFrame,stem:haloStem}
  rod(carbon,haloStem[0],haloStem[1],0.019,0.042)
  if(!low){
    const hub=[0,0.597,-0.277],tilt=0.19
    const rotor=(east,up,depth=0)=>[east,hub[1]+up+depth*tilt,hub[2]-up*tilt+depth]
    rod(titanium,[0,0.556,-0.467],hub,0.023)
    rod(carbon,rotor(0,0,-0.056),hub,0.032)
    const finishWheel=beginSteering(body,hub,tilt)
    const pad=(material,point,size)=>{
      const mesh=block(material,point,size)
      mesh.rotation.x=-Math.atan(tilt)
    }
    const reach=italia?0.137:legacy?0.129:0.133
    pad(carbon,hub,[0.202,0.122,0.033])
    pad(black,rotor(0,0.011,0.018),[0.128,0.078,0.01])
    pad(glass,rotor(0,0.011,0.025),[0.117,0.068,0.004])
    for(const side of [-1,1]){
      const grip=(east,up,depth=0)=>rotor(east*side,up,depth)
      tube(black,0.016,[grip(0.069,-0.061),grip(reach-0.015,-0.055),grip(reach,-0.02),grip(reach-0.002,0.037),grip(reach-0.021,0.059),grip(0.068,0.054)])
      tube(carbon,0.009,[grip(reach,0.018),grip(0.118,0.025,0.006),grip(0.091,0.023,0.006)])
      for(const level of [-0.037,0.019]){
        rod(titanium,grip(0.029,0,-0.021),grip(0.096,level,-0.034),0.005)
        pad(carbon,grip(0.099,level,-0.038),[0.048,level<0?0.031:0.057,0.007])
      }
      for(let key=0;key<4;key++){
        const height=0.044-key*0.022
        rod(black,grip(0.086,height,0.015),grip(0.086,height,0.024),0.01)
        rod([white,stripe,graphic,titanium][key],grip(0.086,height,0.024),grip(0.086,height,0.028),0.007)
      }
    }
    for(const index of [-1,0,1]){
      const east=index*0.047
      rod(titanium,rotor(east,-0.044,0.017),rotor(east,-0.044,0.021),0.016)
      rod(index?black:graphic,rotor(east,-0.044,0.021),rotor(east,-0.044,0.032),0.013)
      pad(white,rotor(east,-0.037,0.033),[0.002,0.008,0.002])
    }
    revStrip(body,car.id,index=>rotor(index*0.007,0.056,0.019),0.0025)
    finishWheel()
    formulaSensors(body,{black,carbon,titanium},monocoque)
  }
  drivingSuit(body,{shoulder:[0.534,0.019],reach:italia?0.137:legacy?0.129:0.133,tilt:0.19,fabric:italia?0xb31a21:bull?0x1c2542:0x282931,stitch:graphic,low})
  const {rearSpan,rearHeight,flapSpan,mainFoil,flap,outline}=rearWingSections(car)
  wing(shell,rearSpan,mainFoil).name='rear-foil'
  rearWingSupports(car.id,mainFoil(0),wingTools)
  // Beam tips land on mirrored endplates. Cast only the left-hand rays
  // and reuse the distances for corresponding points on the right.
  const beamColumns=low?10:28
  const tipWidths=legacy?null:new Float64Array(2*beamColumns)
  for(const side of [-1,1]){
    if(legacy){
      w11Endplate(side,rearSpan,wingTools)
    }else{
      const intervals=outline.length-1
      const edge=(fraction,progress)=>{
        const [start,end,east,up]=section(outline,progress)
        const camber=.006*Math.sin(fraction*Math.PI)*Math.max(0,1-progress*intervals/3)
        return [side*(east+camber),up,start+fraction*(end-start)]
      }
      const plate=grid(shell,low?4:16,intervals*(low?1:4),edge)
      plate.name='rear-endplate'
      const ray=side<0?new T.Raycaster(new T.Vector3(),new T.Vector3(side,0,0)):null
      const tipWidth=(up,depth,key)=>{
        if(!ray)return tipWidths[key]
        ray.ray.origin.set(0,up,depth)
        const hit=ray.intersectObject(plate,false)[0]
        if(!hit)throw Error(`${car.name} beam tip outside plate at ${up} ${depth}`)
        return tipWidths[key]=hit.distance
      }
      const beam=(level,around,span)=>{
        const angle=around*Math.PI*2,fraction=.5-.5*Math.cos(angle)
        const extent=level?.2+.8*span:span
        const height=.278+.109*level+.026*extent+.015*(1-level)*extent**2
        const profile=[2.134+.079*level,height,.213,.062+.014*level,.012,.019]
        const [depth,up]=wingSkin(profile,fraction,angle<Math.PI?1:0)
        const width=span===1?tipWidth(up,depth,level*beamColumns+Math.round(around*beamColumns)):T.MathUtils.lerp(level?.105:0,level?.52:.5,span)
        return [side*width,up,depth]
      }
      for(const level of [0,1]){
        grid(black,beamColumns,low?6:22,(around,span)=>beam(level,around,span),true).name='formula-beam'
      }
      grid(carbon,low?5:14,3,(along,rise)=>{
        const upper=beam(1,.5*along,0),lower=beam(1,1-.5*along,0)
        return upper.map((value,axis)=>T.MathUtils.lerp(value,lower[axis],rise))
      }).name='formula-beam-cap'
      const bracket=[[2.187,.295],[2.244,.292],[2.386,.435],[2.348,.453],[2.26,.495],[2.197,.43]]
      panel(carbon,side*.113,bracket,.022).name='formula-beam-mount'
      if(!low){
        for(const [depth,height] of [[2.211,.334],[2.26,.41]]){
          const seat=[side*.113,height,depth]
          rod(titanium,seat,[side*.126,height,depth],.0055)
          rod(black,[side*.126,height,depth],[side*.127,height,depth],.0026)
        }
        for(const span of [.461,.837]){
          const start=beam(0,.337,span),end=beam(1,.894,(Math.abs(start[0])-.105)/.415)
          start[1]-=.002
          end[1]+=.002
          rod(carbon,start,end,.003,.008).name='formula-beam-strut'
        }
      }
      const rail=side=>Array.from({length:2*intervals+1},(_,index)=>edge(side,index/(2*intervals)))
      tube(accent,.007,rail(1))
      if(!low){
        tube(carbon,.0038,rail(0))
        tube(carbon,.0032,Array.from({length:9},(_,index)=>edge(index/8,1)))
      }
    }
    const light=(along,push=0)=>legacy
      ?[side*rearSpan,0.351+0.159*along,2.361+0.103*along+push]
      :[side*(0.506+0.024*along),0.353+0.157*along,2.376+0.064*along+push]
    rod(black,light(0),light(1),0.014,0.019)
    const face=legacy?0.023:0.021
    wingRainLamp(body,{carbon,red,titanium,black},light,face,low)
  }
  const exhaust=(around,along,radius)=>{
    const angle=around*2*Math.PI,vertical=radius*Math.sin(angle)
    return [radius*Math.cos(angle),0.418+0.052*along+vertical,2.108+0.281*along-0.185*vertical]
  }
  // The draw-call merge discards part names. Keep the outlet and its
  // centreline on the moving chassis for the driving heat effect.
  const exhaustTip=new T.Vector3(...exhaust(0,1,0))
  body.userData.exhaustOutlet={point:exhaustTip,axis:exhaustTip.clone().sub(new T.Vector3(...exhaust(0,0,0))).normalize()}
  grid(titanium,low?18:56,low?3:18,(around,along)=>exhaust(around,along,0.069+0.002*along),true).name='formula-tailpipe'
  grid(black,low?18:56,low?3:13,(around,along)=>exhaust(around,0.48+along*0.52,0.065),true).name='formula-exhaust-liner'
  grid(titanium,low?18:56,3,(around,along)=>exhaust(around,1,0.065+along*0.006),true).name='formula-exhaust-rim'
  grid(black,low?18:56,4,(around,along)=>exhaust(around,0.48,0.065*along),true).name='formula-exhaust-bore'
  if(!low){
    const annealed=color(0x936244,0.818,0.291),oxidized=color(0x47415e,0.79,0.328)
    for(const [station,width,finish] of [[0.558,0.019,annealed],[0.827,0.018,annealed],[0.845,0.03,oxidized],[0.971,0.018,oxidized]]){
      grid(finish,56,5,(around,along)=>{
        const run=station+width*along
        return exhaust(around,run,.069+.002*run+.0012*Math.sin(along*Math.PI))
      },true).name='exhaust-bead'
    }
    const band=legacy?.648:italia?.701:.675
    grid(titanium,56,6,(around,along)=>{
      const run=band+.048*(along-.5)
      return exhaust(around,run,.069+.002*run+.0027*Math.min(1,along*6,(1-along)*6))
    },true).name='exhaust-clamp'
    const [center,level,depth]=exhaust(.25,band,.069+.002*band+.0027)
    for(const side of [-1,1]){
      block(titanium,[center+side*.007,level+.004,depth],[.004,.01,.011]).name='exhaust-clamp-ear'
      rod(oxidized,[side*.009,level+.005,depth],[side*.012,level+.005,depth],.0039).name='exhaust-clamp-nut'
    }
    rod(annealed,[-.013,level+.005,depth],[.013,level+.005,depth],.0022).name='exhaust-clamp-pin'
    if(legacy)for(const side of [-1,1]){
      const bypass=(around,along,radius)=>{
        const angle=around*2*Math.PI,up=Math.sin(angle)*radius
        return [side*(.079+Math.cos(angle)*radius),.346+.052*along+up,2.096+.268*along-.194*up]
      }
      grid(annealed,24,5,(around,along)=>bypass(around,along,.017),true).name='wastegate-pipe'
      grid(black,24,3,(around,along)=>bypass(around,.63+.37*along,.015),true).name='wastegate-liner'
      grid(titanium,24,1,(around,across)=>bypass(around,1,.015+.002*across),true).name='wastegate-rim'
      grid(black,24,1,(around,across)=>bypass(around,.63,.015*across),true).name='wastegate-bore'
      grid(oxidized,24,4,(around,along)=>bypass(around,.904+.035*along,.017+.001*Math.sin(Math.PI*along)),true).name='wastegate-bead'
    }
  }
  const hinge=new T.Group()
  const [pivotDepth,pivotHeight]=wingSkin(flap(1),.923,0)
  hinge.position.set(0,pivotHeight,pivotDepth)
  const wingMount=new T.Vector3(0,car.height-0.026,2.481)
  const eye=new T.Vector3(0,rearHeight+0.198,2.636)
  for(const [fraction,radius] of [[0.231,0.016],[0.725,0.011]]){
    const [south,up]=wingSkin(mainFoil(0),fraction,1)
    rod(carbon,[0,up-0.005,south],wingMount.toArray(),radius,radius*1.37).name='rear-foil-mount'
    if(!low){
      bulb(carbon,[0,up,south],[radius*1.65,0.009,radius*2.31])
      for(const side of [-1,1]){
        const east=side*radius*1.28
        rod(titanium,[east,up+0.002,south],[east,up+0.007,south],0.0031)
      }
    }
  }
  bulb(carbon,wingMount.toArray(),[0.031,0.026,0.049])
  const ram=rod(titanium,wingMount.toArray(),eye.toArray(),0.008)
  const socket=rod(black,wingMount.toArray(),eye.toArray(),0.014)
  const movingParts=new T.Group()
  body.add(hinge,movingParts)
  movingParts.add(ram,socket)
  if(low){
    hinge.name='formula-drs-hinge'
    movingParts.name='formula-drs-actuator'
    hinge.userData={mount:wingMount.toArray(),eye:eye.toArray(),legacy}
  }else wingSleeve(socket,eye.distanceTo(wingMount))
  const moveReturnLine=low?null:wingReturnLine(body,movingParts,wingMount,{titanium,black})
  bindWingMotion(body,hinge,movingParts,wingMount,eye,legacy,moveReturnLine)
  for(const side of [-1,1]){
    const east=side*rearSpan
    rod(titanium,[east-side*0.019,hinge.position.y,hinge.position.z],[east+side*0.009,hinge.position.y,hinge.position.z],0.009).name='rear-axle'
    bulb(black,[east,hinge.position.y,hinge.position.z],[0.011,0.014,0.014])
    if(!low){
      const bearing=(across,radius)=>rod(titanium,[east+side*across,hinge.position.y,hinge.position.z],[east+side*(across+.002),hinge.position.y,hinge.position.z],radius)
      bearing(.009,.0105);bearing(.011,.0068)
      for(let index=0;index<3;index++){
        const angle=index*2*Math.PI/3
        bulb(black,[east+side*.011,hinge.position.y+.0083*Math.sin(angle),hinge.position.z+.0083*Math.cos(angle)],[.0012,.0015,.0015])
      }
    }
  }
  block(black,[0,0.237,2.386],[0.117,0.187,0.067])
  formulaRainLamp(body,{black,carbon,titanium,red},low)
  if(!low){
    formulaNumber(car.id,monocoque,grid,bull?graphic:white)
  }
  const flapStart=body.children.length
  wing(carbon,flapSpan,flap).name='rear-flap'
  for(const side of [-1,1]){
    const columns=low?5:14
    grid(carbon,columns,2,(along,ratio)=>{
      const fraction=(1-Math.cos(along*Math.PI))*.5
      const [south,up]=wingSkin(flap(1),fraction,2*ratio-1)
      return [side*flapSpan,up,south]
    }).name='rear-cap'
  }
  if(!low){
    wingPin(body,eye,{titanium,carbon})
    for(const side of [-1,1]){
      panel(carbon,side*0.013,[[2.573,rearHeight+0.115],[2.634,rearHeight+0.15],[2.653,rearHeight+0.192],[2.636,rearHeight+0.21],[2.617,rearHeight+0.193]],0.006)
    }
    const letters={R:'04003041322302 2234',E:'40000444 0232',D:'04003041433404',B:'040030413202 32433404',U:'000314344340',L:'000444',F:'040040 0232',A:'04103044 1333',I:'0040 2024 0444',M:'0400224044',C:'4010031444',S:'4010011232433404'}
    const label=bull?'RED BULL':italia?'FERRARI':'MERCEDES'
    const spacing=(legacy?0.883:1.015)/label.length
    for(const [index,char] of [...label].entries()){
      if(char===' ')continue
      for(const path of letters[char].split(' '))for(let offset=0;offset<path.length-2;offset+=2){
        const [left,top,right,bottom]=[...path.slice(offset,offset+4)].map(Number)
        const horizontal=right-left,vertical=bottom-top,magnitude=Math.hypot(horizontal,vertical)
        for(const side of [-1,1])grid(white,1,5,(across,along)=>{
          const distance=(across-0.5)*0.77/magnitude,travel=along+(along-0.5)*0.39/magnitude
          const east=(index+0.5-label.length/2+(left+horizontal*travel-distance*vertical-2)*0.15)*spacing
          const fraction=0.54+side*(top+vertical*travel+distance*horizontal-2)*0.154
          const [south,up]=wingSkin(flap(Math.abs(east)/flapSpan),fraction,side)
          return [east,up+side*0.003,south]
        })
      }
    }
  }
  for(const mesh of body.children.slice(flapStart)){
    mesh.position.sub(hinge.position)
    hinge.add(mesh)
  }
}
