import * as T from 'three'
import {radianceFormat} from './native-radiance.js'
import {applyCabinIrradiance,cockpitLightField} from './cockpit-light.js'
import {mountConsoleControls,mountConsoleAir,mountIgnition,mountDrsGuard,mountThumbRoller,mountWheelDial} from './pdk-console.js'
import {offlineTrim,batchWheelTrim} from './pdk-trim.js'
import {selectorNeck,selectorSeams,selectorClimate} from './pdk-selector.js'
import {tachShiftStrips} from './cockpit-992-shift.js'
import {doorPull992,pullEdges992} from './cockpit-992-pull.js'
import {chrono992} from './cockpit-992-chrono.js'
import {media992,outlet992,binnacle992,wheel992,selector992,release992} from './cockpit-992-interior.js'
import {gt3BucketSeat} from './cockpit-gt3-seat.js'
import {gt3FireBottle} from './cockpit-gt3-safety.js'
import {displayedTrackSignal} from './race-caution.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {metal,basic,add,texture} from './models.js'
import {fitOverhang} from './sculpt.js'
import {roadEye,steeringAngle,revStrip,coachTools,coachCap,steel,wiperLayout,raceRoundel,classicLouvers,gt40Filler,gt40Spoke,gateSlot,gateGeometry,classicGaugeLayout,classicGauges} from './coachkit.js'
import {gtBonnet} from './gtclass.js'
import {rallyBonnet,rallyColors} from './rally.js'
import {formulaNumber} from './formula.js'
import {racingNumber} from './historicFormula.js'
import {prototypeBody,prototypeTrim} from './prototypes.js'
import {kurzheckProfile,kurzheckMirror} from './kurzheck.js'
import {gtfortyProfile} from './gtforty.js'
import {maranelloProfile,maranelloMirror} from './maranello.js'
import {gt3Top,gt3Cap,gt3Outlets} from './gt3.js'
import {vehicleFinish,wetFinish,updateWetFinish,updateRaceFinish} from './vehicle-finish.js'
import {deformation,mirrorCracks,mirrorSeverity,mirrorTurn,mirrorVibration} from './crumple.js'
import {glazingResponse,lampPower} from './scrape.js'
import {headLamps} from './reflection-hulls.js'
import {slick} from './slick.js'
import {forgedWheel} from './rims.js'
import {instrumentPanel,indicatedGear,netBatteryPower,brakeRequest,driveRequest,brakeHeatLevel,tyreHeatLevel,speedReading,digitalAbs,digitalTc,drsButtonPressed,drsStatus,manualGear,shiftCaption,shiftTarget,gearProgress,upshiftLight,pedalStatus,reverseRequested,steeringCue} from './dashboard.js'
import {transmission} from './transmission.js'
import {shelter,sprayWash,sampledWash,rainfallWind,windscreenRain,rainShelter} from './weather-cover.js'
import {roadFrame} from './road-frame.js'
import {prepareSleeveMorphs,sleeveElbowBlend,sleeveMorphWeights} from './driver-sleeve-shape.js'
import {liveTraffic,nearbyLane,nearDistanceLabel,reverseMotion,separateRoads,vehicleDirection} from './lap-results.js'

const padTemplates=new Map()
function padTemplate(segments){
  // Each face needs a separate grid for its UV seam. The corner directions and
  // fractions of the rounded UV arcs depend only on the subdivision count.
  const steps=2*segments+1,grid=new T.BoxGeometry(1,1,1,steps,steps,steps)
  const {position,normal}=grid.attributes
  // Keep the full precision directions for the positions before the final Float32 write.
  const directions=new Float64Array(position.array.length),arcs=[]
  const point=new T.Vector3(),face=new T.Vector3(),projected=new T.Vector3()
  function arc(axis,projection,flip){
    projected.copy(point);projected[projection]=0
    const ratio=1-projected.normalize().angleTo(face)/(Math.PI/4)
    arcs.push({dimension:'xyz'.indexOf(axis),negative:point[axis]<=0,ratio,flip})
  }
  for(let index=0;index<position.count;index++){
    point.fromBufferAttribute(position,index);face.fromBufferAttribute(normal,index)
    for(const axis of ['x','y','z'])point[axis]-=Math.sign(point[axis])*0.5/steps
    point.normalize().toArray(directions,index*3)
    normal.setXYZ(index,point.x,point.y,point.z)
    const horizontal=face.x?'z':'x',vertical=face.y?'z':'y'
    arc(horizontal,vertical,face.x!==1&&face.z!==-1)
    arc(vertical,horizontal,face.y!==1)
  }
  return {grid,directions,arcs}
}

function roundedPad(width,height,depth,segments,bevel){
  if(!padTemplates.has(segments))padTemplates.set(segments,padTemplate(segments))
  const {grid,directions,arcs}=padTemplates.get(segments)
  const geometry=new T.BufferGeometry().copy(grid)
  const {position,uv}=geometry.attributes
  const radius=Math.min(width/2,height/2,depth/2,bevel),arc=Math.PI*radius/2
  const sizes=[width,height,depth].map(length=>{
    const center=Math.max(length-2*radius,0)
    return {half:center/2,straight:center/(arc+center),curve:0.5*arc/(arc+center)}
  })
  for(let i=0;i<position.array.length;i++){
    position.array[i]=Math.sign(position.array[i])*sizes[i%3].half+directions[i]*radius
  }
  for(let i=0;i<arcs.length;i++){
    const {dimension,negative,ratio,flip}=arcs[i],{straight,curve}=sizes[dimension]
    const value=negative?straight+curve+curve*(1-ratio):ratio*curve
    uv.array[i]=flip?1-value:value
  }
  return geometry
}

// Keep each rim's own normals and UV seam. The triangles of a flat cap
// all have the same center position, normal and UV, so one center suffices.
const discTemplates=new Map()
function discTemplate(segments){
  const ring=segments+1,top=ring*2,bottom=ring*3,center=ring*4
  const geometry=new T.BufferGeometry(),indices=[]
  const normal=new T.BufferAttribute(new Float32Array((center+2)*3),3)
  const uv=new T.BufferAttribute(new Float32Array((center+2)*2),2)
  const circle=new Float64Array(ring*2),axis=new T.Vector3()
  for(let i=0;i<ring;i++){
    const u=i/segments,angle=u*(Math.PI*2),x=Math.sin(angle),z=Math.cos(angle)
    circle[2*i]=x;circle[2*i+1]=z
    axis.set(x,0,z).normalize()
    normal.setXYZ(i,axis.x,0,axis.z);normal.setXYZ(i+ring,axis.x,0,axis.z)
    uv.setXY(i,u,1);uv.setXY(i+ring,u,0)
    normal.setY(top+i,1);normal.setY(bottom+i,-1)
    uv.setXY(top+i,0.5+z*0.5,0.5+x*0.5);uv.setXY(bottom+i,0.5+z*0.5,0.5-x*0.5)
  }
  normal.setY(center,1);normal.setY(center+1,-1)
  uv.setXY(center,0.5,0.5);uv.setXY(center+1,0.5,0.5)
  for(let i=0;i<segments;i++)indices.push(i,ring+i,i+1,ring+i,ring+i+1,i+1)
  for(let i=0;i<segments;i++)indices.push(top+i,top+i+1,center)
  for(let i=0;i<segments;i++)indices.push(bottom+i+1,bottom+i,center+1)
  geometry.addGroup(0,segments*6,0)
  geometry.addGroup(segments*6,segments*3,1)
  geometry.addGroup(segments*9,segments*3,2)
  geometry.setIndex(indices);geometry.setAttribute('normal',normal);geometry.setAttribute('uv',uv)
  return {geometry,circle}
}

function discGeometry(radius,depth,segments){
  if(!discTemplates.has(segments))discTemplates.set(segments,discTemplate(segments))
  const {geometry,circle}=discTemplates.get(segments)
  const ring=segments+1,half=depth/2
  const position=new T.BufferAttribute(new Float32Array((ring*4+2)*3),3)
  for(let i=0;i<ring;i++){
    const x=radius*circle[2*i],z=radius*circle[2*i+1]
    position.setXYZ(i,x,half,z);position.setXYZ(ring+i,x,-half,z)
    position.setXYZ(2*ring+i,x,half,z);position.setXYZ(3*ring+i,x,-half,z)
  }
  position.setY(4*ring,half);position.setY(4*ring+1,-half)
  return geometry.clone().setAttribute('position',position)
}

function mergeIndexed(geometries){
  if(!geometries.some(geometry=>geometry.index))return mergeGeometries(geometries)
  // Keep shared vertices on curved parts, even when the same material has flat cutouts.
  let vertices=0,count=0
  for(const geometry of geometries){
    vertices+=geometry.attributes.position.count
    count+=geometry.index?.count??geometry.attributes.position.count
  }
  const indices=vertices>65535?new Uint32Array(count):new Uint16Array(count)
  let offset=0,cursor=0
  for(const geometry of geometries){
    const index=geometry.index,points=geometry.attributes.position.count
    if(index){
      for(let i=0;i<index.count;i++)indices[cursor++]=offset+index.getX(i)
      geometry.setIndex(null)
    }else{
      for(let i=0;i<points;i++)indices[cursor++]=offset+i
    }
    offset+=points
  }
  return mergeGeometries(geometries).setIndex(new T.BufferAttribute(indices,1))
}

// Only opt in for static colors on otherwise identical materials.
function colorBatch(materials){
  const shared=materials[0].clone()
  shared.color.setScalar(1);shared.vertexColors=true
  return {materials,shared}
}

function batch(group,keepIndices=true,palette){
  const batches=new Map()
  for(const child of [...group.children]){
    if(!child.isMesh||child.isInstancedMesh)continue
    child.updateMatrix()
    // Keep per-corner addressing only on parts that use it.
    const byCorner=child.geometry.userData.byCorner
    const geo=child.geometry.index&&(!keepIndices||byCorner)?child.geometry.toNonIndexed():new T.BufferGeometry().copy(child.geometry)
    geo.applyMatrix4(child.matrix)
    let material=child.material
    if(palette?.materials.includes(material)){
      const values=new Float32Array(geo.attributes.position.count*3)
      for(let i=0;i<values.length;i+=3)material.color.toArray(values,i)
      geo.setAttribute('color',new T.BufferAttribute(values,3))
      material=palette.shared
    }
    if(!batches.has(material))batches.set(material,[])
    batches.get(material).push(geo)
    child.geometry.dispose();child.removeFromParent()
  }
  try{
    for(const [material,geos] of batches){
      const geometry=geos.length===1?geos.pop():keepIndices?mergeIndexed(geos):mergeGeometries(geos)
      add(group,geometry,material).matrixAutoUpdate=false
    }
  }finally{
    for(const geos of batches.values())for(const geometry of geos)geometry.dispose()
  }
}
function curve(geometry,across,depth,radius=1.86){
  const position=geometry.attributes.position
  for(let index=0;index<position.count;index++){
    const angle=(across+position.getX(index))/radius,distance=radius-depth-position.getZ(index)
    position.setX(index,distance*Math.sin(angle));position.setZ(index,radius-distance*Math.cos(angle))
  }
  geometry.computeVertexNormals()
  return geometry
}

function lampSockets(parent,material,lamps){
  const {radius}=lamps.geometry.parameters
  const profile=[new T.Vector2(1.26*radius,-radius),new T.Vector2(1.26*radius,-0.34*radius),
    new T.Vector2(1.14*radius,-0.16*radius),new T.Vector2(0.97*radius,-0.16*radius)]
  const socket=new T.LatheGeometry(profile,12),center=new T.Vector3()
  for(let index=0;index<lamps.count;index++){
    center.fromArray(lamps.instanceMatrix.array,16*index+12)
    add(parent,socket,material,center.x,center.y,center.z).rotation.x=Math.PI/2
  }
}

// A five-light red bar follows the carbon rim. Thresholds are fractions of
// this car's game rev limit, with the final light tied to the shift prompt.
function ferrariShiftLamps(wheel,trim,black){
  const rim=wheel.userData.rim,steps=[.65,.725,.8,.875,.95],count=steps.length,diameter=.0054
  const lamps=new T.InstancedMesh(new T.SphereGeometry(diameter/2,12,7),new T.MeshBasicMaterial(),count)
  const matrix=new T.Matrix4(),arc=[]
  for(let offset=-3;offset<=3;offset++){
    const angle=offset*.066,level=Math.cos(angle)
    const x=rim.radius*Math.sin(angle),y=rim.radius*level+rimLift(level,rim.flatten,rim.upperFlatten)
    arc.push(new T.Vector3(x,y,.0147))
    if(Math.abs(offset)<=2)lamps.setMatrixAt(offset+2,matrix.makeTranslation(x,y,.0207))
  }
  add(wheel,new T.TubeGeometry(new T.CatmullRomCurve3(arc),24,.0054,8),black)
  lampSockets(wheel,trim,lamps)
  lamps.name='shift-lights';wheel.add(lamps);wheel.userData.revLights=lamps
  const dark=new T.Color(0x37120e),lit=new T.Color(0xff2917),flash=new T.Color(0xff9675)
  let prior=-1
  const update=(rev=0,clock=0)=>{
    let active=0
    while(active<count&&rev>=steps[active])active++
    if(active===count&&Math.floor(clock*13)%2===1)active++
    if(active===prior)return
    prior=active
    for(let i=0;i<count;i++)lamps.setColorAt(i,active>count?flash:i<active?lit:dark)
    lamps.instanceColor.needsUpdate=true
  }
  update();wheel.userData.updateLights=update
  return update
}

function lensTint(lamps){
  const {geometry,material}=lamps
  const normals=geometry.attributes.normal
  const colors=new T.BufferAttribute(new Float32Array(normals.count*3),3)
  for(let index=0;index<normals.count;index++){
    const x=normals.getX(index),y=normals.getY(index),front=Math.max(0,normals.getZ(index))
    const reflection=Math.exp(-9*((x+0.32)**2+(y-0.47)**2))*front
    const core=0.48+0.65*front+0.75*reflection
    colors.setXYZ(index,core,core+0.16*reflection,core+0.28*reflection)
  }
  geometry.setAttribute('color',colors)
  material.vertexColors=true
}

function screenBezel(parent,material,width,height,depth,shade=0){
  // Keep the LCD opening square while the outer chamfer rises into the sun hood.
  const positions=[],uv=[],indices=[]
  for(const [margin,corner,level] of [[0.003,0.0026,-0.0015],[0.003,0.0026,0.0003],[0.0022,0.002,0.0013],[0.001,0.001,0.0013],[0.0001,0.0001,-0.0006]]){
    const half=width/2+margin,rise=height/2+margin
    const loop=[[half,corner-rise],[half,rise-corner],[half-corner,rise],[corner-half,rise],
      [-half,rise-corner],[-half,corner-rise],[corner-half,-rise],[half-corner,-rise]]
    const start=positions.length/3
    for(const [index,[x,y]] of loop.entries()){
      const hood=level>0?shade*T.MathUtils.smoothstep(y,-height/2,height/2):0
      positions.push(x,y,depth+level+hood)
      uv.push(x/width+0.5,y/height+0.5)
      if(start){
        const a=start+index,b=start+(index+1)%8
        indices.push(a-8,b-8,a,a,b-8,b)
      }
    }
  }
  const bezel=new T.BufferGeometry()
  bezel.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  bezel.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  bezel.setIndex(indices);bezel.computeVertexNormals()
  add(parent,bezel,material)
}

export function marshalLampActive(signal,index){
  if(signal==='yellow')return index%3===1
  if(signal==='fullCourse')return index%3<2
  if(signal==='nextSlow')return index%3!==1
  if(signal==='chequered')return index%2===0
  return true
}

function formulaWarnings(cluster,marshals,anodized){
  const off=0x222733,colors={yellow:0xffd32b,fullCourse:0xffd32b,doubleYellow:0xffd32b,blue:0x3e8bff,green:0x46ed72,chequered:0xffffff,nextSlow:0xffcd25,slow80:0xff9826}
  const face=new T.MeshBasicMaterial({toneMapped:false})
  const lamps=new T.InstancedMesh(new T.SphereGeometry(0.0023,16,8),face,6)
  const matrix=new T.Matrix4(),color=new T.Color()
  lamps.name='marshal-lights';cluster.add(lamps)
  for(let index=0;index<6;index++)lamps.setMatrixAt(index,matrix.makeTranslation(index<3?-0.055:0.055,0.021-index%3*0.009,0.0074))
  lampSockets(cluster,anodized,lamps)
  let previous=null,over=false
  return {
    update(){
      const {signal,excess}=marshals
      if(signal===previous&&excess===over)return
      previous=signal;over=excess
      for(let index=0;index<6;index++){
        const active=marshalLampActive(signal,index)
        const tint=excess?0xff3229:colors[signal]
        lamps.setColorAt(index,color.set(active&&tint?tint:off))
      }
      lamps.instanceColor.needsUpdate=true
    }
  }
}

function gtWarnings(cluster,offset,span,anodized){
  const lamps=new T.InstancedMesh(new T.SphereGeometry(0.0034,12,8),basic(0xffffff),8)
  const matrix=new T.Matrix4(),color=new T.Color(),previous=new Int32Array(8).fill(-1)
  const off=0x1e2126
  let pausedAt,pausedDriver,pausedReset,changed=false
  lamps.name='corner-alerts';cluster.add(lamps)
  for(let index=0;index<8;index++){
    const side=index<4?-1:1,front=index%4<2
    lamps.setMatrixAt(index,matrix.makeTranslation(offset*side,(front?span:-span)+(index%2?-0.0045:0.0045),0.006))
  }
  lampSockets(cluster,anodized,lamps)
  function set(index,tint){
    if(previous[index]===tint)return
    lamps.setColorAt(index,color.set(tint))
    previous[index]=tint;changed=true
  }
  return {
    update(sim,paused){
      if(paused){pausedAt=sim.clock;pausedDriver=sim.player;pausedReset=sim.resetSerial}
      const frozen=pausedAt===sim.clock&&pausedDriver===sim.player&&pausedReset===sim.resetSerial
      const driving=!frozen&&!sim.finished&&sim.started!==false
      const abs=driving&&digitalAbs(sim),tc=driving&&digitalTc(sim)
      let corners=0
      for(const wheel of sim.wheels){
        const index=(wheel.side>0?4:0)+(wheel.front?0:2)
        corners|=1<<index
        const sliding=driving&&!wheel.airborne&&wheel.load!==0&&wheel.slip>0.6
        set(index,abs&&wheel.abs?0xffae16:tc&&wheel.tc?0x48f0d5:sliding?0xe67625:off)
        const tyre=tyreHeatLevel(sim,wheel.temperature)??0
        const heat=Math.max(brakeHeatLevel(sim,wheel.brakeTemp),tyre)
        set(index+1,heat===2?0xff2916:heat?0xff8c17:tyre===-2?0x489bfa:tyre===-1?0x8fe3ff:off)
      }
      for(let index=0;index<8;index+=2)if(!(corners&(1<<index))){set(index,off);set(index+1,off)}
      if(changed){lamps.instanceColor.needsUpdate=true;changed=false}
    }
  }
}

function mechanicalWarnings(cluster,center){
  const bulbs=new T.Group(),matrix=new T.Matrix4(),color=new T.Color()
  const lens=new T.SphereGeometry(0.0046,36,22),{normal}=lens.attributes
  const tint=new T.BufferAttribute(new Float32Array(normal.count*3),3)
  for(let index=0;index<normal.count;index++){
    const east=normal.getX(index),up=normal.getY(index),front=Math.max(0,normal.getZ(index))
    const edge=0.4+0.6*front
    const prism=0.13*Math.sin(19*east)*Math.sin(19*up)*front
    const highlight=1.9*Math.exp(-21*((east+0.29)**2+(up-0.44)**2))
    const value=edge+prism+highlight
    tint.setXYZ(index,value,value+2.4*highlight,value+5.4*highlight)
  }
  lens.setAttribute('color',tint)
  const lamps=new T.InstancedMesh(lens,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),3)
  cluster.add(bulbs);bulbs.add(lamps);lamps.name='mechanical-warnings'
  const active=[0xff3019,0xffb32a,0xff3020],dim=[0x400e09,0x422907,0x400c08]
  for(let index=0;index<3;index++)lamps.setMatrixAt(index,matrix.makeTranslation(center+(index-1)*0.024,0.052,0.003))
  let previous=-1
  return {
    update(sim){
      let flags=sim.rev>=0.96?4:0
      for(const wheel of sim.wheels){
        if(brakeHeatLevel(sim,wheel.brakeTemp))flags|=1
        if(tyreHeatLevel(sim,wheel.temperature)>0)flags|=2
      }
      if(flags===previous)return
      for(let index=0;index<3;index++)lamps.setColorAt(index,color.set(flags&(1<<index)?active[index]:dim[index]))
      lamps.instanceColor.needsUpdate=true;previous=flags
    }
  }
}

function shiftBoot(gate,material,rally){
  const segments=48,rings=24,base=rally?0.008:0,height=rally?0.036:0.055
  const profile=Array.from({length:rings+1},(_,ring)=>{
    const rise=ring/rings
    const width=T.MathUtils.lerp(rally?0.043:0.052,0.007,Math.pow(rise,0.85))
    const pleat=rally?Math.sin(rise*Math.PI*8)*0.0042:0
    return new T.Vector2(width+pleat,base+height*rise)
  })
  profile.push(new T.Vector2(0.00485,base+height))
  const geometry=new T.LatheGeometry(profile,segments),position=geometry.attributes.position
  position.setUsage(T.DynamicDrawUsage);geometry.attributes.normal.setUsage(T.DynamicDrawUsage)
  if(!rally)for(let column=0;column<=segments;column++)for(let ring=1;ring<rings;ring++){
    const index=column*profile.length+ring,angle=column*Math.PI*2/segments,rise=ring/rings
    const fold=Math.sin(6*angle+rise*2)+0.43*Math.sin(9*angle-rise*3.5)
    const scale=1+0.128*fold*Math.sin(rise*Math.PI)
    position.setX(index,position.getX(index)*scale);position.setZ(index,position.getZ(index)*scale)
  }
  const rest=position.clone(),previous=new T.Quaternion(0,0,0,0),point=new T.Vector3(),target=new T.Vector3()
  const boot=add(gate,geometry,material);boot.name='shift-boot'
  let previousDrop=0
  return lever=>{
    const rotation=lever.quaternion,drop=lever.position.y
    if(previous.equals(rotation)&&previousDrop===drop)return
    previous.copy(rotation);previousDrop=drop
    for(let index=0;index<position.count;index++){
      point.fromBufferAttribute(rest,index)
      target.copy(point).applyQuaternion(rotation).add(lever.position)
      point.lerp(target,T.MathUtils.smoothstep(point.y,base,base+height))
      position.setXYZ(index,point.x,point.y,point.z)
    }
    position.needsUpdate=true;geometry.computeVertexNormals()
    const normals=geometry.attributes.normal
    for(let index=0;index<profile.length;index++){
      const end=index+segments*profile.length
      point.fromBufferAttribute(normals,index).add(target.fromBufferAttribute(normals,end)).normalize()
      normals.setXYZ(index,point.x,point.y,point.z);normals.setXYZ(end,point.x,point.y,point.z)
    }
    geometry.computeBoundingSphere()
  }
}

function shiftMarking(lever,car,letters){
  const left=car.id===39
  const map=texture(256,256,ctx=>{
    ctx.fillStyle=car.id===38?'#ffe02a':car.id===55?'#cf1415':'#efece4'
    ctx.font='bold 33px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillRect(47,125,162,6)
    for(let column=0;column<4;column++){
      const east=50+52*column,slot=column-Number(left)
      if(slot<0||slot===3){
        ctx.fillText('R',east,left?67:189)
        ctx.fillRect(east-3,left?87:128,6,41)
      }else{
        ctx.fillText(2*slot+1,east,67);ctx.fillText(2*slot+2,east,189)
        ctx.fillRect(east-3,87,6,82)
      }
    }
  })
  const marking=new T.MeshBasicMaterial({map,alphaTest:0.35,toneMapped:false})
  marking.name='shift-pattern';letters.set(marking.name,marking)
  const cap=new T.SphereGeometry(0.01917,48,12,0,Math.PI*2,0,Math.PI/3)
  const {position,uv}=cap.attributes
  for(let index=0;index<position.count;index++)uv.setXY(index,0.5+position.getX(index)/0.034,0.5-position.getZ(index)/0.034)
  add(lever,cap,marking,0,0.103,0)
}

function gatePlate(gate,car,alloy,black){
  const count=transmission(car).gears.length,plate=gateGeometry(count)
  const top=add(gate,plate,alloy,0,0.0008,0);top.rotation.x=-Math.PI/2
  const strokes=[
    [[0,10,0,0,4.6,0,6,1.4,6,3.6,4.6,5,0,5],[2,5,6,10]],
    [[1,2.2,3,0,3,10],[0.5,10,5.5,10]],
    [[0,2,1.6,0,4.4,0,6,1.6,6,3.3,0,9.4,0,10,6,10]],
    [[0,1.6,1.6,0,4.4,0,6,1.6,6,3.4,4.4,5,6,6.6,6,8.4,4.4,10,1.6,10,0,8.4],[4.4,5,2,5]],
    [[5,10,5,0,4.5,0,0,6.8,6,6.8]],
    [[6,0,0,0,0,4.6,1.6,4,4.4,4,6,5.6,6,8.4,4.4,10,1.6,10,0,8.4]]
  ]
  for(let gear=0;gear<=count;gear++){
    const east=gateSlot(gear,count),south=gear%2?-0.052:0.052
    for(const path of strokes[gear])for(let index=2;index<path.length;index+=2){
      const across=path[index]-path[index-2],along=path[index+1]-path[index-1]
      const stroke=new T.PlaneGeometry(0.001*Math.hypot(across,along)+0.0012,0.00165)
      stroke.rotateX(-Math.PI/2);stroke.rotateY(-Math.atan2(along,across))
      add(gate,stroke,black,east+(path[index]+path[index-2]-6)*0.0005,0.00639,south+(path[index+1]+path[index-1]-10)*0.0005)
    }
  }
  for(const across of [-0.046,0.046])for(const south of [-0.052,0.052]){
    const east=count===4&&across>0&&south>0?0.05:across
    add(gate,new T.CylinderGeometry(0.0038,0.004,0.0018,16),alloy,east,0.0067,south)
    add(gate,new T.CylinderGeometry(0.0019,0.0019,0.0004,6),black,east,0.0076,south)
  }
}

function classicShiftCap(lever,car,knob,alloy,letters){
  const count=transmission(car).gears.length,reverse=gateSlot(0,count),first=gateSlot(1,count)
  const map=texture(256,256,ctx=>{
    ctx.fillStyle='#16171a';ctx.fillRect(0,0,256,256)
    ctx.fillStyle='#eee7d2';ctx.font='bold 43px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillRect(57,123,142,10)
    for(let gear=0;gear<=count;gear++){
      const east=62+132*(gateSlot(gear,count)-first)/(reverse-first),front=gear%2
      ctx.fillStyle=gear?'#eee7d2':'#fa6652'
      ctx.fillRect(east-5,front?93:123,10,40)
      ctx.fillText(gear||'R',east,front?64:193)
    }
  })
  const pattern=new T.MeshStandardMaterial({map,roughness:0.34,metalness:0.17})
  pattern.name='classic-shift-pattern';letters.set(pattern.name,pattern)
  const normal=new T.Vector3(-0.55,0.67,0.5).normalize(),center=new T.Vector3(0,0.103,0)
  const radius=0.021,trim=0.011,arc=Math.asin(trim/radius),depth=radius*Math.cos(arc)
  const dome=new T.SphereGeometry(radius,48,27,0,Math.PI*2,arc,Math.PI-arc)
  add(lever,dome,knob,...center).quaternion.setFromUnitVectors(lever.up,normal)
  const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),normal)
  const edge=center.addScaledVector(normal,depth)
  add(lever,new T.TorusGeometry(trim,0.0007,8,48),alloy,...edge).quaternion.copy(rotation)
  add(lever,new T.CircleGeometry(trim,48),pattern,...edge).quaternion.copy(rotation)
}

function manualShift(panel,gate,lever,side,pivoting,sequential=false,flexBoot=null,pushDown=false){
  let engaged=null,oldGear=0,transition=0,prior=-1,finish=0,reach=0,release=0,reset,player
  let east=0,south=0,pressure=0,pullAngle=0
  let startEast=0,startSouth=0,startPressure=0,startWeight=0,startPull=0
  lever.name='gear-lever'
  const shift=panel.shift={side,weight:0,knob:new T.Vector3(),orientation:sequential?new T.Quaternion():null}
  const twist=sequential?new T.Quaternion().setFromAxisAngle(lever.up,side*0.39):null
  const row=gear=>gear%2||gear===0&&pushDown?-0.034:0.034
  panel.moveLever=(sim,visible=true)=>{
    const count=sim.setup.gears.length
    const gear=sim.reversing?0:T.MathUtils.clamp(sim.gear,1,count)
    if(sim.clock<prior||sim.resetSerial!==reset||sim.player!==player)engaged=null
    prior=sim.clock;reset=sim.resetSerial;player=sim.player
    if(!visible&&engaged===gear&&(oldGear===gear||sim.clock>=finish))return
    if(engaged!==gear){
      const duration=sim.setup.shiftTime
      const timed=engaged>0&&gear>0&&sim.shift>0
      transition=sim.clock-(timed?T.MathUtils.clamp(duration-sim.shift,0,duration):0)
      const linking=engaged!==null&&transition<finish
      startEast=linking?east:gateSlot(engaged??gear,count,pushDown)
      startSouth=linking?south:row(engaged??gear)
      startWeight=linking?shift.weight:0
      startPull=linking?pullAngle:0
      startPressure=linking?pressure:Number(engaged===0)
      oldGear=engaged??gear;engaged=gear
      reach=(timed?Math.min(0.105,duration*0.4):0.105)*(1-startWeight)
      release=timed?duration:reach+duration
      finish=transition+release+0.14
    }
    const elapsed=sim.clock-transition
    const moving=elapsed>=0&&sim.clock<finish&&oldGear!==gear
    const phase=moving?(elapsed-reach)/(release-reach):1
    const grip=reach?T.MathUtils.lerp(startWeight,1,T.MathUtils.smoothstep(elapsed,0,reach)):1
    shift.weight=moving?grip*(1-T.MathUtils.smoothstep(elapsed,release,release+0.14)):0
    const across=T.MathUtils.smoothstep(phase,0.31,0.69)
    const out=1-T.MathUtils.smoothstep(phase,0,0.31),into=T.MathUtils.smoothstep(phase,0.69,1)
    east=T.MathUtils.lerp(startEast,gateSlot(gear,count,pushDown),across);south=out*startSouth+into*row(gear)
    if(sequential){
      const pull=Math.sign(gear-oldGear)*Math.sin(Math.PI*T.MathUtils.clamp(phase,0,1))*0.235
      pullAngle=T.MathUtils.lerp(pull,startPull,out)
    }
    if(pushDown)pressure=gear===0?T.MathUtils.lerp(startPressure,1,T.MathUtils.smoothstep(phase,0.08,0.31)):startPressure*(1-T.MathUtils.smoothstep(phase,0.31,0.59))
    if(!visible)return
    if(sequential)lever.rotation.x=pullAngle
    else if(pivoting){lever.rotation.z=-5*east;lever.rotation.x=5*south}
    else lever.position.set(east,0,south)
    if(pushDown){
      lever.position.copy(lever.up).applyQuaternion(lever.quaternion).multiplyScalar(-0.008*pressure)
    }
    flexBoot?.(lever)
    if(sequential)shift.orientation.copy(gate.quaternion).multiply(lever.quaternion).multiply(twist)
    shift.knob.set(0,0.103,0).applyQuaternion(lever.quaternion).add(lever.position).applyQuaternion(gate.quaternion).add(gate.position)
  }
}
function frontWishbones(root,car,hub,side,width,radius,carbon,alloy,black,bonnet){
  const arms=new T.Group(),upright=new T.Group(),links=[]
  arms.name=side<0?'wishbones-left':'wishbones-right'
  upright.name='front-upright'
  root.add(arms);hub.add(upright)
  const index=side<0?0:1,suspension=bonnet?.frontSuspension?.[index],source=bonnet?.frontUprights?.[index]
  const detailed=source?.children.some(mesh=>mesh.isMesh)
  const modern=![3,5].includes(car.id),pull=car.id===1
  const axle=-car.base/2,eye=car.height*0.801
  const lateral=suspension?.[0].relative.x??side*(0.017-width/2)
  if(detailed){
    const finishes=new Map()
    for(const part of source.children){
      if(!part.isMesh)continue
      if(!finishes.has(part.material))finishes.set(part.material,part.material.clone())
      const copy=add(upright,part.geometry.clone().deleteAttribute('uv'),finishes.get(part.material))
      copy.position.copy(part.position);copy.quaternion.copy(part.quaternion);copy.scale.copy(part.scale)
    }
  }else{
    const column=add(upright,new T.SphereGeometry(1,24,14),black,lateral,0,0)
    column.scale.set(0.048,0.147,0.116)
  }
  function mount(anchor,joint,size,chord,rod){
    const arm=add(arms,new T.CylinderGeometry(size,size,1,12),rod?black:modern?carbon:alloy)
    if(!detailed)add(upright,new T.SphereGeometry(0.019,14,8),alloy).position.copy(joint)
    arm.scale.z=chord/size
    links.push({joint,anchor,arm})
  }
  if(suspension){
    for(const {start,relative,thickness,chord,rod} of suspension){
      const anchor=start.clone();anchor.y-=eye
      mount(anchor,relative,thickness,chord,rod)
    }
  }else{
    const link=(start,height,offset,size,chord,rod)=>mount(new T.Vector3(side*start[0],start[1]-eye,axle+start[2]),new T.Vector3(lateral,height-radius,offset),size,chord,rod)
    const lower=modern?0.218:radius-0.093,upper=modern?0.451:radius+0.084
    for(const sign of [-1,1]){
      link([0.147,lower+0.008,sign*0.339],lower,sign*0.031,0.013,modern?0.039:0.016)
      link([0.147,upper-0.047,sign*0.262],upper,sign*0.031,0.013,modern?0.039:0.016)
    }
    link([0.138,pull?lower+0.019:upper-0.022,0.155],pull?upper+0.029:lower-0.006,0,0.014,0.027,true)
    link([0.115,radius-0.009,-0.134],radius-0.033,-0.116,0.011,0.022,true)
  }
  batch(upright)
  const span=new T.Vector3(),widthAxis=new T.Vector3(),normal=new T.Vector3(),basis=new T.Matrix4(),depth=new T.Vector3(0,0,1)
  function align(){
    for(const {joint,anchor,arm} of links){
      span.copy(joint).applyQuaternion(hub.quaternion).add(hub.position).sub(anchor)
      arm.position.copy(anchor).addScaledVector(span,0.5)
      arm.scale.y=span.length();span.normalize()
      widthAxis.crossVectors(depth,span).normalize()
      normal.crossVectors(widthAxis,span)
      arm.quaternion.setFromRotationMatrix(basis.makeBasis(widthAxis,span,normal))
    }
  }
  align();return align
}

// Reuse the immutable canvas between races. Every cockpit owns its sampler
// transform and can dispose its GPU texture independently on garage return.
function trimMap(create){
  let template
  return ()=>{
    template??=create()
    return template.clone()
  }
}

const darkWeave=trimMap(()=>{
  const map=texture(256,256,ctx=>{
    const pixels=ctx.createImageData(256,256),data=pixels.data
    // Two-over-two twill. Shade each tow across its width and roll both ends
    // under the crossing bundle, keeping the tile continuous at all four edges.
    const warp=[25,33,31,38,45,39,51,48,53,47,45,41,44,34,35,23]
    const weft=[29,44,38,55,50,61,68,57,76,69,74,58,60,56,47,35]
    for(let row=0;row<256;row++)for(let column=0;column<256;column++){
      const phase=((row>>4)+(column>>4))&3,vertical=phase<2
      const across=(vertical?column:row)&15,along=((vertical?row:column)&15)+16*(phase&1)
      const bend=(along-15.5)/16,squared=bend*bend,face=1-squared*squared
      const grey=(vertical?warp:weft)[across]*(0.63+0.48*face)
      const offset=(row*256+column)*4
      data[offset]=grey;data[offset+1]=grey+1;data[offset+2]=grey+4;data[offset+3]=255
    }
    ctx.putImageData(pixels,0,0)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(12,5);map.rotation=0.57
  return map
})

const hideGrain=trimMap(()=>{
  let seed=74163
  const random=()=>{
    seed=Math.imul(seed,1664525)+1013904223>>>0
    return seed/4294967296
  }
  const map=texture(384,384,ctx=>{
    const pixels=ctx.createImageData(384,384)
    const count=64,centers=Float64Array.from({length:count*count*3},random)
    const data=pixels.data
    for(let row=0;row<384;row++)for(let column=0;column<384;column++){
      const cellX=column/6,cellY=row/6,offset=(row*384+column)*4
      let nearest=5,next=5,pigment=0
      for(let up=Math.floor(cellY)-1;up<=Math.floor(cellY)+1;up++)for(let across=Math.floor(cellX)-1;across<=Math.floor(cellX)+1;across++){
        const center=((up+count)%count*count+(across+count)%count)*3
        const distance=(cellX-across-centers[center])**2+(cellY-up-centers[center+1])**2
        if(distance<nearest){next=nearest;nearest=distance;pigment=centers[center+2]}
        else next=Math.min(next,distance)
      }
      const grain=T.MathUtils.smoothstep(next-nearest,0,0.145)
      const shade=133+grain*68+pigment*24+random()*26
      data[offset]=data[offset+1]=data[offset+2]=shade;data[offset+3]=255
    }
    ctx.putImageData(pixels,0,0)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(8,1)
  return map
})

const suedeMap=trimMap(()=>{
  const map=texture(256,256,ctx=>{
    const pixels=ctx.createImageData(256,256),grain=new Float32Array(65536)
    let seed=13221
    for(let index=0;index<grain.length;index++){
      seed=Math.imul(1664525,seed)+1013904223>>>0
      grain[index]=seed/4294967296-0.5
    }
    const data=pixels.data,phase=Math.PI/128
    for(let row=0;row<256;row++){
      const curl=Math.sin(row*phase*3)*1.3,backing=Math.cos(row*phase*5)*0.8
      for(let column=0;column<256;column++){
        const index=row*256+column,offset=index*4
        const nap=column*phase*7+curl,slant=Math.sign(Math.cos(nap))
        const adjacent=((row+1)&255)*256+((column+slant)&255)
        const brushed=Math.sin(nap)*12+Math.sin((column+row)*phase*2+backing)*9
        const shade=188+brushed+grain[index]*81+grain[adjacent]*57
        data[offset]=data[offset+1]=shade;data[offset+2]=shade+2;data[offset+3]=255
      }
    }
    ctx.putImageData(pixels,0,0)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(10,1)
  return map
})

function brushedFabric(){
  const map=suedeMap()
  return new T.MeshPhysicalMaterial({color:0x48484c,map,roughness:0.94,bumpMap:map,bumpScale:0.00075,sheen:0.64,sheenColor:0x838186,sheenRoughness:0.82})
}

function openWheelNose(hood,car,paint,bonnet){
  const {id}=car,tools=coachTools({parent:hood}),{grid,trim}=tools
  const {monocoque,roof,flank,nose,wind,numberAt}=bonnet
  if(monocoque){
    const accent=id===4?steel(car.color):steel(id===1?0xffc324:0xffce1c,0.28,0.25)
    if(id===4)paint.color.setHex(0x1e232c)
    grid(paint,52,90,(arc,progress)=>monocoque(arc*0.5,progress*0.494))
    if(id===1)grid(accent,22,24,(arc,progress)=>{
      const [east,up,south]=monocoque(arc*0.5,progress*0.146)
      return [east*1.023,up+0.003,south-0.004]
    })
    for(const side of [-1,1])grid(accent,3,55,(fraction,progress)=>{
      const [east,up,south]=monocoque(0.25+side*(0.095+fraction*0.014),0.104+progress*0.39)
      return [east*1.008,up+0.002,south]
    })
    formulaNumber(id,monocoque,grid,steel(id===1?0xef253b:0xf7f8fa,0.28,0.25),true)
    return
  }
  const lotus=id===5,accent=lotus?steel(0xd9b677,0.618,0.238):steel(car.color)
  if(!lotus)paint.color.setHex(0xf9faf7)
  racingNumber(tools,steel(lotus?0xdfbd7a:0x191c22,0.111,0.533),lotus,numberAt)
  for(const side of [-1,1]){
    grid(paint,82,28,(along,ratio)=>roof(side,nose+(wind-nose)*along,1-(1-ratio)**2))
    grid(paint,82,12,(along,ratio)=>flank(side,nose+(wind-nose)*along,ratio))
    if(lotus){
      trim(accent,0.005,along=>roof(side,nose+0.064+(wind-nose-0.104)*along,0.796,0.004),53)
      trim(accent,0.004,along=>flank(side,nose+0.097+(wind-nose-0.097)*along,0.18,0.005),38)
    }else{
      grid(accent,42,14,(along,ratio)=>roof(side,T.MathUtils.lerp(-1.047-0.374*ratio,-0.711,along),ratio,0.004))
      grid(accent,43,17,(along,ratio)=>flank(side,T.MathUtils.lerp(-1.421+0.207*ratio,wind,along),ratio,0.004))
    }
  }
}

function tunnelFinish(paint,sunGain){
  paint.vehicleFinish.sunGain=sunGain
  const pose={value:new T.Vector4()},compile=paint.onBeforeCompile
  paint.webgpuTunnelPose=pose.value
  const signature=paint.customProgramCacheKey()+'-tunnel-strips-bonnet-sun'
  paint.customProgramCacheKey=()=>signature
  paint.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.tunnelPose=pose
    shader.uniforms.bonnetSunGain=sunGain
    // vehicleFinish has expanded lights_fragment_begin for panel shadows.
    const light='getDirectionalLightInfo( directionalLight, directLight );'
    shader.fragmentShader='uniform float bonnetSunGain;\n'+shader.fragmentShader.replace(light,light+' directLight.color*=bonnetSunGain;')
    const axes='varying vec3 cabinAcross;\nvarying vec3 cabinUp;\n'
    shader.vertexShader=axes+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      cabinAcross=normalize(modelViewMatrix[0].xyz);
      cabinUp=normalize(modelViewMatrix[1].xyz);`)
    shader.fragmentShader=axes+'uniform vec4 tunnelPose;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      #ifdef USE_CLEARCOAT
        if(tunnelPose.w>0.){
          vec3 bounced=reflect(-normalize(vViewPosition),clearcoatNormal);
          vec3 direction=vec3(dot(bounced,cabinAcross),dot(bounced,cabinUp),dot(bounced,cross(cabinAcross,cabinUp)));
          float travel=(7.07-finishPoint.y)/max(.12,direction.y);
          vec3 hit=finishPoint+direction*travel;
          float forward=-hit.x*tunnelPose.z-hit.z*tunnelPose.w;
          float span=abs(tunnelPose.y+hit.x*tunnelPose.w-hit.z*tunnelPose.z);
          float station=tunnelPose.x+forward;
          float blur=clamp(.031*travel+.063,.12,.98);
          float across=abs(span-4.71);
          float strip=1.-smoothstep(.185-blur,.185+blur,across);
          float gap=abs(mod(station-1575.,6.)-3.);
          strip*=1.-smoothstep(2.35-blur,2.35+blur,gap);
          strip*=smoothstep(1574.5,1575.5,station)*(1.-smoothstep(1814.5,1815.5,station));
          strip*=1.-smoothstep(16.,28.,travel);
          float sheen=pow(1.-abs(dot(clearcoatNormal,normalize(vViewPosition))),5.);
          outgoingLight+=vec3(1.,.907,.68)*strip*(.39+2.35*sheen)*min(1.,.25/blur);
        }
      #endif
      #include <opaque_fragment>`)
  }
  return sim=>{
    const track=sim.path?.track
    if(track?.id!=='MC'||sim.settings.wet&&sim.settings.reflections===false){pose.value.w=0;return}
    const station=T.MathUtils.euclideanModulo(sim.progress,track.length)
    if(station<1540||station>1845){pose.value.w=0;return}
    const yaw=sim.yaw-sim.road.yaw
    pose.value.set(station,sim.side,Math.sin(yaw),Math.cos(yaw))
  }
}

// Body-space estimates from the head restraint, dashboard and steering hub.
// Mirror radii are effective optical radii in metres, driver then passenger.
const gt3Eye={height:1,depth:0.064,curvature:[1.55,1.22],shoulder:[.185,-.209,.081],interior:[.317,.161,-.449]}
const driverEyes={
  28:{height:.914,depth:.127,curvature:[1.47,1.21],shoulder:[.182,-.203,.069],interior:[.291,.13,-.455]},
  34:{height:.952,depth:.150,curvature:[1.62,1.24],shoulder:[.19,-.216,.056],interior:[.311,.139,-.468]},
  6:{height:0.738,depth:-0.166},
  7:{height:0.743,depth:-0.069},
  8:{height:0.833,depth:-0.105},
  9:{height:0.863,depth:-0.124},
  10:{height:0.733,depth:-0.174},
  11:{height:0.768,depth:-0.133},
  33:gt3Eye,
  36:{height:1.113,depth:0.137},
  38:{height:0.903,depth:0.012},
  39:{height:1.032,depth:0.397},
  40:{height:1.107,depth:0.095},
  41:{height:1.078,depth:0.044},
  42:{height:1.053,depth:0.121},
  43:{height:1.060,depth:0.062},
  15:{height:0.991,depth:-0.186},
  16:{height:0.978,depth:0.296},
  17:{height:1.048,depth:0.119},
  18:{height:0.915,depth:-0.134},
  19:{height:0.854,depth:-0.203},
  20:{height:1.103,depth:0.117},
  21:{height:0.910,depth:-0.072},
  22:{height:1.070,depth:0.057},
  60:gt3Eye,
  61:gt3Eye
}

function eyeHeight(car){
  return driverEyes[car.id]?.height??car.height*0.801
}

function eyeDepth(car){
  return driverEyes[car.id]?.depth??-0.24
}

function sideMirrorRadius(car,side,mirrorSide){
  const radii=driverEyes[car.id]?.curvature
  return radii?radii[side===mirrorSide?0:1]:side===mirrorSide||'FCGPR'.includes(car.type)?0:1.2
}

function visibleBonnet(root,car,centerline,black,prototype,bonnet,native){
  const hood=new T.Group(),touring=car.id===60||car.id===61
  const formula=car.type==='F'
  const historic=car.type==='C'?bonnet:null
  const road=!prototype&&!historic&&bonnet?.cap
  hood.name=formula?'formula-nose':prototype?'endurance-bonnet':historic?'classic-bonnet':road?'road-bonnet':'flat-six-bonnet';root.add(hood)
  hood.position.set(centerline,-eyeHeight(car),formula?0:-eyeDepth(car))
  const paint=new T.MeshPhysicalMaterial({color:car.color,metalness:0.47,roughness:0.211,clearcoat:1,clearcoatRoughness:0.091,side:T.DoubleSide})
  if(car.id===34)paint.setValues({metalness:.245,roughness:.233,clearcoat:.64,clearcoatRoughness:.097})
  if(car.id===33)paint.setValues({metalness:.318,roughness:.229,clearcoat:1,clearcoatRoughness:.101})
  const graphite=formula||prototype||historic||road?null:metal(0x22252c,0.39,0.29),voidMat=formula||prototype||road?null:metal(0x05070a,0.05,0.86)
  const gt=car.type==='G',rally=car.type==='R'
  const cowl=road?metal(0x232629,0.23,0.56):null
  if(cowl)cowl.side=T.DoubleSide
  const tools=prototype||gt||rally||historic?coachTools({parent:hood}):null
  const trim=gt||rally?{id:car.id,axle:car.base/2,silver:metal(0xafbac4,0.76,0.231),black,paint,
    ...(gt?{steelBlue:steel(0x215ac6)}:rallyColors(car.id))}:null
  const stripe=prototype?metal(prototype.accent,0.278,0.235):car.id===12?metal(0xf9680b,0.19,0.277):car.id===13?metal(0xf9f5eb,0.138,0.284):null
  const pearl=prototype||historic?metal(0xf5f6fa,0.34,0.27):null
  if(historic)for(const finish of [pearl,voidMat,tools.grate,tools.inlet])finish.side=T.DoubleSide
  const line=(material,points,radius,count)=>{
    const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
    add(hood,new T.TubeGeometry(curve,count,radius,radius>0.005?8:5),material)
  }
  if(formula)openWheelNose(hood,car,paint,bonnet)
  else for(const side of [-1,1]){
    const patch=(material,columns,rows,point)=>{
      const surface=new T.PlaneGeometry(1,1,columns,rows),position=surface.attributes.position
      for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
        position.setXYZ(row*(columns+1)+col,...point(col/columns,side>0?1-row/rows:row/rows))
      }
      surface.computeVertexNormals();add(hood,surface,material)
    }
    const closeDeck=(deck,count)=>{
      patch(black,4,count,(along,column)=>{
        const [east,rise,south]=deck(1,column)
        return [east,T.MathUtils.lerp(rise,eyeHeight(car)-0.316,along),south+0.026*along]
      })
      line(black,Array.from({length:count+1},(_,column)=>deck(1,column/count)),0.006,count+11)
    }
    if(road){
      const {nose,cap,opening}=bonnet
      const depth=along=>nose+along*(-1.117-nose)
      patch(paint,80,44,(along,ratio)=>{
        const station=depth(along)
        return cap(side,station,1-(1-(opening?.(station)??0))*(1-ratio)**1.625)
      })
      const seal=ratio=>cap(side,depth(1),1-(1-(opening?.(depth(1))??0))*(1-ratio)**1.625)
      patch(cowl,6,44,(along,ratio)=>{
        const [east,up,south]=seal(ratio)
        return [east,up-0.34*along,south-0.022*along]
      })
      patch(cowl,6,44,(along,ratio)=>{
        const [east,up,south]=seal(ratio)
        return [east,T.MathUtils.lerp(up-0.033,eyeHeight(car)-0.297,along),south+0.135*along]
      })
      line(black,Array.from({length:45},(_,index)=>seal(index/44)),0.0043,55)
      if(side===1)bonnet.hoodVent?.(patch,paint)
      if(trim){
        const decorate=gt?gtBonnet:rallyBonnet
        decorate({...tools,nose,cap,grid:patch},{...trim,side})
        continue
      }
      const points=[]
      for(let index=0;index<=35;index++){
        const along=0.077+0.923*index/35,station=depth(along),ratio=0.524+0.167*along
        if(opening?.(station)>ratio)break
        const point=cap(side,station,ratio)
        point[1]+=0.0015;points.push(point)
      }
      if(points.length>2)line(black,points,0.0021,48)
      continue
    }
    if(historic){
      const {nose,cap}=historic
      const track=(depth,ratio,lift=0)=>cap(side,depth,ratio,lift)
      const glassStart=car.id===12?-1.419:car.id===13?-1.02:-1.113
      const edge=ratio=>T.MathUtils.lerp(glassStart,-0.947,T.MathUtils.smoothstep(ratio,0.21,0.77))
      const deck=(along,column)=>{
        const ratio=1-(1-column)**1.625
        return track(T.MathUtils.lerp(nose,edge(ratio),along),ratio)
      }
      patch(paint,90,51,deck)
      closeDeck(deck,51)
      const classicKit={...tools,...historic,grid:patch}
      if(side===1)raceRoundel(classicKit,{car},pearl,voidMat)
      classicLouvers(classicKit,{car,paint,low:false},side)
      if(car.id===12){
        const band=(along,ratio)=>track(T.MathUtils.lerp(nose,glassStart,along),ratio*0.171,0.003)
        patch(stripe,45,9,band)
        line(black,Array.from({length:31},(_,index)=>band(index/30,1)),0.0035,39)
      }else if(car.id===13){
        gt40Filler(classicKit,side)
        patch(stripe,63,9,(along,ratio)=>track(T.MathUtils.lerp(nose,glassStart,along),0.024+0.153*ratio,0.003))
      }
      continue
    }
    if(prototype){
      const {front,crown,center,windshield}=prototype
      const spine=(along,ratio)=>center(side,T.MathUtils.lerp(front,windshield,along),ratio)
      const edge=ratio=>T.MathUtils.lerp(windshield,-0.947,T.MathUtils.smoothstep(ratio,0,0.67))
      const wing=(along,ratio)=>crown(side,T.MathUtils.lerp(front,edge(ratio),along),ratio)
      patch(paint,77,18,spine);closeDeck(spine,18)
      patch(paint,77,44,wing);closeDeck(wing,44)
      prototypeTrim({...prototype,id:car.id,side,tools:{...tools,grid:patch},stripe,pearl,paint,frontOnly:true,frontEdge:edge})
      continue
    }
    patch(paint,78,58,(along,across)=>gt3Top(side,-2.222+1.485*along,1-(1-across)**1.82))
    line(black,Array.from({length:25},(_,index)=>gt3Cap(side,-2.175+1.22*index/24,0.397+0.176*index/24,0.003)),0.003,31)
    gt3Outlets({side,touring,patch,line,black,voidMat,graphite})
  }
  // Panel bracing and crease restoration address triangle corners directly.
  batch(hood,false)
  let bonnetDepth
  if(root.getObjectByName('windscreen-plane')){
    hood.renderOrder=-1
    const last=hood.children.find(mesh=>mesh.material===paint)
    last.renderOrder=1
    last.frustumCulled=false
    // The windscreen must pass over the entire bonnet. With deferred SSR,
    // move just the covered samples behind the glass, leaving the clear
    // depth reserved for the background. Allow for 16-bit depth buffers.
    bonnetDepth=new T.ShaderMaterial({
      colorWrite:false,depthFunc:T.GreaterDepth,
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.99998,1.);}',
      fragmentShader:'void main(){gl_FragColor=vec4(0.);}'
    })
    if(native){
      // Keep depth writes inside the active MSAA pass. Sort this draw after
      // the complete bonnet, before all opaque parts of the cabin.
      bonnetDepth.webgpuCockpit={kind:'bonnetDepth'}
      const reset=new T.Group()
      reset.renderOrder=-.5
      const screen=add(reset,new T.PlaneGeometry(2,2),bonnetDepth)
      screen.name='bonnet-depth';screen.frustumCulled=false
      root.add(reset)
    }else last.onAfterRender=(renderer,scene,camera)=>{
      const backdrop=scene?.userData?.reflectionBackdrop
      if(!backdrop?.visible)return renderer.clearDepth()
      const screen=backdrop.children[0]
      renderer.renderBufferDirect(camera,scene,screen.geometry,bonnetDepth,screen,null)
    }
  }
  if(bonnet?.fixed)fitOverhang(hood.children.map(mesh=>mesh.geometry),bonnet.fixed,bonnet.forward)
  if(touring)for(const mesh of hood.children)mesh.geometry.scale(car.width/1.90,car.height/1.2934,1)
  vehicleFinish(paint)
  const sunGain={value:1}
  const illumination=[tunnelFinish(paint,sunGain)]
  const rig={finish:[paint]},panels=deformation(hood,car)
  let bonnetActive=false
  let wet=false
  function clearWater(){
    if(wet){wetFinish([rig],false);wet=false}
  }
  return {
    hood,paint,clearWater,sunGain,
    coat(material){
      vehicleFinish(material);rig.finish.push(material);illumination.push(tunnelFinish(material,sunGain))
    },
    damage(sim){
      // Wet surfaces track water even before the first contact. Run one
      // final update after repair or drying to clear the previous state.
      const damage=sim.settings.damage===false?null:sim.damage
      const active=!!(sim.settings.wet||damage?.total||damage?.mirrorStrikes)
      if(active||bonnetActive){
        bonnetActive=true
        panels.dent(damage,sim)
        bonnetActive=active
      }
      for(const illuminate of illumination)illuminate(sim)
    },
    weather(sim,cover,wash){
      if(wet!==Boolean(sim.settings.wet)){
        wet=Boolean(sim.settings.wet);wetFinish([rig],wet)
      }
      if(wet)updateWetFinish(rig,sim.clock,cover,sim.speed,wash,undefined,sim)
      updateRaceFinish(rig,sim)
    },
    dispose(){clearWater();panels.restore();bonnetDepth?.dispose()}
  }
}

function historicVisor(root,visor,rubber,alloy,bodywork,lotus){
  const fairing=new T.Group();fairing.name='historic-visor';root.add(fairing)
  const {grid,trim,oval}=coachTools({parent:fairing})
  const pane=new T.MeshBasicMaterial({color:0xa6cbd8,side:T.DoubleSide,transparent:true,opacity:0.078,depthWrite:false})
  pane.forceSinglePass=true
  const station=visor[1](0,0)[2]
  const sheet=(across,ratio)=>{
    const half=visor[across<0.5?-1:1],along=Math.abs(2*across-1)
    const [east,up,south]=half(along,ratio)
    const rise=up-half(along,0)[1]
    return [east*1.29,rise-0.129-0.013*along**2,-0.993+(south-station)*0.421]
  }
  const cowl=(across,depth)=>{
    const [east,up,south]=sheet(across,0),outer=Math.abs(2*across-1)
    const arch=T.MathUtils.lerp(lotus?-0.098:-0.119,-0.197,outer**2)
    const rise=T.MathUtils.lerp(up,arch,depth)+0.007*Math.sin(Math.PI*depth)
    return [east*(1-depth*0.12),rise,T.MathUtils.lerp(south,-0.634-0.062*outer**2,depth)]
  }
  grid(bodywork,78,20,(across,depth)=>cowl(1-across,depth))
  const skirt=grid(rubber,78,3,(across,depth)=>{
    const [east,up,south]=cowl(1-across,1)
    return [east,up-depth*0.133,south+0.002*depth]
  })
  const uv=new T.BufferAttribute(new Float32Array(79*4*2),2)
  for(let index=0;index<uv.count;index++)uv.setXY(index,index%79/78,Math.floor(index/79)/3)
  skirt.geometry.setAttribute('uv',uv)
  trim(rubber,0.004,across=>cowl(across,1),78)
  trim(rubber,0.00165,across=>sheet(across,1),78)
  trim(rubber,0.0034,across=>sheet(across,0),78)
  for(const side of [-1,1])for(const distance of [0.43,0.62,0.81]){
    const anchor=sheet(0.5+side*distance*0.5,0)
    oval(alloy,anchor,[0.004,0.0045,0.0052])
  }
  batch(fairing)
  const glass=grid(pane,78,9,sheet);glass.name='historic-visor-glass'
  let water
  function update(sim,rain,visible=true){
    if(sim.settings.wet&&!water)water=visorRain(glass,rain.mirrorMaterial)
    water?.update(sim,rain,visible)
  }
  return {
    get refracts(){return water?.refracts},
    advance(sim,rain){update(sim,rain,false)},
    update,dispose(){water?.dispose()}
  }
}

function visorRain(glass,material){
  const shape=glass.geometry.attributes.position,geometry=dropGeometry(material),total=128
  const stride=glass.geometry.userData.gridColumns??79,columns=stride-1,rows=shape.count/stride-1
  const positions=new T.BufferAttribute(new Float32Array(total*3),3).setUsage(T.DynamicDrawUsage)
  const beads=new T.BufferAttribute(new Float32Array(total*3),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',positions);geometry.setAttribute('bead',beads)
  const drops=dropMesh(geometry,material);glass.add(drops)
  drops.name='historic-visor-droplets';drops.frustumCulled=false;drops.renderOrder=0.1
  let seed=8147,previous=-1,generation,pending=false,refracts=false
  const coverage=[0,0],source=[0,0],supply=[0,0]
  let sampledAt=-1
  const half=total/2
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  let cells
  const point=new T.Vector3(),corner=new T.Vector3()
  const widthAxis=new T.Vector3(),riseAxis=new T.Vector3(),slope={}
  const localDown=new T.Vector3(),bodyTilt=new T.Euler(),inverseTilt=new T.Quaternion()
  function surface(across,rise){
    const column=across*columns,row=rise*rows,east=column%1,up=row%1
    const base=Math.floor(row)*stride+Math.floor(column)
    point.fromBufferAttribute(shape,base).multiplyScalar(1-Math.max(east,up))
    point.addScaledVector(corner.fromBufferAttribute(shape,base+stride+1),Math.min(east,up))
    point.addScaledVector(corner.fromBufferAttribute(shape,base+(east>up?1:stride)),Math.abs(east-up))
    return point
  }
  function tangents(across,rise){
    const column=across*columns,row=rise*rows,base=Math.floor(row)*stride+Math.floor(column)
    const first=column%1>row%1
    const horizontal=first?base:base+stride,vertical=first?base+1:base
    widthAxis.fromBufferAttribute(shape,horizontal+1).sub(corner.fromBufferAttribute(shape,horizontal)).multiplyScalar(columns)
    riseAxis.fromBufferAttribute(shape,vertical+stride).sub(corner.fromBufferAttribute(shape,vertical)).multiplyScalar(rows)
  }
  function draw(){
    let count=0
    refracts=false;pending=false
    for(let index=0;index<cells.length;index++){
      const cell=cells[index]
      if(cell.age<0||cell.size<0.7)continue
      refracts||=cell.size>2
      surface(cell.across,cell.rise)
      positions.setXYZ(count,point.x,point.y,point.z+0.0005)
      beads.setXYZ(count,cell.size,cell.stretch,cell.tilt);count++
    }
    publishDrops(geometry,count)
    drops.visible=count>0
  }
  return {
    get refracts(){return drops.visible&&refracts},
    update(sim,rain,visible=true){
      if(generation!==rain.generation){
        generation=rain.generation;seed=8147;previous=sampledAt=-1
        coverage.fill(0);source.fill(0);supply.fill(0)
        pending=refracts=drops.visible=false
        setDropCount(geometry,0)
      }
      if(!sim.settings.wet)return
      if(sim.clock===previous){if(visible&&pending)draw();return}
      const speed=T.MathUtils.clamp(sim.speed/84,-0.25,1),pace=Math.min(1,Math.abs(sim.speed)/84)
      if(sampledAt!==sim.clock){
        const field=sim.glassRainClock===sim.clock?sim.glassRainField:null
        const spray=sprayWash(sim)
        const rainfall=0.36+pace*0.53
        const elapsed=sim.clock-sampledAt,initial=sampledAt<0||elapsed<0||elapsed>0.68
        sampledAt=sim.clock
        for(let side=0;side<2;side++){
          const sky=field?.at(side?0.5:-0.5,0.18)??rain.exposure
          const wash=side?(spray.rightLow??spray.right):(spray.leftLow??spray.left)
          const level=Math.min(1,(sky*rainfall+wash*0.84)*1.1)
          supply[side]=initial?level:Math.max(level,supply[side])
          const wet=source[side],water=coverage[side]
          const target=source[side]=initial?level:wet+(level-wet)*(1-Math.exp(-elapsed*(level>wet?6:3)))
          coverage[side]=initial?target:water+(target-water)*(1-Math.exp(-elapsed*(target>water?4:0.6+pace)))
        }
      }
      if(!visible){
        if(previous>=0&&sim.clock-previous<0.1)return
        drops.visible=false
      }
      const fresh=previous<0||sim.clock-previous>0.68
      const delta=fresh?0:sim.clock-previous
      previous=sim.clock
      if(Math.max(coverage[0],coverage[1])*half*4.25<0.7){
        if(cells)for(const cell of cells)cell.age=-1
        supply.fill(0)
        pending=false;drops.visible=false;refracts=false
        setDropCount(geometry,0)
        return
      }
      cells??=Array.from({length:total},()=>({age:-1}))
      const road=Number.isFinite(sim.road?.grade+sim.road?.bank+sim.road?.yaw+sim.yaw)?roadFrame(sim.road,sim.yaw,slope):null
      const pitch=road?.pitch??0,roll=road?.roll??0,level=Math.cos(pitch)
      localDown.set(-Math.sin(roll)*level,-Math.cos(roll)*level,Math.sin(pitch))
      localDown.applyQuaternion(inverseTilt.setFromEuler(bodyTilt.set(sim.pitch||0,0,sim.roll||0)).invert())
      const cross=(rainfallWind.east*Math.cos(sim.yaw)+rainfallWind.south*Math.sin(sim.yaw))*rain.exposure-sim.lat-(sim.yawRate||0)*0.85
      const wind=T.MathUtils.clamp(cross*0.012-sim.lateral*0.006,-0.25,0.25)
      const lift=speed*2.2+T.MathUtils.clamp(sim.accel*0.03,-0.31,0.31)
      for(let index=0;index<cells.length;index++){
        const cell=cells[index],side=index%2,slot=index>>1
        const strength=Math.min(1,coverage[side]*half-slot)
        if(strength<=0){cell.age=-1;continue}
        if(fresh||cell.age<0){
          if(slot>=supply[side]*half){cell.age=-1;continue}
          cell.across=0.05+(side+random())*0.45;cell.rise=0.15+random()*0.72
          cell.radius=1.25+random()**3*3;cell.slide=random()**3;cell.age=fresh?random():0;cell.pooled=0
        }
        tangents(cell.across,cell.rise)
        const drift=wind+(cell.across-0.5)*speed*0.62+0.07*localDown.dot(widthAxis)/Math.max(0.04,widthAxis.lengthSq())
        const rise=lift+0.48*localDown.dot(riseAxis)/Math.max(0.012,riseAxis.length())
        cell.across+=drift*cell.slide*delta;cell.rise+=rise*cell.slide*delta;cell.age+=delta
        if(cell.rise<0.085&&rise<0){
          cell.rise=0.085;cell.pooled+=delta
          cell.across+=(cell.across-0.5)*cell.slide*delta*0.24
        }else cell.pooled=0
        const margin=Math.min(cell.across-0.03,0.97-cell.across,cell.rise-0.025,0.92-cell.rise)
        if(cell.pooled>=0.54){cell.age=-1;continue}
        if(margin<=0){cell.age=-1;continue}
        cell.size=cell.radius*Math.min(1,strength,cell.age*9,margin*17,(0.54-cell.pooled)*5)
        const eastRate=widthAxis.x*drift+riseAxis.x*rise,upRate=widthAxis.y*drift+riseAxis.y*rise
        cell.tilt=cell.pooled?4:T.MathUtils.clamp(eastRate*Math.sign(upRate)/Math.max(0.012,Math.abs(upRate)),-4,4)
        cell.stretch=1+Math.min(0.55,cell.slide*Math.hypot(eastRate,upRate)*2.8)
      }
      supply.fill(0)
      pending=!visible
      if(visible)draw()
    },dispose(){geometry.dispose()}
  }
}

function formulaRim(root,car,coaming,carbon,black,rubber,alloy,bodywork){
  const surround=new T.Group();surround.name='formula-coaming';root.add(surround)
  const accent=car.id===4?bodywork:metal(car.id===1?0xffc324:0xffce1c,0.28,0.25)
  const shell=car.id===4?carbon:bodywork
  for(const side of [-1,1]){
    const lip=(along,ratio,lift=0)=>{
      const [east,up,south]=coaming[side](along,ratio,lift)
      const junction=T.MathUtils.smoothstep(along,0,0.112)
      return [east*1.72*junction,up-0.745+0.035*(1-junction),south*1.86-0.087]
    }
    const surface=(material,rows,sample)=>{
      const shape=new T.PlaneGeometry(1,1,52,rows),{position,uv}=shape.attributes
      for(let index=0;index<position.count;index++){
        const along=uv.getX(index)*0.506,ratio=side===1?uv.getY(index):1-uv.getY(index)
        position.setXYZ(index,...sample(along,ratio));uv.setXY(index,along*2,ratio)
      }
      shape.computeVertexNormals();add(surround,shape,material)
    }
    surface(rubber,23,lip)
    surface(accent,2,(along,ratio)=>lip(along,0.601+0.031*ratio,0.001))
    surface(carbon,8,(along,ratio)=>lip(along,0.737+0.257*ratio,0.001))
    surface(shell,6,(along,ratio)=>lip(along,0.26+0.161*ratio,0.0014))
    surface(accent,2,(along,ratio)=>lip(along,0.195+0.022*ratio,0.0012))
    surface(black,3,(along,ratio)=>lip(along,0.011+0.089*ratio,0.0009))
    surface(carbon,6,(along,ratio)=>{
      const [east,up,south]=lip(along,0)
      return [east*(1-0.085*ratio),up-0.247*ratio,south]
    })
    surface(shell,9,(along,ratio)=>{
      const [east,up,south]=lip(along,1)
      return [east+side*0.08*Math.sin(ratio*1.8),up-0.093*ratio**1.6,south]
    })
    for(const along of [0.134,0.217,0.313]){
      const [east,up,south]=lip(along,0.323,0.0023)
      const bolt=add(surround,new T.SphereGeometry(0.007,18,10),alloy,east,up,south)
      bolt.scale.y=0.42
      add(surround,new T.CylinderGeometry(0.0028,0.0028,0.0018,6),black,east,up+0.0023,south)
    }
  }
  batch(surround)
}

const roadRimRadius=0.19,roadRimSection=0.018,roadGripExtra=0.0032
const roadsterDialSpacing=0.114,roadsterDialScale=0.000307

function rimLift(level,lower,upper=0){
  const span=Math.max(0,Math.abs(level)-.784)/.216
  return (level<0?lower:-upper)*span*span
}

function instrumentEdge(point,projection){
  point.applyMatrix4(projection)
  if(point.w<=0||point.z<=-point.w||point.z>=point.w)return 1
  return Math.max(Math.abs(point.x),Math.abs(point.y))/point.w
}

function dialEdge(cluster,center,radius,wheel,spokes=false){
  const cameraSpace=new T.Matrix4(),sample=new T.Vector4()
  const rim=Array.from({length:16},(_,index)=>{
    const angle=index*Math.PI/8
    return new T.Vector4(center.x+radius*Math.cos(angle),center.y+radius*Math.sin(angle),center.z,1)
  })
  const obstruction=rimSightline(cluster,wheel,rim,spokes)
  return camera=>{
    if(!camera)return 0
    cluster.updateWorldMatrix(true,false)
    cameraSpace.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(cluster.matrixWorld)
    let edge=0
    for(const point of rim){
      edge=Math.max(edge,instrumentEdge(sample.copy(point),cameraSpace))
      if(edge>=1)return 1
    }
    return Math.max(T.MathUtils.smoothstep(edge,0.93,1),obstruction?.(camera)??0)
  }
}

function fitDialControls(wheel,cluster,car){
  const nsx=car.id===38,mx5=car.id===39
  if(nsx||mx5){
    wheel.scale.setScalar((nsx?0.18:0.167+0.016)/(roadRimRadius+roadRimSection+roadGripExtra))
    wheel.position.y=nsx?-0.21:-0.211
    cluster.scale.setScalar(wheel.scale.x)
  }else{
    wheel.position.y=car.id===31?-0.221:-0.213
    cluster.position.y=-0.154
    cluster.scale.setScalar(0.87)
  }
  const tachRadius=cluster.getObjectByName('tach-needle').userData.length
  const speed=cluster.getObjectByName('speed-needle')
  const speedRadius=speed.userData.length,center=speed.position
  const edge=dialEdge(cluster,center,speedRadius,wheel)
  const eye=new T.Vector3(),inverse=new T.Quaternion(),root=cluster.parent
  return (seat,camera)=>{
    eye.set(0,0,0)
    if(seat)eye.copy(seat)
    eye.sub(root.position).applyQuaternion(inverse.copy(root.quaternion).invert())
    const lift=eye.y,reach=eye.z
    const separation=reach-cluster.position.z-center.z*cluster.scale.x
    if(separation<=0)return edge(camera)
    const projection=(reach-wheel.position.z)/separation
    if(projection<=0||projection>=1)return edge(camera)
    const level=T.MathUtils.lerp(lift,cluster.position.y+center.y*cluster.scale.x,projection)-wheel.position.y
    const projectedScale=cluster.scale.x*projection
    const clearance=level-tachRadius*projectedScale-0.05*wheel.scale.x
    if(clearance<=-0.005)return 1
    return Math.max(1-T.MathUtils.smoothstep(clearance,-0.005,0),edge(camera))
  }
}

function spokeClearance(layout,east,up){
  const across=Math.abs(east)
  const along=0.996881*across+0.078918*up
  const lateral=Math.abs(0.996881*up-0.078918*across)
  const lower=up<0&&across<lateral
  const length=lower?-up:along,offset=lower?across:lateral
  if(lower&&layout.switches)return offset-layout.lowerWidth
  if(layout.slot){
    const [start,end,radius]=layout.slot
    const opening=radius-Math.hypot(length-T.MathUtils.clamp(length,start,end),offset)
    const grip=Math.max(layout.gripStart-length,offset-layout.lowerWidth)
    return Math.min(Math.max(offset-layout.halfWidth,opening),grip)
  }
  let gap=offset-layout.halfWidth
  if(gap<0)for(const [distance,radius] of layout.holes){
    gap=Math.max(gap,radius-Math.hypot(length-distance,offset))
  }
  return gap
}

function racingWheelClearance(profile,east,up){
  const across=Math.abs(east)
  // Rounded carbon centre and a mirrored pair of grips, in steering-wheel space.
  const x=across-0.097,y=Math.max(up-profile.top,profile.bottom-up)+0.0185
  const plate=Math.hypot(Math.max(x,0),Math.max(y,0))+Math.min(Math.max(x,y),0)-0.011
  if(plate<=-0.003||across<0.064||across>0.178||up>profile.top+0.012||up<profile.bottom-0.012)return plate
  let closest=Infinity
  for(const segment of profile.grip){
    const dx=across-segment.x,dy=up-segment.y
    const along=T.MathUtils.clamp((dx*segment.dx+dy*segment.dy)*segment.inverse,0,1)
    const distance=(dx-along*segment.dx)**2+(dy-along*segment.dy)**2
    closest=Math.min(closest,distance)
  }
  return Math.min(plate,Math.sqrt(closest)-0.019)
}

function raceReadings(face,center,modern){
  face.geometry.computeBoundingBox()
  const {min,max}=face.geometry.boundingBox
  const points=[]
  const gear=modern?555:center-156,speed=modern?811:center+74
  for(const [column,row,halfWidth,halfHeight] of [[gear,modern?236:285,49,68],[speed,modern?183:233,89,45]]){
    for(const x of [column-halfWidth,column+halfWidth])for(const y of [row-halfHeight,row+halfHeight]){
      points.push(new T.Vector3(T.MathUtils.lerp(min.x,max.x,x/1440),T.MathUtils.lerp(max.y,min.y,y/416),max.z))
    }
  }
  return points
}

function gloveObstruction(covers,eye,ray){
  const lengthSq=ray.lengthSq()
  let blocked=0
  for(const {center,radius} of covers){
    const x=center.x-eye.x,y=center.y-eye.y,z=center.z-eye.z
    const ratio=(ray.x*x+ray.y*y+ray.z*z)/lengthSq
    if(ratio<=0||ratio>=1)continue
    const gapSq=(x-ray.x*ratio)**2+(y-ray.y*ratio)**2+(z-ray.z*ratio)**2
    if(gapSq>=(radius+0.003)**2)continue
    if(gapSq<=(radius-0.002)**2)return 1
    blocked=Math.max(blocked,1-T.MathUtils.smoothstep(Math.sqrt(gapSq)-radius,-0.002,0.003))
  }
  return blocked
}

function paddleClearance(paddle,eye,ray){
  const {height,width,length,gauge,lean}=paddle.userData.blade
  const slope=Math.tan(paddle.rotation.x),origin=paddle.position
  const along=(origin.z-eye.z+slope*(eye.y-origin.y))/(ray.z-slope*ray.y)
  if(along<=0||along>=1)return Infinity
  const level=(eye.y+along*ray.y-origin.y)/Math.cos(paddle.rotation.x)-height
  const station=T.MathUtils.clamp(2*level/length,-1,1)
  const across=Math.abs(eye.x+along*ray.x)-Math.abs(origin.x)-paddleOffset(station,lean,level)
  const depth=gauge*0.5/Math.abs(ray.z)
  return Math.max(Math.abs(level)-length*0.5-depth*Math.abs(ray.y),
    Math.abs(across)-width*0.5*paddleWidth(station)-depth*Math.abs(ray.x))
}

function rimSightline(face,wheel,targets,spokes=false){
  const rim=wheel?.userData.rim
  const racing=wheel?.userData.racingProfile
  if(!rim&&!racing)return null
  const layout=spokes&&wheel.userData.spokePorts
  const hub=wheel.userData.hubRadius??0.049
  if(!targets){
    targets=[]
    face.geometry.computeBoundingBox()
    const bounds=face.geometry.boundingBox,center=bounds.getCenter(new T.Vector3())
    const span=bounds.getSize(new T.Vector3())
    for(const across of [-0.25,0,0.25])for(const up of [-0.12,0.12]){
      targets.push(new T.Vector3(center.x+span.x*across,center.y+span.y*up,center.z))
    }
  }
  const inverse=new T.Matrix4(),surface=new T.Matrix4(),eye=new T.Vector3(),ray=new T.Vector3()
  return camera=>{
    wheel.updateWorldMatrix(true,false)
    inverse.copy(wheel.matrixWorld).invert()
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse)
    surface.multiplyMatrices(inverse,face.matrixWorld)
    if(eye.z<=0)return 0
    const covers=wheel.userData.gloveCovers?.()
    let blocked=0
    for(const target of targets){
      ray.copy(target).applyMatrix4(surface)
      if(ray.z>=0)continue
      ray.sub(eye)
      if(covers){
        blocked=Math.max(blocked,gloveObstruction(covers,eye,ray))
        if(blocked===1)return 1
      }
      const along=-eye.z/ray.z
      const east=eye.x+along*ray.x,up=eye.y+along*ray.y
      if(racing){
        const {paddle}=racing.paddles[east>0?1:0]
        const clearance=Math.min(racingWheelClearance(racing,east,up),paddleClearance(paddle,eye,ray))
        if(clearance<=-0.001)return 1
        blocked=Math.max(blocked,1-T.MathUtils.smoothstep(clearance,-0.001,0.004))
        continue
      }
      const radius=Math.hypot(east,up)
      if(layout&&radius<rim.radius){
        const clearance=Math.min(radius-hub,spokeClearance(layout,east,up))
        if(clearance<=-0.001)return 1
        blocked=Math.max(blocked,1-T.MathUtils.smoothstep(clearance,-0.001,0.004))
      }
      let level=up/Math.max(0.001,radius)
      const drop=rimLift(level,rim.flatten,rim.upperFlatten)
      const radial=Math.hypot(east,up-drop)
      if(radial<rim.radius-0.04||radial>rim.radius+0.04)continue
      level=(up-drop)/radial
      const slope=(ray.x*east/radial+ray.y*level)/ray.z
      const distance=Math.abs(radial-rim.radius)/Math.sqrt(1+slope*slope)
      const clearance=distance-rimThickness(level,radial<rim.radius?-1:1,rim.slim)
      if(clearance<=-0.003)return 1
      blocked=Math.max(blocked,1-T.MathUtils.smoothstep(clearance,-0.003,0.003))
    }
    return blocked
  }
}

function faceSightline(face,wheel,targets){
  const rim=rimSightline(face,wheel,targets)
  const projection=new T.Matrix4(),point=new T.Vector4()
  let previous,version,bounds
  return camera=>{
    if(!camera)return 0
    face.updateWorldMatrix(true,false)
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(face.matrixWorld)
    const position=face.geometry.attributes.position
    if(position.count>16){
      if(previous!==position||version!==position.version){
        face.geometry.computeBoundingBox()
        bounds=face.geometry.boundingBox
        previous=position;version=position.version
      }
      let inside=true
      for(let corner=0;corner<8;corner++){
        point.set(corner&1?bounds.max.x:bounds.min.x,corner&2?bounds.max.y:bounds.min.y,corner&4?bounds.max.z:bounds.min.z,1)
        if(instrumentEdge(point,projection)>0.93){inside=false;break}
      }
      if(inside)return rim?.(camera)??0
    }
    let edge=0
    for(let index=0;index<position.count;index++){
      point.set(position.getX(index),position.getY(index),position.getZ(index),1)
      edge=Math.max(edge,instrumentEdge(point,projection))
      if(edge>=1)return 1
    }
    return Math.max(T.MathUtils.smoothstep(edge,0.93,1),rim?.(camera)??0)
  }
}

// An atlas can place speed and gear in separate pods. Sample both actual
// windows, without triggering the duplicate readout for a clipped bezel.
function driveWindowSightline(cluster,wheel,windows){
  const targets=[]
  for(const [x,y,z,width,height] of windows){
    for(const offset of [-.5,0,.5])for(const level of [-.5,.5]){
      targets.push(new T.Vector3(x+offset*width,y+level*height,z))
    }
  }
  const rim=rimSightline(cluster,wheel,targets,true)
  const projection=new T.Matrix4(),sample=new T.Vector4()
  return camera=>{
    if(!camera)return 0
    cluster.updateWorldMatrix(true,false)
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(cluster.matrixWorld)
    let edge=0
    for(const point of targets){
      edge=Math.max(edge,instrumentEdge(sample.set(point.x,point.y,point.z,1),projection))
      if(edge>=1)return 1
    }
    return Math.max(T.MathUtils.smoothstep(edge,.93,1),rim?.(camera)??0)
  }
}

function displaySightline(cluster,screen,wheel,driveCenter){
  const faces=[]
  cluster.traverse(child=>{
    if(!child.isMesh||child.material!==screen)return
    const targets=wheel?.userData.racingProfile?raceReadings(child,driveCenter,driveCenter==null):null
    faces.push(faceSightline(child,wheel,targets))
  })
  if(faces.length<2)return faces[0]??null
  return camera=>{
    let obstruction=0
    for(const sightline of faces){
      obstruction=Math.max(obstruction,sightline(camera))
      if(obstruction===1)break
    }
    return obstruction
  }
}

function steeringFasteners(wheel,alloy,anodized){
  const lip=[[0.031,0.018],[0.0308,0.0212],[0.0297,0.0223],[0.0254,0.0223],[0.0249,0.0229],[0.021,0.0229],[0.0201,0.02235],[0.0198,0.021]]
  const collar=new T.LatheGeometry(lip.map(([radius,depth])=>new T.Vector2(radius,depth)),64)
  add(wheel,collar,anodized).rotation.x=Math.PI/2
  add(wheel,new T.TorusGeometry(0.028,0.00047,6,64),alloy,0,0,0.0223)
  const face=new T.Shape(),socket=new T.Path()
  face.absarc(0,0,0.00386,0,2*Math.PI)
  for(let corner=0;corner<=6;corner++){
    const angle=corner*Math.PI/3
    const east=0.00176*Math.cos(angle),up=0.00176*Math.sin(angle)
    if(corner===0)socket.moveTo(east,up)
    else socket.lineTo(east,up)
  }
  face.holes.push(socket)
  const head=new T.ExtrudeGeometry(face,{depth:0.00145,curveSegments:10,bevelSize:0.00023,bevelThickness:0.00023,bevelSegments:2})
  const washer=new T.CylinderGeometry(0.0053,0.0053,0.0012,24)
  for(let fastener=0;fastener<6;fastener++){
    const angle=fastener*Math.PI/3,east=0.038*Math.cos(angle),up=0.038*Math.sin(angle)
    add(wheel,washer,anodized,east,up,0.0175).rotation.x=Math.PI/2
    add(wheel,head,alloy,east,up,0.0183).rotation.z=fastener*1.311+0.124
  }
}

function keyTagMotion(tag){
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const sine=Math.sin(tag.parent.rotation.y),cosine=Math.cos(tag.parent.rotation.y)
  let previous=-1,reset,player,rateX=0,rateZ=0
  return sim=>{
    const elapsed=sim.clock-previous,fresh=previous<0||sim.resetSerial!==reset||sim.player!==player
    reset=sim.resetSerial;previous=sim.clock;player=sim.player
    if(fresh||reduced?.matches||!sim.started||elapsed<0||elapsed>0.25){
      tag.rotation.set(0,0.38,0);rateX=rateZ=0
      return
    }
    if(!elapsed)return
    const across=-(sim.lateral||0),along=sim.accel||0
    const east=cosine*across-sine*along,south=cosine*along+sine*across
    const tilt=T.MathUtils.clamp(-Math.atan2(south,9.81),-0.78,0.25)
    const swing=T.MathUtils.clamp(Math.atan2(east,9.81),-0.86,0.86)
    const steps=Math.ceil(elapsed*180),step=elapsed/steps
    for(let index=0;index<steps;index++){
      rateX+=((tilt-tag.rotation.x)*207-rateX*10)*step
      rateZ+=((swing-tag.rotation.z)*207-rateZ*8.6)*step
      tag.rotation.x+=rateX*step;tag.rotation.z+=rateZ*step
      if(tag.rotation.x>0.25){tag.rotation.x=0.25;rateX*=-0.14}
      if(Math.abs(tag.rotation.z)>1.1){tag.rotation.z=Math.sign(tag.rotation.z)*1.1;rateZ*=-0.17}
    }
  }
}

function historicBinnacle(cluster,lining,anodized,black,berlinetta){
  const face=new T.Shape()
  face.moveTo(-0.203,-0.103);face.lineTo(-0.203,0.012)
  face.bezierCurveTo(-0.203,0.075,-0.129,0.092,0,0.092)
  face.bezierCurveTo(0.129,0.092,0.203,0.075,0.203,0.012)
  face.lineTo(0.203,-0.103);face.closePath()
  const shell=(shape,depth,bevel)=>{
    const geometry=new T.ExtrudeGeometry(shape,{depth,curveSegments:24,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3})
    if(berlinetta)geometry.scale(1.28,1,1)
    return geometry
  }
  add(cluster,shell(face,0.081,0.007),anodized,0,0,-0.094)
  add(cluster,shell(face,0.006,0.002),black,0,0,-0.012)
  const hood=new T.Shape()
  hood.moveTo(-0.21,-0.104);hood.lineTo(-0.21,0.012)
  hood.bezierCurveTo(-0.21,0.081,-0.13,0.099,0,0.099)
  hood.bezierCurveTo(0.13,0.099,0.21,0.081,0.21,0.012)
  hood.lineTo(0.21,-0.104);hood.lineTo(0.204,-0.104);hood.lineTo(0.204,0.012)
  hood.bezierCurveTo(0.204,0.076,0.129,0.093,0,0.093)
  hood.bezierCurveTo(-0.129,0.093,-0.204,0.076,-0.204,0.012)
  hood.lineTo(-0.204,-0.104);hood.closePath()
  const surround=shell(hood,0.116,0.002),position=surround.attributes.position
  for(let vertex=0;vertex<position.count;vertex++){
    const projection=T.MathUtils.smoothstep(position.getY(vertex),-0.103,0.093)
    position.setZ(vertex,position.getZ(vertex)*(0.76+projection*0.24))
  }
  surround.computeVertexNormals()
  add(cluster,surround,lining,0,0,-0.084)
}

function gt40Steering(wheel,leather,alloy,rubber){
  const spoke=gt40Spoke()
  const slot=spoke.parameters.shapes.holes[0].getPoints(32)
  const bounds=new T.Box2().setFromPoints(slot)
  const gripCenter=0.148,gripWidth=0.053,gripHeight=0.033
  wheel.userData.spokePorts={slot:[bounds.min.x+bounds.max.y,bounds.max.x-bounds.max.y,bounds.max.y],
    halfWidth:0.015,gripStart:gripCenter-gripWidth/2,lowerWidth:gripHeight/2}
  for(const angle of [0.079,Math.PI-0.079,-Math.PI/2]){
    add(wheel,spoke,alloy,0,0,-0.004).rotation.z=angle
    const across=gripCenter*Math.cos(angle),up=gripCenter*Math.sin(angle)
    add(wheel,roundedPad(gripWidth,gripHeight,0.018,2,0.006),leather,across,up,-0.001).rotation.z=angle
    const east=0.134*Math.cos(angle),rise=0.134*Math.sin(angle)
    add(wheel,new T.CylinderGeometry(0.0036,0.0039,0.0018,16),rubber,east,rise,0.008).rotation.x=Math.PI/2
    add(wheel,new T.CylinderGeometry(0.0025,0.0028,0.0012,12),alloy,east,rise,0.009).rotation.x=Math.PI/2
    add(wheel,new T.BoxGeometry(0.0036,0.0006,0.0003),rubber,east,rise,0.0096).rotation.z=angle+0.39
  }
  wheel.userData.hubRadius=0.068
  const profile=[[0,-0.012],[0.06,-0.012],[0.066,-0.009],[0.068,-0.004],[0.068,0.009],[0.065,0.015],
    [0.062,0.017],[0.0612,0.0174],[0.06,0.01685],[0.0589,0.01765],[0.057,0.018],[0.041,0.0195],[0.022,0.0204],[0,0.021]]
  const cushion=new T.LatheGeometry(profile.map(([radius,depth])=>new T.Vector2(radius,depth)),96)
  const {position,uv}=cushion.attributes
  for(let vertex=0;vertex<position.count;vertex++){
    const depth=position.getY(vertex),scale=(1+Math.max(0,0.014-depth)*13)/0.19
    uv.setXY(vertex,0.5+position.getX(vertex)*scale,0.5-position.getZ(vertex)*scale)
  }
  add(wheel,cushion,leather).rotation.x=Math.PI/2
  add(wheel,new T.TorusGeometry(0.0625,0.001,7,96),rubber,0,0,0.0169)
  const thread=new T.BufferGeometry(),vertices=[],faces=[],mapping=[]
  for(let index=0;index<84;index++){
    for(let step=0;step<=4;step++){
      const along=step*.5-1,angle=index*Math.PI/42+.026*along
      const start=vertices.length/3
      for(const edge of [-1,0,1]){
        const radius=.06-.00034*along+.00046*edge
        const depth=.01685+Math.abs(radius-.06)*.61+.00094*(1-along*along)-.00023*edge*edge
        vertices.push(radius*Math.cos(angle),radius*Math.sin(angle),depth)
        mapping.push(step*.25,edge*.5+.5)
      }
      if(step)for(const corner of [start,start+1])faces.push(corner-3,corner-2,corner,corner,corner-2,corner+1)
    }
  }
  thread.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  thread.setAttribute('uv',new T.Float32BufferAttribute(mapping,2))
  thread.setIndex(faces);thread.computeVertexNormals();add(wheel,thread,rubber)
}

function drilledSpokes(wheel,finish,switches,kurzheck){
  const profile=new T.Shape()
  profile.moveTo(0.019,0.023)
  profile.bezierCurveTo(0.072,0.015,0.123,0.014,0.187,0.018)
  profile.lineTo(0.187,-0.018)
  profile.bezierCurveTo(0.123,-0.014,0.072,-0.015,0.019,-0.023)
  profile.closePath()
  const holes=switches?[[0.081,0.009],[0.109,0.009],[0.137,0.009]]:kurzheck?[[0.077,0.011],[0.115,0.0098]]:[[0.074,0.0104],[0.105,0.0092],[0.134,0.0078]]
  wheel.userData.spokePorts={holes,switches,halfWidth:0.017,lowerWidth:switches?0.018:0.017}
  for(const [offset,radius] of holes){
    const port=new T.Path()
    port.absarc(offset,0,radius,0,2*Math.PI,true)
    profile.holes.push(port)
  }
  const thickness=switches?0.006:0.004
  const spoke=new T.ExtrudeGeometry(profile,{depth:thickness,curveSegments:12,bevelSize:0.0006,bevelThickness:0.0006,bevelSegments:2})
  for(const angle of switches?[0.079,Math.PI-0.079]:[0.079,Math.PI-0.079,-Math.PI/2])add(wheel,spoke,finish,0,0,-thickness).rotation.z=angle
}

function dialLens(radius){
  return new T.LatheGeometry(Array.from({length:11},(_,sample)=>{
    const ratio=1-sample/10
    return new T.Vector2(radius*ratio,0.0085+0.004*(1-ratio**2))
  }),64)
}

// A stitched square base gathers into a round collar. Fold lines drift
// toward the back as the boot rises, rather than forming concentric rings.
function pdkGaiter(){
  const boot=new T.PlaneGeometry(1,1,48,14),{position,uv}=boot.attributes
  const rounded=value=>Math.sign(value)*Math.abs(value)**.39
  for(let vertex=0;vertex<position.count;vertex++){
    const u=uv.getX(vertex),s=uv.getY(vertex),angle=(2*u-1)*Math.PI
    const sin=Math.sin(angle),cos=Math.cos(angle)
    const radius=(1-s)**1.85,envelope=Math.sin(Math.PI*s)
    const bend=angle+.16*s-.09*Math.cos(3*angle)*s
    const ridge=.46*Math.sin(6*bend)+.32*Math.sin(9*bend+.7)+.22*Math.sin(13*bend+1.2)
    const rumple=Math.sin(15*s+3*Math.sin(4*angle)+1.7*Math.sin(angle))
    const fold=envelope*(.0074*ridge+.0013*rumple)
    const x=T.MathUtils.lerp((.0137+fold)*sin,.053*rounded(sin),radius)
    const z=T.MathUtils.lerp((.0147+fold)*cos,.075*rounded(cos),radius)
    position.setXYZ(vertex,x,.0076+.043*s+envelope*(.0037*ridge+.0026*rumple),z-.003*s)
    uv.setXY(vertex,u*3,s)
  }
  boot.computeVertexNormals()
  // Weld the normals but keep the UV discontinuity behind the lever.
  const normal=boot.attributes.normal,n=new T.Vector3(),other=new T.Vector3()
  for(let vertex=0;vertex<position.count;vertex+=49){
    n.fromBufferAttribute(normal,vertex).add(other.fromBufferAttribute(normal,vertex+48)).normalize()
    for(const slot of [vertex,vertex+48])normal.setXYZ(slot,n.x,n.y,n.z)
  }
  return boot
}

function pdkGrip(parent,lining,anodized,black,alloy,thread){
  add(parent,pdkGaiter(),lining)
  // The UVs follow the assembled part. The 106 mm crown mates with the
  // optional Blender trim without moving the selector or its attachment.
  function turned(material,profile,target=parent){
    const surface=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(.001*r,.001*h)),36)
    const {position,uv}=surface.attributes
    for(let index=0;index<position.count;index++){
      const h=position.getY(index)
      position.setZ(index,position.getZ(index)-.003*(1-T.MathUtils.smoothstep(h,.049,.082)))
      uv.setX(index,uv.getX(index)*2)
    }
    surface.computeVertexNormals()
    add(target,surface,material)
  }
  turned(black,[[13.9,48],[14.4,49],[14.55,50.8],[13.3,52.5]])
  const neck=selectorNeck()
  add(parent,neck.metal,anodized)
  add(parent,neck.dark,black)
  const seams=offlineTrim(parent,'seams')
  add(seams,selectorSeams(),thread)
  const plinth=offlineTrim(parent,'climate')
  const climate=selectorClimate()
  add(plinth,climate.frame,anodized)
  add(plinth,climate.dark,black)
  add(plinth,climate.caps,alloy)
  batch(plinth)
  const crown=offlineTrim(parent,'crown')
  turned(lining,[[17.75,74.3],[18.5,74.6],[20.8,78.7],[21.3,83.2],[21.1,90.2],[20.1,96.5],[18.4,100.9],[16.6,102.9],[14,103.2]])
  turned(alloy,[[15.8,102.6],[15.4,103.8],[13.5,104.9],[12.1,105],[11.9,104.4]],crown)
  turned(black,[[12.4,103.6],[12.35,105.2],[10.8,105.6],[7,105.94],[0,106.1]],crown)
  for(const side of [-1,1])add(crown,roundedPad(.0033,.00048,.00066,1,.00018),alloy,side*.00325,.10614,0)
  add(crown,roundedPad(.00066,.00048,.0033,1,.00018),alloy,.00325,.10614,0)
  batch(crown)
}

function rimThickness(level,inside,slim){
  const grip=1-T.MathUtils.smoothstep(Math.abs(level),0.29,0.57)
  const thumb=Math.exp(-((level-0.265)**2)/0.006)*Math.max(0,-inside)**2
  return (slim?0.016:roadRimSection)+(grip*roadGripExtra+thumb*0.006)*(slim?0.42:1)
}

function sculptRim(wheel,radius,fabric,stitch,mark,{flatten=0,upperFlatten=0,gripMaterial=null,crown=null,lower=null,collar=null,slim=false}={}){
  wheel.userData.rim={radius,flatten,upperFlatten,slim}
  const ring=new T.TorusGeometry(radius,0.018,28,192),{position,normal,uv}=ring.attributes
  function point(angle,around,lift=0){
    const level=Math.sin(angle),inside=Math.cos(around)
    const thickness=rimThickness(level,inside,slim)+lift
    const distance=radius+thickness*inside
    const bottom=rimLift(level,flatten,upperFlatten)
    return new T.Vector3(distance*Math.cos(angle),distance*level+bottom,thickness*Math.sin(around))
  }
  for(let index=0;index<position.count;index++){
    const angle=uv.getX(index)*Math.PI*2,around=uv.getY(index)*Math.PI*2
    const surface=point(angle,around)
    const along=point(angle+0.0001,around).sub(surface),across=point(angle,around+0.0001).sub(surface)
    const direction=along.cross(across).normalize()
    position.setXYZ(index,surface.x,surface.y,surface.z)
    normal.setXYZ(index,direction.x,direction.y,direction.z)
  }
  const upperJoin=collar ? .5 : .895,lowerJoin=collar ? -.5 : -.734
  if(collar){
    // Follow the grip cross-section, including the thicker inner thumb pads.
    for(const side of [-1,1])for(const height of [upperJoin,lowerJoin]){
      const join=side<0?Math.PI-Math.asin(height):Math.asin(height)
      const strip=new T.PlaneGeometry(1,1,4,26),{position,uv}=strip.attributes
      for(let i=0;i<position.count;i++){
        const along=2*uv.getX(i)-1
        const p=point(join+.009*along,2*Math.PI*uv.getY(i),.00083-.00114*along**4)
        position.setXYZ(i,p.x,p.y,p.z)
      }
      strip.computeVertexNormals();add(wheel,strip,collar)
    }
  }
  if(gripMaterial||crown||lower){
    const groups=new Map()
    for(let index=0;index<ring.index.count;index+=3){
      const angle=(uv.getX(ring.index.getX(index))+(collar ? .5/192 : 0))*2*Math.PI,level=Math.sin(angle)
      const material=crown&&level>upperJoin?crown:lower&&level<lowerJoin?lower:gripMaterial&&Math.abs(level)<.5?gripMaterial:fabric
      if(!groups.has(material))groups.set(material,[])
      groups.get(material).push(ring.index.getX(index),ring.index.getX(index+1),ring.index.getX(index+2))
    }
    for(const [material,faces] of groups){
      const geometry=new T.BufferGeometry()
      for(const [key,attribute] of Object.entries(ring.attributes))geometry.setAttribute(key,attribute)
      geometry.setIndex(faces);add(wheel,geometry,material)
    }
    ring.dispose()
  }else add(wheel,ring,fabric)
  if(mark){
    const band=new T.TorusGeometry(radius,0.0186,28,8,0.055)
    const {position,uv}=band.attributes
    for(let index=0;index<position.count;index++){
      const span=2*uv.getX(index)-1
      const lift=0.00058-0.00098*span**8
      const surface=point(Math.PI/2+span*0.0275,uv.getY(index)*Math.PI*2,lift)
      position.setXYZ(index,surface.x,surface.y,surface.z)
    }
    band.computeVertexNormals();add(wheel,band,mark)
  }
  const count=176,step=Math.PI*2/count,vertices=[],mapping=[],faces=[]
  for(let index=0;index<count;index++){
    const angle=index*step
    if(mark&&Math.abs(angle-Math.PI/2)<0.031)continue
    if(crown&&Math.sin(angle)>upperJoin||lower&&Math.sin(angle)<lowerJoin)continue
    for(const side of [-1,1]){
      const over=side===(index%2?1:-1)
      for(let sample=0;sample<=4;sample++){
        const span=sample*0.5-1,arch=1-span*span
        const lift=-0.00038+0.00072*arch+(over?0.00058:0)*arch**3
        const start=vertices.length/3
        for(const edge of [-1,0,1]){
          const lateral=edge*(0.013+0.005*arch)
          const pitch=angle+step*span*0.454+side*lateral*0.058
          const around=2.37-side*span*0.111+lateral
          const surface=point(pitch,around,lift+(edge?0:0.00021))
          vertices.push(surface.x,surface.y,surface.z)
          mapping.push(sample*0.25,(edge+1)*0.5)
        }
        if(sample)for(const corner of [start,start+1])faces.push(corner-3,corner,corner+1,corner-3,corner+1,corner-2)
      }
    }
  }
  const seam=new T.BufferGeometry()
  seam.userData.byCorner=true
  seam.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  seam.setAttribute('uv',new T.Float32BufferAttribute(mapping,2))
  seam.setIndex(faces);seam.computeVertexNormals()
  add(wheel,seam,stitch)
}

const perforations=trimMap(()=>{
  const map=texture(96,96,ctx=>{
    ctx.fillStyle='#56595d';ctx.fillRect(0,0,96,96)
    for(let row=0;row<8;row++)for(let column=-1;column<=8;column++){
      for(const [drop,shade] of [[1,'#818992'],[0,'#0c0e10']]){
        ctx.fillStyle=shade;ctx.beginPath();ctx.arc(column*12+(row%2)*6,6+row*12+drop,4.9,0,Math.PI*2);ctx.fill()
      }
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(4,4)
  return map
})

const brushedAluminum=trimMap(()=>{
  const map=texture(256,128,ctx=>{
    let state=3907
    const random=()=>{state=state*16807%2147483647;return state/2147483647}
    ctx.fillStyle='#aeb0b5';ctx.fillRect(0,0,256,128)
    for(let stroke=0;stroke<1700;stroke++){
      const start=random()*256,row=Math.floor(random()*128),length=7+random()*102
      ctx.fillStyle=random()>0.52?'#f8f9fa45':'#5558633e'
      ctx.fillRect(start,row,length,1)
      if(start+length>256)ctx.fillRect(start-256,row,length,1)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
})

function type79Lining(){
  const lining=metal(0x777a7c,0.69,0.49)
  lining.name='type79-tub'
  lining.map=brushedAluminum();lining.map.repeat.set(2,5);lining.map.userData.owned=true
  lining.bumpMap=lining.map;lining.bumpScale=0.00022
  return lining
}

function type79Seam(root,bolster,anodized,alloy){
  bolster.updateMatrix()
  const seam=add(root,new T.BoxGeometry(0.31,0.019,0.002),anodized,0,0.095,0.0924)
  seam.applyMatrix4(bolster.matrix)
  const fold=add(root,new T.CylinderGeometry(0.0014,0.0014,0.31,10),anodized,0,0.086,0.0935)
  fold.rotation.z=Math.PI/2;fold.applyMatrix4(bolster.matrix)
  for(let index=-6;index<=6;index++){
    const rivet=add(root,new T.SphereGeometry(0.0033,12,5,0,Math.PI*2,0,Math.PI/2),alloy,index*0.024,0.096,0.0934)
    rivet.scale.y=0.47;rivet.rotation.x=Math.PI/2;rivet.applyMatrix4(bolster.matrix)
  }
}

function type79Sill(root,coaming,tub,alloy){
  const rail=new T.CatmullRomCurve3(coaming.map(point=>new T.Vector3(...point)))
  add(root,new T.TubeGeometry(rail,32,0.07,32,false),tub)
  const normal=new T.Vector3(),axis=new T.Vector3(0,1,0)
  for(let index=0;index<12;index++){
    const station=(index+0.5)/12,center=rail.getPointAt(station),tangent=rail.getTangentAt(station)
    normal.set(0,0.03,1).projectOnPlane(tangent).normalize()
    const rivet=add(root,new T.SphereGeometry(0.0036,12,5,0,Math.PI*2,0,Math.PI/2),alloy)
    rivet.scale.y=0.53;rivet.quaternion.setFromUnitVectors(axis,normal)
    rivet.position.copy(center).addScaledVector(normal,0.0692)
  }
}

function type79Knob(lever){
  const finish=new T.MeshPhysicalMaterial({color:0x75452b,vertexColors:true,roughness:0.36,clearcoat:0.55,clearcoatRoughness:0.21})
  finish.name='type79-walnut'
  const sphere=new T.SphereGeometry(0.017,64,40),{position}=sphere.attributes
  const grain=new T.BufferAttribute(new Float32Array(position.count*3),3)
  for(let index=0;index<position.count;index++){
    const east=position.getX(index),rise=position.getY(index),south=position.getZ(index)
    const radius=Math.hypot(east+0.043+rise*0.3,south-0.027+Math.sin(rise*140)*0.0014)
    const phase=radius*2060+0.5*Math.sin(south*521+rise*145)
    const tone=1.12+0.32*Math.sin(phase)+0.18*Math.sin(phase*2.13)+0.12*Math.sin(phase*3.87)
    grain.setXYZ(index,tone,tone**1.21,tone**1.42)
  }
  sphere.setAttribute('color',grain)
  add(lever,sphere,finish,0,0.103,0)
}

function windscreenBase(root,car,mirrorSide,rubber,pane){
  const half=Math.min(1.13,car.width*0.54),offset=mirrorSide*-0.133
  const sloped=pane!==root
  const map=texture(128,sloped?224:160,ctx=>{
    ctx.fillStyle='#101114';ctx.fillRect(0,sloped?144:100,128,sloped?80:60)
    for(let row=0;row<(sloped?9:6);row++)for(let column=-1;column<9;column++){
      const radius=sloped?0.96+8.3*(1-T.MathUtils.smoothstep(row,-1,9)):8.7-row*1.31
      ctx.beginPath();ctx.arc(column*16+row%2*8,(sloped?138:93)-row*16,radius,0,Math.PI*2);ctx.fill()
    }
  })
  map.wrapS=T.RepeatWrapping;map.repeat.x=Math.round(half*2/0.0576)
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
  const strip=new T.PlaneGeometry(half*2,sloped?0.1008:0.072,64,1),position=strip.attributes.position
  for(let index=0;index<position.count;index++){
    const across=position.getX(index),rise=position.getY(index),edge=Math.abs(across/half)
    if(sloped)position.setXYZ(index,across+offset,rise-0.197+0.065*edge**3,-0.974)
    else position.setXYZ(index,across+offset,rise-0.208+0.031*edge**3,-1.005+0.063*edge*edge)
  }
  const band=add(pane,strip,material);band.name='windscreen-frit'
  const vents=texture(512,64,ctx=>{
    ctx.fillStyle='#17191b';ctx.fillRect(0,0,512,64)
    for(let bar=0;bar<64;bar++){
      ctx.fillStyle='#07090b';ctx.fillRect(bar*8,4,6,56)
      ctx.fillStyle='#383b40';ctx.fillRect(bar*8+6,4,1,56)
    }
    ctx.fillStyle='#22252a';ctx.fillRect(0,30,512,4)
  })
  const grille=metal(0xd0d0d0,0.15,0.78);grille.map=vents
  for(const side of [-1,1]){
    const across=side*half*0.46+offset
    const housing=add(root,roundedPad(half*0.56,0.009,0.067,2,0.004),rubber,across,-0.232,-0.855)
    housing.rotation.y=-side*0.097
    const intake=add(root,new T.PlaneGeometry(half*0.54,0.059),grille,across,-0.227,-0.855)
    intake.rotation.set(-Math.PI/2,-side*0.097,0,'YXZ')
  }
  const reflection=texture(1024,128,ctx=>{
    const fade=ctx.createLinearGradient(0,0,0,128)
    fade.addColorStop(0,'#dae1ec00');fade.addColorStop(0.4,'#c4c9d376');fade.addColorStop(0.9,'#f9faffdd');fade.addColorStop(1,'#c8cfe000')
    ctx.fillStyle=fade;ctx.fillRect(0,0,1024,128)
    ctx.setLineDash([4,3]);ctx.lineWidth=1.5
    ctx.beginPath();ctx.moveTo(0,53);ctx.quadraticCurveTo(512,25,1024,53)
    ctx.strokeStyle='#14191e8c';ctx.stroke();ctx.setLineDash([])
    for(const side of [-1,1]){
      ctx.save();ctx.translate(512+side*235,81);ctx.scale(1,half);ctx.rotate(-side*0.097)
      ctx.fillStyle='#40464d';ctx.fillRect(-144,-17,288,34)
      ctx.drawImage(vents.image,-138,-15,276,30)
      ctx.strokeStyle='#fcfcff';ctx.strokeRect(-144,-17,288,34);ctx.restore()
    }
    const ends=ctx.createLinearGradient(0,0,1024,0)
    ends.addColorStop(0,'#fff0');ends.addColorStop(0.15,'#fff');ends.addColorStop(0.85,'#fff');ends.addColorStop(1,'#fff0')
    ctx.globalCompositeOperation='destination-in';ctx.fillStyle=ends;ctx.fillRect(0,0,1024,128)
  })
  const tint=new T.MeshBasicMaterial({map:reflection,transparent:true,depthWrite:false,toneMapped:false,opacity:0})
  const glass=new T.Group();root.add(glass)
  const surface=new T.PlaneGeometry(half*2,0.17,48,10),vertices=surface.attributes.position
  for(let index=0;index<vertices.count;index++){
    const across=vertices.getX(index),rise=vertices.getY(index),edge=(across/half)**2
    if(sloped)vertices.setXYZ(index,across+offset,rise*1.7-0.012+0.026*edge,-0.975)
    else vertices.setXYZ(index,across+offset,rise-0.105+0.026*edge,-0.975+rise*0.4+0.064*edge)
  }
  if(sloped)surface.applyMatrix4(pane.matrix).scale(1/pane.scale.x,1/pane.scale.x,1/pane.scale.x)
  surface.computeVertexNormals()
  tint.webgpuCockpit={kind:'vents',bounds:new T.Vector2(offset,half)}
  tint.onBeforeCompile=shader=>{
    shader.uniforms.dashboardBounds={value:tint.webgpuCockpit.bounds}
    shader.vertexShader='uniform vec2 dashboardBounds;\nvarying float ventVisibility;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 toGlass=(modelViewMatrix*vec4(position,1.)).xyz;
      vec3 localRay=normalize(toGlass*mat3(modelViewMatrix));
      vec3 glassNormal=normalize(normal);
      float incidence=-dot(localRay,glassNormal);
      vec3 reflectedRay=reflect(localRay,glassNormal);
      float rise=position.y+.227;
      ventVisibility=smoothstep(.0,.012,rise)*smoothstep(.0,.05,-reflectedRay.y)*smoothstep(.0,.04,incidence);
      float travel=max(0.,rise)/max(.01,-reflectedRay.y);
      vec3 hit=position+travel*reflectedRay;
      vMapUv=vec2(.5+.5*(hit.x-dashboardBounds.x)/dashboardBounds.y,.3671875+4.*(hit.z+.855));`)
    shader.fragmentShader='varying float ventVisibility;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 ventEdge=min(vMapUv,1.-vMapUv);
      diffuseColor.a*=ventVisibility*smoothstep(.0,.02,min(ventEdge.x,ventEdge.y))*smoothstep(.0,.16,min(vUv.y,1.-vUv.y));`)
  }
  tint.defines={USE_UV:1}
  const sheen=add(glass,surface,tint);sheen.name='dashboard-reflection';sheen.renderOrder=-1
  if(sloped)sheen.scale.setScalar(pane.scale.x)
  return {tint,sheen,dispose(){map.dispose();vents.dispose();reflection.dispose()}}
}

const windshieldSample=`
  uniform vec4 glassBounds;
  uniform vec3 paneEdges[4];
  uniform vec4 bladeSegments[2];
  uniform vec2 bladeWidths[2];
  uniform vec4 cabinScreens[3];
  vec2 glassUv(vec2 shift){
    vec2 pixel=gl_FragCoord.xy;
    vec2 clearance=min(pixel-glassBounds.xy,glassBounds.zw-pixel);
    float margin=min(clearance.x,clearance.y)-.5;
    float reach=max(1.,length(shift)+1.);
    #ifndef VISOR_WATER
    vec3 origin=vec3(pixel,1.);
    for(int edge=0;edge<4;edge++)margin=min(margin,dot(paneEdges[edge],origin));
    for(int screen=0;screen<3;screen++){
      vec4 bounds=cabinScreens[screen];
      if(bounds.z<0.)continue;
      vec2 outside=abs(pixel-bounds.xy)-bounds.zw;
      margin=min(margin,max(outside.x,outside.y));
    }
    for(int blade=0;blade<2;blade++){
      vec2 widths=bladeWidths[blade];
      if(widths.x<=0.)continue;
      vec2 from=pixel-bladeSegments[blade].xy;
      vec2 span=bladeSegments[blade].zw;
      // Beyond the segment's expanded rectangle even a full shift is safe.
      vec2 outside=abs(from-.5*span)-.5*abs(span);
      if(max(outside.x,outside.y)>max(widths.x,widths.y)+reach)continue;
      float along=clamp(dot(from,span)/max(.01,dot(span,span)),0.,1.);
      margin=min(margin,length(from-along*span)-mix(widths.x,widths.y,along));
    }
    #endif
    return (pixel+shift*clamp(margin/reach,0.,1.))*texel;
  }`

function crackedGlass(root,mirrorSide,rain,car,sample){
  const panels=new Map()
  function glassEdge(shader){
    const {backgroundFrame,texel,pixelScale,refraction,reflectionTint,glintStrength}=rain.material.uniforms
    const {glassBounds,paneEdges,bladeSegments,bladeWidths,cabinScreens}=rain.material.uniforms
    Object.assign(shader.uniforms,{backgroundFrame,texel,pixelScale,refraction,reflectionTint,glintStrength,glassBounds,paneEdges,bladeSegments,bladeWidths,cabinScreens})
    shader.fragmentShader=`uniform sampler2D backgroundFrame;
      uniform vec2 texel;
      uniform float pixelScale;
      uniform bool refraction;
      uniform vec3 reflectionTint;
      uniform float glintStrength;
      ${windshieldSample}
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 slope=vec2(dFdx(diffuseColor.a),dFdy(diffuseColor.a));
      if(diffuseColor.a<.004)discard;
      outgoingLight*=reflectionTint*(.58+.44*glintStrength);
      if(refraction){
        vec3 edgeNormal=normalize(vec3(slope*2.6,1.));
        vec3 transmitted=refract(vec3(0.,0.,-1.),edgeNormal,.66);
        vec2 offset=transmitted.xy*pixelScale*8.;
        vec3 through=sRGBTransferEOTF(texture2D(backgroundFrame,glassUv(offset))).rgb;
        outgoingLight=mix(outgoingLight,through,.48*smoothstep(.01,.32,length(slope)));
      }
      #include <opaque_fragment>`)
  }
  const offset=new T.Vector3(-roadEye(car.id),-eyeHeight(car),-eyeDepth(car))
  const point=new T.Vector3(),extent=new T.Vector3()
  function traceRays(pane,contact){
    const record=pane.userData,lines=contact.rays.map(ray=>[contact,...(ray.points?.length?ray.points:[ray])])
    let west=contact.across,east=west,low=contact.height,high=low
    const branches=contact.rays.flatMap(ray=>[ray.fork??[],...(ray.rings??[])])
    for(const line of [...lines,...branches])for(const vertex of line){
      west=Math.min(west,vertex.across);east=Math.max(east,vertex.across)
      low=Math.min(low,vertex.height);high=Math.max(high,vertex.height)
    }
    west-=0.012;east+=0.012;low-=0.012;high+=0.012
    const width=east-west,height=high-low
    record.rayBounds={west,low,width,height}
    record.rayMap??=texture(768,768,()=>{})
    pane.material.map=record.rayMap
    const context=record.rayMap.image.getContext('2d')
    context.clearRect(0,0,768,768);context.lineJoin='round';context.lineCap='round'
    const centerX=768*(contact.across-west)/width,centerY=768*(high-contact.height)/height
    const chip=0.004+0.009*contact.strain
    context.save();context.translate(centerX,centerY);context.scale(chip*768/width,chip*768/height)
    const frost=context.createRadialGradient(0,0,0,0,0,1.65)
    frost.addColorStop(0,'#edf8fff5');frost.addColorStop(0.29,'#c7d9e2b6');frost.addColorStop(1,'#cfdfef00')
    context.fillStyle=frost;context.fillRect(-1.65,-1.65,3.3,3.3)
    const rotation=contact.across*3.7+contact.height*5.3
    for(let fragment=0;fragment<27;fragment++){
      const angle=rotation+fragment*2.39996,reach=0.36+0.078*(fragment*3%11)
      context.save();context.rotate(angle)
      context.beginPath();context.moveTo(0.14,0);context.lineTo(reach,0.16);context.lineTo(0.46*reach,-0.11);context.closePath()
      context.fillStyle=fragment%3?'#f7fbff91':'#22324699';context.fill();context.restore()
    }
    context.restore()
    const trails=[]
    function trace(points,gauge){
      for(const light of [false,true]){
        context.beginPath()
        for(const vertex of points)context.lineTo(768*(vertex.across-west)/width+(light?0.85:0),768*(high-vertex.height)/height-(light?0.69:0))
        context.strokeStyle=light?'#e2f5ffdd':'#0e1b28ad';context.lineWidth=light?gauge:gauge*1.55;context.stroke()
      }
    }
    for(const [index,line] of lines.entries()){
      const beads=[]
      trails.push(beads)
      const {fork,rings}=contact.rays[index]
      trace(line,1.81+0.47*Math.sin(index*2))
      if(fork?.length)trace(fork,0.85)
      for(let step=1;step<line.length;step++){
        const from=line[step-1],to=line[step]
        if(step%2===0||line.length<=3)beads.push(to)
        if(fork||step<2||(step+index)%4)continue
        const direction=index%2?-1:1
        trace([from,{across:to.across+(to.height-from.height)*0.51*direction,height:to.height-(to.across-from.across)*0.66*direction}],0.94)
      }
      if(rings){
        for(const ring of rings)trace(ring,0.84)
        continue
      }
      const adjacent=lines[(index+1)%lines.length]
      if(lines.length<3)continue
      for(let ring=1;ring<=3;ring++){
        const amount=ring*0.119+0.04*Math.sin(index+ring)
        const from=line[Math.round((line.length-1)*amount)],to=adjacent[Math.round((adjacent.length-1)*amount)]
        if(from===contact||to===contact)continue
        trace([from,{across:0.44*(from.across+to.across)+0.12*contact.across,height:0.44*(from.height+to.height)+0.12*contact.height},to],1.08)
      }
    }
    const beads=[]
    for(let step=0;trails.some(trail=>step<trail.length);step++)for(const trail of trails)if(trail[step])beads.push(trail[step])
    record.rayMap.needsUpdate=true
    return beads
  }
  function mapImpact(pane,contact,severity){
    const {across,height}=contact,record=pane.userData
    const rays=contact.rays?.length?contact.rays:null
    if(record.across===across&&record.height===height&&record.severity===severity&&record.rays===rays)return
    const beads=rays?traceRays(pane,contact):null
    if(!rays)pane.material.map=record.originalMap
    const {position,uv}=pane.geometry.attributes,drops=record.droplets.geometry.attributes
    const span=0.34+0.66*severity
    const center=point.fromArray(sample(across,height)).clone()
    const width=extent.fromArray(sample(1,height)).distanceTo(point.fromArray(sample(-1,height)))
    const length=extent.fromArray(sample(across,1)).distanceTo(point.fromArray(sample(across,0)))
    pane.position.copy(center).add(offset);pane.rotation.z=0;pane.scale.setScalar(1)
    const surface=(lateral,rise)=>{
      const edge=T.MathUtils.clamp(lateral,-1,1),level=T.MathUtils.clamp(rise,0,1)
      point.fromArray(sample(edge,level)).add(offset)
      const lower=-0.19+0.028*edge*edge,upper=(car.type==='P'?0.32:0.61)-0.09*edge*edge
      point.x*=1.035+0.31*level
      point.y=T.MathUtils.lerp(lower,upper,level)
      point.z=-0.958-0.017*(1-edge*edge)
      return point.sub(pane.position)
    }
    const legacy=(east,up)=>surface(across+2*span*east/Math.max(0.2,width),height+span*up/Math.max(0.2,length))
    for(let index=0;index<position.count;index++){
      if(rays){
        const bounds=record.rayBounds
        surface(bounds.west+uv.getX(index)*bounds.width,bounds.low+uv.getY(index)*bounds.height)
      }else legacy((uv.getX(index)-0.5)*0.62,(uv.getY(index)-0.5)*0.62)
      position.setXYZ(index,point.x,point.y,point.z)
    }
    record.beadCount=Math.min(drops.position.count,beads?.length??Infinity)
    for(let index=0;index<record.beadCount;index++){
      if(beads){
        const bead=beads[Math.floor(index*beads.length/record.beadCount)]
        surface(bead.across,bead.height)
      }
      else legacy(record.beads[index*3],record.beads[index*3+1])
      drops.position.setXYZ(index,point.x,point.y-0.0008,point.z+0.001)
    }
    position.needsUpdate=true;drops.position.needsUpdate=true
    pane.geometry.computeBoundingSphere();record.droplets.geometry.computeBoundingSphere()
    record.across=across;record.height=height;record.severity=severity;record.rays=rays
  }
  function anchor(pane,side,hit){
    const record=pane.userData
    if(record.across!==undefined){
      const {position,uv}=pane.geometry.attributes,drops=record.droplets.geometry.attributes
      for(let index=0;index<position.count;index++)position.setXYZ(index,(uv.getX(index)-0.5)*0.62,(uv.getY(index)-0.5)*0.62,0)
      drops.position.array.set(record.beads);position.needsUpdate=true;drops.position.needsUpdate=true
      pane.geometry.computeBoundingSphere();record.droplets.geometry.computeBoundingSphere()
      record.across=undefined;record.rays=null;record.beadCount=drops.position.count
      pane.material.map=record.originalMap
    }
    const lateral=T.MathUtils.clamp((hit?.right||0)*2/car.width,-1,1)
    const nose=T.MathUtils.clamp((hit?.forward||0)*2/car.length,0,1)
    const energy=T.MathUtils.smoothstep(hit?.speed||0,3.5,24)
    const edge=(mirrorSide===side?0.527:0.684)+energy*(lateral*side*0.089-nose*0.132)
    pane.position.set(side*edge,(side<0?0.095:0.231)+energy*(0.106*nose-0.07*side*lateral),-0.958)
    pane.rotation.z=energy*(lateral*0.7-side*nose*0.42)
  }
  function fracture(side){
    let seed=41967+side*6203
    const pointsOnGlass=[],beads=[]
    const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
    const map=texture(640,640,ctx=>{
      ctx.translate(320,320)
      const trace=(points,width)=>{
        ctx.beginPath();ctx.moveTo(...points[0])
        for(let index=1;index<points.length;index++)ctx.lineTo(...points[index])
        ctx.strokeStyle='#0e1b28ad';ctx.lineWidth=width*1.48;ctx.stroke()
        ctx.save();ctx.translate(1.4,-0.9);ctx.strokeStyle='#e2f5ffdd';ctx.lineWidth=width;ctx.stroke();ctx.restore()
      }
      const spokes=[]
      for(let spoke=0;spoke<16;spoke++){
        let angle=(spoke+random()*0.8)*Math.PI/8
        const points=[[0,0]],count=8+Math.floor(random()*19)
        for(let step=0;step<count;step++){
          const [across,up]=points.at(-1),length=4+random()*13
          angle+=(random()-0.5)*0.46
          points.push([across+Math.cos(angle)*length,up+Math.sin(angle)*length])
          if(step>3&&random()<0.17){
            const fork=angle+(random()<0.5?-1:1)*(0.39+random()*0.71),span=9+random()*33
            trace([[across,up],[across+span*Math.cos(fork),up+span*Math.sin(fork)]],1.1)
          }
        }
        trace(points,1.25+random()*1.3);spokes.push(points)
        for(let step=3;step<count;step+=3){
          const [east,down]=points[step]
          pointsOnGlass.push(east*0.62/640,-down*0.62/640,0.001)
          beads.push(1.45+1.8*Math.abs(Math.sin(step*spoke+0.27)),1.15+0.24*Math.cos(step),0.12*Math.sin(spoke))
        }
      }
      for(const [index,branch] of spokes.entries())for(let step=1;step<9;step+=2){
        const adjacent=spokes[(index+1)%spokes.length]
        if(random()<step*0.097)continue
        const from=branch[step],to=adjacent[step+(random()<0.5?0:1)]
        const pull=0.4+random()*0.09
        trace([from,[(from[0]+to[0])*pull,(from[1]+to[1])*pull],to],1.4)
      }
    })
    const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
    material.onBeforeCompile=glassEdge
    material.webgpuCockpit={kind:'crack',uniforms:rain.material.uniforms}
    const pane=add(root,new T.PlaneGeometry(0.62,0.62,16,16),material)
    pane.visible=false
    pane.name='windshield-fracture';pane.renderOrder=2
    const geometry=dropGeometry(rain.mirrorMaterial)
    geometry.setAttribute('position',new T.Float32BufferAttribute(pointsOnGlass,3))
    geometry.setAttribute('bead',new T.Float32BufferAttribute(beads,3))
    const trapped=dropMesh(geometry,rain.mirrorMaterial)
    trapped.name='fracture-droplets';trapped.renderOrder=3;pane.add(trapped)
    pane.userData.droplets=trapped
    pane.userData.beads=pointsOnGlass
    pane.userData.beadCount=pointsOnGlass.length/3;pane.userData.originalMap=map
    panels.set(side,pane)
    return pane
  }
  function fractureMoisture(pane,contact,sim){
    const record=pane.userData
    if(!sim.settings.wet){record.wetAt=undefined;return 0}
    const field=sim.glassRainClock===sim.clock?sim.glassRainField:null
    if(!field)return rain.moisture
    const across=T.MathUtils.clamp(contact?.across??(pane.position.x-offset.x)/(car.width*0.38),-1,1)
    const lower=-0.19+0.028*across*across,upper=(car.type==='P'?0.32:0.61)-0.09*across*across
    const height=T.MathUtils.clamp(contact?.height??(pane.position.y-lower)/(upper-lower),0,1)
    const spread=0.5+across*0.5,wash=sprayWash(sim)
    const bottom=T.MathUtils.lerp(wash.leftLow??wash.left,wash.rightLow??wash.right,spread)
    const top=T.MathUtils.lerp(wash.leftHigh??wash.left,wash.rightHigh??wash.right,spread)
    const speed=Math.min(1,Math.abs(sim.speed)/84)
    const supply=field.at(across,height)*(0.36+speed*0.53)+T.MathUtils.lerp(bottom,top,height)*0.84
    const elapsed=sim.clock-record.wetAt
    if(record.wetGeneration!==rain.generation||!(elapsed>=0&&elapsed<=0.68))record.retained=supply
    else record.retained+=(supply-record.retained)*(1-Math.exp(-elapsed*(supply>record.retained?6:0.65+speed)))
    record.wetAt=sim.clock;record.wetGeneration=rain.generation
    return record.retained
  }
  return {
    update(sim){
      const damage=sim.settings.damage===false?null:sim.damage
      const impacts=damage?.windshieldHits
      rain.cracked=false
      const mapped=Array.isArray(impacts)&&(!impacts.length||sample&&impacts.every(hit=>Number.isFinite(hit?.across)&&Number.isFinite(hit.height)&&Number.isFinite(hit.strain)))
      for(const side of [-1,1]){
        const flank=side<0?'left':'right'
        const stress=damage?damage.front*(side<0?0.84:0.59)+damage[flank]*0.69:0
        const contact=mapped?impacts[side<0?0:1]:null
        const severity=mapped?T.MathUtils.clamp(contact?.strain??0,0,1):T.MathUtils.smoothstep(stress,0.32,0.89)*glazingResponse(car)
        let pane=panels.get(side)
        if(!severity){
          if(pane){pane.visible=false;pane.userData.wetAt=undefined}
          continue
        }
        pane??=fracture(side)
        if(contact)mapImpact(pane,contact,severity)
        else{
          if(!pane.visible||pane.userData.across!==undefined)anchor(pane,side,damage.contact)
          pane.scale.setScalar(0.34+0.66*severity)
        }
        pane.visible=true
        rain.cracked=true
        pane.material.opacity=0.27+severity*0.61
        const droplets=pane.userData.droplets
        const coverage=Math.min(1,fractureMoisture(pane,contact,sim)*1.42)*severity
        const count=Math.round(coverage*pane.userData.beadCount)
        droplets.visible=count>0
        setDropCount(droplets.geometry,count)
      }
    },
    dispose(){for(const pane of panels.values()){
      pane.userData.originalMap.dispose();pane.userData.rayMap?.dispose();pane.userData.droplets.geometry.dispose()
    }}
  }
}

const visorPoint=`
  vec4 visorPoint(vec3 local){
    vec3 ray=local/abs(local.z);
    float radius=.187*inversesqrt(1.+.88*ray.x*ray.x+.34*ray.y*ray.y);
    return vec4(ray*radius,1.);
  }`

function bladeContact(blade,across,height,reach){
  const offset=height*blade.currentCos-across*blade.currentSin-blade.contact
  if(Math.abs(offset)>reach)return false
  const along=across*blade.currentCos+height*blade.currentSin
  return offset*offset+Math.max(0,blade.inner-along,along-blade.outer)**2<=reach*reach
}

function bladeTouches(blade,across,height,bead=0,sector=blade){
  const reach=blade.rubber+bead,radiusSq=across*across+height*height
  if(radiusSq<Math.max(0,blade.innerRadius-reach)**2||radiusSq>(blade.outerRadius+reach)**2)return false
  const start=height*sector.startCos-across*sector.startSin-blade.contact
  const end=height*sector.endCos-across*sector.endSin-blade.contact
  if(sector.start!==sector.end&&start>=0&&end<=0)return true
  if(Math.abs(start)<=reach){
    const along=across*sector.startCos+height*sector.startSin
    if(start*start+Math.max(0,blade.inner-along,along-blade.outer)**2<=reach*reach)return true
  }
  if(Math.abs(end)>reach)return false
  const along=across*sector.endCos+height*sector.endSin
  return end*end+Math.max(0,blade.inner-along,along-blade.outer)**2<=reach*reach
}

function sweepPhase(blade,across,height,contact=blade.contact){
  const angle=Math.atan2(height,across)-Math.asin(contact/Math.hypot(across,height))
  const stroke=T.MathUtils.clamp((angle+blade.angle)/blade.angleSpan,0,1)
  return Math.asin(Math.sqrt(stroke))/Math.PI
}

function sprayFilm(root,wipers,material,washWeights,interpolateWash,visor,edgeDistance,sinceSweep){
  const {backgroundFrame,frameOrigin,texel,refraction,reflectionTint,pixelScale,glassBounds,paneEdges,bladeSegments,bladeWidths,cabinScreens}=material.uniforms
  const film=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    defines:material.defines,
    uniforms:{backgroundFrame,frameOrigin,texel,refraction,reflectionTint,pixelScale,glassBounds,paneEdges,bladeSegments,bladeWidths,cabinScreens,flow:{value:new T.Vector2()}},
    vertexShader:`
      ${visor?visorPoint:''}
      attribute float layer;
      varying float depth;
      varying vec2 patchPosition;
      #ifdef WINDSCREEN_WATER
        varying vec4 projectedAxes;
      #endif
      void main(){
        depth=layer;
        patchPosition=position.xy;
        vec4 viewed=${visor?'visorPoint(position)':'modelViewMatrix*vec4(position,1.0)'};
        #ifdef WINDSCREEN_WATER
          float distanceToGlass=max(.01,-viewed.z);
          vec2 ray=viewed.xy/distanceToGlass;
          vec3 across=modelViewMatrix[0].xyz;
          vec3 up=modelViewMatrix[1].xyz;
          projectedAxes=vec4(across.xy+ray*across.z,up.xy+ray*up.z)*(.973/distanceToGlass);
        #endif
        gl_Position=projectionMatrix*viewed;
      }`,
    fragmentShader:`
      uniform vec3 reflectionTint;
      uniform vec2 flow;
      uniform sampler2D backgroundFrame;
      uniform vec2 texel;
      uniform bool refraction;
      uniform float pixelScale;
      ${windshieldSample}
      varying float depth;
      varying vec2 patchPosition;
      #ifdef WINDSCREEN_WATER
        varying vec4 projectedAxes;
      #endif
      void main(){
        if(depth<0.012)discard;
        vec2 surface=patchPosition-flow;
        float filament=sin(surface.x*128.0+sin(surface.y*22.0+surface.x*17.0)*1.4);
        float ripple=sin(surface.y*68.0+sin(surface.x*53.0)*1.7+filament);
        float strength=depth*(0.78+filament*0.08+ripple*0.14);
        vec3 color=reflectionTint*vec3(0.53,0.62,0.71);
        float opacity=0.18*strength;
        if(refraction){
          vec2 offset=vec2(filament,ripple)*strength*3.1*pixelScale;
          #ifdef WINDSCREEN_WATER
            offset=mat2(projectedAxes.xy,projectedAxes.zw)*offset;
            offset/=max(1.,length(offset)/(6.35*pixelScale));
          #endif
          vec3 background=sRGBTransferEOTF(texture2D(backgroundFrame,glassUv(offset))).rgb;
          color=mix(background,color,0.29);
          opacity=0.53*strength;
        }
        gl_FragColor=vec4(color,opacity);
        #include <colorspace_fragment>
      }`
  })
  film.webgpuCockpit={kind:'film'}
  const sheet=new T.Mesh(undefined,film)
  sheet.name='windshield-spray';sheet.renderOrder=-0.6;sheet.visible=false;root.add(sheet)
  sheet.frustumCulled=false
  let position,layer,sweeps,fade,viewWeight,priorLayer,parkedSides,hasWater=false,viewArea=0,residual=0,cleanupArmed=true
  let viewEast,viewUp,viewWidth,viewHeight,forwardWeight,forwardArea=0
  const sweptGlass=[]
  const wetGlass=[]
  const columns=105,rows=45
  const firstWet=new Int16Array(rows),lastWet=new Int16Array(rows)
  const wetSpans=new Uint16Array(rows-1)
  const filmBounds=new T.Box2()
  const uploadUsage=material.webgpuCockpit?T.StreamDrawUsage:T.DynamicDrawUsage
  let sourceIndices
  function publishFilm(){
    // A triangle with three dry corners always fails the fragment threshold.
    // Retain the quads on either side of every wet vertex, in source order.
    const geometry=sheet.geometry,index=geometry.index
    let count=0,dirty=false
    let west=columns,east=-1,north=rows,south=-1
    for(let row=0;row<rows-1;row++){
      const left=Math.max(0,Math.min(firstWet[row],firstWet[row+1])-1)
      const right=Math.min(columns-1,Math.max(lastWet[row],lastWet[row+1])+1)
      if(right>left){
        west=Math.min(west,left);east=Math.max(east,right)
        north=Math.min(north,row);south=row+1
      }
      const span=left*columns+right
      if(!dirty&&wetSpans[row]===span){
        count+=Math.max(0,right-left)*6
        continue
      }
      dirty=true;wetSpans[row]=span
      const base=row*(columns-1)
      for(let cursor=(base+left)*6,end=(base+right)*6;cursor<end;cursor++)index.array[count++]=sourceIndices[cursor]
    }
    if(!dirty)return
    // Bound all submitted quads, including the dry vertices at their edges.
    // PlaneGeometry stores rows top to bottom in local glass coordinates.
    if(count){
      filmBounds.min.set(position.getX(west),position.getY(south*columns))
      filmBounds.max.set(position.getX(east),position.getY(north*columns))
    }else filmBounds.makeEmpty()
    index.clearUpdateRanges()
    if(count)index.addUpdateRange(0,count)
    index.needsUpdate=true
    geometry.setDrawRange(0,count)
  }
  const drainage=speed=>1.82+2.8*speed
  function obstructionLevel(total,squared){
    if(!viewArea)return 0
    return 0.5*(total/viewArea+Math.sqrt(squared/viewArea))
  }
  function focus(east=0,up=0.03,width=0.42,height=0.27){
    if(!sweptGlass.length)return
    if(Math.abs(east-viewEast)<0.01&&Math.abs(up-viewUp)<0.01&&Math.abs(width-viewWidth)<0.01&&Math.abs(height-viewHeight)<0.01)return
    viewEast=east;viewUp=up;viewWidth=width;viewHeight=height
    let obstruction=0,squared=0
    viewArea=0
    for(const index of sweptGlass){
      const horizontal=(position.getX(index)-east)/width,vertical=(position.getY(index)-up)/height
      const weight=Math.max(0,1-horizontal*horizontal-vertical*vertical)*fade[index]
      viewWeight[index]=weight;viewArea+=weight
      const value=layer.getX(index)
      obstruction+=weight*value;squared+=weight*value*value
    }
    if(viewArea<8&&forwardWeight){
      viewWeight.set(forwardWeight);viewArea=forwardArea
      obstruction=squared=0
      for(const index of sweptGlass){
        const value=layer.getX(index),weighted=viewWeight[index]*value
        obstruction+=weighted;squared+=weighted*value
      }
    }
    residual=obstructionLevel(obstruction,squared)
  }
  function sweepTable(blade,slot){
    const texture=new Float32Array(position.count)
    const outgoing=new Float32Array(position.count),returning=new Float32Array(position.count)
    for(let index=0;index<position.count;index++){
      const across=blade.direction*(blade.arm.position.x-position.getX(index)),height=position.getY(index)-blade.arm.position.y
      const along=across*blade.parked.startCos+height*blade.parked.startSin
      if(along>=blade.inner&&along<=blade.outer){
        const offset=height*blade.parked.startCos-across*blade.parked.startSin-blade.contact
        parkedSides[index]|=(offset>0?1:2)<<(slot*2)
      }
      const radius=Math.hypot(across,height)
      if(radius>=blade.innerRadius-blade.rubber&&radius<=blade.outerRadius+blade.rubber){
        const phase=sweepPhase(blade,across,height)
        outgoing[index]=sweepPhase(blade,across,height,blade.contact-blade.rubber)
        returning[index]=sweepPhase(blade,across,height,blade.contact+blade.rubber)
        texture[index]=0.018+0.091*Math.pow(Math.sin(radius*62.6+Math.sin(radius*194.6)),6)
        if(phase>0&&phase<0.5&&fade[index]&&viewWeight[index]===0){
          sweptGlass.push(index);viewWeight[index]=1
        }
      }
    }
    return {blade,texture,outgoing,returning,contact:new Uint8Array(position.count)}
  }
  function sampleLayer(index,blocked){
    return blocked&&(parkedSides[index]&blocked)?0:priorLayer[index]
  }
  function clear(){
    film.uniforms.flow.value.set(0,0)
    if(hasWater)layer.array.fill(0)
    if(sweeps)for(const sweep of sweeps)sweep.contact.fill(0)
    focus()
    residual=0;cleanupArmed=true
    hasWater=sheet.visible=false
  }
  function update(fresh,delta,mist,sideFlow,lift,speed,repeatSweep){
    const flow=film.uniforms.flow.value
    if(fresh)clear()
    if(mist<0.012&&!sheet.visible){if(hasWater)clear();return}
    if(!position){
      const surface=new T.PlaneGeometry(2.26,0.936,columns-1,rows-1).translate(0,0.225,-0.973)
      position=surface.attributes.position
      layer=new T.BufferAttribute(new Float32Array(position.count),1).setUsage(uploadUsage)
      fade=new Float32Array(position.count)
      if(wipers.length){
        viewWeight=new Float32Array(position.count)
        parkedSides=new Uint8Array(position.count)
      }
      // Only the four spray intensities change. Project the fixed glass grid
      // into their interpolation space once, leaving its edge triangles intact.
      for(let index=0;index<position.count;index++){
        const east=position.getX(index),up=position.getY(index)
        fade[index]=T.MathUtils.smoothstep(edgeDistance(east,up),0,0.09)
        if(fade[index])wetGlass.push(washWeights(east,up,{index,row:Math.floor(index/columns),column:index%columns}))
      }
      if(!visor){
        sourceIndices=surface.index.array.slice()
        surface.index.setUsage(uploadUsage)
      }
      sheet.geometry.setIndex(surface.index).setAttribute('position',position).setAttribute('layer',layer)
    }
    hasWater=true
    if(!sweeps){
      sweeps=wipers.map(sweepTable)
      focus()
      if(viewWeight){forwardWeight=viewWeight.slice();forwardArea=viewArea}
    }
    const travelEast=delta*sideFlow*0.086,travelUp=delta*lift*0.086
    flow.x+=travelEast;flow.y+=travelUp
    const offsetEast=-travelEast*(columns-1)/2.26,offsetDown=travelUp*(rows-1)/0.936
    const moving=!fresh&&sheet.visible&&Math.abs(offsetEast)+Math.abs(offsetDown)>0.0001
    const parked=moving&&parkedSides&&wipers[0].start===wipers[0].end&&wipers[0].start===wipers[0].parked.start
    if(moving){
      priorLayer??=new Float32Array(position.count)
      priorLayer.set(layer.array)
    }
    const left=Math.floor(offsetEast),top=Math.floor(offsetDown)
    const horizontal=offsetEast-left,vertical=offsetDown-top
    const runoff=drainage(speed)
    const arrival=1-Math.exp(-delta*5.2),drain=1-Math.exp(-delta*runoff)
    let peak=0,obstruction=0,squared=0
    firstWet.fill(columns);lastWet.fill(-1)
    for(const weights of wetGlass){
      const index=weights.index
      const east=position.getX(index),up=position.getY(index)
      const amount=interpolateWash(weights)*fade[index]
      let previous=layer.getX(index)
      if(moving){
        const column=weights.column+left,row=weights.row+top
        if(column<0||column>=columns-1||row<0||row>=rows-1)previous=0
        else{
          const start=row*columns+column,end=start+columns
          const sides=parked?parkedSides[index]:0
          const blocked=((sides&0x55)<<1)|((sides&0xaa)>>1)
          const upper=T.MathUtils.lerp(sampleLayer(start,blocked),sampleLayer(start+1,blocked),horizontal)
          const lower=T.MathUtils.lerp(sampleLayer(end,blocked),sampleLayer(end+1,blocked),horizontal)
          previous=Math.min(fade[index],T.MathUtils.lerp(upper,lower,vertical))
        }
      }
      let value=fresh?amount:previous+(amount-previous)*(amount>previous?arrival:drain)
      let elapsed=Infinity,residue=1,priorTime=Infinity,priorResidue=1,covered=false,released=delta
      for(const {blade,texture,outgoing,returning,contact} of sweeps){
        if(!texture[index])continue
        const across=blade.direction*(blade.arm.position.x-east),height=up-blade.arm.position.y
        const wasCovered=contact[index]
        if(!bladeTouches(blade,across,height)){contact[index]=0;continue}
        const underBlade=bladeContact(blade,across,height,blade.rubber)
        contact[index]=underBlade
        if(wasCovered&&!repeatSweep){
          covered||=underBlade
          if(!underBlade)released=Math.min(released,sinceSweep(outgoing[index],returning[index],0,true))
          continue
        }
        const since=underBlade?0:sinceSweep(outgoing[index],returning[index])
        if(since<elapsed){
          if(elapsed>since+0.012){priorTime=elapsed;priorResidue=residue}
          elapsed=since;residue=texture[index]
        }else if(since>elapsed+0.012&&since<priorTime){priorTime=since;priorResidue=texture[index]}
        if(repeatSweep&&delta>0.012&&outgoing[index]<0.5&&returning[index]>0){
          const earlier=sinceSweep(outgoing[index],returning[index],since+0.012)
          if(earlier<priorTime){priorTime=earlier;priorResidue=texture[index]}
        }
      }
      if(released<delta){
        previous*=Math.exp(-(delta-released)*runoff)
        value=amount+(previous-amount)*Math.exp(-released*(amount>previous?5.2:runoff))
      }
      if(covered)value=Math.min(value,previous*Math.exp(-released*runoff))
      else if(elapsed===0&&priorTime===Infinity)value*=residue
      else if(elapsed<=released){
        let interval=released
        if(priorTime<=released&&priorTime>elapsed+0.012){
          const before=amount+(previous-amount)*Math.exp(-Math.max(0,interval-priorTime)*(amount>previous?5.2:runoff))
          previous=before*priorResidue;interval=priorTime
        }
        const before=amount+(previous-amount)*Math.exp(-Math.max(0,interval-elapsed)*(amount>previous?5.2:runoff))
        const after=before*residue
        value=elapsed===0?after:amount+(after-amount)*Math.exp(-elapsed*(amount>after?5.2:runoff))
      }
      if(viewWeight){
        const weighted=viewWeight[index]*value
        obstruction+=weighted;squared+=weighted*value
      }
      peak=Math.max(peak,value);layer.setX(index,value)
      if(value>0.011&&sourceIndices){
        const {row,column}=weights
        if(column<firstWet[row])firstWet[row]=column
        lastWet[row]=column
      }
    }
    residual=obstructionLevel(obstruction,squared)
    if(residual<0.055)cleanupArmed=true
    if(peak<0.012&&mist<0.012){clear();return}
    sheet.visible=peak>=0.012;layer.needsUpdate=sheet.visible
    if(sheet.visible&&sourceIndices)publishFilm()
  }
  return {sheet,filmBounds,update,clear,focus,needsSweep(dryTime,speed){
      return cleanupArmed&&residual>0.14&&(!dryTime||residual*Math.exp(-dryTime*drainage(speed))>0.14)
    },
    startSweep(){cleanupArmed=false}}
}

function windscreenShape(sample){
  if(!sample)return null
  const lower=sample(0.68,0.16),upper=sample(0.68,0.84),middle=sample(0,0.48),edge=sample(0.68,0.48)
  const rise=upper[1]-lower[1],run=upper[2]-lower[2],length=Math.hypot(rise,run)
  if(!(rise>0.04&&length>0.09&&lower[0]>0.1&&upper[0]>0.1&&edge[0]>0.1&&Number.isFinite(edge[2]-middle[2])))return null
  const gravity=T.MathUtils.clamp(rise/length,0.24,1)
  const airflow=T.MathUtils.clamp(run/length,0.2,1)
  const sweep=T.MathUtils.clamp((edge[2]-middle[2])/edge[0],-0.3,0.4)
  const normal={x:0,y:run/length,z:-rise/length}
  return {lower,upper,gravity,airflow,sweep,normal}
}

function cabinWindscreen(root,shape){
  if(!shape)return root
  const pane=new T.Group();pane.name='windscreen-plane';root.add(pane)
  const {lower,upper}=shape
  pane.rotation.x=Math.atan2(upper[2]-lower[2],upper[1]-lower[1])
  const pivot=new T.Vector3(0,-0.235,-0.973)
  pane.position.copy(pivot).applyQuaternion(pane.quaternion).negate().add(pivot)
  return pane
}

function fitWindscreen(pane,mirrors,wipers){
  const normal=new T.Vector3(0,0,1).applyQuaternion(pane.quaternion)
  const offset=pane.position.dot(normal)
  const point=new T.Vector3()
  let mirrorDepth=0,housingDepth=0,armDepth=Infinity
  for(const mirror of mirrors){
    mirror.parent.updateWorldMatrix(true,true)
    mirror.parent.traverse(part=>{
      if(!part.isMesh)return
      const position=part.geometry.attributes.position
      let depth=0
      for(let index=0;index<position.count;index++){
        point.fromBufferAttribute(position,index).applyMatrix4(part.matrixWorld)
        depth=Math.max(depth,-point.dot(normal))
      }
      if(part===mirror)mirrorDepth=Math.max(mirrorDepth,depth)
      housingDepth=Math.max(housingDepth,depth)
    })
  }
  for(const {arm} of wipers)for(const part of arm.children){
    part.geometry.computeBoundingBox()
    armDepth=Math.min(armDepth,-arm.position.z-part.geometry.boundingBox.max.z-offset)
  }
  const depthScale=Math.max(1,(mirrorDepth+0.062)/(0.971-offset),(housingDepth+0.005)/armDepth)
  pane.position.multiplyScalar(depthScale);pane.scale.setScalar(depthScale)
  pane.updateMatrix()
  const plane=new T.Plane(normal,armDepth*depthScale-0.002)
  const origin=pane.position.clone().divideScalar(depthScale),eye=new T.Vector3(),inverse=new T.Quaternion()
  // Scaling the glass about the seat origin also reduces parallax by that
  // factor. Scale about the current eye instead, keeping the closest part of
  // the blade at the original depth behind the mirror and the HUD. For each
  // optical point p the rendered point is eye + scale * (p - eye).
  function track(position,camera,sheen){
    if(depthScale===1)return
    const root=pane.parent
    if(position)eye.copy(position)
    else eye.set(0,0,0)
    eye.sub(root.position).applyQuaternion(inverse.copy(root.quaternion).invert())
    const distance=Math.max(.025,armDepth+eye.dot(normal))
    const scale=1+(depthScale-1)*armDepth/distance
    pane.position.copy(origin).multiplyScalar(scale).addScaledVector(eye,1-scale)
    pane.scale.setScalar(scale)
    if(sheen){
      sheen.position.copy(eye).multiplyScalar(1-scale)
      sheen.scale.setScalar(scale)
    }
    // The most steeply raked screens can exceed the cabin's four-metre far
    // plane when the driver leans forward. Keep the road lens untouched.
    if(camera&&camera.far<scale*2){
      camera.far=T.MathUtils.ceilPowerOfTwo(scale*2)
      camera.updateProjectionMatrix()
    }
  }
  return {plane,track}
}

function projectInsideGlass(screen,plane){
  const {width,height}=screen.geometry.parameters
  const extent=(width*screen.scale.x*Math.abs(plane.normal.x)+height*screen.scale.y*Math.abs(plane.normal.y))/2
  const behind=extent-plane.distanceToPoint(screen.position)
  if(behind<=0)return
  const eye=new T.Vector3(),center=new T.Vector3(),scale=new T.Vector3(),worldPlane=new T.Plane()
  screen.onBeforeRender=(renderer,scene,camera)=>{
    const parent=screen.parent.matrixWorld
    worldPlane.copy(plane).applyMatrix4(parent)
    eye.setFromMatrixPosition(camera.matrixWorld)
    const clearance=worldPlane.distanceToPoint(eye)
    const ratio=clearance>0?clearance/(clearance+behind):1
    center.copy(screen.position).applyMatrix4(parent).lerp(eye,1-ratio)
    screen.matrixWorld.multiplyMatrices(parent,screen.matrix).scale(scale.setScalar(ratio)).setPosition(center)
  }
}

function dropGeometry(material){
  if(!material.webgpuCockpit)return new T.BufferGeometry()
  // WebGPU points occupy one pixel. Expand centers into clip-space quads
  // while sharing the existing simulation buffers with the instance stream.
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('corner',new T.Float32BufferAttribute([-1,-1,1,-1,1,1,-1,1],2))
  geometry.setIndex([0,1,2,0,2,3]);geometry.instanceCount=0
  return geometry
}
function dropMesh(geometry,material){
  if(!geometry.isInstancedBufferGeometry)return new T.Points(geometry,material)
  for(const [key,attribute] of Object.entries(geometry.attributes)){
    if(key==='corner')continue
    const usage=attribute.usage===T.DynamicDrawUsage?T.StreamDrawUsage:attribute.usage
    geometry.setAttribute(key,new T.InstancedBufferAttribute(attribute.array,attribute.itemSize).setUsage(usage))
  }
  return new T.Mesh(geometry,material)
}
function setDropCount(geometry,count){
  if(geometry.isInstancedBufferGeometry)geometry.instanceCount=count
  else geometry.setDrawRange(0,count)
}
function publishDrops(geometry,count){
  setDropCount(geometry,count)
  if(!count)return
  for(const name in geometry.attributes){
    if(name==='corner')continue
    const attribute=geometry.attributes[name]
    attribute.clearUpdateRanges()
    if(count<attribute.count)attribute.addUpdateRange(0,count*attribute.itemSize)
    attribute.needsUpdate=true
  }
}

function dropletMaterial(visor,shared,lens=false,native=false){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    defines:lens?{MIRROR_WATER:1}:visor?{VISOR_WATER:1}:{},
    uniforms:shared??{reflectionTint:{value:new T.Color(0xffffff)},lightDirection:{value:new T.Vector3(0,1,0)},glintStrength:{value:0},
      skyDirection:{value:new T.Vector3(-0.24,0.54,0.805)},skyStrength:{value:1},
      backgroundFrame:{value:null},frameOrigin:{value:new T.Vector2()},texel:{value:new T.Vector2()},refraction:{value:false},pixelScale:{value:1},
      glassBounds:{value:new T.Vector4()},paneEdges:{value:Array.from({length:4},()=>new T.Vector3(0,0,100000))},
      cabinScreens:{value:Array.from({length:3},()=>new T.Vector4(0,0,-1,-1))},
      bladeSegments:{value:[new T.Vector4(),new T.Vector4()]},bladeWidths:{value:[new T.Vector2(),new T.Vector2()]}},
    vertexShader:`
      ${visor?visorPoint:''}
      uniform float pixelScale;
      uniform vec3 lightDirection;
      attribute vec3 bead;
      #ifdef WINDSCREEN_WATER
        uniform float runoffLift;
      #endif
      #ifdef MIRROR_WATER
        uniform mat3 lensProjection;
        uniform float lensRadius;
        attribute vec4 lensUv;
        varying vec3 reflectedPoint;
        varying vec4 lensTransform;
      #endif
      varying vec3 profile;
      varying vec2 orientation;
      varying vec3 halfRay;
      void main(){
        profile=bead;
        vec4 viewed=${visor?'visorPoint(position)':'modelViewMatrix*vec4(position,1.0)'};
        halfRay=normalize(lightDirection+normalize(-viewed.xyz)*1.001);
        #if defined(WINDSCREEN_WATER) || defined(MIRROR_WATER)
          float depth=max(.01,-viewed.z);
          #ifdef MIRROR_WATER
            vec2 flow=bead.yz;
          #else
            vec2 flow=vec2(bead.z,runoffLift);
          #endif
          float flowSpeed=length(flow);
          vec2 axis=flow/max(.001,flowSpeed);
          float scale=length(modelViewMatrix[0].xyz);
          #ifdef MIRROR_WATER
            vec2 incline=lensRadius>0.?-position.xy/max(.001,lensRadius+position.z-.0005):vec2(0.);
            vec3 across=modelViewMatrix[0].xyz+incline.x*modelViewMatrix[2].xyz;
            vec3 rise=modelViewMatrix[1].xyz+incline.y*modelViewMatrix[2].xyz;
            vec2 horizontal=across.xy+viewed.xy*(across.z/depth);
            vec2 vertical=rise.xy+viewed.xy*(rise.z/depth);
            vec2 projected=horizontal*axis.x+vertical*axis.y;
            float area=horizontal.x*vertical.y-horizontal.y*vertical.x;
            float gain=scale*area/max(area*area,.30*scale*scale*scale*scale);
            lensTransform=vec4(vertical.y,-horizontal.y,-vertical.x,horizontal.x)*gain*lensUv.zwzw;
          #else
            vec3 tangent=mat3(modelViewMatrix)*vec3(axis,0.);
            vec2 projected=tangent.xy+viewed.xy*(tangent.z/depth);
          #endif
          float span=length(projected);
          orientation=span>.0001?projected.yx/span:vec2(1.,0.);
          #ifdef MIRROR_WATER
            profile.y=1.+min(.56,flowSpeed*span*.62/scale);
          #else
            profile.y=mix(1.,max(1.,bead.y*clamp(span/scale,.45,1.45)),smoothstep(.0,.16,flowSpeed));
          #endif
          profile.z=bead.x*pixelScale*clamp(.973*scale/depth,.48,1.45);
        #else
          orientation=normalize(vec2(1.0,bead.z));
          profile.z=bead.x*pixelScale*${visor?'clamp(.195/-viewed.z,1.,1.55)':'clamp(0.971/max(0.01,-viewed.z),0.48,1.45)'};
        #endif
        gl_Position=projectionMatrix*viewed;
        gl_PointSize=max(1.0,profile.z*profile.y*1.05);
        #ifdef MIRROR_WATER
          reflectedPoint=lensProjection*vec3(lensUv.xy-0.5,1.0);
        #endif
      }`,
    fragmentShader:`
      uniform vec3 reflectionTint;
      uniform vec3 lightDirection;
      uniform float glintStrength;
      uniform vec3 skyDirection;
      uniform float skyStrength;
      #ifdef MIRROR_WATER
        uniform sampler2D rearImage;
        uniform vec3 mirrorTint;
        uniform mat3 lensProjection;
        varying vec4 lensTransform;
        varying vec3 reflectedPoint;
      #else
        uniform sampler2D backgroundFrame;
        uniform vec2 texel;
        uniform bool refraction;
        ${windshieldSample}
      #endif
      varying vec3 profile;
      varying vec2 orientation;
      varying vec3 halfRay;
      void main(){
        mat2 rotation=mat2(orientation,vec2(-orientation.y,orientation.x));
        vec2 coord=((gl_PointCoord*2.0-1.0)*rotation)*1.05;
        #if defined(WINDSCREEN_WATER) || defined(MIRROR_WATER)
          coord.x*=profile.y*(1.0+0.14*coord.y*smoothstep(1.,1.26,profile.y));
        #else
          coord.x*=profile.y*(1.0+0.14*coord.y);
        #endif
        float dist=dot(coord,coord);
        float softness=clamp(fwidth(dist)*0.38,0.09,0.48);
        if(dist>1.0)discard;
        float rim=smoothstep(1.0-softness,1.0,dist);
        vec2 slope=rotation*coord*vec2(1.0,-1.0);
        vec3 normal=vec3(slope,sqrt(max(0.0,1.0-dist)));
        float grazing=1.-normal.z;
        float edge=grazing*grazing;
        float ceiling=max(0.0,dot(normal,skyDirection));
        float sunlight=max(0.0,dot(normal,halfRay));
        float sparkle=0.56*skyStrength*pow(ceiling,23.0)+glintStrength*pow(sunlight,44.0);
        float caustic=smoothstep(0.04,0.83,-slope.y-0.42*slope.x*lightDirection.x)*(1.0-rim)*skyStrength;
        float skyRim=edge*skyStrength*(.5+.5*slope.y);
        vec3 light=mix(vec3(0.05,0.10,0.15),vec3(0.78,0.90,1.0),min(1.0,caustic+sparkle+skyRim));
        gl_FragColor=vec4(light*reflectionTint,min(1.0,0.047+0.57*edge+0.51*sparkle+0.35*caustic)*(1.0-rim)*min(1.0,profile.x*0.35));
        #ifdef MIRROR_WATER
          bool refraction=true;
        #endif
        if(refraction&&profile.x>2.0){
          vec3 ray=refract(vec3(0.0,0.0,-1.0),normal,0.75019);
          #ifdef MIRROR_WATER
            vec2 offset=mat2(lensTransform.xy,lensTransform.zw)*ray.xy*profile.x;
            vec3 shifted=reflectedPoint+lensProjection*vec3(offset,0.0);
            vec2 sampleUv=0.5+shifted.xy/max(0.12,shifted.z);
            vec3 through=texture2D(rearImage,clamp(sampleUv,vec2(.001),vec2(.999))).rgb*mirrorTint;
          #else
            vec2 offset=ray.xy*profile.z*3.25;
            vec3 through=sRGBTransferEOTF(texture2D(backgroundFrame,glassUv(offset))).rgb;
          #endif
          float strength=0.61*smoothstep(2.0,6.0,profile.x)*(1.0-rim);
          float opacity=gl_FragColor.a+strength*(1.0-gl_FragColor.a);
          gl_FragColor=vec4(mix(through,gl_FragColor.rgb,gl_FragColor.a/max(opacity,0.001)),opacity);
        }
        #include <colorspace_fragment>
      }`
  })
  if(native)material.webgpuCockpit={kind:'drops'}
  return material
}

function recordCabinPose(pose,sim){
  const road=sim.road
  pose.moved=pose.clock===sim.clock&&(pose.progress!==sim.progress||pose.side!==sim.side||pose.yaw!==sim.yaw||
    pose.x!==sim.x||pose.y!==sim.y||pose.z!==sim.z)
  const changed=pose.moved||pose.clock===sim.clock&&(pose.grade!==road?.grade||pose.bank!==road?.bank||
    pose.rx!==road?.rx||pose.rz!==road?.rz||pose.pitch!==sim.pitch||pose.roll!==sim.roll||pose.heave!==sim.heave)
  pose.clock=sim.clock;pose.progress=sim.progress;pose.side=sim.side;pose.yaw=sim.yaw
  pose.x=sim.x;pose.y=sim.y;pose.z=sim.z;pose.grade=road?.grade;pose.bank=road?.bank
  pose.rx=road?.rx;pose.rz=road?.rz;pose.pitch=sim.pitch;pose.roll=sim.roll;pose.heave=sim.heave
  return changed
}

function windshield(root,wipers,formula,bonnet,car,eyeOffset,shape,screenSample,visor,native){
  const sloped=root.name==='windscreen-plane',lightFrame=sloped?root.parent:root
  const center=sloped?-eyeOffset*0.45:0
  const halfWidth=up=>0.743-0.31*(up+0.235)
  const edgeDistance=sloped?
    (east,up)=>Math.min(up+0.243,0.693-up,halfWidth(up)-Math.abs(east-center)):
    (east,up)=>Math.min(1.13-Math.abs(east),up+0.243,0.693-up)
  const total=formula?550:sloped?890:1620,tailCount=Math.ceil(total/3),ridgeCount=wipers.length*96
  const capacity=total+tailCount+ridgeCount,material=dropletMaterial(formula,null,false,native)
  const geometry=dropGeometry(material),cloud=dropMesh(geometry,material)
  const waterDepth=sloped?-0.973:-0.971
  if(sloped){
    material.defines.WINDSCREEN_WATER=1
    material.uniforms.runoffLift={value:0}
  }
  let sideMaterial,lensMaterial
  cloud.name='windshield-droplets'
  cloud.userData.screenShape=shape
  root.add(cloud);cloud.visible=false;cloud.frustumCulled=false
  const {backgroundFrame,refraction,texel,pixelScale,glassBounds}=material.uniforms
  const dimensions=new T.Vector2(),viewport=new T.Vector4()
  const localLight=new T.Vector3()
  const glassProjection=new T.Matrix4(),bladeProjection=new T.Matrix4()
  const contour=Array.from({length:4},()=>new T.Vector3())
  const bladeStart=new T.Vector3(),bladeEnd=new T.Vector3()
  const bladeEdge=new T.Vector3()
  const localEye=new T.Vector3(),localRay=new T.Vector3(),localView=new T.Matrix4()
  let sightEast=0,sightUp=0.03,sightWidth=0.42,sightHeight=0.27
  function focusDriver(east=0,up=0.03,width=0.42,height=0.27){
    sightEast=east;sightUp=up;sightWidth=width;sightHeight=height
    film.focus(east,up,width,height)
  }
  function focusGlass(camera){
    if(!wipers.length||!camera.projectionMatrixInverse)return
    localView.copy(root.matrixWorld).invert().multiply(camera.matrixWorld)
    localEye.setFromMatrixPosition(localView)
    localRay.set(0,0,0).applyMatrix4(camera.projectionMatrixInverse).transformDirection(localView)
    if(localRay.z>=-0.01)return focusDriver()
    const distance=(waterDepth-localEye.z)/localRay.z
    if(distance<=0)return focusDriver()
    localEye.addScaledVector(localRay,distance)
    if(edgeDistance(localEye.x,localEye.y)<0)return focusDriver()
    const projection=camera.projectionMatrix.elements
    const width=T.MathUtils.clamp(distance*0.42/projection[0],0.21,0.52)
    const height=T.MathUtils.clamp(distance*0.43/(projection[5]*-localRay.z),0.14,0.34)
    focusDriver(localEye.x,localEye.y,width,height)
  }
  let screens
  const projectedBounds=new T.Box2(),screenCorner=new T.Vector3()
  function screenVisible(screen){
    for(let ancestor=screen;ancestor;ancestor=ancestor.parent)if(!ancestor.visible)return false
    return true
  }
  function screenPoint(point){
    point.applyMatrix4(bladeProjection)
    const depth=point.z
    point.x=viewport.x+(point.x+1)*viewport.z*0.5;point.y=viewport.y+(point.y+1)*viewport.w*0.5
    point.z=1
    return depth
  }
  function projectGlass(camera){
    const {paneEdges,bladeSegments,bladeWidths,cabinScreens}=material.uniforms
    if(formula)return
    glassProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(!screens){
      screens=[]
      lightFrame.traverse(part=>{
        if(part.name==='interior-mirror-lens'||part.name==='twin-mirror-lens'||part.name==='valkyrie-monitor')screens.push(part)
      })
    }
    for(let index=0;index<screens.length&&index<cabinScreens.value.length;index++){
      const screen=screens[index],bounds=cabinScreens.value[index]
      if(!screenVisible(screen)){bounds.z=-1;continue}
      const {width:span,height:rise}=screen.geometry.parameters
      bladeProjection.multiplyMatrices(glassProjection,screen.matrixWorld)
      projectedBounds.makeEmpty()
      let nearestDepth=Infinity,farthestDepth=-Infinity
      for(let corner=0;corner<4;corner++){
        screenCorner.set((corner&1?1:-1)*(span*0.5+0.01),(corner&2?1:-1)*(rise*0.5+0.01),0)
        const depth=screenPoint(screenCorner)
        nearestDepth=Math.min(nearestDepth,depth);farthestDepth=Math.max(farthestDepth,depth)
        projectedBounds.expandByPoint(screenCorner)
      }
      if(nearestDepth>1||farthestDepth< -1){bounds.z=-1;continue}
      const {min,max}=projectedBounds
      bounds.set((min.x+max.x)/2,(min.y+max.y)/2,(max.x-min.x)/2,(max.y-min.y)/2)
    }
    bladeProjection.multiplyMatrices(glassProjection,root.matrixWorld)
    for(let index=0;index<4;index++){
      const up=index<2?-0.243:0.693,side=index===0||index===3?-1:1
      const east=center+side*(sloped?halfWidth(up):1.13)
      screenPoint(contour[index].set(east,up,waterDepth))
    }
    for(let index=0;index<4;index++){
      const edge=paneEdges.value[index].crossVectors(contour[index],contour[(index+1)%4])
      const length=Math.hypot(edge.x,edge.y)
      if(length>0.001)edge.multiplyScalar(1/length)
      else edge.set(0,0,100000)
    }
    for(let index=0;index<wipers.length;index++){
      const blade=wipers[index]
      bladeProjection.multiplyMatrices(glassProjection,blade.arm.matrixWorld)
      screenPoint(bladeStart.set(-blade.inner,blade.contact,0.004))
      screenPoint(bladeEnd.set(-blade.outer,blade.contact,0.004))
      const east=bladeEnd.x-bladeStart.x,up=bladeEnd.y-bladeStart.y
      bladeSegments.value[index].set(bladeStart.x,bladeStart.y,east,up)
      const length=Math.max(0.001,Math.hypot(east,up))
      screenPoint(bladeEdge.set(-blade.inner,blade.contact+0.009,0.004))
      const innerWidth=Math.abs((bladeEdge.y-bladeStart.y)*east-(bladeEdge.x-bladeStart.x)*up)/length
      screenPoint(bladeEdge.set(-blade.outer,blade.contact+0.009,0.004))
      const outerWidth=Math.abs((bladeEdge.y-bladeEnd.y)*east-(bladeEdge.x-bladeEnd.x)*up)/length
      bladeWidths.value[index].set(1+innerWidth,1+outerWidth)
    }
  }
  let highDetail=false,pendingWidth=0,pendingHeight=0,singleFrame=false,refracts=false,capturedAt=-1
  let refractionBudget=8_388_608
  // RenderTarget.setSize mutates the borrowed image before the next capture.
  // Keep resize state independent of the current texture lifetime.
  let ownedFrame=null,frameWidth=0,frameHeight=0
  function returnWetFrame(frame){
    if(backgroundFrame.value!==frame)return
    backgroundFrame.value=null;refraction.value=false
  }
  function releaseFrame(){
    ownedFrame?.dispose()
    ownedFrame=null;frameWidth=frameHeight=0
    backgroundFrame.value=null;refraction.value=false
    material.uniforms.frameOrigin.value.set(0,0)
    texel.value.set(0,0)
    pendingWidth=pendingHeight=0;capturedAt=-1
  }
  cloud.renderOrder=-0.5
  function prepareLight(renderer,scene,camera){
    material.uniforms.lightDirection.value.copy(localLight).transformDirection(lightFrame.matrixWorld).transformDirection(camera.matrixWorldInverse)
    material.uniforms.skyDirection.value.set(-0.24,0.54,0.805).transformDirection(lightFrame.matrixWorld).transformDirection(camera.matrixWorldInverse)
    renderer.getDrawingBufferSize(dimensions)
    const context=renderer.getContext?.()
    if(context)dimensions.set(Math.min(dimensions.x,context.drawingBufferWidth??dimensions.x),Math.min(dimensions.y,context.drawingBufferHeight??dimensions.y))
    viewport.set(0,0,dimensions.x,dimensions.y)
    renderer.getCurrentViewport?.(viewport)
    pixelScale.value=T.MathUtils.clamp(viewport.w*camera.projectionMatrix.elements[5]*Math.tan(65*Math.PI/360)/864,0.55,2.4)
    return dimensions
  }
  const waterProjection=new T.Matrix4(),waterBounds=new T.Box2(),copyRect=new T.Vector4()
  function includeWater(east,up,depth,padding){
    const {min,max}=waterBounds,m=waterProjection.elements
    const w=m[3]*east+m[7]*up+m[11]*depth+m[15]
    if(w<=0.001){min.set(0,0);max.set(dimensions.x,dimensions.y);return}
    const x=viewport.x+(1+(m[0]*east+m[4]*up+m[8]*depth+m[12])/w)*viewport.z*0.5
    const y=viewport.y+(1+(m[1]*east+m[5]*up+m[9]*depth+m[13])/w)*viewport.w*0.5
    min.x=Math.min(min.x,x-padding);max.x=Math.max(max.x,x+padding)
    min.y=Math.min(min.y,y-padding);max.y=Math.max(max.y,y+padding)
  }
  function copyWetFrame(renderer,width,height){
    const frame=backgroundFrame.value,origin=material.uniforms.frameOrigin.value
    origin.set(0,0)
    // The visor bends around the eye and fracture droplets have separate
    // transforms. Use the full image for those and for small framebuffers.
    if(formula||cracked||width*height<3_000_000||!native&&(!renderer.isWebGLRenderer||!renderer.properties)){
      renderer.copyFramebufferToTexture(frame)
      return
    }
    waterBounds.makeEmpty()
    const {min,max}=waterBounds
    waterProjection.multiplyMatrices(glassProjection,cloud.matrixWorld)
    if(film.sheet.visible&&!film.filmBounds.isEmpty()){
      // The entire film mesh lies on this plane. Include the maximum ripple
      // displacement plus a guard for linear filtering and raster rounding.
      const padding=6.35*pixelScale.value+3
      const {min,max}=film.filmBounds
      for(let corner=0;corner<4;corner++)includeWater(corner&1?max.x:min.x,corner&2?max.y:min.y,-0.973,padding)
    }
    if(refracts){
      const points=positions.array,beads=sizes.array
      for(let cursor=0,end=(geometry.instanceCount??geometry.drawRange.count)*3;cursor<end;cursor+=3){
        const size=beads[cursor]
        if(size<=2)continue
        // Bound the point radius and the largest lateral displacement of
        // refract(..., .75019), including the extended trail sprites.
        const stretch=beads[cursor+1]*(sloped?1.45:1)
        const padding=size*pixelScale.value*1.45*(0.525*stretch+3.25*0.662)+3
        includeWater(points[cursor],points[cursor+1],points[cursor+2],padding)
      }
    }
    const left=Math.max(0,Math.floor(min.x)),bottom=Math.max(0,Math.floor(min.y))
    const right=Math.min(width,Math.ceil(max.x)),top=Math.min(height,Math.ceil(max.y))
    if(!(right>left&&top>bottom)||(right-left)*(top-bottom)>width*height*0.95){
      renderer.copyFramebufferToTexture(frame)
      return
    }
    if(native){
      // WebGPU writes the copied rectangle to the upper-left of the texture.
      // Shift sample coordinates by the same amount without reallocating it.
      origin.set(left,height-top)
      renderer.copyFramebufferToTexture(frame,copyRect.set(origin.x,origin.y,right-left,top-bottom))
      return
    }
    // Three's full-frame helper writes at (0,0). Preserve absolute UVs by
    // copying to the same offset in the resident texture.
    const properties=renderer.properties.get(frame)
    if(!properties.__webglTexture||properties.__version!==frame.version)renderer.initTexture(frame)
    const gl=renderer.getContext(),state=renderer.state
    state.activeTexture(gl.TEXTURE0)
    state.bindTexture(gl.TEXTURE_2D,properties.__webglTexture)
    try{
      gl.copyTexSubImage2D(gl.TEXTURE_2D,0,left,bottom,left,bottom,right-left,top-bottom)
    }finally{state.unbindTexture()}
  }
  function capture(renderer,scene,camera){
    if(renderer._compilationPromises)return
    refraction.value=false
    const {width,height}=prepareLight(renderer,scene,camera)
    const target=renderer.getRenderTarget()
    if(target&&(!native||width!==target.width||height!==target.height))return
    if(!singleFrame)focusGlass(camera)
    if(!highDetail)return
    const bounds=glassBounds.value.set(Math.max(0,viewport.x),Math.max(0,viewport.y),Math.min(width,viewport.x+viewport.z),Math.min(height,viewport.y+viewport.w))
    if(!(bounds.z>bounds.x&&bounds.w>bounds.y)||width*height>refractionBudget||width>renderer.capabilities.maxTextureSize||height>renderer.capabilities.maxTextureSize||renderer.outputColorSpace!==T.SRGBColorSpace){
      releaseFrame();return
    }
    const resized=frameWidth!==width||frameHeight!==height
    if(!film.sheet.visible&&!cracked&&!visor?.refracts&&!refracts){
      if(pendingWidth||frameWidth&&(resized||lastSweep<capturedAt||lastSweep-capturedAt>=0.75))releaseFrame()
      return
    }
    if(frameWidth&&resized){
      releaseFrame()
      if(!singleFrame){
        pendingWidth=width;pendingHeight=height
        return
      }
    }
    if(!frameWidth){
      if(!singleFrame&&pendingWidth&&(pendingWidth!==width||pendingHeight!==height)){
        pendingWidth=width;pendingHeight=height
        return
      }
      pendingWidth=pendingHeight=0
    }
    const borrowed=native&&scene.userData.borrowWetFrame?.(renderer,scene,camera,returnWetFrame)
    if(borrowed){
      ownedFrame?.dispose()
      ownedFrame=null
    }else if(!ownedFrame){
      ownedFrame=new T.FramebufferTexture(width,height)
      if(native)ownedFrame.type=T.HalfFloatType
      ownedFrame.magFilter=ownedFrame.minFilter=T.LinearFilter
    }
    backgroundFrame.value=borrowed||ownedFrame
    frameWidth=width;frameHeight=height
    texel.value.set(1/width,1/height)
    projectGlass(camera)
    // The windshield is the last framebuffer capture. r170 reopens the
    // MSAA pass with Load after the copy. Presentation reads its resolve
    // only, and the next wet cabin clears both multisampled attachments.
    const context=borrowed&&renderer._currentRenderContext
    const data=context?.renderTarget===target&&target?.samples>1&&renderer.backend?.isWebGPUBackend?
      renderer.backend.get(context):null
    const pass=data?.descriptor
    const color=pass?.colorAttachments?.[0],depth=pass?.depthStencilAttachment
    if(data?.currentPass&&color?.resolveTarget&&pass.colorAttachments.length===1&&depth&&
        context.clearColor&&context.clearDepth&&!context.stencil){
      data.descriptor={...pass,colorAttachments:[{...color,storeOp:'discard'}],
        depthStencilAttachment:{...depth,depthStoreOp:'discard'}}
      try{copyWetFrame(renderer,width,height)}finally{data.descriptor=pass}
    }else copyWetFrame(renderer,width,height)
    capturedAt=lastSweep
    refraction.value=true;material.uniformsNeedUpdate=true
  }
  let previous=-1,lastSweep=-1,seed=91831,phase=0,parkTime=0,moisture=0,sideFlow=0,lift=0,leftWash=0,rightWash=0,sky=0
  let wash,rain,peakRain=0,stroke=0,mist=0,intensity=0,leftLow=0,leftHigh=0,rightLow=0,rightHigh=0,sweepMode=0
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  let positions,sizes,cells,ridges,bins,chain,cracked=false
  if(native)allocateDrops()
  let mergeEnabled=false,mergeStarted=-Infinity
  let obscuredTime=0,shelteredTime=0,automaticMode=false
  function dropCoverage(elapsed){
    if(!retained||!cells)return 0
    let coverage=0
    for(const cell of cells){
      if(cell.age<0||cell.life<=elapsed+0.12||cell.radius<2.4)continue
      const weight=1-((cell.east-sightEast)/sightWidth)**2-((cell.up-sightUp)/sightHeight)**2
      if(weight<=0)continue
      for(const blade of wipers){
        const across=blade.direction*(blade.arm.position.x-cell.east),height=cell.up-blade.arm.position.y
        const radiusSq=across*across+height*height
        if(radiusSq<blade.innerRadius**2||radiusSq>blade.outerRadius**2)continue
        const phase=sweepPhase(blade,across,height)
        if(phase<=0||phase>=0.5)continue
        coverage+=weight*(cell.radius*0.00068)**2*(0.52+0.48*T.MathUtils.clamp(cell.age/0.24,0,1))
        break
      }
    }
    return 2.6*coverage/(sightWidth*sightHeight)
  }
  function waterBin(cell){
    return Math.floor((cell.east+1.25)*50)+128*Math.floor((cell.up+0.34)*50)
  }
  function coalesce(index){
    const cell=cells[index]
    const key=waterBin(cell)
    for(let row=key-128;row<=key+128;row+=128){
      // Empty chains are -1. Every drop index is nonnegative, so one sign
      // check skips a whole empty row without changing the contact order.
      if((bins[row-1]&bins[row]&bins[row+1])<0)continue
      for(let bucket=row-1;bucket<=row+1;bucket++)for(let prior=-1,other=bins[bucket];other>=0;prior=other,other=chain[other]){
        const neighbor=cells[other]
        const reach=(cell.radius+neighbor.radius)*0.00068
        const across=cell.east-neighbor.east,rise=cell.up-neighbor.up
        if(across*across+rise*rise>reach*reach)continue
        const volume=cell.radius**3+neighbor.radius**3,ratio=cell.radius**3/volume
        const east=neighbor.east+ratio*across,up=neighbor.up+ratio*rise
        const radius=Math.min(13.5,Math.cbrt(volume))
        if(swept(east,up,radius,null,0))continue
        neighbor.east=east;neighbor.up=up
        const next=waterBin(neighbor)
        if(next!==bucket){
          if(prior<0)bins[bucket]=chain[other]
          else chain[prior]=chain[other]
          chain[other]=bins[next];bins[next]=other
        }
        neighbor.tailEast+=(cell.tailEast-neighbor.tailEast)*ratio
        neighbor.tailUp+=(cell.tailUp-neighbor.tailUp)*ratio
        neighbor.tailTime+=(cell.tailTime-neighbor.tailTime)*ratio
        neighbor.life=Math.max(neighbor.life,cell.life)
        neighbor.radius=radius
        neighbor.slide=Math.min(1,Math.max(cell.slide,neighbor.slide)+0.14*ratio*(1-ratio))
        if(neighbor.radius>5.4&&neighbor.slide>0.43)trimTrail(neighbor)
        cell.life=0
        return true
      }
    }
    chain[index]=bins[key];bins[key]=index
    return false
  }
  let nextRidge=0
  const passes=[]
  let passCount=0,waterTime=0,waterDelta=0
  function recordPass(from,to,until,rate){
    if(from===to||previous<0||until-previous>0.68)return
    const last=passCount?passes[passCount-1].until:previous
    const begin=until-(to-from)/rate
    const pass=passes[passCount++]??={}
    pass.begin=begin-last<=1e-8?last:begin
    pass.from=from;pass.to=to;pass.until=until;pass.rate=rate
  }
  function repeatedSweep(){
    for(let index=1;index<passCount;index++){
      if(passes[index].from===0.5||passes[index].from===0)return true
    }
    return false
  }
  function sinceSweep(outgoing,returning,earlierThan=0,release=false){
    for(let index=passCount-1;index>=0;index--){
      const pass=passes[index]
      const crossing=pass.from>=0.5?1-returning:outgoing
      if(crossing<pass.from||crossing>pass.to)continue
      const elapsed=Math.max(0,waterTime-pass.until+(pass.to-crossing)/pass.rate)
      if(elapsed>=earlierThan)return elapsed
    }
    if(release)return passCount?Math.max(0,waterTime-passes[0].begin):waterDelta
    return earlierThan?Infinity:0
  }
  function spill(blade,cell,across,height,born){
    const elapsed=waterTime-born
    if(cell.radius<2.8||cell.age-elapsed<0.1||cell.life+elapsed<0.08)return
    if(edgeDistance(blade.arm.position.x-blade.direction*across,blade.arm.position.y+height)<0)return
    const ridge=ridges[nextRidge]
    nextRidge=(nextRidge+1)%ridgeCount
    const contactAngle=Math.atan2(height,across)-Math.asin(blade.contact/Math.hypot(across,height))
    const angle=T.MathUtils.clamp(contactAngle,blade.start,blade.end)
    const radius=blade.outer+0.012+0.002*Math.sin(angle*97)
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    ridge.east=blade.arm.position.x-blade.direction*(radius*cosine-blade.contact*sine)
    ridge.up=blade.arm.position.y+radius*sine+blade.contact*cosine
    ridge.radius=Math.min(5.4,cell.radius*0.51)
    ridge.life=0.66+0.52*cell.slide;ridge.slide=cell.slide
    ridge.born=born
  }
  const sector={},hit={}
  function movingContact(blade,across,height,bead,active,moveAcross,moveUp,travel,from,to,begin,end){
    if(begin>=hit.time)return false
    const time=(begin+end)*0.5,remaining=(waterTime-time)/active
    const localAcross=across-moveAcross*remaining,localHeight=height-moveUp*remaining
    const drift=travel*(end-begin)/(2*active)
    if(from===to){
      if(!bladeTouches(blade,localAcross,localHeight,bead+drift,blade.parked))return false
    }else{
      const early=blade.angleSpan*Math.sin(from*Math.PI)**2-blade.angle
      const late=blade.angleSpan*Math.sin(to*Math.PI)**2-blade.angle
      sector.start=Math.min(early,late);sector.end=Math.max(early,late)
      sector.startCos=Math.cos(sector.start);sector.startSin=Math.sin(sector.start)
      sector.endCos=Math.cos(sector.end);sector.endSin=Math.sin(sector.end)
      if(!bladeTouches(blade,localAcross,localHeight,bead+drift,sector))return false
    }
    if(drift>0.0002&&time>begin&&time<end){
      const middle=(from+to)*0.5
      return movingContact(blade,across,height,bead,active,moveAcross,moveUp,travel,from,middle,begin,time)||
        movingContact(blade,across,height,bead,active,moveAcross,moveUp,travel,middle,to,time,end)
    }
    let contact=begin
    if(from!==to){
      const phase=sweepPhase(blade,localAcross,localHeight)
      const fraction=T.MathUtils.clamp(((from>=0.5?1-phase:phase)-from)/(to-from),0,1)
      contact+=fraction*(end-begin)
    }
    if(contact<hit.time){
      hit.time=contact;hit.blade=from===to?null:blade
      hit.across=localAcross;hit.height=localHeight
    }
    return true
  }
  function swept(east,up,radius,cell,active,moveEast=0,moveUp=0){
    if(!wipers.length)return false
    const bead=radius*0.00068,travel=Math.sqrt(moveEast*moveEast+moveUp*moveUp)
    hit.time=Infinity;hit.blade=null
    for(const blade of wipers){
      const across=blade.direction*(blade.arm.position.x-east),height=up-blade.arm.position.y
      if(!bladeTouches(blade,across,height,bead+travel))continue
      if(active<=0){
        if(bladeContact(blade,across,height,blade.rubber+bead))return true
        continue
      }
      const moveAcross=-blade.direction*moveEast
      let cursor=waterTime-active
      for(let index=0;index<passCount&&cursor<hit.time;index++){
        const pass=passes[index]
        if(pass.until<=cursor)continue
        const begin=pass.begin
        if(begin-cursor>1e-8&&movingContact(blade,across,height,bead,active,moveAcross,moveUp,travel,0,0,cursor,begin)){
          cursor=begin;break
        }
        cursor=Math.max(cursor,begin)
        const from=Math.min(pass.to,pass.from+(cursor-begin)*pass.rate)
        const touched=movingContact(blade,across,height,bead,active,moveAcross,moveUp,travel,from,pass.to,cursor,pass.until)
        cursor=pass.until
        if(touched)break
      }
      if(waterTime-cursor>1e-8&&cursor<hit.time)movingContact(blade,across,height,bead,active,moveAcross,moveUp,travel,0,0,cursor,waterTime)
      if(!cell&&hit.time!==Infinity)return true
    }
    if(cell&&hit.blade&&hit.blade.end-hit.blade.start>0.001)spill(hit.blade,cell,hit.across,hit.height,hit.time)
    return hit.time!==Infinity
  }
  function trimTrail(cell){
    const span=Math.hypot(cell.tailEast,cell.tailUp)
    if(span<=0.003)return
    const samples=Math.min(12,Math.ceil(span/0.006))
    for(let step=1;step<=samples;step++){
      const fraction=step/samples
      const east=cell.east-cell.tailEast*fraction,up=cell.up-cell.tailUp*fraction
      const active=Math.min(waterDelta,cell.tailTime*fraction)
      if(edgeDistance(east,up)>0&&!swept(east,up,cell.radius*(0.44-fraction*0.31),null,active))continue
      const remain=(step-1)/samples
      cell.tailEast*=remain;cell.tailUp*=remain;cell.tailTime*=remain
      break
    }
  }
  function rainHeight(up){
    if(formula||sloped)return (up+0.243)/0.936
    return T.MathUtils.clamp((up/car.height+0.301)/0.33,0,1)
  }
  function rainAcross(east,up,height){
    if(formula)return east/1.13
    if(sloped)return (east-center)/halfWidth(up)
    return (east+eyeOffset)/(car.width*(0.31-0.05*height))
  }
  function localRain(east,up){
    if(peakRain===sky)return sky
    const height=rainHeight(up)
    return rain.at(rainAcross(east,up,height),height)
  }
  function driverRain(sim){
    if(!wipers.length||rain.peak===sky)return sky
    const seatLift=(sim.seat?.lift??0)/100,depth=0.973+(sim.seat?.reach??0)/100
    const height=seatLift+depth*Math.tan((sim.seat?.tilt??0)*Math.PI/180)
    const up=shape?(height+0.235)/shape.gravity-0.235:height
    const level=T.MathUtils.clamp(rainHeight(up),0.12,0.88)
    const across=rainAcross(0,up,level)
    const focus=rain.at(across,level)*0.5+(rain.at(across-0.22,level)+rain.at(across+0.22,level))*0.25
    return Math.max(sky,focus*0.8+sky*0.2)
  }
  function washWeights(east,up,weights){
    if(shape){
      const {lower,upper}=shape,across=east+eyeOffset
      const height=sloped?(up+0.235)*shape.gravity-0.235:up
      weights.height=T.MathUtils.clamp((height+eyeHeight(car)-lower[1])/(upper[1]-lower[1]),0,1)
      weights.bottom=T.MathUtils.clamp(0.5+0.5*across/lower[0],0,1)
      weights.top=T.MathUtils.clamp(0.5+0.5*across/upper[0],0,1)
    }else{
      const across=(east+eyeOffset)/car.width
      weights.height=T.MathUtils.clamp((up/car.height+0.301)/0.33,0,1)
      weights.bottom=T.MathUtils.clamp(0.5+across/0.62,0,1)
      weights.top=T.MathUtils.clamp(0.5+across/0.52,0,1)
    }
    return weights
  }
  function interpolateWash(weights){
    if(!mist)return 0
    const bottom=T.MathUtils.lerp(leftLow,rightLow,weights.bottom)
    const top=T.MathUtils.lerp(leftHigh,rightHigh,weights.top)
    return T.MathUtils.lerp(bottom,top,weights.height)
  }
  const dropWeights={}
  function localWash(east,up){
    return mist?interpolateWash(washWeights(east,up,dropWeights)):0
  }
  const film=sprayFilm(root,wipers,material,washWeights,interpolateWash,formula,edgeDistance,sinceSweep)
  film.sheet.onBeforeRender=capture
  cloud.onBeforeRender=(renderer,scene,camera)=>{if(!film.sheet.visible)capture(renderer,scene,camera)}
  function drop(cell){
    cell.east=random()*2.26-1.13;cell.up=random()*0.936-0.243
    if(sloped)cell.east=center+cell.east*halfWidth(cell.up)/1.13
    const wash=localWash(cell.east,cell.up)
    cell.radius=1.6+random()**3*7.7+wash*1.32;cell.life=1.13+random()*7.38
    cell.tailEast=cell.tailUp=cell.tailTime=0
    cell.slide=random()**3;cell.age=0
  }
  let sweepSession,sweepReset,sweepStarted,sweepPlayer,sweepPath,lowStroke=0,highStroke=0,pendingDraw=false,priorSky=0,retained=false,washAt=-1
  let deferredWater=null
  const sweepPose={},waterSlope={}
  const down=new T.Vector3(),bodyTilt=new T.Euler(),tiltInverse=new T.Quaternion()
  let generation=0,sweepWindEast,sweepWindSouth
  function clearDrops(){
    if(retained){
      for(const cell of cells)cell.life=0
      for(const ridge of ridges)ridge.life=0
      retained=false
    }
    cloud.userData.merges=cloud.userData.ridges=cloud.userData.trails=0
    setDropCount(geometry,0)
  }
  function resetWater(){
    generation++
    deferredWater=null
    mergeEnabled=false;mergeStarted=-Infinity
    passCount=waterTime=obscuredTime=shelteredTime=0
    automaticMode=false
    focusDriver()
    previous=lastSweep=washAt=-1;seed=91831;nextRidge=0;pendingDraw=refracts=false
    bonnet?.clearWater()
    clearDrops();film.clear()
    refraction.value=false
    phase=parkTime=stroke=lowStroke=highStroke=moisture=intensity=mist=sideFlow=lift=sweepMode=0
    leftWash=rightWash=leftLow=leftHigh=rightLow=rightHigh=peakRain=sky=priorSky=0
    for(const blade of wipers)blade.arm.rotation.z=blade.direction*blade.angle
    cloud.visible=false
  }
  function updateWash(clock,commit=true){
    if(clock===washAt)return mist
    const elapsed=clock-washAt
    const response=washAt<0||elapsed<0||elapsed>0.68?1:-Math.expm1(-elapsed*9)
    const lowerLeft=T.MathUtils.lerp(leftLow,wash.leftLow??wash.left,response)
    const upperLeft=T.MathUtils.lerp(leftHigh,wash.leftHigh??wash.left,response)
    const lowerRight=T.MathUtils.lerp(rightLow,wash.rightLow??wash.right,response)
    const upperRight=T.MathUtils.lerp(rightHigh,wash.rightHigh??wash.right,response)
    const peak=Math.max(lowerLeft,upperLeft,lowerRight,upperRight)
    if(!commit)return peak
    washAt=clock
    leftLow=lowerLeft;leftHigh=upperLeft;rightLow=lowerRight;rightHigh=upperRight
    mist=peak
    if(mist<0.001)mist=leftLow=leftHigh=rightLow=rightHigh=0
    return mist
  }
  function updateWipers(sim,inCabin=true){
    const changed=recordCabinPose(sweepPose,sim)
    const newRun=sweepSession!==sim||sweepPlayer!==sim.player||sweepPath!==sim.path||lastSweep>sim.clock||sim.started===false&&sweepStarted===true
    const recovery=!newRun&&sweepReset!==sim.resetSerial&&sweepStarted&&sim.started&&sim.driverResetLap!=null&&sim.driverResetLap===sim.lap&&lastSweep>=0&&sim.settings.wet
    if(recovery){
      if(deferredWater?.clock===lastSweep&&previous<lastSweep)advanceWater(deferredWater,false)
      wash=sprayWash(sim);washAt=-1
      leftWash=wash.left;rightWash=wash.right
      updateWash(sim.clock)
      if(retained)for(const cell of cells)if(cell.age<0)cell.life=0
      sideFlow=lift=obscuredTime=shelteredTime=0
      automaticMode=false;pendingDraw=true
    }else if(newRun||sweepPose.moved||sweepReset!==sim.resetSerial)resetWater()
    sweepSession=sim;sweepReset=sim.resetSerial;sweepStarted=sim.started;sweepPlayer=sim.player;sweepPath=sim.path
    if(!sim.settings.wet){
      sim.wiperPhase=0;sim.wiperWet=0
      sim.wiperReturnAt=sim.wiperReverseAt=null
      sim.glassRainField=sim.glassRainClock=null
      if(lastSweep>=0)resetWater()
      return 0
    }
    if(deferredWater?.clock===lastSweep&&previous<lastSweep){
      const detailChanged=(deferredWater.settings.quality>=1.5)!==(sim.settings.quality>=1.5)
      if(detailChanged||sim.clock-previous>0.68&&sim.clock-lastSweep<=0.68)advanceWater(deferredWater,false)
    }
    if(!recovery&&lastSweep!==sim.clock)wash=sprayWash(sim)
    const flowChanged=sweepPose.speed!==sim.speed||sweepPose.lat!==sim.lat||sweepPose.yawRate!==sim.yawRate
    if(recovery||changed||flowChanged||lastSweep!==sim.clock||sweepWindEast!==rainfallWind.east||sweepWindSouth!==rainfallWind.south){
      const nextRain=windscreenRain(sim,screenSample)
      if(deferredWater?.clock===lastSweep&&previous<lastSweep){
        const nextMist=updateWash(sim.clock,false)
        if(nextRain.mean!==sky||nextRain.peak!==peakRain||mist<0.012&&nextMist>=0.012||nextMist-mist>0.18)advanceWater(deferredWater,false)
      }
      rain=nextRain;peakRain=rain.peak
      sweepPose.speed=sim.speed;sweepPose.lat=sim.lat;sweepPose.yawRate=sim.yawRate
      sweepWindEast=rainfallWind.east;sweepWindSouth=rainfallWind.south
      sky=rain.mean
    }
    sim.glassRainField=rain;sim.glassRainClock=sim.clock
    if(lastSweep===sim.clock){
      sim.wiperPhase=wipers.length?phase:0;sim.wiperWet=moisture
      return stroke
    }
    if(!inCabin)focusDriver()
    const fresh=lastSweep<0||sim.clock-lastSweep>0.68
    const delta=fresh?0:sim.clock-lastSweep
    lastSweep=sim.clock
    const speed=Math.min(1,Math.abs(sim.speed)/84)
    const response=fresh?1:1-Math.exp(-delta*9)
    if(!recovery){
      leftWash+=(wash.left-leftWash)*response
      rightWash+=(wash.right-rightWash)*response
    }
    const priorMist=mist,localMist=updateWash(sim.clock,!inCabin)
    const spray=wipers.length?Math.max(leftWash,rightWash,localMist*0.68):Math.max(leftWash,rightWash)
    const driver=driverRain(sim),directRain=driver*(0.36+speed*0.53)
    intensity=directRain+spray*0.84
    if(fresh){
      phase=parkTime=lowStroke=highStroke=passCount=0;moisture=intensity;previous=-1
      sim.wiperReturnAt=sim.wiperReverseAt=null
    }
    else moisture+=(intensity-moisture)*(1-Math.exp(-delta*(intensity>moisture?6:rain.peak<0.01?4.8:3)))
    if(wipers.length){
      const rate=0.9+0.46*Math.min(1,moisture)
      const splash=0.68*Math.max(wash.leftLow??wash.left,wash.leftHigh??wash.left,wash.rightLow??wash.right,wash.rightHigh??wash.right)
      const supply=directRain+0.84*Math.max(wash.left,wash.right,splash)
      const holding=!fresh&&automaticMode
      const threshold=holding?0.085:0.12
      automaticMode=directRain>0.19||intensity>threshold&&moisture>(holding?0.11:0.154)&&(holding||supply>threshold)
      const automatic=automaticMode&&supply>threshold
      shelteredTime=!fresh&&rain.peak<0.01&&supply<0.01?Math.min(0.14,shelteredTime+delta):0
      if(fresh||phase>0||automatic)obscuredTime=0
      else if(dropCoverage(sim.clock-previous)>0.0022)obscuredTime=Math.min(0.32,obscuredTime+delta)
      else obscuredTime=0
      const clearFilm=!fresh&&phase===0&&film.needsSweep(supply<0.01?sim.clock-previous:0,speed)
      const cleanup=clearFilm||obscuredTime>=0.32||Math.min(obscuredTime,shelteredTime)>=0.14
      if(cleanup&&!automatic)parkTime=Math.min(parkTime,0.22)
      if(automatic&&supply>0.19)parkTime=Math.min(parkTime,Math.max(0.055,1.32-1.67*Math.min(supply,intensity)))
      const movingTime=Math.max(0,delta-parkTime)
      parkTime=Math.max(0,parkTime-delta)
      const requested=cleanup||automatic
      if(phase>0||requested){
        if(movingTime>0)obscuredTime=0
        if(clearFilm&&movingTime>0)film.startSweep()
        const from=phase,outgoing=phase<0.5
        phase+=movingTime*rate
        if(outgoing&&phase>=0.5){
          highStroke=1
          sim.wiperReverseAt=sim.clock-(phase-0.5)/rate
          recordPass(from,0.5,sim.wiperReverseAt,rate)
        }
        recordPass(outgoing&&phase>=0.5?0.5:from,Math.min(phase,1),sim.clock-Math.max(0,phase-1)/rate,rate)
        if(phase>=1){
          lowStroke=0
          const overshoot=(phase-1)/rate
          sim.wiperReturnAt=sim.clock-overshoot
          const pause=Math.max(0.055,1.32-1.67*moisture)
          parkTime=Math.max(0,pause-overshoot)
          phase=automatic?Math.max(0,overshoot-pause)*rate:0
          if(phase>=0.5){
            highStroke=1
            sim.wiperReverseAt=sim.clock-(phase-0.5)/rate
            recordPass(0,0.5,sim.wiperReverseAt,rate)
            recordPass(0.5,phase,sim.clock,rate)
          }
          else recordPass(0,phase,sim.clock,rate)
        }
      }
      stroke=Math.sin(phase*Math.PI)**2
      const fast=moisture>(sweepMode===2?0.66:0.72)
      sweepMode=phase>0||requested||automaticMode?(fast?2:1):0
      lowStroke=Math.min(lowStroke,stroke);highStroke=Math.max(highStroke,stroke)
      for(const blade of wipers)blade.arm.rotation.z=blade.direction*(blade.angle-blade.angleSpan*stroke)
    }
    sim.wiperPhase=wipers.length?phase:0;sim.wiperWet=moisture
    if(!inCabin){
      const transition=sky!==priorSky&&(sky===0||priorSky===0||sky===1||priorSky===1||Math.abs(sky-priorSky)>0.2)
      const splash=priorMist<0.012&&mist>=0.012||mist-priorMist>0.18
      const strokeBoundary=passCount>0&&(sim.wiperReturnAt>previous||sim.wiperReverseAt>previous)
      if(fresh||previous<0||strokeBoundary||sim.clock-previous>=0.1||transition||peakRain!==sky||splash)advanceWater(sim,false)
      else{
        deferredWater??={road:{},settings:{}}
        deferredWater.clock=sim.clock;deferredWater.settings.quality=sim.settings.quality
        deferredWater.speed=sim.speed;deferredWater.yaw=sim.yaw;deferredWater.lat=sim.lat
        deferredWater.yawRate=sim.yawRate;deferredWater.lateral=sim.lateral;deferredWater.accel=sim.accel
        deferredWater.pitch=sim.pitch;deferredWater.roll=sim.roll
        deferredWater.road.grade=sim.road?.grade;deferredWater.road.bank=sim.road?.bank;deferredWater.road.yaw=sim.road?.yaw
      }
    }
    return stroke
  }
  function update(sim,oneShot){
    singleFrame=oneShot
    updateWipers(sim)
    refraction.value=false
    localLight.copy(material.uniforms.lightDirection.value)
    cloud.visible=Boolean(sim.settings.wet)
    // The emergency tier keeps the droplets, film and wipers but skips the
    // full-screen refraction copy. Water motion continues across the switch.
    highDetail=cloud.visible&&sim.settings.quality>=1.5&&!sim.settings.reducedCabin
    refractionBudget=sim.settings.resolution||sim.settings.quality>=2?12_582_912:8_388_608
    if(!highDetail&&(frameWidth||pendingWidth))releaseFrame()
    if(!cloud.visible){film.sheet.visible=false;bonnet?.weather(sim);return}
    if(previous===sim.clock){
      if(pendingDraw)drawWater(sim)
      return
    }
    advanceWater(sim,true)
  }
  function advanceWater(sim,visible){
    const fresh=previous<0||previous>sim.clock||sim.clock-previous>0.68
    const delta=fresh?0:sim.clock-previous
    previous=waterTime=sim.clock;waterDelta=delta;priorSky=sky
    const speed=Math.min(1,Math.abs(sim.speed)/84),cover=1-sky
    const breeze=(sweepWindEast*Math.cos(sim.yaw)+sweepWindSouth*Math.sin(sim.yaw))*sky
    const across=breeze-sim.lat-sim.yawRate*0.85
    const slope=Number.isFinite(sim.road?.grade+sim.road?.bank+sim.road?.yaw+sim.yaw)?roadFrame(sim.road,sim.yaw,waterSlope):null
    const pitch=slope?.pitch??0,roll=slope?.roll??0,level=Math.cos(pitch)
    down.set(-Math.sin(roll)*level,-Math.cos(roll)*level,Math.sin(pitch))
    bodyTilt.set(sim.pitch||0,0,sim.roll||0)
    down.applyQuaternion(tiltInverse.setFromEuler(bodyTilt).invert())
    const drift=T.MathUtils.clamp(across*0.022-sim.lateral*0.012+down.x*0.476,-0.62,0.62)
    const airflow=shape?0.34+shape.airflow*1.29:1.44
    const gravity=shape?0.476*(down.y*shape.gravity+down.z*shape.normal.y):down.y*0.26
    const climb=T.MathUtils.clamp(sim.speed/84,-0.25,1)*airflow+gravity+T.MathUtils.clamp(sim.accel*0.015,-0.22,0.19)
    const lateralFlow=speed*(formula?1.25:shape?0.39+shape.sweep*0.81:0.49)
    const response=fresh?1:1-Math.exp(-delta*9)
    sideFlow+=(drift-sideFlow)*response;lift+=(climb-lift)*response
    if(visible)wash=sampledWash(sim)??wash
    updateWash(sim.clock)
    if(sim!==deferredWater)bonnet?.weather(sim,cover,wash)
    if(fresh){lowStroke=highStroke=stroke;passCount=0}
    for(const blade of wipers){
      const first=blade.angleSpan*lowStroke-blade.angle,last=blade.angleSpan*highStroke-blade.angle
      blade.start=Math.min(first,last);blade.end=Math.max(first,last)
      blade.startCos=Math.cos(blade.start);blade.startSin=Math.sin(blade.start)
      blade.endCos=Math.cos(blade.end);blade.endSin=Math.sin(blade.end)
      const current=blade.angleSpan*stroke-blade.angle
      blade.currentCos=Math.cos(current);blade.currentSin=Math.sin(current)
    }
    lowStroke=highStroke=stroke
    film.update(fresh,delta,mist,sideFlow,lift,speed,repeatedSweep())
    const rainRate=0.36+speed*0.53,sprayRate=0.84
    const peakRate=peakRain*rainRate+mist*sprayRate
    const arrival=fresh?Math.min(1,peakRain+mist):-Math.expm1(-delta*peakRate*5)
    if(!arrival&&(fresh||!retained)){
      passCount=0
      if(fresh){clearDrops();pendingDraw=true}
      if(visible&&pendingDraw)drawWater(sim)
      return
    }
    if(!cells){
      cells=Array.from({length:total},()=>({life:0}))
      ridges=Array.from({length:ridgeCount},()=>({life:0}))
    }else if(fresh)for(const ridge of ridges)ridge.life=0
    retained=false
    let merges=0
    const trailBlend=-Math.expm1(-delta/0.106)
    const mergeDrops=sim.settings.quality>=1.5
    if(mergeDrops&&!mergeEnabled)mergeStarted=fresh?-Infinity:waterTime
    mergeEnabled=mergeDrops
    const mergeGroups=Math.min(16,1+Math.floor((waterTime-mergeStarted)*60))
    if(mergeDrops){
      bins??=new Int16Array(128*64);chain??=new Int16Array(total)
      bins.fill(-1)
    }
    for(let index=0;index<cells.length;index++){
      const cell=cells[index]
      let active=delta
      if(fresh||cell.life<=0){
        const chance=random()
        if(chance>=arrival){cell.life=0;continue}
        drop(cell)
        if(random()*peakRate>=localRain(cell.east,cell.up)*rainRate+localWash(cell.east,cell.up)*sprayRate){cell.life=0;continue}
        if(fresh)cell.age=random()
        else active=Math.max(0,delta+Math.log1p(-chance)/(peakRate*5))
      }else if(cell.age<0){
        const supply=localRain(cell.east,cell.up)*rainRate+localWash(cell.east,cell.up)*3.5
        if(supply<0.001){cell.life=0;continue}
        cell.age+=delta*supply
        if(cell.age<0){retained=true;continue}
        active=cell.age/supply;cell.age=0
      }
      cell.life-=active;cell.age+=active
      if(cell.life<=0&&(!passCount||cell.life+active<0.08||cell.radius<2.8))continue
      const mobility=cell.slide*(cell.radius*0.037+0.036),movement=active*mobility
      const sideways=(cell.east+eyeOffset)*lateralFlow+sideFlow
      const vertical=formula?lift*(1-0.63*Math.min(1,cell.east**2)):lift
      if(cell.radius>5.4&&cell.slide>0.43){
        const blend=active===delta?trailBlend:-Math.expm1(-active/0.106)
        cell.tailEast+=(sideways*mobility*0.106-cell.tailEast)*blend
        cell.tailUp+=(vertical*mobility*0.106-cell.tailUp)*blend
        cell.tailTime+=(0.106-cell.tailTime)*blend
      }
      const moveUp=movement*vertical,moveEast=movement*sideways
      cell.up+=moveUp
      cell.east+=moveEast
      const contact=swept(cell.east,cell.up,cell.radius,cell,active,moveEast,moveUp)
      if(cell.life<=0)continue
      if(Math.abs(cell.east)>1.15||cell.up< -0.25||cell.up>0.72){cell.life=0;continue}
      if(sloped&&edgeDistance(cell.east,cell.up)<0){cell.life=0;continue}
      if(contact){
        if(!arrival){cell.life=0;continue}
        drop(cell)
        if(localRain(cell.east,cell.up)+localWash(cell.east,cell.up)<0.001){cell.life=0;continue}
        cell.age=-(0.22+random()*2.16);retained=true
        continue
      }
      retained=true
      if(mergeDrops&&(index&15)<mergeGroups&&cell.age>=0.17&&cell.life>=0.2&&coalesce(index)){merges++;continue}
      if(cell.radius>5.4&&cell.slide>0.43)trimTrail(cell)
    }
    cloud.userData.merges=merges
    for(const ridge of ridges){
      if(ridge.life<=0)continue
      const active=Math.min(delta,waterTime-ridge.born)
      ridge.life-=active
      if(ridge.life<=0)continue
      const moveEast=active*ridge.slide*(sideFlow+ridge.east*speed)*0.056
      const moveUp=active*ridge.slide*lift*0.063
      ridge.east+=moveEast
      ridge.up+=moveUp
      if(swept(ridge.east,ridge.up,ridge.radius,null,active,moveEast,moveUp)){ridge.life=0;continue}
      retained=true
    }
    passCount=0
    pendingDraw=true
    if(visible)drawWater(sim)
  }
  function allocateDrops(){
    const Attribute=native?T.InstancedBufferAttribute:T.BufferAttribute
    const usage=native?T.StreamDrawUsage:T.DynamicDrawUsage
    positions=new Attribute(new Float32Array(capacity*3),3).setUsage(usage)
    sizes=new Attribute(new Float32Array(capacity*3),3).setUsage(usage)
    geometry.setAttribute('position',positions).setAttribute('bead',sizes)
  }
  function drawWater(sim){
    if(!positions)allocateDrops()
    pendingDraw=false;refracts=false
    if(!retained){
      cloud.userData.ridges=cloud.userData.trails=0
      publishDrops(geometry,0)
      return
    }
    const speed=Math.min(1,Math.abs(sim.speed)/84)
    const lateralFlow=speed*(formula?1.25:shape?0.39+shape.sweep*0.81:0.49)
    if(sloped)material.uniforms.runoffLift.value=lift
    let count=0,trails=tailCount
    for(const cell of cells){
      if(cell.life<=0||cell.age<0)continue
      const edge=sloped?T.MathUtils.smoothstep(edgeDistance(cell.east,cell.up),0,0.046):1
      const perspective=sloped?T.MathUtils.clamp(1.25-0.68*(cell.up+0.235),0.58,1.25):1
      const size=cell.radius*Math.min(1,cell.age*6,cell.life*5)*edge*perspective
      if(size<0.7)continue
      refracts||=size>2
      const sideways=(cell.east+eyeOffset)*lateralFlow+sideFlow
      const vertical=formula?lift*(1-0.63*Math.min(1,cell.east**2)):lift
      positions.setXYZ(count,cell.east,cell.up,waterDepth)
      const stretch=Math.min(1.92,0.19+Math.abs(vertical)*1.18+Math.abs(sideways)*0.38)
      const orientation=sloped?sideways:sideways*T.MathUtils.clamp(vertical*1.67,-0.72,0.72)
      sizes.setXYZ(count,size,1.07+cell.slide*stretch,orientation)
      count++
      if(size>5.4&&cell.slide>0.43&&cell.age>0.17&&trails>0){
        const span=Math.hypot(cell.tailEast,cell.tailUp)
        const length=Math.round(6*T.MathUtils.clamp((size-5.4)*0.34,0,1)*T.MathUtils.smoothstep(span,0.003,0.022))
        for(let step=1;step<=length&&trails>0;step++,trails--){
          const fraction=step/(length+1)
          const east=cell.east-cell.tailEast*fraction,up=cell.up-cell.tailUp*fraction
          const bead=size*(0.44-fraction*0.31)
          positions.setXYZ(count,east,up,waterDepth)
          sizes.setXYZ(count,bead,1.14+cell.slide*stretch,orientation)
          count++
        }
      }
    }
    const beforeRidges=count
    for(const ridge of ridges){
      if(ridge.life<=0)continue
      const size=ridge.radius*Math.min(1,ridge.life*2.5)
      if(size<0.7)continue
      if(sloped&&edgeDistance(ridge.east,ridge.up)<0)continue
      refracts||=size>2
      positions.setXYZ(count,ridge.east,ridge.up,waterDepth)
      sizes.setXYZ(count,size,1.07+ridge.slide*0.45,sloped?(sideFlow+ridge.east*speed)*0.056/0.063:sideFlow);count++
    }
    cloud.userData.ridges=count-beforeRidges
    cloud.userData.trails=tailCount-trails
    publishDrops(geometry,count)
  }
  return {
    update,updateWipers,releaseFrame,material,get moisture(){return cloud.visible?moisture:0},
    get sweepMode(){return sweepMode},
    get generation(){return generation},
    set cracked(value){cracked=value},
    get exposure(){return sky},
    get mirrorMaterial(){return formula||sloped?(sideMaterial??=dropletMaterial(false,material.uniforms,false,native)):material},
    get lensMaterial(){
      if(!lensMaterial){
        lensMaterial=dropletMaterial(false,{...material.uniforms,rearImage:{value:null},
          mirrorTint:{value:null},lensProjection:{value:null},lensRadius:{value:0}},true,native)
        lensMaterial.onBeforeRender=prepareLight
      }
      return lensMaterial
    },
    mirrorWater(side,sim,origin){
      let exposure=sky
      const heading=sim.yaw-sim.road?.yaw
      if(sim.path?.track&&origin&&Number.isFinite(heading+sim.progress+sim.side+origin.x+origin.y+origin.z)){
        const cosine=Math.cos(heading),sine=Math.sin(heading)
        const station=sim.progress-(origin.z*cosine+origin.x*sine)/rearLaneScale(sim)
        const across=sim.side+origin.x*cosine-origin.z*sine
        exposure=1-rainShelter(sim.path,station,across,origin.y+(sim.heave||0))
      }else if(rain&&rain.peak!==sky)exposure=rain.at(side,0.28)
      let spray=side<0?leftWash:rightWash
      if(mist&&Number.isFinite(origin?.y)&&car.height>0){
        const lower=shape?.lower[1]??car.height*0.5,upper=shape?.upper[1]??car.height*0.83
        const high=T.MathUtils.clamp((origin.y-lower)/(upper-lower),0,1)
        spray=side<0?T.MathUtils.lerp(leftLow,leftHigh,high):T.MathUtils.lerp(rightLow,rightHigh,high)
      }
      return exposure*0.56+spray*0.75
    },
    dispose(){releaseFrame();geometry.dispose();material.dispose();sideMaterial?.dispose();lensMaterial?.dispose()}
  }
}

const mirrorSag=(east,up,radius)=>radius?Math.sqrt(radius*radius-east*east-up*up)-radius:0

function mirrorLens(radius,width=0.136,height=0.064,cornerRadius=0.02){
  const geometry=new T.PlaneGeometry(width,height,32,24)
  const {position}=geometry.attributes
  for(let index=0;index<position.count;index++){
    const east=position.getX(index),row=position.getY(index)*2/height
    const up=height*0.5*Math.sin(row*Math.PI/2)
    const corner=Math.max(0,Math.abs(up)-height*0.5+cornerRadius)
    const lateral=east*(width*0.5-cornerRadius+Math.sqrt(Math.max(0,cornerRadius**2-corner**2)))/(width*0.5)
    position.setXYZ(index,lateral,up,mirrorSag(lateral,up,radius))
  }
  geometry.computeVertexNormals()
  return geometry
}

function mirrorBacking(width,height,radius,margin,depth,bevel){
  const position=[],normal=[],uv=[],indices=[],arc=12,ring=4*(arc+1)
  const halfWidth=width/2-radius,halfHeight=height/2-radius
  for(const side of [-1,1])for(let step=0;step<=3;step++){
    const tilt=(step+(side<0?-3:0))*Math.PI/6,radial=Math.cos(tilt)
    const outward=radius+margin-bevel*(1-radial),south=side*(depth/2-bevel)+bevel*Math.sin(tilt)
    const start=position.length/3
    for(let corner=0;corner<4;corner++)for(let sample=0;sample<=arc;sample++){
      const angle=(corner+sample/arc)*Math.PI/2,horizontal=Math.cos(angle),vertical=Math.sin(angle)
      const east=(corner===0||corner===3?halfWidth:-halfWidth)+horizontal*outward
      const up=(corner<2?halfHeight:-halfHeight)+vertical*outward
      const current=position.length/3,next=start+(current-start+1)%ring
      position.push(east,up,south);normal.push(horizontal*radial,vertical*radial,Math.sin(tilt))
      uv.push(0.5+east/(width+margin*2),0.5+up/(height+margin*2))
      if(start)indices.push(current-ring,next-ring,next,current-ring,next,current)
    }
  }
  const front=position.length/3-ring
  for(const side of [-1,1]){
    const center=position.length/3,start=side<0?0:front
    position.push(0,0,side*depth/2);normal.push(0,0,side);uv.push(0.5,0.5)
    for(let sample=0;sample<ring;sample++){
      const current=start+sample,next=start+(sample+1)%ring
      if(side<0)indices.push(center,next,current)
      else indices.push(center,current,next)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  return geometry
}

const rearDisplayAspect=800/480
const rearDisplayHeight=7*0.0254/Math.hypot(1,rearDisplayAspect)
const rearDisplayFov=2*Math.atan(Math.tan(39*Math.PI/180)/rearDisplayAspect)*180/Math.PI
const enduranceHeader=car=>car.height*0.199-(car.id===11?0.008:0.046)

function centralMirror(center,car,frame,black,display){
  const historic=car.type==='C'||car.id===11,competition=car.type==='G'||car.type==='P'||car.type==='R'
  const cameraFeed=car.type==='P'&&!historic
  const height=cameraFeed?rearDisplayHeight:historic?0.057:competition?0.071:0.066
  const width=cameraFeed?height*rearDisplayAspect:historic?0.226:competition?0.282:0.269
  const radius=cameraFeed?0.002:historic?0.019:competition?0.007:0.012
  const border=metal(historic?0xbfc2bc:0x393d44,historic?0.87:0.51,0.28)
  const shell=new T.Group();center.add(shell)
  if(cameraFeed){
    add(shell,roundedPad(0.198,0.134,0.035,5,0.007),frame,0,0,-0.006)
    for(const side of [-1,1]){
      for(let row=-2;row<=2;row++)add(shell,roundedPad(0.006,0.009,0.003,2,0.001),black,side*0.089,row*0.016,0.012)
      for(const corner of [-1,1]){
        add(shell,new T.CylinderGeometry(0.0034,0.0034,0.0014,18),border,side*0.088,corner*0.056,0.012).rotation.x=Math.PI/2
        add(shell,new T.CylinderGeometry(0.0015,0.0015,0.001,6),black,side*0.088,corner*0.056,0.0126).rotation.x=Math.PI/2
      }
    }
  }else add(shell,mirrorBacking(width,height,radius,0.008,0.028,0.005),frame)
  add(shell,mirrorBacking(width,height,radius,0.0055,0.009,0.0013),border,0,0,0.012)
  add(shell,mirrorBacking(width,height,radius,0.0035,0.006,0.0008),black,0,0,0.014)
  const ceiling=car.type==='P'?enduranceHeader(car)-center.position.y:0
  const stem=new T.CatmullRomCurve3(ceiling?
    [new T.Vector3(0,0,-0.018),new T.Vector3(0,0.059,-0.039),new T.Vector3(0,ceiling+0.019,-0.022),new T.Vector3(0,ceiling+0.028,0.087)]:
    [new T.Vector3(0,0,-0.018),new T.Vector3(0,0.035,-0.049),new T.Vector3(0,0.092,-0.081)])
  add(shell,new T.TubeGeometry(stem,16,historic?0.006:0.011,12),historic?border:black)
  add(shell,new T.SphereGeometry(0.016,18,12),border,0,0,-0.02)
  if(ceiling)add(shell,roundedPad(0.052,0.025,0.059,3,0.008),black,0,ceiling+0.019,0.085)
  else add(shell,roundedPad(0.052,0.059,0.025,3,0.008),black,0,0.106,-0.088).rotation.x=-0.48
  if(cameraFeed){
    add(shell,roundedPad(width+0.009,0.012,0.024,2,0.002),black,0,height/2+0.007,0.024)
    for(const side of [-1,1])add(shell,roundedPad(0.008,height+0.01,0.018,2,0.002),black,side*(width/2+0.005),0,0.02)
    add(shell,new T.CircleGeometry(0.0013,12),basic(0x72e1ab),-width*0.4,-height/2-0.011,0.012)
  }
  if(!competition){
    const tab=add(shell,roundedPad(0.036,0.015,0.013,3,0.004),black,0,-height/2-0.012,0.004)
    tab.rotation.x=-0.47
    for(let ridge=-4;ridge<=4;ridge++)add(shell,new T.BoxGeometry(0.0012,0.005,0.0016),border,ridge*0.003,-height/2-0.013,0.012)
  }else if(!cameraFeed){
    for(const side of [-1,1])for(const vertical of [-1,1])add(shell,new T.CylinderGeometry(0.0015,0.0015,0.002,8),border,side*(width/2+0.002),vertical*(height/2-0.004),0.017).rotation.x=Math.PI/2
  }
  batch(shell)
  shell.name='interior-mirror-housing'
  const glass=mirrorLens(0,width,height,radius),{position,uv}=glass.attributes
  // Mirror the image in UV space. A negative mesh scale reverses winding
  // and WebGPU's fixed front-face state culls the entire lens.
  for(let index=0;index<position.count;index++)uv.setXY(index,0.5-position.getX(index)/width,0.5+position.getY(index)/height)
  const pane=add(center,glass,display,0,0,0.0173)
  pane.name='interior-mirror-lens'
  pane.userData.electronic=cameraFeed
  return pane
}

function rearTrafficVisible(sim,rival,behind){
  const {road,side}=rival
  if(!road||!Number.isFinite(behind))return false
  const east=road.x+road.rx*side,south=road.z+road.rz*side
  return Number.isFinite(east+south)&&!separateRoads(sim,rival,-behind,east,south,Infinity)
}

function rearLaneScale(sim){
  return T.MathUtils.clamp(1-(sim.road.curve??0)*sim.side,0.55,1.45)
}

function trafficFrame(sim,frame){
  const heading=sim.yaw-sim.road.yaw,lateral=sim.lat??0
  const sine=Math.sin(heading),cosine=Math.cos(heading)
  frame.sine=sine;frame.cosine=cosine
  frame.bearingSin=Math.sin(sim.yaw);frame.bearingCos=Math.cos(sim.yaw)
  frame.east=sim.speed*frame.bearingSin+lateral*frame.bearingCos
  frame.south=-sim.speed*frame.bearingCos+lateral*frame.bearingSin
  frame.forward=(sim.speed*cosine-lateral*sine)/rearLaneScale(sim)
  frame.sideSpeed=sim.speed*sine+lateral*cosine
  return frame
}

function trafficClosing(frame,rival,east,south,range){
  if(range<0.01)return 0
  const {road,speed,sideSpeed=0}=rival
  const relativeX=frame.east-speed*road.rz-sideSpeed*road.rx
  const relativeZ=frame.south+speed*road.rx-sideSpeed*road.rz
  return (relativeX*east+relativeZ*south)/Math.sqrt(range)
}

function trafficTrend(speed,prior,sim,distance){
  const creeping=distance<13&&Math.abs(sim.speed)<3&&Math.abs(sim.lat??0)<3
  const threshold=creeping?0.32:1.6,release=creeping?0.18:1.1
  if(speed>(prior>0?release:threshold))return 1
  if(speed<(prior<0?-release:-threshold))return -1
  return 0
}

function incomingTraffic(sim,rival,location,closing,frame){
  const {east,south,range,along}=location
  if(!(closing>6&&range<=(closing*1.35)**2&&range<60**2))return ''
  const rate=frame.forward-rival.speed/(rival.scale||1)
  const width=sim.car?.width??2,length=sim.car?.length??5
  const sine=Math.abs(frame.sine),cosine=Math.abs(frame.cosine)
  const lateral=(width*cosine+length*sine+(rival.car?.width??2))/2+1.5
  const extent=(length*cosine+width*sine+(rival.car?.length??5))/(rearLaneScale(sim)+(rival.scale||1))
  let enter=0,leave=1.5
  if(Math.abs(rate)<0.01){
    if(Math.abs(along)>extent)return ''
  }else{
    const center=along/rate,half=extent/Math.abs(rate)
    enter=Math.max(0,center-half);leave=Math.min(leave,center+half)
    if(enter>leave)return ''
  }
  const offset=rival.side-sim.side,sideRate=(rival.sideSpeed??0)-frame.sideSpeed
  const start=offset+sideRate*enter,end=offset+sideRate*leave
  if(Math.min(start,end)>lateral||Math.max(start,end)<-lateral)return ''
  if(!nearbyLane(sim,rival,along,60**2,east,south))return ''
  return vehicleDirection(sim,east-sim.x,south-sim.z,rival)
}

function rejoinDisplay(root,headUp,mirrors){
  const slots=[{},{},{}],location={},frame={},projection=new T.Matrix4(),point=new T.Vector3()
  const corners=Array.from({length:8},()=>new T.Vector3())
  const obstacles=mirrors.map(surface=>({surface}))
  if(headUp)obstacles.push({surface:headUp})
  let lastCamera
  let previous=-1,serial,player,path,until=-1,extended=-1,active=false,urgent=false,prepared,inCabin=false
  let departing=false,stopped=false
  function observe(sim){
    prepared=null
    const changed=previous<0||player!==sim.player||path!==sim.path||sim.clock<previous||sim.started===false||sim.finished
    const restarting=previous<0&&sim.started!==false&&!sim.finished&&sim.driverResetLap!=null&&sim.driverResetLap===sim.lap&&Math.abs(sim.speed)<3
    if(changed||serial!==sim.resetSerial){
      until=changed&&!restarting?-1:sim.clock+4
      extended=-1;departing=false;stopped=false
    }
    if(changed||serial!==sim.resetSerial||sim.clock-previous>0.25)for(const slot of slots)slot.target=null
    previous=sim.clock;serial=sim.resetSerial;player=sim.player;path=sim.path
    const enabled=sim.started!==false&&!sim.finished&&sim.road&&sim.rivals?.length&&sim.path?.track?.length
    const speed=Math.hypot(sim.speed,sim.lat??0)
    if(enabled){
      if(reverseMotion(sim)||sim.reverseCoast||sim.clock<until&&!departing&&speed<3){
        departing=false;until=Math.max(until,sim.clock+2)
      }else if((stopped||speed<0.6)&&(sim.clock>=until||departing)){
        departing=true;until=sim.clock+1.5
      }
    }
    stopped=!sim.finished&&speed<(stopped?2:0.6)
    active=enabled&&sim.clock<Math.max(until,extended)
    urgent=false
  }
  function projectCorner(box,camera,corner){
    point.copy(corner).applyMatrix4(camera.projectionMatrix).multiplyScalar(0.5)
    box.left=Math.min(box.left,point.x);box.right=Math.max(box.right,point.x)
    box.top=Math.max(box.top,point.y);box.bottom=Math.min(box.bottom,point.y)
  }
  function projectObstacles(camera){
    lastCamera=camera
    for(const box of obstacles){
      const {surface}=box
      box.visible=surface.visible&&surface.parent.visible
      if(!box.visible)continue
      projection.multiplyMatrices(camera.matrixWorldInverse,surface.matrixWorld)
      const {geometry}=surface
      if(!geometry.boundingBox)geometry.computeBoundingBox()
      const {min,max}=geometry.boundingBox
      box.left=box.bottom=Infinity;box.right=box.top=-Infinity
      let clipped=0
      for(let index=0;index<8;index++){
        const corner=corners[index].set(index&1?min.x:max.x,index&2?min.y:max.y,index&4?min.z:max.z).applyMatrix4(projection)
        if(corner.z> -camera.near)clipped++
        else projectCorner(box,camera,corner)
      }
      if(!clipped)continue
      if(clipped===8){box.visible=false;continue}
      for(let index=0;index<8;index++){
        const start=corners[index]
        if(start.z> -camera.near)continue
        for(let axis=1;axis<=4;axis*=2){
          const end=corners[index^axis]
          if(end.z<= -camera.near)continue
          point.lerpVectors(start,end,(-camera.near-start.z)/(end.z-start.z))
          projectCorner(box,camera,point)
        }
      }
    }
  }
  function clearHeight(across,span,rise,desired,minHeight){
    const margin=rise/2+0.012,half=span/2+0.008
    let up=desired,lower=desired
    for(let pass=0;pass<obstacles.length;pass++){
      const before=up,below=lower
      for(const box of obstacles){
        if(!box.visible||box.left>across+half||box.right<across-half)continue
        if(box.bottom<up+margin&&box.top>up-margin)up=box.top+margin
        if(box.bottom<lower+margin&&box.top>lower-margin)lower=box.bottom-margin
      }
      if(up===before&&lower===below)break
    }
    if(lower>=minHeight&&(up>0.4||desired-lower<up-desired))return lower
    return up
  }
  function layout(screen,side){
    screen.frustumCulled=false
    screen.onBeforeRender=(renderer,scene,camera)=>{
      const lens=camera.projectionMatrix.elements,depth=T.MathUtils.clamp(0.6,camera.near+0.01,camera.far-0.01)
      const width=2*depth/lens[0],height=2*depth/lens[5]
      if(camera!==lastCamera)projectObstacles(camera)
      const desired=side?0.106:0.165,minHeight=side?0.04:0.125
      const normalSpan=Math.min(0.215,0.152*height/width)
      for(let attempt=0;attempt<2;attempt++){
        const span=normalSpan*(attempt?0.82:1),rise=span*width/height/4
        const inner=side?side*(flagInset+span/2):span/2-readoutHalfWidth
        const outer=side?side*(flagOuterEdge-span/2):readoutHalfWidth-span/2
        const preferred=side*Math.max(0.24,Math.abs(inner))
        for(let option=0;option<3;option++){
          const across=option===0?preferred:option===1?outer:inner
          if(option&&across===preferred)continue
          const up=clearHeight(across,span,rise,desired,minHeight)
          if(up>0.4)continue
          screen.matrixWorld.makeScale(span*width,rise*height,1)
            .setPosition((across+lens[8]/2)*width,(up+lens[9]/2)*height,-depth).premultiply(camera.matrixWorld)
          return
        }
      }
      screen.matrixWorld.makeScale(0,0,1)
    }
  }
  function show(slot,side,output,reused){
    if(!slot.rival){slot.target=null;if(slot.screen)slot.screen.visible=false;return}
    if(!slot.screen){
      const map=texture(384,96,()=>{})
      map.generateMipmaps=false;map.minFilter=T.LinearFilter
      const face=new T.MeshBasicMaterial({map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false})
      const screen=slot.screen=add(root,new T.PlaneGeometry(1,1),face)
      screen.name='rejoin-traffic';screen.renderOrder=7
      layout(screen,side)
    }
    const {screen,direction,trend}=slot
    screen.visible=true;screen.material.color.setScalar(output)
    const hold=reused&&direction.includes('后')&&slot.target===slot.rival&&slot.lastDirection===direction
    if(!hold)slot.lastDistance=slot.distance
    const motion=trend>0?'接近':trend<0?'远离':'近车'
    slot.target=slot.rival;slot.lastDirection=direction;slot.lastTrend=trend
    const flank=direction.endsWith('并排')
    const dual=slot.alongside&&!flank&&trend>0
    let caption=direction==='近车'?motion:direction+' '+motion
    if(flank&&trend===0)caption=direction
    if(dual)caption=direction+'接近 · 并排'
    const others=slot.count-(dual?2:1)
    const label=caption+(others>0?' +'+others:''),distance='车心距 '+nearDistanceLabel(slot.lastDistance,true)
    if(slot.label===label&&slot.distanceLabel===distance)return
    slot.label=label;slot.distanceLabel=distance
    const map=screen.material.map,ctx=map.image.getContext('2d')
    const tint=motion==='接近'?'#ffac54':motion==='远离'?'#92d9ff':'#f1f4f4'
    ctx.clearRect(0,0,384,96);ctx.fillStyle='#07151bec';ctx.fillRect(0,0,384,96)
    ctx.fillStyle=tint;ctx.fillRect(side>0?372:0,0,side?12:384,side?96:8)
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 45px Microsoft YaHei, sans-serif'
    ctx.fillText(label,192,34,338)
    ctx.font='bold 34px Microsoft YaHei, sans-serif';ctx.fillStyle='#eef5f8'
    ctx.fillText(distance,192,76,338);map.needsUpdate=true
  }
  return {
    leave(sim){
      observe(sim)
      if(!inCabin)return
      inCabin=false;lastCamera=null
      for(const slot of slots){
        slot.rival=slot.target=null
        if(slot.screen)slot.screen.visible=false
      }
    },
    get urgent(){return urgent},
    prepare(sim){
      observe(sim)
      inCabin=true;lastCamera=null
      for(const slot of slots){slot.rival=null;slot.count=0;slot.alongside=false}
      if(active){
        const length=sim.path.track.length
        trafficFrame(sim,frame)
        for(const rival of sim.rivals){
          const gap=rival.distance-sim.progress
          if(Math.abs(gap-Math.round(gap/length)*length)*0.55>=60)continue
          if(!liveTraffic(sim,rival,length,location)||location.direction===null)continue
          const {range,east,south}=location
          if(!(range<60**2))continue
          const closing=trafficClosing(frame,rival,east-sim.x,south-sim.z,range)
          const direction=location.direction||incomingTraffic(sim,rival,location,closing,frame)
          if(!direction)continue
          const slot=slots[direction.startsWith('左')?0:direction.startsWith('右')?2:1]
          const distance=Math.sqrt(range)
          const trend=trafficTrend(closing,slot.target===rival?slot.lastTrend:0,sim,distance)
          const flank=direction.endsWith('并排')
          if(departing&&!flank&&trend<=0&&!direction.includes('后'))continue
          if(trend>0||range<6**2)urgent=true
          slot.count++
          slot.alongside||=flank
          if(flank||trend>0&&range<=(closing*1.5)**2)extended=Math.min(until+2,sim.clock+0.65)
          const motion=trend>0?0:flank?0.5:trend<0?2:1
          const clearance=Math.max(0,distance-((sim.car?.width??2)+(rival.car?.width??2))/2)
          const priority=motion*64+clearance*(slot.target===rival?0.9:1)/(1+Math.max(0,closing||0))
          if(slot.rival&&slot.priority<=priority)continue
          slot.rival=rival;slot.direction=direction;slot.trend=trend;slot.priority=priority;slot.distance=distance
        }
      }
      prepared=sim
    },
    update(sim,output,reused){
      if(prepared!==sim||previous!==sim.clock||serial!==sim.resetSerial){this.prepare(sim);reused=false}
      prepared=null
      for(let index=0;index<slots.length;index++)show(slots[index],index-1,output,reused)
    },
    dispose(){for(const slot of slots)slot.screen?.material.map.dispose()}
  }
}

function overlapDistance(sim,car,rival){
  return (car.length+(rival.car??car).length)/(rearLaneScale(sim)+(rival.scale||1))
}

function passingDisplay(screen,car,camera,primaryFov){
  const {width,height}=screen.geometry.parameters
  const halfMarker=0.0046,markerHeight=0.007,frameInset=0.002
  const geometry=new T.BufferGeometry(),color=new T.Color(),position=new T.Vector3()
  const vertices=new T.BufferAttribute(new Float32Array(10*9),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(10*9),3).setUsage(T.DynamicDrawUsage)
  const edges=new T.BufferAttribute(new Float32Array(10*9),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',vertices);geometry.setAttribute('color',colors)
  geometry.setAttribute('markerEdge',edges)
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  material.webgpuCockpit={kind:'traffic'}
  material.onBeforeCompile=shader=>{
    const varying='varying vec3 vMarkerEdge;\n'
    shader.vertexShader='attribute vec3 markerEdge;\n'+varying+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vMarkerEdge=markerEdge;`)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 edge=smoothstep(vec3(0.),min(vec3(.24),max(vec3(.1),fwidth(vMarkerEdge)*1.65)),vMarkerEdge);
      outgoingLight=mix(vec3(.005,.009,.014),outgoingLight,min(min(edge.x,edge.y),edge.z));
      #include <opaque_fragment>`)
  }
  const overlay=add(screen,geometry,material,0,0,0.0005)
  // The double-sided markers are projected in the rear camera's coordinates.
  overlay.scale.x=-1
  overlay.name='rear-traffic';overlay.visible=false;overlay.frustumCulled=false
  const vehicles=[],candidates=[],frame={}
  const warnings=new Map(),trends=new Map()
  const sight=new T.Ray(),hit=new T.Vector3(),shell=new T.Box3()
  let count=0,last=-1,reset,player,path,station,urgent=false
  function obstructed(front,point){
    const {toBody,vehicle}=front
    if(!front.inverted){toBody.invert();front.inverted=true}
    sight.origin.setFromMatrixPosition(toBody)
    sight.direction.copy(point).applyMatrix4(toBody).sub(sight.origin)
    const length=sight.direction.lengthSq()
    if(length===0)return false
    sight.direction.normalize()
    shell.max.set(vehicle.width*0.43,vehicle.height*0.56,vehicle.length*0.42)
    shell.min.set(-shell.max.x,vehicle.height*0.08,-shell.max.z)
    if(sight.intersectBox(shell,hit)&&hit.distanceToSquared(sight.origin)<length)return true
    shell.max.set(vehicle.width*0.31,vehicle.height,vehicle.length*0.2)
    shell.min.set(-shell.max.x,vehicle.height*0.56,-shell.max.z)
    return sight.intersectBox(shell,hit)&&hit.distanceToSquared(sight.origin)<length
  }
  function warn(rival,offset,until,alongside=false){
    let warning=warnings.get(rival)
    if(!warning){warning={};warnings.set(rival,warning)}
    warning.left=offset<0;warning.until=until;warning.alongside=alongside
  }
  function fillMarker(tint,bar=false){
    edges.setXYZ(count,1,0,0)
    edges.setXYZ(count+1,bar?1:0,1,0)
    edges.setXYZ(count+2,bar?1:0,0,1)
    color.setHex(tint)
    for(let vertex=count;vertex<count+3;vertex++)colors.setXYZ(vertex,color.r,color.g,color.b)
    count+=3
  }
  function markerShape(east,up,direction,tint,size=1,trend=0){
    if(direction){
      vertices.setXYZ(count,east-direction*0.007,up,0)
      vertices.setXYZ(count+1,east+direction*0.006,up+0.006,0)
      vertices.setXYZ(count+2,east+direction*0.006,up-0.006,0)
    }else if(!trend){
      const left=east-halfMarker*size,right=east+halfMarker*size,top=up+markerHeight*size*0.58
      vertices.setXYZ(count,left,up,0)
      vertices.setXYZ(count+1,left,top,0)
      vertices.setXYZ(count+2,right,up,0)
      fillMarker(tint,true)
      vertices.setXYZ(count,right,top,0)
      vertices.setXYZ(count+1,right,up,0)
      vertices.setXYZ(count+2,left,top,0)
    }else{
      const receding=trend<0
      const top=up+markerHeight*size,base=receding?up:top
      vertices.setXYZ(count,east,receding?top:up,0)
      vertices.setXYZ(count+1,east-halfMarker*size,base,0)
      vertices.setXYZ(count+2,east+halfMarker*size,base,0)
    }
    fillMarker(tint,!direction&&!trend)
  }
  function clear(){
    warnings.clear();trends.clear();vehicles.length=candidates.length=0
    path=player=null;last=-1;urgent=false;overlay.visible=false;geometry.setDrawRange(0,0)
  }
  function update(sim,clearWarnings,roadVisibility,opponents){
    const length=sim.path?.track?.length,now=sim.clock
    if(!length||!screen.visible||!sim.rivals?.length){clear();return}
    if(clearWarnings||now<last||now-last>0.25||now===last&&sim.progress!==station||sim.path!==path||sim.resetSerial!==reset||sim.player!==player){
      warnings.clear();trends.clear()
    }
    path=sim.path;station=sim.progress
    last=now;reset=sim.resetSerial;player=sim.player;count=0;urgent=false;overlay.visible=false;geometry.setDrawRange(0,0)
    for(const [rival,warning] of warnings)if(now>=warning.until||!sim.rivals.includes(rival))warnings.delete(rival)
    for(const [rival,state] of trends)if(now-state.time>0.25)trends.delete(rival)
    const scale=height/(2*Math.tan(primaryFov*Math.PI/360))
    const {sine,cosine,bearingSin,bearingCos,forward,sideSpeed}=trafficFrame(sim,frame)
    let tracked=0
    for(let slot=0;slot<sim.rivals.length;slot++){
      const rival=sim.rivals[slot]
      const delta=sim.progress-rival.distance
      const gap=delta-Math.round(delta/length)*length
      const offset=rival.side-sim.side
      if(gap>95||gap< -car.length*2||Math.abs(offset)>8||!(roadVisibility[slot]??rearTrafficVisible(sim,rival,gap))){
        warnings.delete(rival);continue
      }
      const road=rival.road,heading=(road.yaw??sim.yaw)+(rival.heading||0)-sim.yaw
      const aligned=Math.cos(heading)>=0.5
      if(!aligned)warnings.delete(rival)
      const vehicle=rival.car??car
      const overlap=overlapDistance(sim,car,rival),adjacent=(vehicle.width+car.width)*0.5+1.5
      const eastGap=road.x+road.rx*rival.side-sim.x,southGap=road.z+road.rz*rival.side-sim.z
      const bearing=eastGap*bearingCos+southGap*bearingSin
      const across=Number.isFinite(bearing)?bearing:offset
      const lastWarning=warnings.get(rival)
      const previous=lastWarning?.alongside?(lastWarning.left?'左侧并排':'右侧并排'):''
      const near=aligned&&Math.abs(gap)<overlap*2&&eastGap**2+southGap**2<13**2
      const direction=near?vehicleDirection(sim,eastGap,southGap,rival,previous):''
      if(direction.endsWith('并排')){warn(rival,across,now+0.25,true);continue}
      if(previous)warnings.delete(rival)
      if(gap<0){warnings.delete(rival);continue}
      const body=opponents?.[slot]?.body
      const marker=vehicles[tracked]??={roof:new T.Vector3(),middle:new T.Vector3(),toBody:new T.Matrix4()}
      marker.vehicle=vehicle;marker.posed=!!body?.matrixWorld
      if(marker.posed){
        marker.toBody.multiplyMatrices(camera.matrixWorldInverse,body.matrixWorld)
        marker.roof.set(0,vehicle.height*1.04,0).applyMatrix4(marker.toBody)
        marker.middle.set(0,vehicle.height*0.54,0).applyMatrix4(marker.toBody)
        marker.radiusSq=((vehicle.width*0.43)**2+(vehicle.length*0.42)**2+(vehicle.height*0.46)**2)*marker.toBody.getMaxScaleOnAxis()**2
        marker.inverted=false
      }else{
        position.set(road.x+road.rx*rival.side,road.y+vehicle.height*1.04+(rival.heave||0)-(road.bank||0)*rival.side,road.z+road.rz*rival.side)
        marker.roof.copy(position).applyMatrix4(camera.matrixWorldInverse)
        position.y-=vehicle.height*0.5
        marker.middle.copy(position).applyMatrix4(camera.matrixWorldInverse)
      }
      position.copy(marker.roof)
      marker.rival=rival;marker.aligned=aligned;marker.gap=gap;marker.tint=0
      marker.overlap=overlap;marker.adjacent=adjacent
      marker.bearing=across
      const rangeSq=eastGap*eastGap+southGap*southGap
      marker.distance=Math.sqrt(rangeSq)
      marker.approach=trafficClosing(frame,rival,eastGap,southGap,rangeSq)
      marker.depth=-position.z;marker.across=position.x
      const ratio=scale/Math.max(camera.near,marker.depth)
      marker.east=position.x*ratio;marker.up=position.y*ratio
      if(!marker.posed)marker.halfWidth=0.43*ratio*Math.hypot(vehicle.width*Math.cos(heading),vehicle.length*Math.sin(heading))
      marker.height=vehicle.height*ratio
      let index=tracked++
      while(index>0&&vehicles[index-1].depth>marker.depth){vehicles[index]=vehicles[index-1];index--}
      vehicles[index]=marker
    }
    vehicles.length=tracked
    candidates.length=0
    for(let index=0;index<tracked;index++){
      const marker=vehicles[index]
      if(!marker.aligned)continue
      const {east,up,depth,rival,gap}=marker
      const horizontalSq=marker.across**2+depth**2
      let covered=false
      for(let other=0;other<index;other++){
        const front=vehicles[other]
        if(front.depth<=camera.near)continue
        if(front.posed){
          const cross=front.middle.x*depth+front.middle.z*marker.across
          if(cross*cross>front.radiusSq*horizontalSq)continue
          if(obstructed(front,marker.roof)&&obstructed(front,marker.middle)){covered=true;break}
          continue
        }
        const across=Math.abs(front.east-east),rise=front.up-up
        if(across<front.halfWidth&&rise>=0&&rise+marker.height*0.5<front.height){
          covered=true;break
        }
      }
      const closing=rival.speed/(rival.scale||1)-forward
      const {approach,bearing}=marker
      const speed=Number.isFinite(approach)?approach:closing
      let state=trends.get(rival)
      if(!state){state={};trends.set(rival,state)}
      state.time=now;state.trend=trafficTrend(speed,state.trend,sim,marker.distance)
      marker.trend=state.trend
      const red=state.tint===0xff3535?18:20
      const yellow=state.tint===0xffdf32||state.tint===0xff3535?8:10
      state.tint=marker.trend<0?0x92d9ff:!marker.trend?0xe8edf0:speed*3.6>=red?0xff3535:speed*3.6>=yellow?0xffdf32:0x54ed8c
      const offset=rival.side-sim.side
      const sideRate=(rival.sideSpeed||0)-sideSpeed
      const sideRoom=width/2-frameInset-Math.abs(east)
      marker.size=Math.min(1,sideRoom/halfMarker,(height/2-frameInset-up)/markerHeight)
      const prior=warnings.get(rival)
      if(prior&&gap>car.length*0.5&&(closing<=0||gap>closing*1.15))warnings.delete(rival)
      if(covered&&prior&&prior.left!==(bearing<0))warnings.delete(rival)
      if(marker.trend<0)warnings.delete(rival)
      else if(!covered&&closing>0&&gap<=closing){
        const atPass=(offset+sideRate*gap/closing)*cosine
        if(Math.abs(atPass)>car.width*0.52&&Math.abs(atPass)<marker.adjacent)warn(rival,atPass,now+1)
        else if(Math.abs(atPass)<car.width*0.43||Math.abs(atPass)>=marker.adjacent)warnings.delete(rival)
      }else if(!covered&&closing>0&&gap>=marker.overlap&&gap-marker.overlap<=closing&&sideRoom<halfMarker){
        const atOverlap=(offset+sideRate*(gap-marker.overlap)/closing)*cosine+marker.overlap*rearLaneScale(sim)*sine
        if(atOverlap*bearing>0&&Math.abs(atOverlap)>car.width*0.52&&Math.abs(atOverlap)<marker.adjacent)warn(rival,atOverlap,now+0.25)
      }
      if(covered||depth<=camera.near||up<frameInset-height/2||marker.size<0.5)continue
      const range=Math.hypot(marker.across,depth)
      const coverage=range<29?85:range<46?70:range<73?50:range<78?42:20
      if(range>95||Math.abs(marker.across)>depth*Math.tan(coverage*Math.PI/360))continue
      marker.tint=state.tint
      const arrival=marker.trend>0?marker.distance/speed:Infinity
      if(arrival<1.5||marker.distance<8)urgent=true
      marker.priority=arrival<2?arrival:marker.distance<12?2+marker.distance/12:marker.trend>0?3+Math.min(2,arrival/8):marker.trend<0?6:5
      let insert=candidates.length
      while(insert>0&&candidates[insert-1].priority>marker.priority){candidates[insert]=candidates[insert-1];insert--}
      candidates[insert]=marker
    }
    let left=false,right=false
    for(const warning of warnings.values()){
      if(warning.left)left=true
      else right=true
    }
    let marked=0
    for(let index=0;index<candidates.length&&marked<4;index++){
      const candidate=candidates[index],{east,up,tint,size,trend}=candidate
      if((east>0?left:right)&&Math.abs(east)>width/2-0.023&&up>height/2-0.024)continue
      let overlap=false
      for(let prior=0;prior<marked;prior++){
        const other=candidates[prior]
        if(Math.abs(other.east-east)<2*halfMarker&&Math.abs(other.up-up)<markerHeight){overlap=true;break}
      }
      if(!overlap){markerShape(east,up,0,tint,size,trend);candidates[marked++]=candidate}
    }
    if(left)markerShape(width/2-0.011,height/2-0.011,-1,0xff3027)
    if(right)markerShape(-width/2+0.011,height/2-0.011,1,0xff3027)
    urgent||=left||right
    if(!count)return
    geometry.setDrawRange(0,count);overlay.visible=true;vertices.needsUpdate=true;colors.needsUpdate=true;edges.needsUpdate=true
  }
  return {update,clear,get urgent(){return urgent},illuminate(output){material.color.setScalar(output)}}
}

function mirrorRain({glass,side,origin,width,height,radius,oval,profile,locateUv,projection},material,airflow){
  const total=Math.round(width*height*8600),geometry=dropGeometry(material)
  const capacity=total+13
  const dryLimit=Math.min(0.7/(5.4*total),0.5/(1.4*(capacity-total)))
  const positions=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage)
  const beads=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage)
  const lensUv=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('lensUv',lensUv)
  geometry.setAttribute('position',positions);geometry.setAttribute('bead',beads)
  const points=dropMesh(geometry,material)
  points.name='mirror-droplets';points.renderOrder=-1.5;points.frustumCulled=false;glass.add(points)
  points.onBeforeRender=()=>{
    const uniforms=material.uniforms
    uniforms.rearImage.value=glass.material.map
    uniforms.mirrorTint.value=glass.material.color
    uniforms.lensProjection.value=projection
    uniforms.lensRadius.value=radius??0
    material.uniformsNeedUpdate=true
  }
  const local=new T.Quaternion(),flow=new T.Vector3()
  let seed=side<0?19481:31337,previous=-1,water=0,generation
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  function place(cell){
    cell.east=(random()-0.5)*(width-0.014);cell.up=(random()-0.5)*(height-0.014)
    cell.radius=1.2+random()**3*4.2;cell.slide=random()**4;cell.age=0
  }
  function edgeDistance(east,up){
    if(profile)return profile.margin(east,up)
    if(oval)return height*(0.5-Math.hypot(east/width,up/height))
    const horizontal=width/2-Math.abs(east),vertical=height/2-Math.abs(up)
    if(width>0.14)return Math.min(horizontal,vertical)
    return 0.02-Math.hypot(Math.max(0,0.02-horizontal),Math.max(0,0.02-vertical))
  }
  let cells,moving=0,lastJunctions,lastLimit,pending=false
  function drawDrop(cell){
    positions.setXYZ(moving,cell.east,cell.up,0.0005+mirrorSag(cell.east,cell.up,radius))
    beads.setXYZ(moving,cell.size,cell.flowEast,cell.flowUp)
    locateUv(lensUv,moving,cell.east,cell.up);moving++
  }
  function collect(fracture,fresh){
    const junctions=fracture?.visible?fracture.material.map.userData.junctions:null
    const limit=junctions?Math.round(junctions.length*Math.min(1,water*1.4)*fracture.material.opacity):0
    if(!fresh&&junctions===lastJunctions&&limit===lastLimit){points.visible=(geometry.instanceCount??geometry.drawRange.count)>0;return}
    lastJunctions=junctions;lastLimit=limit
    if(pending){
      moving=0
      for(let index=0;index<cells.length&&index<water*total;index++){
        const cell=cells[index]
        if(cell.size>=0.7)drawDrop(cell)
      }
    }
    let count=moving
    for(let index=0;index<limit&&count<capacity;index++){
      const [across,rise]=junctions[index],east=across*width,up=rise*height
      if(edgeDistance(east,up)<0.003)continue
      positions.setXYZ(count,east,up,0.0005+mirrorSag(east,up,radius))
      locateUv(lensUv,count,east,up)
      beads.setXYZ(count,1.65+0.85*Math.sin(index*2.39),0,-0.22);count++
    }
    points.userData.trapped=count-moving
    points.visible=count>0
    publishDrops(geometry,count)
  }
  return {
    reproject(){
      if(!points.visible)return
      // Lens movements can occur while paused, after rainfall has already
      // been sampled. Reproject the same drops, including trapped droplets.
      const count=geometry.instanceCount??geometry.drawRange.count
      const uv=geometry.attributes.lensUv
      for(let i=0;i<count;i++)locateUv(uv,i,positions.getX(i),positions.getY(i))
      uv.clearUpdateRanges()
      uv.addUpdateRange(0,count*uv.itemSize)
      uv.needsUpdate=true
    },
    update(sim,rain,fracture,visible=true){
      if(generation!==rain.generation){
        generation=rain.generation;seed=side<0?19481:31337;previous=-1;water=0;moving=0
        lastJunctions=lastLimit=undefined
        pending=false;points.visible=false
        points.userData.trapped=0;setDropCount(geometry,0)
      }
      if(!sim.settings.wet)return
      if(!visible){
        points.visible=false
        if(previous>=0&&sim.clock-previous<0.1)return
      }
      if(previous===sim.clock){
        collect(fracture,pending);pending=false;return
      }
      const amount=rain.mirrorWater(side,sim,origin)
      if(!water&&amount<=0){
        previous=sim.clock;points.visible=false
        return
      }
      const fresh=previous<0||sim.clock-previous>0.68
      const delta=fresh?0:sim.clock-previous
      previous=sim.clock
      const speed=Math.min(1,Math.abs(sim.speed)/77),target=Math.min(1,amount*(0.84+0.49*speed))
      const active=water*total
      water=fresh?target:water+(target-water)*(1-Math.exp(-delta*(target>water?2:0.27+0.29*speed)))
      if(water<dryLimit&&target<dryLimit){
        water=moving=0;pending=false;points.visible=false
        points.userData.trapped=0;setDropCount(geometry,0)
        lastJunctions=null;lastLimit=0
        return
      }
      cells??=Array.from({length:total},()=>({}))
      const air=airflow(sim,rain.exposure,speed)
      flow.copy(air.flow).applyQuaternion(local.multiplyQuaternions(glass.parent.quaternion,glass.quaternion).invert())
      flow.x+=side*air.draft*0.64
      moving=0
      for(let index=0;index<cells.length;index++){
        const strength=Math.min(1,water*total-index)
        if(strength<=0)break
        const cell=cells[index]
        if(fresh||index>=active||cell.age===undefined){
          if(index>=target*total){cell.size=0;continue}
          place(cell)
          if(fresh)cell.age=random()
        }
        cell.age+=delta
        const travel=delta*cell.slide*(cell.radius*0.006+0.001)
        const normalX=radius?cell.east/radius:0,normalY=radius?cell.up/radius:0
        const through=radius?flow.x*normalX+flow.y*normalY+flow.z*Math.sqrt(Math.max(0,1-normalX**2-normalY**2)):0
        const across=flow.x-normalX*through,rise=flow.y-normalY*through
        cell.east+=across*travel;cell.up+=rise*travel
        const margin=edgeDistance(cell.east,cell.up)
        if(margin<0.005){cell.age=undefined;cell.size=0;continue}
        cell.size=cell.radius*Math.min(1,strength,cell.age*6,(margin-0.005)*400)
        if(cell.size<0.7)continue
        cell.flowEast=across*cell.slide;cell.flowUp=rise*cell.slide
        if(visible)drawDrop(cell)
      }
      pending=!visible
      if(visible)collect(fracture,true)
    },dispose(){geometry.dispose()}
  }
}

function mirrorFracture(side,pattern){
  const {glass}=side
  const geometry=glass.geometry.clone(),uv=geometry.attributes.uv
  const {position}=geometry.attributes
  for(let index=0;index<uv.count;index++)uv.setXY(index,0.5+position.getX(index)/side.width,0.5+position.getY(index)/side.height)
  const canvas=document.createElement('canvas')
  const map=mirrorCracks(side.side,side.aspect,uv,pattern,canvas)
  const offsets=new T.CanvasTexture(canvas),rear={value:glass.material.map},tint={value:glass.material.color}
  geometry.setAttribute('reflectionUv',glass.geometry.attributes.uv)
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  material.addEventListener('dispose',()=>offsets.dispose())
  material.webgpuCockpit={kind:'shard',rear,offsets,tint}
  material.onBeforeCompile=shader=>{
    shader.uniforms.rearImage=rear
    shader.uniforms.shardOffsets={value:offsets}
    shader.uniforms.mirrorTint=tint
    shader.vertexShader='attribute vec2 reflectionUv; varying vec2 vReflectionUv;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vReflectionUv=reflectionUv;`)
    shader.fragmentShader='uniform sampler2D rearImage,shardOffsets; uniform vec3 mirrorTint; varying vec2 vReflectionUv;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 fissure=texture2D(map,vMapUv);
      vec4 shard=texture2D(shardOffsets,vMapUv);
      vec2 along=dFdx(vMapUv),rise=dFdy(vMapUv);
      float area=along.x*rise.y-rise.x*along.y;
      vec2 tilt=(shard.rg-vec2(.502))*opacity*shard.a*vec2(.024,.06);
      vec2 pixels=mat2(rise.y,-along.y,-rise.x,along.x)*tilt*sign(area)/max(abs(area),1.e-10);
      vec2 shift=mat2(dFdx(vReflectionUv),dFdy(vReflectionUv))*pixels;
      vec3 reflected=texture2D(rearImage,clamp(vReflectionUv+shift,vec2(.001),vec2(.999))).rgb*mirrorTint;
      float fill=shard.a*(1.-fissure.a);
      float cover=fissure.a+fill;
      diffuseColor=vec4((reflected*fill+fissure.rgb*fissure.a)/max(.0001,cover),opacity*cover);`)
  }
  const pane=add(glass,geometry,material)
  pane.renderOrder=-2
  pane.onBeforeRender=()=>{rear.value=glass.material.map;tint.value=glass.material.color}
  pane.name='mirror-fracture';pane.userData.side=side.side
  return pane
}

function mirrorSeal(seal,glass){
  seal.name='mirror-seal'
  const {geometry}=seal,{position}=geometry.attributes,columns=geometry.userData.gridColumns
  const rows=position.count/columns-1
  let rest
  return ()=>{
    rest??=position.clone()
    const point=new T.Vector3(),tilted=new T.Vector3()
    for(let index=columns;index<position.count;index++){
      point.fromBufferAttribute(rest,index)
      tilted.copy(point).sub(glass.position).applyQuaternion(glass.quaternion).add(glass.position)
      point.lerp(tilted,Math.floor(index/columns)/rows).toArray(position.array,index*3)
    }
    position.needsUpdate=true
    geometry.computeVertexNormals();geometry.computeBoundingSphere()
  }
}

function mirrorLocknut(frame,base,next,metal,rubber,radius){
  const origin=new T.Vector3(...base),axis=new T.Vector3(...next).sub(origin).normalize()
  const collar=(material,inner,outer,length,distance,segments)=>{
    const ring=add(frame,new T.CylinderGeometry(inner,outer,length,segments),material)
    ring.quaternion.setFromUnitVectors(ring.up,axis)
    ring.position.copy(origin).addScaledVector(axis,distance)
  }
  collar(rubber,0.011,0.012,0.009,0.012,24)
  collar(metal,0.0115,0.0115,0.005,0.0185,6)
  collar(metal,radius+0.0004,0.0094,0.004,0.023,24)
}

function shapedMirror(housing,spec,side,car,mirrorSide,shell,black,display,aim){
  const {lens,anchor,size,radiusX,radiusY,exponent,lean=0}=spec
  const taper=exponent>0.94||car.type==='F'?0:0.102
  const radius=sideMirrorRadius(car,side,mirrorSide)
  const offset=new T.Vector3(-roadEye(car.id),-eyeHeight(car),-eyeDepth(car))
  const projected=new T.Vector3(...lens).add(offset)
  const fitted=!!driverEyes[car.id]?.interior
  if(car.type==='F')projected.z=Math.min(projected.z,-0.746)
  else if(!fitted&&side===mirrorSide){
    projected.z=Math.min(projected.z,-Math.abs(projected.x)*1.015)
    projected.y=Math.max(projected.y,projected.z*0.25+radiusY)
  }
  else if(!fitted)projected.z=Math.max(Math.min(projected.z,-Math.abs(projected.x)*1.089,-0.693),-0.815)
  if(car.id===3)projected.y=-0.078
  if(car.id===5)projected.y=-0.086
  housing.position.copy(projected)
  const normal=aim.clone().sub(projected.clone().normalize()).normalize()
  housing.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal)
  const signed=value=>Math.sign(value)*Math.abs(value)**exponent
  const outline=(around,scale,depth)=>{
    const angle=around*2*Math.PI,east=radiusX*signed(Math.cos(angle))*scale
    const up=radiusY*signed(Math.sin(angle))*scale*(1-taper*side*east/radiusX)+lean*east*side
    return [east,up,depth+mirrorSag(east,up,radius)]
  }
  const power=2/exponent
  function margin(east,up){
    const across=east/radiusX,rise=(up-lean*side*east)/(radiusY*(1-taper*side*across))
    return radiusY*(1-(Math.abs(across)**power+Math.abs(rise)**power)**(1/power))
  }
  const frame=new T.Group();housing.add(frame)
  const {grid,path,trim,oval}=coachTools({parent:frame})
  const racePod=[1,2,4].includes(car.id),mp44=car.id===3
  if(racePod){
    const finish=car.id===4?shell:metal(car.color,0.47,0.211)
    grid(finish,56,18,(around,ratio)=>{
      const angle=around*2*Math.PI,scale=Math.sin(ratio*1.718)
      return [0.112*scale*signed(Math.cos(angle)),0.034*scale*signed(Math.sin(angle)),-0.126+0.122*ratio**1.536]
    })
  }else if(mp44){
    grid(shell,56,14,(around,ratio)=>outline(around,1.168*Math.sin(Math.PI*0.5*ratio**0.734),-0.097+0.094*ratio**1.35))
  }else grid(shell,56,14,(around,ratio)=>outline(around,1.17*Math.sin(1.828*ratio),size*(-0.123+0.119*ratio**1.497)))
  const seal=grid(mp44?shell:black,56,5,(around,ratio)=>outline(around,(mp44?1.168:1.134)*(1-ratio)+ratio,size*(-0.004*(1-ratio)+0.008*Math.sin(Math.PI*ratio))))
  const gasket=metal(0x24272d,0.43,0.37)
  const edge=trim(gasket,(mp44?0.0013:0.0026)*size,around=>outline(around,mp44?1.018:1.045,0.005*size),56)
  housing.add(seal,edge)
  const origin=new T.Vector3(...lens),inverse=housing.quaternion.clone().invert()
  const toLocal=point=>new T.Vector3(...point).sub(origin).applyQuaternion(inverse).toArray()
  const start=toLocal(anchor),end=spec.support?toLocal(spec.support):[-side*radiusX*0.46,-radiusY*0.61,-0.049*size]
  if(!fitted&&car.type!=='F'&&side===mirrorSide){
    const sill=new T.Vector3(...anchor).sub(origin)
    sill.x=side*Math.max(-0.145,side*sill.x,0.556-Math.abs(projected.x))
    sill.y=-0.192-projected.y
    sill.z=T.MathUtils.clamp(projected.z+sill.z,-0.55,-0.435)-projected.z
    sill.applyQuaternion(inverse).toArray(start)
  }
  if(racePod){
    const mounts=new T.Group();housing.add(mounts);mounts.name='mirror-braces'
    function brace(base,cap,width,chord){
      const from=new T.Vector3(...base),along=new T.Vector3(...cap).sub(from)
      const center=from.clone().addScaledVector(along,0.5)
      const span=new T.Vector3(0,0,1).applyQuaternion(inverse).cross(along).normalize()
      const arm=add(mounts,new T.CylinderGeometry(width,width,along.length(),18),shell,...center.toArray())
      along.normalize();arm.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(span,along,span.clone().cross(along)))
      arm.scale.z=chord/width
      for(const position of [base,cap]){
        const socket=add(mounts,new T.SphereGeometry(1,16,8),shell,...position)
        socket.scale.set(width*1.32,0.009,chord*1.16);socket.quaternion.copy(arm.quaternion)
      }
    }
    brace(start,end,0.012,0.025)
    if(spec.brace)brace(toLocal(spec.brace[0]),toLocal(spec.brace[1]),0.008,0.018)
    batch(mounts)
  }else if(car.id===5){
    const nickel=metal(0xabb1b7,0.84,0.29)
    const mount=new T.Vector3(side*0.336,-0.134,-0.796).sub(projected).applyQuaternion(inverse).toArray()
    const socket=[-side*0.017,-0.018,-0.044]
    const stem=new T.Vector3(...socket).sub(new T.Vector3(...mount))
    path(nickel,0.007,[mount,new T.Vector3(...mount).addScaledVector(stem,0.5).toArray(),socket],12)
    oval(nickel,mount,[0.018,0.009,0.023]);oval(gasket,socket,[0.012,0.011,0.014])
    mirrorLocknut(frame,mount,socket,nickel,gasket,0.007)
  }else if(mp44){
    const mount=new T.Vector3(anchor[0],-0.131,-0.827).sub(projected).applyQuaternion(inverse).toArray()
    const elbow=new T.Vector3(side*0.316,-0.116,-0.808).sub(projected).applyQuaternion(inverse).toArray()
    const joint=[-side*0.013,-0.028,-0.039]
    path(gasket,0.0054,[mount,elbow,joint],22)
    oval(gasket,joint,[0.011,0.009,0.013]);oval(gasket,mount,[0.018,0.01,0.024])
    mirrorLocknut(frame,mount,elbow,gasket,black,0.0054)
  }else{
    const bend=spec.elbow?toLocal(spec.elbow):[(start[0]+end[0])*0.5,Math.min(start[1],end[1])-0.029,(start[2]+end[2])*0.5]
    path(gasket,car.type==='F'?0.009:0.015,[start,bend,end],22)
    oval(gasket,end,[0.025,0.019,0.026]);oval(gasket,start,[0.027,0.024,0.041])
  }
  batch(frame)
  const pane=grid(display,56,14,(around,ratio)=>outline(1-around,ratio,0))
  housing.add(pane);pane.add(edge)
  const {position}=pane.geometry.attributes,uv=new T.BufferAttribute(new Float32Array(position.count*2),2)
  pane.geometry.setAttribute('uv',uv)
  pane.name=car.type==='F'?'formula-mirror-lens':'door-mirror-lens'
  pane.userData.radii=[radiusX,radiusY]
  return {pane,margin,radius,origin,flex:mirrorSeal(seal,pane)}
}

function mirrorGlare(car,center){
  const mirror=new T.Vector3(),lamp=new T.Vector3(),block=new T.Vector3(),slope={}
  const toWorld=new T.Matrix4(),toBody=new T.Matrix4(),local=new T.Vector3(),angle=new T.Euler(0,0,0,'YXZ')
  const east=roadEye(car.id)+center.x,along=-eyeDepth(car)-center.z
  function onTrack(target,rival){
    const {road,side}=rival
    target.set(road.x+road.rx*side,road.y-road.bank*side,road.z+road.rz*side)
  }
  return (sim,rival,body,first)=>{
    const {road,heading=0}=rival,yaw=road.yaw+heading
    if(first){
      roadFrame(sim.road,sim.yaw,slope)
      mirror.set(east,eyeHeight(car)+center.y,-along).applyEuler(angle.set(slope.pitch,-sim.yaw,slope.roll))
      mirror.x+=sim.x;mirror.y+=sim.y+0.008;mirror.z+=sim.z
    }
    if(Math.cos(yaw-sim.yaw)<0.65)return 0
    const lamps=body?headLamps(body):null
    if(lamps?.lens&&(!lamps.lens.visible||!lamps.lens.material.visible))return 0
    const tilt=lamps?.lens?.material.userData.beamTilt
    if(body){
      body.updateWorldMatrix(true,false)
      toWorld.copy(body.matrixWorld)
    }else{
      roadFrame(road,yaw,slope);onTrack(lamp,rival);lamp.y+=0.008
      toWorld.makeRotationFromEuler(angle.set(slope.pitch,-yaw,slope.roll)).setPosition(lamp)
    }
    local.copy(mirror).applyMatrix4(toBody.copy(toWorld).invert())
    const damage=sim.settings.damage===false?null:rival.damage,vehicle=rival.car??car
    let incident=0
    for(let index=0;index<2;index++){
      const side=index?1:-1,source=lamps?.lamps[index]
      if(source?.w>0)lamp.copy(source)
      else lamp.set(side*vehicle.width*0.34,vehicle.height*0.425,-vehicle.length*0.47)
      const distance=lamp.z-local.z
      if(!(distance>0.4))continue
      const offset=local.x-lamp.x-distance*(tilt?.getComponent(index*2)??0)
      const vertical=local.y-lamp.y-distance*(tilt?.getComponent(index*2+1)??0)
      const weight=1-(offset/(1.14+distance*0.154))**2-(vertical/(1.32+distance*0.075))**2
      if(weight<=0)continue
      let intensity=lampPower(damage,side,true)*weight
      lamp.applyMatrix4(toWorld).sub(mirror)
      const span=lamp.x*lamp.x+lamp.z*lamp.z
      if(span<0.01||!intensity)continue
      const distanceScale=1/Math.sqrt(span)
      for(const blocker of sim.rivals){
        if(blocker===rival||!blocker.road)continue
        onTrack(block,blocker);block.sub(mirror)
        const fraction=(block.x*lamp.x+block.z*lamp.z)/span
        if(fraction<=0||fraction>=1)continue
        const separation=Math.abs(block.x*lamp.z-block.z*lamp.x)*distanceScale
        const bodySize=blocker.car??car
        if(separation>=bodySize.width*0.53)continue
        const above=fraction*lamp.y-block.y
        const overlap=1-T.MathUtils.smoothstep(separation,bodySize.width*0.42,bodySize.width*0.53)
        const cover=T.MathUtils.smoothstep(above,0,0.18)*(1-T.MathUtils.smoothstep(above,bodySize.height*0.83,bodySize.height))
        intensity*=1-overlap*cover
        if(!intensity)break
      }
      incident+=intensity*0.6/(1+(distance/11)**2)
    }
    return incident
  }
}

// Mirror maps can be switched off a pane while still cached for a quality change.
// Both the scene traversal and the cockpit controller can own the final release.
class MirrorDisplay extends T.MeshBasicMaterial{
  constructor(parameters){
    super(parameters)
    this.webgpuCockpit={kind:'mirror'}
  }
  dispose(){
    if(this.released)return
    this.released=true
    super.dispose()
  }
}

function rearView(root,frame,black,formula,mirrorSide,paint,valkyrie,f1,car,prototype,mirrors,native,format){
  const wide=mirrorSide||valkyrie||f1
  const centerNear=0.25,sideNear=0.15
  const tailCamera=prototype&&car.id!==11?new T.Vector3(0,car.height*0.82,car.length*0.5-0.084):null
  const primaryFov=tailCamera?rearDisplayFov:formula?24:21
  const mirror=new T.Group(),camera=new T.PerspectiveCamera(primaryFov,tailCamera?2:formula?5.4:wide?6:4,centerNear,720)
  // WebGPU r170 keys render contexts, lights and object bindings by camera.
  // Every lens submits its pass before the next, so they can share a render
  // view while preserving their own optics, tracking state and textures.
  const rearViewCamera=native?new T.PerspectiveCamera():null
  const mirrorWidthBase=formula?640:wide?672:448
  function rearTarget(width,height){
    if(!native)return new T.WebGLRenderTarget(width,height)
    return new T.RenderTarget(width,height,{type:T.HalfFloatType,internalFormat:format})
  }
  function prepareLens(lens){
    if(!native)return
    // Establish clip depth before cropping the center camera projection.
    lens.coordinateSystem=T.WebGPUCoordinateSystem
    lens.updateProjectionMatrix()
  }
  prepareLens(camera)
  const buffer=rearTarget(tailCamera?480:mirrorWidthBase,tailCamera?240:112)
  const display=new MirrorDisplay({map:buffer.texture,color:0xd5e8f4})
  const autoDimming=!prototype&&!formula&&!valkyrie&&!f1&&['D','E','U','H','S'].includes(car.type)&&car.id!==38
  const monitor=tailCamera?new MirrorDisplay({map:buffer.texture,toneMapped:false}):null
  const centralGlass=autoDimming?display.clone():null
  if(monitor)monitor.webgpuCockpit={kind:'monitor'}
  if(monitor)monitor.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
      if(peak>0.62){
        float highlight=peak-0.62;
        outgoingLight*=(0.62+0.38*highlight/(0.38+highlight))/peak;
      }
      #include <opaque_fragment>`)
  }
  let exposureTime=-1,screenAdaptation=0,glareTime=-1,glare=0
  const target=new T.Vector3(),reflected=new T.Vector3(),eye=new T.Vector3()
  const driver=new T.Vector3(),inverse=new T.Quaternion()
  // Look smoothing keeps a tiny residual long after the key is released.
  // Use the same 10 µm tolerance for the rendered view and its optical UVs.
  const eyeToleranceSq=1e-10
  const seating=driverEyes[car.id],physical=!!seating?.interior
  const nominalEye=new T.Vector3(roadEye(car.id),eyeHeight(car),eyeDepth(car))
  const centerOrigin=tailCamera??nominalEye.clone().add(new T.Vector3(0,0.07,0))
  const opticalOrigin=new T.Vector3()
  const defaultAim=new T.Vector3(0,physical?-.065:-.04,1).normalize()
  function sideAim(side){
    const yaw=physical?(side===mirrorSide?.181:.157):formula?.394:f1?.322:.312
    return new T.Vector3(side*yaw,physical?-.044:-.066,1).normalize()
  }
  let centerMirror,centerPane,centerUV,passenger,passengerBounds,traffic,trafficFrame=false
  let centerField=primaryFov,centerScale=1
  function mirrorPlane(glass,aim,bodyOrigin,radius=0){
    const center=physical&&bodyOrigin?bodyOrigin.clone().sub(nominalEye):glass.position.clone().applyQuaternion(glass.parent.quaternion).add(glass.parent.position)
    // The glass protrudes from its housing. Use its mounted plane for both
    // ray projection and the virtual camera, even when the centres differ.
    const normal=physical?new T.Vector3(0,0,-1).applyQuaternion(glass.parent.quaternion):center.clone().normalize().sub(aim).normalize()
    const plane={center,normal,distance:center.length(),radius}
    if(physical)plane.mount=glass.parent.quaternion.clone()
    return plane
  }
  function lookBack(plane,aim,seat){
    return plane&&seat&&!valkyrie?reflected.copy(plane.center).sub(seat).normalize().reflect(plane.normal):aim
  }
  function opticalField(plane,field,arc=0){
    if(!plane||valkyrie||driver.lengthSq()===0)return field
    const distance=Math.max(0.1,plane.center.distanceTo(driver))
    const span=Math.tan((field-arc)*Math.PI/360)*plane.distance/distance
    return Math.atan(span)*360/Math.PI+arc
  }
  function cameraOrigin(origin,plane){
    if(!plane||valkyrie)return opticalOrigin.copy(origin)
    if(physical){
      // Reflect the eye across the tangent plane. On convex glass use the
      // local virtual image distance 1 / (1 / d + 2 / R) for the ray bundle.
      const ray=opticalOrigin.subVectors(driver,plane.center).reflect(plane.normal)
      if(plane.radius)ray.multiplyScalar(plane.radius/(plane.radius+2*ray.length()))
      return ray.add(origin)
    }
    // Keep head movement physically useful without allowing a large seat
    // adjustment to pull the virtual camera through the mirror surface.
    const parallax=opticalOrigin.copy(driver)
    parallax.x=T.MathUtils.clamp(parallax.x,-0.16,0.16)
    parallax.y=T.MathUtils.clamp(parallax.y,-0.12,0.12)
    parallax.z=T.MathUtils.clamp(parallax.z,-0.24,0.24)
    return parallax.reflect(plane.normal).add(origin)
  }
  // Work in lens coordinates. The incident ray and spherical normal must
  // depend on both coordinates, especially at the outer edge of a door mirror.
  // Keep the projection in CPU buffers so fractures and both renderers use
  // the same UVs. Water samples the same function between mesh vertices.
  function reflectionBundle(plane,glass,aspect){
    const {radius,mount,center}=plane
    const rotation=new T.Quaternion(),previous=new T.Quaternion()
    const eye=new T.Vector3(),lastEye=new T.Vector3(),normal=new T.Vector3(),ray=new T.Vector3()
    const forward=new T.Vector3(),right=new T.Vector3(),rise=new T.Vector3()
    const {position}=glass.geometry.attributes
    let scaleX=1,scaleY=1,tangent=0,x=0,y=0
    function project(east,up,sag){
      ray.set(east,up,sag).sub(eye)
      if(radius){
        normal.set(east/radius,up/radius,1+sag/radius)
        ray.reflect(normal)
      }else ray.z=-ray.z
      const depth=Math.max(.001,forward.dot(ray))
      x=right.dot(ray)/depth
      y=rise.dot(ray)/depth
    }
    function sample(target,index,east,up){
      project(east,up,mirrorSag(east,up,radius))
      target.setXY(index,.5+x*scaleX,.5+y*scaleY)
      if(target.itemSize!==4)return
      const step=.00225
      project(east-step,up,mirrorSag(east-step,up,radius))
      const left=x
      project(east+step,up,mirrorSag(east+step,up,radius))
      target.setZ(index,(x-left)*scaleX)
      project(east,up-step,mirrorSag(east,up-step,radius))
      const bottom=y
      project(east,up+step,mirrorSag(east,up+step,radius))
      target.setW(index,(y-bottom)*scaleY)
    }
    function map(uv){
      if(tangent&&lastEye.distanceToSquared(driver)<eyeToleranceSq&&previous.equals(glass.quaternion))return false
      lastEye.copy(driver);previous.copy(glass.quaternion)
      rotation.multiplyQuaternions(mount,glass.quaternion).invert()
      eye.subVectors(driver,center).applyQuaternion(rotation)
      // Project into the same reflected view as the render camera. Reflecting
      // the outgoing aim again would face the virtual lens towards the driver.
      forward.subVectors(center,driver).normalize().reflect(plane.normal)
      right.crossVectors(forward,up).normalize()
      rise.crossVectors(right,forward).applyQuaternion(rotation)
      forward.applyQuaternion(rotation);right.applyQuaternion(rotation)
      let span=.001
      for(let index=0;index<position.count;index++){
        project(position.getX(index),position.getY(index),position.getZ(index))
        span=Math.max(span,Math.abs(x)/aspect,Math.abs(y))
        uv.setXY(index,x,y)
      }
      tangent=span*1.018;scaleY=.5/tangent;scaleX=scaleY/aspect
      for(let index=0;index<uv.count;index++)uv.setXY(index,.5+uv.getX(index)*scaleX,.5+uv.getY(index)*scaleY)
      return true
    }
    return {sample,map,get field(){return Math.atan(tangent)*360/Math.PI}}
  }
  let highDetail=false,independent=false,fastRefresh=false
  const sides=[]
  function registerSide(glass,side,width,height,radius=0,profile=null,flex=profile?.flex){
    const {uv,position}=glass.geometry.attributes
    const local=uv.clone()
    const aim=sideAim(side)
    const plane=mirrorPlane(glass,aim,profile?.origin,radius)
    if(glass.parent===passenger){
      glass.updateWorldMatrix(true,false)
      passengerBounds=new T.Box3().setFromObject(glass,true)
      passengerBounds.expandByScalar(0.002)
    }
    const distance=plane.center.length()
    const span=value=>{
      const sine=value/radius,twice=2*sine*Math.sqrt(1-sine*sine),cosine=1-2*sine*sine
      return (value*cosine+distance*twice)/(distance*cosine-value*twice)
    }
    const horizontal=radius?span(width/2)*2:width,vertical=radius?span(height/2)*2:height
    const refractionSpan=value=>radius?span(value+0.00225)-span(value-0.00225):0.0045
    function locateUv(target,index,east,up){
      target.setXY(index,0.5-(radius?span(east):east)/horizontal,0.5+(radius?span(up):up)/vertical)
      if(target.itemSize===4){
        target.setZ(index,-refractionSpan(east)/horizontal)
        target.setW(index,refractionSpan(up)/vertical)
      }
    }
    const outline=[],parameters=glass.geometry.parameters
    const radial=glass.geometry.userData.gridColumns??(parameters?.thetaSegments?parameters.thetaSegments+1:0)
    const columns=radial||(parameters?.widthSegments??local.count-1)+1
    for(let index=0;index<local.count;index++){
      locateUv(local,index,position.getX(index),position.getY(index))
      if(index>=local.count-columns||!radial&&(index<columns||index%columns===0||index%columns===columns-1))outline.push(index)
    }
    const origin=profile?profile.origin:valkyrie&&mirrors?.[side]?new T.Vector3(...mirrors[side].lens):prototype?new T.Vector3(...prototype.mirrorAt(side).lens):
      formula?new T.Vector3(side*0.625,car.height*0.79,-car.base*0.19):
      f1?new T.Vector3(side*0.243,car.height*0.86,-car.base*0.217):
        new T.Vector3(side*(car.width*0.5+0.058),car.height*0.743,-car.base*0.234)
    uv.setUsage(T.DynamicDrawUsage)
    const arc=radius?4*Math.asin(height/(2*radius))*180/Math.PI:0
    const fov=(formula?24:22)+arc
    const bundle=physical?reflectionBundle(plane,glass,width/height):null
    if(physical&&!profile)origin.addVectors(nominalEye,plane.center)
    sides.push({glass,origin,aim,plane,restNormal:plane.normal.clone(),deflection:0,local,outline,bundle,locateUv:bundle?.sample??locateUv,projection:new T.Matrix3(),fov,baseFov:fov,arc,aspect:width/height,width,height,side,radius,oval:!!prototype,profile,flex})
  }
  function mounted(housing,side,shell){
    const spec=mirrors?.[side]
    if(!spec||spec.electronic)return false
    const profile=shapedMirror(housing,spec,side,car,mirrorSide,shell,black,display,sideAim(side))
    registerSide(profile.pane,side,2*spec.radiusX,2*spec.radiusY,profile.radius,profile)
    return true
  }
  root.add(mirror);mirror.visible=false
  display.side=T.DoubleSide
  if(f1){
    const surround=metal(0x383533,0.28,0.33)
    for(const side of [-1,1]){
      const unit=new T.Group(),housing=new T.Group();mirror.add(unit);unit.add(housing)
      housing.name='twin-mirror-housing'
      unit.position.set(side*0.243,0.274,-0.59);unit.rotation.y=-side*0.123
      function taper(geometry){
        const {position}=geometry.attributes
        for(let index=0;index<position.count;index++){
          const across=side*position.getX(index)/0.096
          position.setY(index,position.getY(index)*(0.95+0.05*across)-0.003*across)
        }
        geometry.computeVertexNormals()
        return geometry
      }
      add(housing,taper(mirrorBacking(0.192,0.059,0.009,0.0055,0.026,0.004)),frame,0,0,-0.003)
      add(housing,taper(mirrorBacking(0.192,0.059,0.009,0.0035,0.012,0.0014)),surround,0,0,0.006)
      add(housing,taper(mirrorBacking(0.192,0.059,0.009,0.0015,0.005,0.0007)),black,0,0,0.0103)
      const joint=0.023*side
      const stem=new T.CatmullRomCurve3([new T.Vector3(joint,0.008,-0.019),new T.Vector3(joint,0.046,-0.032),new T.Vector3(side*0.014,0.083,-0.022),new T.Vector3(side*0.009,0.122,0.007)])
      add(housing,new T.TubeGeometry(stem,18,0.0065,12),black)
      add(housing,new T.SphereGeometry(0.014,16,10),surround,joint,0.008,-0.019)
      add(housing,roundedPad(0.041,0.035,0.041,3,0.008),frame,side*0.009,0.122,0.007).rotation.x=-0.51
      batch(housing)
      const glass=taper(mirrorLens(0,0.192,0.059,0.009))
      const lens=add(unit,glass,display,0,0,0.0135);lens.name='twin-mirror-lens'
      registerSide(lens,side,0.192,0.059)
    }
  }else if(valkyrie){
    for(const side of [-1,0,1]){
      const unit=new T.Group(),width=side?0.138:0.198,height=side?0.071:0.059
      mirror.add(unit);unit.position.set(side?side*0.449:0.289,side?-0.126:-0.073,side?-0.479:-0.557)
      unit.rotation.y=side?-side*0.476:-0.22
      add(unit,roundedPad(width+0.018,height+0.016,0.024,3,0.007),frame)
      add(unit,roundedPad(width+0.012,height+0.01,0.012,2,0.004),black,0,0,0.011)
      add(unit,new T.BoxGeometry(width*0.46,0.078,0.021),black,0,-height*0.7,-0.018)
      const surface=new T.PlaneGeometry(width,height,side?20:1,side?10:1),uv=surface.attributes.uv
      batch(unit)
      const glass=add(unit,surface,display,0,0,0.0175)
      glass.name='valkyrie-monitor'
      if(side)registerSide(glass,side,width,height)
      else{
        for(let index=0;index<uv.count;index++)uv.setX(index,0.5+(0.5-uv.getX(index))*width/(height*camera.aspect))
        centerPane=glass;centerUV=uv.clone()
      }
    }
  }else if(formula){
    const shell=car.id===3?metal(0xe62716,0.27,0.22):frame
    for(const side of [-1,1]){
      const housing=new T.Group()
      mirror.add(housing)
      if(mounted(housing,side,shell))continue
      housing.position.set(side*0.625,-0.112,-0.823);housing.rotation.y=-side*0.445
      add(housing,roundedPad(0.211,0.082,0.062,3,0.019),frame)
      const surface=new T.PlaneGeometry(0.192,0.063,24,8)
      registerSide(add(housing,surface,display,0,0,0.0315),side,0.192,0.063)
      const mount=new T.CatmullRomCurve3([[0.401*side,-0.209,-0.737],[0.551*side,-0.191,-0.79],[0.62*side,-0.149,-0.824]].map(point=>new T.Vector3(...point)))
      add(mirror,new T.TubeGeometry(mount,15,0.009,8),black)
    }
  }else{
    const center=new T.Group();mirror.add(center)
    const height=tailCamera?Math.min(0.103,enduranceHeader(car)-0.078):prototype?0.103:car.type==='C'?0.191:0.282
    if(physical){
      center.position.fromArray(seating.interior)
      const normal=defaultAim.clone().sub(center.position.clone().normalize()).normalize()
      center.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal)
    }else center.position.set(mirrorSide===1?-0.256:0.256,height,-0.594)
    const screen=centralMirror(center,car,frame,black,monitor??centralGlass??display)
    if(!tailCamera)centerMirror=mirrorPlane(screen,defaultAim)
    else traffic=passingDisplay(screen,car,camera,primaryFov)
    if(physical)centerOrigin.addVectors(nominalEye,centerMirror.center)
    centerPane=screen
    const primary=screen.geometry.attributes.uv
    if(mirrorSide){
      const {width,height}=screen.geometry.parameters,span=width/(height*camera.aspect)
      for(let index=0;index<primary.count;index++)primary.setX(index,0.5+(primary.getX(index)-0.5)*span)
      const shell=metal(car.id===10?prototype.accent:paint,0.43,0.28),offset=roadEye(car.id)
      for(const side of [mirrorSide,-mirrorSide]){
        const housing=new T.Group();mirror.add(housing)
        if(side!==mirrorSide){passenger=housing;passenger.name='passenger-mirror';passenger.visible=false}
        if(prototype){
          const {lens,stem}=prototype.mirrorAt(side)
          const toEye=new T.Vector3(-offset,-eyeHeight(car),-eyeDepth(car))
          housing.position.set(...lens).add(toEye)
          const normal=new T.Vector3(side*0.312,-0.066,1).normalize().sub(housing.position.clone().normalize()).normalize()
          housing.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal)
          const support=new T.CatmullRomCurve3(stem.map(point=>new T.Vector3(...point).add(toEye)))
          add(mirror,new T.TubeGeometry(support,18,0.014,12),black)
          const cup=add(housing,new T.SphereGeometry(1,48,20,Math.PI,Math.PI),shell,0,0,-0.007)
          cup.scale.set(0.078,0.037,0.095)
          const gasket=coachTools({parent:housing}).grid(black,64,5,(around,ratio)=>{
            const angle=around*2*Math.PI
            return [(0.076-0.012*ratio)*Math.cos(angle),(0.0365-0.0065*ratio)*Math.sin(angle),-0.007+0.008*ratio+0.004*Math.sin(Math.PI*ratio)]
          })
          const surface=new T.RingGeometry(0,1,64,6).scale(0.064,0.03,1)
          const pane=add(housing,surface,display,0,0,0.001)
          pane.name='fender-mirror-lens';registerSide(pane,side,0.128,0.06,0,null,mirrorSeal(gasket,pane))
          continue
        }
        if(mounted(housing,side,car.type==='G'||car.type==='R'?frame:shell))continue
        const across=(car.width*0.5+0.058)*side-offset
        housing.position.set(across,-0.095,side===mirrorSide?-Math.abs(across)*1.015:-0.713)
        housing.rotation.y=-(side===mirrorSide?0.63:0.81)*side
        const mount=new T.CatmullRomCurve3([[-0.079,-0.108,0.129],[-0.015,-0.053,0.049],[-0.007,-0.022,-0.003]].map(([east,up,south])=>new T.Vector3(east*side,up,south).applyQuaternion(housing.quaternion.clone().invert())))
        add(housing,new T.TubeGeometry(mount,18,0.012,12),black)
        add(housing,roundedPad(0.154,0.084,0.05,4,0.024),shell)
        add(housing,roundedPad(0.151,0.08,0.018,4,0.009),black,0,-0.001,0.02)
        const radius=sideMirrorRadius(car,side,mirrorSide)
        const glass=mirrorLens(radius)
        const lens=add(housing,glass,display,0,0,radius?0.0318:0.0295)
        lens.name='door-mirror-lens'
        registerSide(lens,side,0.136,0.064,radius)
      }
    }
    centerUV=primary.clone()
  }
  const centerBundle=physical?reflectionBundle(centerMirror,centerPane,camera.aspect):null
  const glareAt=centralGlass?mirrorGlare(car,centerMirror.center):null
  // Only the centre pane samples this target in independent mode. Keep the
  // texel grid fixed and clip both sides outside its UVs, including a guard
  // for point sprites, texture filtering and fragment derivatives.
  let centerHalfSpan=0
  if(centerUV)for(let index=0;index<centerUV.count;index++){
    centerHalfSpan=Math.max(centerHalfSpan,Math.abs(centerUV.getX(index)-0.5))
  }
  let rivals
  const hiddenRear=[],carBounds=new T.Sphere()
  const rearBatches=[],trimmed=[],fullCounts=[],offsetBatches=[]
  const instanceBox=new T.Box3(),instancePose=new T.Matrix4(),shapeBoxes=new WeakMap()
  const identityPose=new T.Matrix4()
  // Trackside crews and fence fittings use the player's distance to select
  // instances. Trim only the off-camera ends of the original ordered span.
  function collectRearBatches(scene){
    rearBatches.length=0
    for(const mesh of scene.children){
      if(!mesh.visible||!mesh.isInstancedMesh||mesh.children.length||!mesh.count||
        mesh.onBeforeRender!==T.Object3D.prototype.onBeforeRender||
        mesh.onAfterRender!==T.Object3D.prototype.onAfterRender||mesh.morphTexture)continue
      const {geometry,material}=mesh,position=geometry.attributes.position
      if(!position||position.usage!==T.StaticDrawUsage||geometry.morphAttributes.position||
        mesh.instanceMatrix.isInterleavedBufferAttribute||material.createNativeMaterial||
        material.onBeforeRender!==T.Material.prototype.onBeforeRender||
        material.onBeforeCompile!==T.Material.prototype.onBeforeCompile||material.isShaderMaterial||material.displacementMap)continue
      rearBatches.push(mesh)
    }
  }
  function shapeBox(position){
    let shape=shapeBoxes.get(position)
    if(!shape||shape.version!==position.version){
      instanceBox.setFromBufferAttribute(position)
      shape={version:position.version,center:instanceBox.getCenter(new T.Vector3()),
        half:instanceBox.getSize(new T.Vector3()).multiplyScalar(.5)}
      shapeBoxes.set(position,shape)
    }
    return shape
  }
  // For an affine transform, the absolute linear part projects the box
  // half-extents exactly. Pad each axis for GPU float rounding.
  function transformInstanceBox(shape,e,start=0,padding=.05){
    const {center,half}=shape
    const x=e[start]*center.x+e[start+4]*center.y+e[start+8]*center.z+e[start+12]
    const y=e[start+1]*center.x+e[start+5]*center.y+e[start+9]*center.z+e[start+13]
    const z=e[start+2]*center.x+e[start+6]*center.y+e[start+10]*center.z+e[start+14]
    const dx=Math.abs(e[start])*half.x+Math.abs(e[start+4])*half.y+Math.abs(e[start+8])*half.z+padding
    const dy=Math.abs(e[start+1])*half.x+Math.abs(e[start+5])*half.y+Math.abs(e[start+9])*half.z+padding
    const dz=Math.abs(e[start+2])*half.x+Math.abs(e[start+6])*half.y+Math.abs(e[start+10])*half.z+padding
    instanceBox.min.set(x-dx,y-dy,z-dz)
    instanceBox.max.set(x+dx,y+dy,z+dz)
  }
  function rearInstanceVisible(mesh,shape,worldSpace,index){
    if(worldSpace)transformInstanceBox(shape,mesh.instanceMatrix.array,index*16)
    else{
      mesh.getMatrixAt(index,instancePose)
      instancePose.premultiply(mesh.matrixWorld)
      transformInstanceBox(shape,instancePose.elements)
    }
    return clipping.intersectsBox(instanceBox)
  }
  function trimRearInstances(instanceRanges){
    for(const mesh of rearBatches){
      if(mesh.frustumCulled&&!clipping.intersectsObject(mesh))continue
      const {geometry,layers}=mesh,shape=shapeBox(geometry.attributes.position)
      const worldSpace=mesh.matrixWorld.equals(identityPose)&&mesh.getMatrixAt===T.InstancedMesh.prototype.getMatrixAt
      let first=0,end=mesh.count
      while(end&&!rearInstanceVisible(mesh,shape,worldSpace,end-1))end--
      // Native range draws retain the original instance IDs and color slots.
      // Leave small draws and meshes with their own layer callbacks alone.
      const vertices=(geometry.index??geometry.attributes.position).count
      let tailStart=0,tailCount=0
      if(instanceRanges&&end>1&&end*vertices>=1536&&!geometry.indirect&&layers.constructor===T.Layers&&
        !('firstInstance' in layers||'tailStart' in layers||'tailCount' in layers)){
        while(first<end-1&&!rearInstanceVisible(mesh,shape,worldSpace,first))first++
        // Both endpoints are visible. Split at one hidden run only when
        // the saved vertex work justifies a second native draw.
        if((end-first)*vertices>=12288&&vertices>=384&&end-first>2){
          // A visible probe rules out every sufficiently long hidden run
          // starting between cursor and probe. Scan both ways only on a miss.
          const minimum=Math.ceil(6144/vertices)
          let longest=0,cursor=first+1
          while(cursor<end-1){
            const probe=cursor+Math.max(minimum,longest+1)-1
            if(probe>=end-1)break
            if(rearInstanceVisible(mesh,shape,worldSpace,probe)){
              cursor=probe+1
              continue
            }
            let left=probe,right=probe+1
            while(left>cursor&&!rearInstanceVisible(mesh,shape,worldSpace,left-1))left--
            while(right<end-1&&!rearInstanceVisible(mesh,shape,worldSpace,right))right++
            if(right-left>longest){
              longest=right-left
              tailStart=right
            }
            cursor=right+1
          }
          if(longest*vertices>=6144){
            tailCount=end-tailStart
            end=tailStart-longest
          }
        }
      }
      const count=end-first
      if(count===mesh.count)continue
      // Three also uses the full sphere for depth sorting on unculled meshes.
      if(count&&mesh.boundingSphere===null)mesh.computeBoundingSphere()
      trimmed.push(mesh);fullCounts.push(mesh.count)
      if(first||tailCount){
        if(first)layers.firstInstance=first
        if(tailCount){layers.tailStart=tailStart;layers.tailCount=tailCount}
        offsetBatches.push(layers)
      }
      mesh.count=count
      if(!count)mesh.visible=false
    }
  }
  // A single-sample mirror evaluates triangles only at pixel centres. Round
  // outwards for subpixel raster precision and keep boxes crossing the eye.
  function coversSample(low,high,near,far,focal,size){
    const start=low*focal/(low<0?near:far)+size*.5
    const end=high*focal/(high>0?near:far)+size*.5
    return Math.ceil(start-.55)<=Math.floor(end-.45)
  }
  // The low-detail rim and rotor spin about local X. A cylinder keeps their
  // projected bounds tight as the wheel spins, even on banked corners.
  function rearWheelBox(shape,position,e){
    if(shape.radius===undefined){
      let radiusSq=0
      for(let index=0;index<position.count;index++){
        const y=position.getY(index),z=position.getZ(index)
        radiusSq=Math.max(radiusSq,y*y+z*z)
      }
      shape.radius=Math.sqrt(radiusSq)
    }
    // Allow 5 mm in local space for rim dents and lateral runout, plus
    // 1 cm in view space for the model and camera float transforms.
    const half=shape.half.x+.005,radius=shape.radius+.005,center=shape.center.x
    const x=e[0]*center+e[12],y=e[1]*center+e[13],z=e[2]*center+e[14]
    const dx=Math.abs(e[0])*half+radius*Math.sqrt(e[4]*e[4]+e[8]*e[8])+.01
    const dy=Math.abs(e[1])*half+radius*Math.sqrt(e[5]*e[5]+e[9]*e[9])+.01
    const dz=Math.abs(e[2])*half+radius*Math.sqrt(e[6]*e[6]+e[10]*e[10])+.01
    instanceBox.min.set(x-dx,y-dy,z-dz)
    instanceBox.max.set(x+dx,y+dy,z+dz)
  }
  function trimRearParts(group,lens,viewport){
    const projection=lens.projectionMatrix.elements
    for(const mesh of group.children){
      if(!mesh.visible)continue
      if(mesh.isGroup){trimRearParts(mesh,lens,viewport);continue}
      if(!mesh.isMesh||mesh.isInstancedMesh||mesh.children.length||mesh.isSkinnedMesh||
        mesh.onBeforeRender!==T.Object3D.prototype.onBeforeRender||
        mesh.onAfterRender!==T.Object3D.prototype.onAfterRender)continue
      const {geometry,material}=mesh,position=geometry.attributes.position
      if(!position||position.usage!==T.StaticDrawUsage||geometry.morphAttributes.position||
        material.displacementMap||material.isShaderMaterial||material.createNativeMaterial||
        material.onBeforeRender!==T.Material.prototype.onBeforeRender)continue
      // Only known low-detail wheel shaders have bounded displacement.
      // Keep loaded tyres, damaged panels and custom vertex shaders intact.
      const wheel=material.nativeWheel
      const rim=wheel?.kind==='alloy'&&wheel.remote
      const rotor=material.name==='wheel-brake'&&(!wheel||wheel.kind==='track')
      const caliper=material.name==='wheel-caliper'&&!wheel
      // Non-formula wheel wells wrap the shader for ambient shading only.
      if(material.onBeforeCompile!==T.Material.prototype.onBeforeCompile&&
        !rim&&!(rotor&&(wheel||material.wheelWell))&&!(caliper&&material.wheelWell))continue
      instancePose.multiplyMatrices(lens.matrixWorldInverse,mesh.matrixWorld)
      const shape=shapeBox(position)
      if(rim||rotor)rearWheelBox(shape,position,instancePose.elements)
      else if(caliper)transformInstanceBox(shape,instancePose.elements,0,.01)
      else transformInstanceBox(shape,instancePose.elements)
      const {min,max}=instanceBox,near=-max.z,far=-min.z
      if(near<=lens.near)continue
      if(coversSample(min.x,max.x,near,far,projection[0]*viewport.z*.5,viewport.z)&&
        coversSample(min.y,max.y,near,far,projection[5]*viewport.w*.5,viewport.w))continue
      hiddenRear.push(mesh)
      mesh.visible=false
    }
  }
  // The mirror cameras already have world positions. Avoid inverting the
  // previous camera pose in Object3D.lookAt before replacing its rotation.
  const rearRotation=new T.Matrix4()
  function aimRear(optics,target){
    if(optics.parent)return optics.lookAt(target)
    rearRotation.lookAt(optics.position,target,optics.up)
    optics.quaternion.setFromRotationMatrix(rearRotation)
  }
  function renderLens(optics){
    if(!rearViewCamera)return optics
    // These lenses are unparented. Sync only their pose and optics, avoiding
    // Object3D.copy's animation array and JSON user data on every mirror pass.
    const lens=rearViewCamera
    lens.position.copy(optics.position)
    lens.rotation.order=optics.rotation.order
    lens.quaternion.copy(optics.quaternion)
    lens.scale.copy(optics.scale)
    lens.up.copy(optics.up)
    lens.layers.mask=optics.layers.mask
    lens.coordinateSystem=optics.coordinateSystem
    lens.fov=optics.fov;lens.aspect=optics.aspect;lens.zoom=optics.zoom;lens.focus=optics.focus
    lens.near=optics.near;lens.far=optics.far
    lens.filmGauge=optics.filmGauge;lens.filmOffset=optics.filmOffset
    // The centre viewport can temporarily crop the projection horizontally.
    lens.projectionMatrix.copy(optics.projectionMatrix)
    lens.projectionMatrixInverse.copy(optics.projectionMatrixInverse)
    return lens
  }
  function drawRear(renderer,scene,optics){
    const lens=renderLens(optics)
    const shadow=renderer.shadowMap
    if(!rivals?.length&&!rearBatches.length||shadow.enabled&&(shadow.autoUpdate||shadow.needsUpdate)){
      renderer.render(scene,lens)
      return
    }
    const updateWorld=lens.matrixWorldAutoUpdate
    lens.updateMatrixWorld()
    clipping.setFromProjectionMatrix(projectionView.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse),lens.coordinateSystem)
    // Perspective depth rounding can move the hardware far plane outwards.
    clipping.planes[4].constant+=lens.far*lens.far/lens.near*2**-22
    try{
      // Let the renderer reuse the world inverse just used for clipping.
      lens.matrixWorldAutoUpdate=false
      trimRearInstances(renderer.backend?.instanceRanges)
      const target=renderer.getRenderTarget()
      if(rivals)for(const {root,body} of rivals){
        if(!root?.visible||root.parent!==scene)continue
        // Opponents use this car's body. A full length also covers wing
        // travel, suspension, wheel steer and deformed body panels.
        carBounds.center.setFromMatrixPosition(root.matrixWorld)
        carBounds.radius=car.length*root.matrixWorld.getMaxScaleOnAxis()
        if(!clipping.intersectsSphere(carBounds)){
          hiddenRear.push(root)
          root.visible=false
        }else if(body?.userData.lowDetail&&target?.viewport&&!target.samples&&
          carBounds.center.distanceToSquared(lens.position)>400){
          trimRearParts(root,lens,target.viewport)
        }
      }
      renderer.render(scene,lens)
    }finally{
      lens.matrixWorldAutoUpdate=updateWorld
      for(let i=0;i<trimmed.length;i++){
        trimmed[i].count=fullCounts[i]
        trimmed[i].visible=true
      }
      trimmed.length=fullCounts.length=0
      for(const layers of offsetBatches){
        delete layers.firstInstance
        delete layers.tailStart
        delete layers.tailCount
      }
      offsetBatches.length=0
      for(const object of hiddenRear)object.visible=true
      hiddenRear.length=0
    }
  }
  function drawCenter(renderer,scene){
    const {width,height,viewport}=buffer
    const inset=independent?Math.max(0,Math.floor(width*(0.5-centerHalfSpan))-12):0
    const projection=camera.projectionMatrix.elements,inverse=camera.projectionMatrixInverse.elements
    const span=projection[0],inverseSpan=inverse[0]
    if(inset){
      viewport.set(inset,0,width-2*inset,height)
      projection[0]=span*width/viewport.z
      inverse[0]=inverseSpan*viewport.z/width
    }
    try{
      renderer.setRenderTarget(buffer)
      drawRear(renderer,scene,camera)
    }finally{
      if(inset){
        viewport.set(0,0,width,height)
        projection[0]=span;inverse[0]=inverseSpan
      }
    }
  }
  const framing=[],edge=new T.Vector3(),framingTransform=new T.Matrix4(),framingTilt=new T.Euler(),framingRotation=new T.Quaternion()
  function frameGlass(glass,side){
    glass.parent.updateMatrix()
    framing.push({glass,side,mount:glass.parent.matrix.clone()})
  }
  if(centerPane)frameGlass(centerPane)
  for(const side of sides)if(side.glass.parent!==passenger)frameGlass(side.glass,side)
  let mirrorWidth=0,mirrorHeight=0,priorLift,priorReach,priorTilt,framingDirty=true
  function mirrorCoverage({lift=0,reach=0,tilt=0}={}){
    if(!framingDirty&&lift===priorLift&&reach===priorReach&&tilt===priorTilt)return
    framingDirty=false
    priorLift=lift;priorReach=reach;priorTilt=tilt
    const angle=tilt*Math.PI/180,sine=Math.sin(angle),cosine=Math.cos(angle)
    mirrorWidth=mirrorHeight=0
    for(const {glass,side,mount} of framing){
      const {position}=glass.geometry.attributes
      if(side)framingRotation.setFromEuler(mirrorTurn(framingTilt,side.side,side.severity??0))
      else framingRotation.copy(glass.quaternion)
      framingTransform.compose(glass.position,framingRotation,glass.scale).premultiply(mount)
      for(let index=0;index<position.count;index++){
        edge.fromBufferAttribute(position,index).applyMatrix4(framingTransform)
        const ahead=reach/100-edge.z,up=edge.y-lift/100
        const depth=Math.max(0.01,ahead*cosine+up*sine)
        mirrorWidth=Math.max(mirrorWidth,Math.abs(edge.x)/depth)
        mirrorHeight=Math.max(mirrorHeight,Math.abs(up*cosine-ahead*sine)/depth)
      }
    }
  }
  let last=-Infinity,imageClock=-Infinity,imageReverse=false,glareSample=0,glarePending=false
  let renderClock=-1,renderReset,renderPlayer,renderPath,renderWet,renderScene
  let cameraSerial,viewAspect,viewFov,viewZoom,viewTilt,resetFraming=true
  const viewProjection=new T.Matrix4()
  function syncView(view,sim){
    const tilt=view.rotation?.x
    if(cameraSerial!==sim?.cameraSerial||viewAspect!==view.aspect||viewFov!==view.fov||viewZoom!==view.zoom||
      view.projectionMatrix&&!viewProjection.equals(view.projectionMatrix)||(!sim||sim.clock===renderClock)&&viewTilt!==tilt){
      if(view.projectionMatrix)viewProjection.copy(view.projectionMatrix)
      last=-Infinity;resetFraming=true
    }
    cameraSerial=sim?.cameraSerial;viewAspect=view.aspect;viewFov=view.fov;viewZoom=view.zoom;viewTilt=tilt
  }
  const mirrorPose={},rivalPoses=[],roadVisibility=[],nearby={}
  function reuseImage(sim,elapsed,reverse){
    if(elapsed<0||elapsed>=83)return false
    if(!sim||elapsed<41)return true
    if(reverse!==imageReverse||sim.clock-imageClock>=0.083)return false
    if(fastRefresh&&(Math.abs(sim.yawRate)>0.55||elapsed>=62&&Math.abs(sim.speed)>45))return false
    if(!fastRefresh&&(sim.started===false||sim.finished))return true
    const length=sim.path?.track?.length
    if(!length||!sim.rivals?.length)return true
    const maneuver=reverse||Math.abs(sim.speed)<3||Math.abs(sim.lat??0)>2
    let forward
    for(let index=0;index<sim.rivals.length;index++){
      const rival=sim.rivals[index],gap=sim.progress-rival.distance
      const behind=gap-Math.round(gap/length)*length
      const lampChanged=rivalPoses[index].imageBraking!==rival.braking
      if((maneuver||lampChanged)&&Math.abs(behind)<24&&liveTraffic(sim,rival,length,nearby)&&nearby.direction){
        const east=nearby.east-sim.x,south=nearby.south-sim.z
        const fore=east*Math.sin(sim.yaw)-south*Math.cos(sim.yaw)
        if(fore<car.length/2){
          if(maneuver&&(reverse||nearby.range<8**2||Math.abs((rival.sideSpeed??0)-(sim.lat??0))>0.5))return false
          if(lampChanged){
            const heading=rival.road.yaw+(rival.heading??0)
            if(east*Math.sin(heading)-south*Math.cos(heading)>0)return false
          }
        }
      }
      if(behind>95||Math.abs(rival.side-sim.side)>8||behind<0&&behind< -overlapDistance(sim,car,rival))continue
      if(behind>=25||!fastRefresh){
        if(forward===undefined){
          const yaw=sim.yaw-sim.road.yaw
          forward=(sim.speed*Math.cos(yaw)-(sim.lat??0)*Math.sin(yaw))/rearLaneScale(sim)
        }
        const closing=rival.speed/(rival.scale||1)-forward
        if(fastRefresh?behind>closing:behind>closing*1.25||closing<=1.6)continue
      }
      roadVisibility[index]=rearTrafficVisible(sim,rival,behind)
      if(roadVisibility[index])return false
    }
    return true
  }
  let clearWarnings=false,trafficActive,trafficSpeed,trafficLateral
  function trafficMoved(sim){
    const size=sim.rivals?.length??0,sameTime=sim.clock===renderClock
    const active=sim.started!==false&&!sim.finished
    let changed=active!==trafficActive||(sameTime||active)&&size!==rivalPoses.length||
      active&&sameTime&&(sim.speed!==trafficSpeed||sim.lat!==trafficLateral)
    trafficActive=active;trafficSpeed=sim.speed;trafficLateral=sim.lat
    for(let index=0;index<size;index++){
      const rival=sim.rivals[index],pose=rivalPoses[index]??={}
      if((sameTime||active)&&pose.rival!==rival)changed=true
      if(sameTime&&(pose.distance!==rival.distance||pose.side!==rival.side||pose.heading!==rival.heading||
        pose.pitch!==rival.pitch||pose.roll!==rival.roll||pose.heave!==rival.heave||
        pose.speed!==rival.speed||pose.sideSpeed!==rival.sideSpeed||pose.braking!==rival.braking))changed=true
      pose.rival=rival;pose.distance=rival.distance;pose.side=rival.side;pose.heading=rival.heading
      pose.pitch=rival.pitch;pose.roll=rival.roll;pose.heave=rival.heave
      pose.speed=rival.speed;pose.sideSpeed=rival.sideSpeed;pose.braking=rival.braking
    }
    rivalPoses.length=size
    return changed
  }
  function syncMirror(sim,rendering=false){
    const moved=recordCabinPose(mirrorPose,sim)
    const trafficChanged=rendering&&trafficMoved(sim)
    if(moved||sim.resetSerial!==renderReset||sim.player!==renderPlayer||sim.clock<renderClock||sim.path!==renderPath||sim.settings.wet!==renderWet){
      last=-Infinity;exposureTime=glareTime=-1;clearWarnings=true;resetFraming=true
    }else if(trafficChanged){
      last=-Infinity;glareTime=-1;clearWarnings=true
    }
    renderReset=sim.resetSerial;renderPlayer=sim.player;renderClock=sim.clock
    renderPath=sim.path;renderWet=sim.settings.wet
  }
  const activeTargets=new Map()
  function retainTarget(buffer,visible,now){
    const hiddenSince=activeTargets.get(buffer)
    if(hiddenSince===undefined)return
    if(visible){
      if(hiddenSince!==null)activeTargets.set(buffer,null)
    }else if(hiddenSince===null||now<hiddenSince)activeTargets.set(buffer,now)
    else if(now-hiddenSince>=750){activeTargets.delete(buffer);buffer.dispose()}
  }
  function releaseMirrorTargets(){
    for(const target of activeTargets.keys())target.dispose()
    activeTargets.clear()
    rivalPoses.length=0;renderScene=renderPlayer=renderPath=rivals=null
    traffic?.clear();trafficFrame=false
    last=-Infinity
  }
  function hideTraffic(){
    if(!traffic)return
    traffic.clear();trafficFrame=false;clearWarnings=true
  }
  const clipping=new T.Frustum(),projectionView=new T.Matrix4(),corner=new T.Vector3(),axis=new T.Vector3(),localPlane=new T.Vector3()
  const paneMargins=new WeakMap()
  function viewMargin(pane){
    pane.updateWorldMatrix(true,false)
    const world=pane.matrixWorld,position=pane.geometry.attributes.position
    let cache=paneMargins.get(pane)
    if(!cache){
      cache={world:new T.Matrix4(),projection:new T.Matrix4()}
      paneMargins.set(pane,cache)
    }
    if(cache.position!==position||cache.version!==position.version){
      pane.geometry.computeBoundingBox()
      cache.position=position;cache.version=position.version
    }else if(cache.world.equals(world)&&cache.projection.equals(projectionView))return cache.margin
    cache.world.copy(world);cache.projection.copy(projectionView)
    const {min,max}=pane.geometry.boundingBox
    let margin=Infinity
    for(let index=0;index<clipping.planes.length;index++){
      const plane=clipping.planes[index]
      const normal=plane.normal
      localPlane.set(normal.dot(axis.setFromMatrixColumn(world,0)),normal.dot(axis.setFromMatrixColumn(world,1)),normal.dot(axis.setFromMatrixColumn(world,2)))
      const offset=plane.distanceToPoint(corner.setFromMatrixPosition(world))
      const {x:east,y:up,z:south}=localPlane
      const far=offset+localPlane.dot(corner.set(east>0?max.x:min.x,up>0?max.y:min.y,south>0?max.z:min.z))
      const depth=index>=4
      const scale=normal.manhattanLength()
      if(depth&&far<=0||far< -0.086*scale){margin=-Infinity;break}
      const near=offset+localPlane.dot(corner.set(east>0?min.x:max.x,up>0?min.y:max.y,south>0?min.z:max.z))
      let distance=far
      if(near<0&&far>=-0.014*scale){
        distance=-Infinity
        for(let vertex=0;vertex<position.count;vertex++){
          distance=Math.max(distance,offset+localPlane.dot(corner.fromBufferAttribute(position,vertex)))
        }
        if(depth&&distance<=0){margin=-Infinity;break}
      }
      margin=Math.min(margin,distance/scale)
    }
    cache.margin=margin
    return margin
  }
  const sharedOrigin=new T.Vector3()
  const pillars=[],sightRay=new T.Ray(),hitPoint=new T.Vector3(),projectedCorner=new T.Vector3()
  const paneToCabin=new T.Matrix4(),paneToClip=new T.Matrix4(),drawingSize=new T.Vector2()
  // Keep a small, static copy of the actual A-post centre lines before the
  // trim is merged. An inscribed capsule avoids hiding glass through gaps
  // between the ten-sided trim mesh and its nominal circular cross-section.
  function pillar(side,mesh){
    const {path,radius,tubularSegments}=mesh.geometry.parameters
    const samples=path.getSpacedPoints(tubularSegments)
    pillars.push({side,samples,radiusSq:(radius*.91)**2})
  }
  function blocked(point,side){
    const distance=sightRay.direction.subVectors(point,driver).lengthSq()
    sightRay.direction.normalize()
    for(const post of pillars){
      if(post.side!==side)continue
      const {samples,radiusSq}=post
      for(let i=1;i<samples.length;i++){
        if(sightRay.distanceSqToSegment(samples[i-1],samples[i],hitPoint)<radiusSq&&
          hitPoint.distanceToSquared(driver)<distance)return true
      }
    }
    return false
  }
  function glassExposure(side){
    const pane=side.glass,{min,max}=pane.geometry.boundingBox
    paneToClip.multiplyMatrices(projectionView,pane.matrixWorld)
    paneToCabin.multiplyMatrices(pane.parent.matrix,pane.matrix)
    sightRay.origin.copy(driver)
    let left=1,right=-1,top=-1,bottom=1,inside=0,covered=0
    // Test both depth faces of the lens and its centre. A partially obscured
    // lens still renders normally through the cockpit depth buffer.
    for(let k=0;k<9;k++){
      if(k===8)corner.addVectors(min,max).multiplyScalar(.5)
      else corner.set(k&1?min.x:max.x,k&2?min.y:max.y,k&4?min.z:max.z)
      projectedCorner.copy(corner).applyMatrix4(paneToClip)
      const {x,y}=projectedCorner
      if(!Number.isFinite(x+y)){side.exposure=1;return true}
      left=Math.min(left,x);right=Math.max(right,x);top=Math.max(top,y);bottom=Math.min(bottom,y)
      const onScreen=Math.abs(x)<=1&&Math.abs(y)<=1
      if(onScreen)inside++
      if(blocked(corner.applyMatrix4(paneToCabin),side.side))covered++
    }
    const width=Math.max(0,Math.min(right,1)-Math.max(left,-1))
    const height=Math.max(0,Math.min(top,1)-Math.max(bottom,-1))
    side.exposure=.5*height*Math.sqrt(width/Math.max(.0001,right-left))*(1-covered/12)
    return covered<9||!inside
  }
  function targetHeight(side,limit){
    const nominal=Math.min(limit,Math.max(64,1.3*(side.exposure??1)*drawingSize.y))
    const old=side.buffer?.height??0
    if(old>=64&&old<=limit&&nominal>old*.59&&nominal<old*1.13)return old
    return nominal<=64?64:nominal<=96?96:nominal<=144?144:limit
  }
  let sideBlend=0,singleSide=null
  function inView(pane,margin){
    return margin>=-(resetFraming?0.01:pane.visible?0.014:0.006)
  }
  function visibility(view,cabinView,driver){
    if(cabinView){
      cabinView.updateWorldMatrix(true,false)
      clipping.setFromProjectionMatrix(projectionView.multiplyMatrices(cabinView.projectionMatrix,cabinView.matrixWorldInverse),cabinView.coordinateSystem)
    }
    let active=false,weight=0
    sharedOrigin.set(0,0,0);sideBlend=highDetail?0:1;singleSide=null
    if(centerPane){
      const margin=cabinView?viewMargin(centerPane):view.aspect>1.14?1:-1
      const visible=inView(centerPane,margin)
      if(centerPane.visible!==visible){
        centerPane.visible=visible
        if(visible||!highDetail)last=-Infinity
        if(!visible)hideTraffic()
      }
      active=visible
      if(!highDetail)sideBlend=T.MathUtils.smoothstep(-margin,0.014,0.086)
    }
    for(const side of sides){
      const pane=side.glass
      const margin=cabinView?viewMargin(pane):view.aspect>1.14?1:-1
      let visible=inView(pane,margin)
      if(visible&&cabinView&&physical)visible=glassExposure(side)
      if(pane.parent===passenger){
        if(!cabinView){
          const halfView=Math.tan(Math.min(view.fov,65)*Math.PI/360)*view.aspect
          const inside=mirrorSide<0?passengerBounds.min.x-driver.x:driver.x-passengerBounds.max.x
          visible=visible&&halfView*(driver.z-passengerBounds.min.z)>inside-(resetFraming?0.004:passenger.visible?0.008:0)
        }
        passenger.visible=visible
      }
      if(pane.visible!==visible){
        pane.visible=visible
        // Independent lenses do not change the other cameras' framing. A
        // newly exposed side can be filled without redrawing the whole set.
        if(highDetail)side.refresh=visible
        else last=-Infinity
      }
      if(visible&&!highDetail)singleSide=active?null:side
      if(visible&&sideBlend){
        const amount=T.MathUtils.smoothstep(margin,-0.006,Math.min(side.width,side.height))
        sharedOrigin.addScaledVector(cameraOrigin(side.origin,side.plane),amount);weight+=amount
      }
      active||=visible
    }
    if(weight){
      sharedOrigin.divideScalar(weight)
      sideBlend*=T.MathUtils.smoothstep(weight,0,0.2)
    }
    else sideBlend=0
    mirror.visible=cabinView?true:active
    return active
  }
  const up=new T.Vector3(0,1,0),orientation=new T.Quaternion()
  function sideAxes(side){
    const cached=side.axes??={forward:new T.Vector3(),horizontal:new T.Vector3(),vertical:new T.Vector3(),driver:new T.Vector3(),orientation:new T.Quaternion()}
    if(cached.fov===side.fov&&cached.deflection===side.deflection&&(valkyrie||cached.driver.distanceToSquared(driver)<eyeToleranceSq)&&Math.abs(cached.orientation.dot(orientation))>1-1e-12)return cached
    const {forward,horizontal,vertical}=cached
    const span=Math.tan(side.fov*Math.PI/360)
    forward.copy(lookBack(side.plane,side.aim,driver))
    horizontal.crossVectors(forward,up).normalize()
    vertical.crossVectors(horizontal,forward).multiplyScalar(span*2).applyQuaternion(orientation)
    horizontal.multiplyScalar(span*side.aspect*2).applyQuaternion(orientation)
    forward.applyQuaternion(orientation)
    cached.driver.copy(driver);cached.orientation.copy(orientation);cached.deflection=side.deflection;cached.fov=side.fov
    cached.extent=cached.field=undefined
    return cached
  }
  function sharedField(){
    const base=singleSide?singleSide.fov:Math.max(34,centerField)
    let tangent=0
    for(const side of sides){
      if(!side.glass.visible)continue
      const axes=sideAxes(side)
      if(axes.extent===undefined){
        const {forward,horizontal,vertical}=axes
        axes.extent=0
        for(const index of side.outline){
          const across=side.local.getX(index)-0.5,rise=side.local.getY(index)-0.5
          const depth=Math.max(0.12,-forward.z-horizontal.z*across-vertical.z*rise)
          const east=Math.abs(forward.x+horizontal.x*across+vertical.x*rise)/camera.aspect
          const north=Math.abs(forward.y+horizontal.y*across+vertical.y*rise)
          axes.extent=Math.max(axes.extent,Math.max(east,north)/depth)
        }
      }
      const extra=side.shakeAllowance||0
      tangent=Math.max(tangent,extra?Math.tan(Math.min(72*Math.PI/360,Math.atan(axes.extent)+extra)):axes.extent)
    }
    if(!tangent)return centerField
    const angle=Math.atan(tangent)*360/Math.PI
    if(!resetFraming&&camera.fov>=base&&camera.fov>=angle&&camera.fov-angle<3)return camera.fov
    if(angle<=base)return base
    return Math.max(base,Math.min(72,Math.ceil(angle/2)*2))
  }
  function projectSide(side){
    const {local,glass}=side,{uv}=glass.geometry.attributes,projection=camera.projectionMatrix.elements
    const axes=sideAxes(side)
    if(axes.field===camera.fov)return
    const {forward,horizontal,vertical}=axes
    let extent=1
    for(let index=0;index<local.count;index++){
      const across=local.getX(index)-0.5,rise=local.getY(index)-0.5
      const depth=Math.max(0.12,-forward.z-horizontal.z*across-vertical.z*rise)
      const east=(forward.x+horizontal.x*across+vertical.x*rise)*projection[0]/depth
      const north=(forward.y+horizontal.y*across+vertical.y*rise)*projection[5]/depth
      extent=Math.max(extent,Math.abs(east),Math.abs(north))
      uv.setXY(index,0.5+east*0.5,0.5+north*0.5)
    }
    if(extent>1)for(let index=0;index<uv.count;index++)uv.setXY(index,0.5+(uv.getX(index)-0.5)/extent,0.5+(uv.getY(index)-0.5)/extent)
    const scaleX=projection[0]*0.5/extent,scaleY=projection[5]*0.5/extent
    side.projection.set(horizontal.x*scaleX,vertical.x*scaleX,forward.x*scaleX,
      horizontal.y*scaleY,vertical.y*scaleY,forward.y*scaleY,-horizontal.z,-vertical.z,-forward.z)
    axes.field=camera.fov
    uv.needsUpdate=true
  }
  function alignGlass(side,sim){
    const damage=sim.settings.damage===false?0:sim.damage?.mirrorHits?.[side.side]??sim.damage?.[side.side<0?'left':'right']??0
    const strike=sim.damage?.mirrorStrikes?.[side.side]
    if(side.damage===damage&&side.alignClock===sim.clock&&side.alignReset===sim.resetSerial&&side.strike===strike&&
      side.strikePulse===strike?.pulse&&side.strikeClock===strike?.clock)return side.severity
    side.damage=damage;side.alignClock=sim.clock;side.alignReset=sim.resetSerial;side.strike=strike
    side.strikePulse=strike?.pulse;side.strikeClock=strike?.clock
    const severity=mirrorSeverity(damage)
    const deflection=severity?severity+mirrorVibration(sim,strike):0
    const age=severity&&strike?.pulse&&strike.resetSerial===sim.resetSerial?sim.clock-strike.clock:Infinity
    side.shakeAllowance=age>=0&&age<0.32?0.068*Math.abs(strike.pulse)*Math.exp(-13*age):0
    if(side.deflection!==deflection){
      side.deflection=deflection
      mirrorTurn(side.glass.rotation,side.side,deflection)
      side.flex?.()
      const housing=side.plane.mount??side.glass.parent.quaternion
      side.plane.normal.copy(side.restNormal).applyQuaternion(inverse.copy(housing).invert()).applyQuaternion(side.glass.quaternion).applyQuaternion(housing)
      if(highDetail||side.severity===severity)side.refresh=true
      else last=-Infinity
    }
    if((side.severity??0)!==severity&&side.glass.parent!==passenger)framingDirty=true
    side.severity=severity
    return severity
  }
  let wetMirrors=false
  const air={ready:false,flow:new T.Vector3(),draft:0},slope={}
  function airflow(sim,exposure,speed){
    if(air.ready)return air
    const east=exposure*Math.cos(sim.yaw),south=exposure*Math.sin(sim.yaw)
    const wind=rainfallWind.south*east-rainfallWind.east*south
    const cross=rainfallWind.east*east+rainfallWind.south*south-sim.lat
    air.draft=Math.tanh((sim.speed+wind)/56)
    const road=Number.isFinite(sim.road?.grade+sim.road?.bank+sim.road?.yaw)?roadFrame(sim.road,sim.yaw,slope):null
    const pitch=road?.pitch??0,roll=road?.roll??0,level=Math.cos(pitch)
    air.flow.set(-Math.sin(roll)*level,-Math.cos(roll)*level,Math.sin(pitch)).multiplyScalar(0.74-0.3*speed)
    air.flow.x+=Math.tanh(cross/41)-T.MathUtils.clamp(sim.lateral*0.035,-0.65,0.65)
    air.flow.z+=0.54*air.draft+T.MathUtils.clamp(sim.accel*0.035,-0.65,0.65)
    air.ready=true
    return air
  }
  function wetSide(side,sim,rain,visible){
    if(!side.rain&&sim.settings.wet)side.rain=mirrorRain(side,rain.lensMaterial,airflow)
    side.rain?.update(sim,rain,visible?side.fracture:null,visible)
  }
  function configureSide(enabled,mirrorHeight){
    independent=enabled
    if(centerBundle&&centerPane.visible&&centerBundle.map(centerUV)){
      centerScale=-1;centerHalfSpan=0
      for(let index=0;index<centerUV.count;index++)centerHalfSpan=Math.max(centerHalfSpan,Math.abs(centerUV.getX(index)-.5))
    }
    centerField=centerBundle&&centerPane.visible?centerBundle.field:opticalField(centerMirror,primaryFov)
    for(const side of sides)if(side.glass.visible){
      if(side.bundle?.map(side.local)){
        side.axes=undefined;side.uvDirty=true
        side.rain?.reproject()
      }
      side.fov=side.bundle?side.bundle.field:opticalField(side.plane,side.baseFov,side.arc)
    }
    const field=enabled||!sides.length?centerField:sharedField(),near=sideBlend?sideNear:centerNear
    if(centerPane?.visible){
      const scale=field===centerField?1:Math.tan(centerField*Math.PI/360)/Math.tan(field*Math.PI/360)
      if(centerScale!==scale){
        const {uv}=centerPane.geometry.attributes
        if(scale===1)uv.array.set(centerUV.array)
        else for(let index=0;index<uv.count;index++)uv.setXY(index,0.5+(centerUV.getX(index)-0.5)*scale,0.5+(centerUV.getY(index)-0.5)*scale)
        uv.needsUpdate=true;centerScale=scale
      }
    }
    if(camera.fov!==field||camera.near!==near){
      camera.fov=field;camera.near=near;camera.updateProjectionMatrix()
    }
    for(const side of sides){
      if(!side.glass.visible)continue
      if(!enabled){
        side.glass.material=display;projectSide(side);side.refresh=false
        continue
      }
      side.targetHeight=physical?targetHeight(side,mirrorHeight):mirrorHeight
      if(side.camera&&side.camera.fov!==side.fov){
        side.camera.fov=side.fov;side.camera.updateProjectionMatrix()
      }
      if(side.glass.material===side.display&&!side.uvDirty)continue
      if(!side.buffer){
        side.buffer=rearTarget(Math.round(side.targetHeight*side.aspect),side.targetHeight)
        side.camera=new T.PerspectiveCamera(side.fov,side.aspect,sideNear,550)
        prepareLens(side.camera)
        side.display=new MirrorDisplay({map:side.buffer.texture,color:0xd5e8f4})
      }
      const {uv}=side.glass.geometry.attributes
      if(side.axes)side.axes.field=undefined
      side.projection.identity()
      uv.array.set(side.local.array);uv.needsUpdate=true
      side.glass.material=side.display;side.uvDirty=false
    }
  }
  const panes=sides.map(side=>side.glass)
  if(centerPane)panes.unshift(centerPane)
  // Context recovery releases geometry buffers while keeping the cockpit
  // and its materials alive. Only final material teardown owns the mirrors.
  const displays=new Set(panes.map(pane=>pane.material))
  for(const material of displays)material.addEventListener('dispose',disposeMirrors)
  let disposed=false
  function disposeMirrors(){
    if(disposed)return
    disposed=true
    for(const material of displays)material.removeEventListener('dispose',disposeMirrors)
    displays.clear()
    delete root.userData.releaseMirrorTargets
    releaseMirrorTargets();display.dispose();monitor?.dispose();centralGlass?.dispose()
    for(const side of sides){side.display?.dispose();side.rain?.dispose();side.fracture?.material.map.dispose()}
  }
  return {
    panes,pillar,dispose:disposeMirrors,
    align(sim){
      if(!valkyrie&&!f1)for(const side of sides)alignGlass(side,sim)
    },
    fov(aspect,seat){
      const base=Math.max(65,Math.atan(0.58/aspect)*360/Math.PI)
      if(aspect<=1.5)return base
      mirrorCoverage(seat)
      const span=Math.max(mirrorHeight,mirrorWidth/Math.max(aspect,16/9))
      const fit=Math.min(78,Math.atan(span*1.014)*360/Math.PI)
      return base+Math.max(0,fit-base)*T.MathUtils.smoothstep(aspect,1.5,16/9)
    },
    quality(settings){
      // Retain the driver's high-rate traffic and turn response even when
      // all visible mirrors temporarily share a single wide rear camera.
      fastRefresh=settings.quality>=1.5
      const enabled=fastRefresh&&!settings.reducedCabin
      if(highDetail===enabled)return
      highDetail=enabled;last=-Infinity;exposureTime=glareTime=-1;resetFraming=true
      if(!enabled)for(const side of sides){
        if(activeTargets.delete(side.buffer))side.buffer.dispose()
        side.glass.material=display
      }
    },
    releaseMirrorTargets,refresh(){last=-Infinity;resetFraming=true},
    resume(sim){
      last=-Infinity;resetFraming=true
      if(sim.clock!==renderClock)hideTraffic()
    },
    advanceRain(sim,rain){
      if(valkyrie||f1||!sim.settings.wet&&!wetMirrors)return
      air.ready=false
      wetMirrors=sim.settings.wet
      for(const side of sides){
        if(wetMirrors)alignGlass(side,sim)
        wetSide(side,sim,rain,false)
      }
    },
    weather(sim,rain,opponents,cover){
      rivals=opponents
      syncMirror(sim)
      const length=sim.path?.track?.length
      const dimming=centralGlass&&centerPane.visible
      const sample=dimming&&(glarePending||glareTime<0)
      let first=true
      if(sample)glareSample=0
      if(sample&&length&&sim.rivals?.length){
        for(let index=0;index<sim.rivals.length;index++){
          const rival=sim.rivals[index]
          const separation=sim.progress-rival.distance
          const behind=separation-Math.round(separation/length)*length
          if(behind<car.length*0.66||behind>42||!(roadVisibility[index]??rearTrafficVisible(sim,rival,behind)))continue
          glareSample+=glareAt(sim,rival,opponents?.[index]?.body,first)
          first=false
        }
      }
      glarePending=false
      if(dimming){
        const intensity=Math.min(1,glareSample*(0.14+0.72*cover+(sim.settings.wet?0.21:0)))
        const elapsed=sim.clock-glareTime
        if(glareTime<0||elapsed<0||elapsed>0.68)glare=intensity
        else glare+=(intensity-glare)*(1-Math.exp(-elapsed*(intensity>glare?5.1:2.2)))
        glareTime=sim.clock
        centralGlass.color.copy(display.color).multiplyScalar(1-glare*0.57)
      }else glareTime=-1
      if(monitor&&centerPane.visible){
        if(sim.finished||sim.started===false)hideTraffic()
        else if(trafficFrame){traffic.update(sim,clearWarnings,roadVisibility,opponents);trafficFrame=false;clearWarnings=false}
        const elapsed=sim.clock-exposureTime,shade=sim.path?.track?.id==='MC'?cover:cover*0.46
        if(exposureTime<0||elapsed<0||elapsed>0.68)screenAdaptation=shade
        else screenAdaptation+=(shade-screenAdaptation)*(1-Math.exp(-elapsed*(shade>screenAdaptation?3.2:6.2)))
        exposureTime=sim.clock
        monitor.color.setScalar(0.94-0.43*screenAdaptation)
        traffic.illuminate(1-0.18*screenAdaptation)
      }else exposureTime=-1
      roadVisibility.length=0
      if(valkyrie||f1)return
      const updateRain=sim.settings.wet||wetMirrors
      air.ready=false
      wetMirrors=sim.settings.wet
      for(const side of sides){
        const severity=alignGlass(side,sim)
        if(!side.glass.visible||!side.glass.parent.visible){
          if(updateRain)wetSide(side,sim,rain,false)
          if(side.fracture)side.fracture.visible=false
          continue
        }
        const pattern=sim.damage?.mirrorHits?.pattern?.[side.side]
        if(severity&&side.fracture&&side.fracture.material.map.userData.pattern!==pattern){
          side.fracture.removeFromParent()
          side.fracture.geometry.deleteAttribute('reflectionUv')
          side.fracture.geometry.dispose();side.fracture.material.map.dispose();side.fracture.material.dispose()
          side.fracture=null
        }
        if(severity&&!side.fracture)side.fracture=mirrorFracture(side,pattern)
        if(side.fracture){
          side.fracture.visible=severity>0
          side.fracture.material.opacity=Math.sqrt(severity)
        }
        if(updateRain)wetSide(side,sim,rain,true)
      }
    },
    render(renderer,scene,view,vehicle,now,seat,cabinView,sim,urgent,opponents){
      roadVisibility.length=0
      if(opponents)rivals=opponents
      if(scene!==renderScene){
        renderScene=scene;last=-Infinity;exposureTime=glareTime=-1;clearWarnings=true;resetFraming=true
      }
      syncView(cabinView??view,sim)
      if(sim)syncMirror(sim,true)
      if(sim)this.align(sim)
      driver.set(0,0,0)
      if(seat)driver.copy(seat)
      if(eye.distanceToSquared(driver)>=eyeToleranceSq){last=-Infinity;resetFraming=true}
      driver.sub(root.position).applyQuaternion(inverse.copy(root.quaternion).invert())
      const active=visibility(view,cabinView,driver),shared=active&&(!highDetail||centerPane?.visible)
      retainTarget(buffer,shared,now)
      if(highDetail)for(const side of sides)retainTarget(side.buffer,side.glass.visible,now)
      if(!active)return
      const refreshLimit=urgent||traffic?.urgent?41:83
      const reverse=!!sim&&(!!sim.reversing||!!sim.reverseCoast||sim.speed< -0.5)
      const local=now-last<refreshLimit&&reuseImage(sim,now-last,reverse)
      if(local&&!highDetail){
        for(const side of sides)if(side.refresh&&side.glass.visible){projectSide(side);side.refresh=false}
        return true
      }
      if(local&&!sides.some(side=>side.refresh&&side.glass.visible))return true
      if(seat)eye.copy(seat)
      else eye.set(0,0,0)
      camera.up.set(0,1,0).applyQuaternion(vehicle.quaternion)
      if(shared&&!local){
        camera.position.copy(cameraOrigin(centerOrigin,centerMirror)).applyQuaternion(vehicle.quaternion).add(vehicle.position)
        if(sideBlend)camera.position.lerp(sharedOrigin.applyQuaternion(vehicle.quaternion).add(vehicle.position),sideBlend)
        const aim=singleSide?lookBack(singleSide.plane,singleSide.aim,driver):lookBack(centerMirror,defaultAim,driver)
        target.copy(aim).applyQuaternion(vehicle.quaternion).add(camera.position)
        aimRear(camera,target)
        orientation.copy(camera.quaternion).invert().multiply(vehicle.quaternion)
      }
      const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate,visible=vehicle.visible
      const autoWorld=scene.matrixWorldAutoUpdate
      const refreshedAt=local?last:now
      last=-Infinity
      try{
        // At race start the mirrors can precede the very first track draw.
        // Seed the sunlight map once if the main view also hides this car.
        const sun=scene.userData.sun
        renderer.shadowMap.autoUpdate=!!(auto&&renderer.shadowMap.enabled&&!visible&&sun?.castShadow&&!sun.shadow.map)
        vehicle.visible=false
        const uhd=highDetail&&sim?.settings?.resolution===3840
        const sideHeight=uhd?192:144
        if(physical&&highDetail){
          drawingSize.set(1920,1080)
          renderer.getDrawingBufferSize?.(drawingSize)
        }
        // The cockpit survives a device replacement. Its new adapter can
        // expose a different set of renderable formats after recovery.
        if(native){
          const next=radianceFormat(renderer)
          if(format!==next){
            buffer.texture.internalFormat=format=next
            for(const side of sides)if(side.buffer)side.buffer.texture.internalFormat=next
          }
        }
        configureSide(highDetail,sideHeight)
        // All rear cameras see the same simulation tick. Traverse the track's
        // transforms once, while keeping frustum tests and lighting per camera.
        collectRearBatches(scene)
        if(autoWorld&&(independent||rivals?.length||rearBatches.length)){scene.updateMatrixWorld();scene.matrixWorldAutoUpdate=false}
        if(monitor&&shared&&!local){
          const hdr=native||highDetail&&renderer.extensions.has('EXT_color_buffer_float')
          const type=hdr?T.HalfFloatType:T.UnsignedByteType
          const width=highDetail?960:480
          if(type!==buffer.texture.type&&width===buffer.width&&activeTargets.delete(buffer))buffer.dispose()
          buffer.texture.type=type
          buffer.setSize(width,width/2)
        }else if(shared&&!local){
          const height=uhd?192:112
          if(buffer.height!==height)buffer.setSize(uhd?Math.round(camera.aspect*height):mirrorWidthBase,height)
        }
        if(shared&&!local){
          activeTargets.set(buffer,null)
          drawCenter(renderer,scene)
          renderer.shadowMap.autoUpdate=false
        }
        if(independent)for(const side of sides){
          if(!side.glass.visible||local&&!side.refresh)continue
          side.camera.position.copy(cameraOrigin(side.origin,side.plane)).applyQuaternion(vehicle.quaternion).add(vehicle.position)
          target.copy(lookBack(side.plane,side.aim,driver)).applyQuaternion(vehicle.quaternion).add(side.camera.position)
          side.camera.up.copy(camera.up);aimRear(side.camera,target)
          if(side.buffer.height!==side.targetHeight)side.buffer.setSize(Math.round(side.targetHeight*side.aspect),side.targetHeight)
          activeTargets.set(side.buffer,null)
          renderer.setRenderTarget(side.buffer);drawRear(renderer,scene,side.camera)
          renderer.shadowMap.autoUpdate=false
          side.refresh=false
        }
      }finally{
        rearBatches.length=0
        scene.matrixWorldAutoUpdate=autoWorld
        vehicle.visible=visible;renderer.shadowMap.autoUpdate=auto;renderer.setRenderTarget(old)
      }
      last=refreshedAt
      if(!local){
        resetFraming=false
        imageClock=sim?.clock??-Infinity;imageReverse=reverse
        glarePending=shared&&!!centralGlass&&centerPane.visible
        for(const pose of rivalPoses)pose.imageBraking=pose.braking
      }
      if(shared&&!local&&traffic&&centerPane.visible)trafficFrame=true
      return local
    }
  }
}

function paddleOffset(station,lean,level){
  return lean*level+0.0036*station**2
}

function paddleWidth(station){
  return 1-0.21*Math.exp(-((station+0.26)**2)*9)-0.16*Math.abs(station)**6
}

// The blade curves in both directions and rotates about an offset hinge.
// Work in blade space so a column-mounted paddle stays put as the rim turns.
function fingerContact(trigger,paddle,side,delta,travel){
  const {height,width,length,lean}=paddle.userData.blade
  const {east,up,south}=trigger.userData.tip,cosine=Math.cos(delta),sine=side*Math.sin(delta)
  const rise=east*sine+up*cosine-paddle.position.y
  const tilt=paddle.rotation.x,cosTilt=Math.cos(tilt),sinTilt=Math.sin(tilt)
  const depth=-paddle.userData.blade.gauge*0.5-0.0109
  const level=(rise+depth*sinTilt)/cosTilt-height
  const station=T.MathUtils.clamp(2*level/length,-1,1)
  const offset=east*cosine-up*sine-Math.abs(paddle.position.x)-paddleOffset(station,lean,level)
  const halfWidth=width*0.5*paddleWidth(station),halfLength=length*0.5
  const margin=Math.max(Math.abs(level)-halfLength,Math.abs(offset)-halfWidth)
  const proximity=1-T.MathUtils.smoothstep(margin,0.001,0.013)
  const across=T.MathUtils.clamp(offset,-halfWidth+0.003,halfWidth-0.003)
  const dx=T.MathUtils.clamp(across-offset,-0.0055,0.0055)
  const dy=T.MathUtils.clamp(T.MathUtils.clamp(level,-halfLength+0.003,halfLength-0.003)-level,-0.004,0.004)
  const surface=depth+0.0028*(across/halfWidth)**2-0.0021*station**2
  const contact=paddle.position.z+((rise+dy)*sinTilt+surface)/cosTilt
  travel.set(dx*cosine+dy*sine,dy*cosine-dx*sine,contact-south)
  return proximity
}

const drivingLeather=trimMap(()=>{
  const grain=texture(256,256,ctx=>{
    const pixels=ctx.createImageData(256,256),data=pixels.data
    let seed=1967
    for(let row=0;row<256;row++)for(let column=0;column<256;column++){
      seed=Math.imul(seed,1664525)+1013904223|0
      const east=(column+8+16*Math.floor(row/32))%32-16,up=row%32-16
      const distance=Math.hypot(east,up)
      const surface=206+17*(seed/2147483648)+10*Math.cos(column*Math.PI/16+0.43*Math.sin(row*Math.PI/8))
      const shade=surface*(0.24+0.76*T.MathUtils.smoothstep(distance,2.9,4.8))+28*Math.exp(-((distance-5.4)**2))*up/6
      const offset=(row*256+column)*4
      data[offset]=data[offset+1]=data[offset+2]=shade;data[offset+3]=255
    }
    ctx.putImageData(pixels,0,0)
  })
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(5.5,2.5)
  grain.anisotropy=4
  return grain
})

const suitWeave=trimMap(()=>{
  const weave=texture(128,128,ctx=>{
    const pixels=ctx.createImageData(128,128),data=pixels.data
    for(let row=0;row<128;row++)for(let column=0;column<128;column++){
      const course=Math.floor(column/8),offset=column%8
      const threadY=(row+Math.abs(offset-3.5)+course%2*3.5)%8
      const value=Math.round(154+59*Math.sin(Math.PI*threadY/8)+21*Math.cos(offset*Math.PI*0.5))
      const index=(row*128+column)*4
      data[index]=data[index+1]=data[index+2]=value;data[index+3]=255
    }
    ctx.putImageData(pixels,0,0)
  })
  weave.wrapS=weave.wrapT=T.RepeatWrapping;weave.repeat.set(6,3.5)
  return weave
})

function gloves(root,wheel,round,car,rubber,thread,paddles,suit,shiftSide){
  const retro=car.type==='C'||[3,5,11,42,43].includes(car.id),track='FGPR'.includes(car.type)
  const classic=car.type==='C'
  const formulaGrip=!round&&car.type==='F'
  const weave=suitWeave()
  const stitch=metal(retro?0xe4d3b1:0xdee3e6,0.04,0.71),fabric=metal(suit??(retro?0x85614e:track?0x333c55:0x33353a),0,0.87),palm=rubber.clone()
  fabric.name='driving-suit'
  fabric.map=weave;fabric.bumpMap=weave;fabric.bumpScale=0.00045
  const piping=fabric.clone();piping.name='suit-piping';piping.color.copy(thread.color).multiplyScalar(1.5)
  if(car.type==='F')piping.color.set(car.id===5?0xd9b677:0xeee7da)
  palm.color.set(car.type==='F'?0x26272d:retro?0xc5a373:track?0xb4b9c0:0x6d6d71)
  const fastener=classic?metal(0xb6afa0,0.76,0.36):null
  if(classic){
    palm.name='perforated-glove'
    palm.color.set(car.id===12?0xd3c7aa:car.id===13?0xc5a373:0xc99063)
    palm.roughness=0.55;palm.metalness=0.02
    palm.map=palm.bumpMap=drivingLeather();palm.bumpScale=0.0007
  }
  const radius=round?roadRimRadius:0.155,hands=[],axis=new T.Vector3(0,0,1),toward=new T.Vector3()
  const skeletons=[],identity=new T.Quaternion(),tipTravel=new T.Vector3()
  function bone(name,parent,x=0,y=0,z=0){
    const joint=new T.Bone()
    joint.name=name;joint.position.set(x,y,z);parent?.add(joint)
    return joint
  }
  function skinWeights(geometry,weights){
    const {position}=geometry.attributes
    const index=new T.Uint16BufferAttribute(new Uint16Array(position.count*4),4)
    const weight=new T.Float32BufferAttribute(new Float32Array(position.count*4),4)
    for(let vertex=0;vertex<position.count;vertex++){
      const [first,second,blend]=weights(vertex)
      index.setXY(vertex,first,second);weight.setXY(vertex,1-blend,blend)
    }
    geometry.setAttribute('skinIndex',index);geometry.setAttribute('skinWeight',weight)
  }
  // All material batches in each glove or sleeve share the same set of bones.
  // Bind after merging, including the reflected X axis of the left glove.
  function bindDriver(group,bones){
    group.add(bones[0]);group.updateWorldMatrix(true,true)
    const skeleton=new T.Skeleton(bones)
    skeletons.push(skeleton)
    for(const part of [...group.children]){
      if(!part.isMesh||!part.geometry.attributes.skinIndex)continue
      const skin=new T.SkinnedMesh(part.geometry,part.material)
      skin.name=part.name;skin.matrixAutoUpdate=false;skin.frustumCulled=false
      skin.bind(skeleton,part.matrixWorld)
      part.removeFromParent();group.add(skin)
    }
  }
  function fingerJoints(bones,points,name){
    const start=new T.Vector3(...points[0]),joint=new T.Vector3(...points[2])
    const hinge=new T.Vector3(...points[4]),end=new T.Vector3(...points[5])
    const base=bone(name+'-mcp',bones[0],...points[0])
    const middle=bone(name+'-pip',base),tip=bone(name+'-dip',middle)
    middle.position.subVectors(joint,start);tip.position.subVectors(hinge,joint)
    const first=bones.length
    bones.push(base,middle,tip)
    const proximal=joint.distanceTo(hinge),distal=hinge.distanceTo(end)
    const pitch=Math.atan2(hinge.z-joint.z,joint.x-hinge.x)
    const bend=Math.atan2(end.z-hinge.z,hinge.x-end.x)-pitch
    return {first,base,middle,tip,joint,hinge,end,proximal,distal,pitch,bend}
  }
  function thumbJoints(bones,points,name){
    const joint=new T.Vector3(...points[1]),hinge=new T.Vector3(...points[3])
    const base=bone(name+'-thumb-cmc',bones[0],...points[0])
    const middle=bone(name+'-thumb-mcp',base),tip=bone(name+'-thumb-ip',middle)
    middle.position.subVectors(joint,base.position);tip.position.subVectors(hinge,joint)
    const first=bones.length
    bones.push(base,middle,tip)
    return {first,base,middle,tip,joint,hinge}
  }
  const desiredTip=new T.Vector3(),fingerAxis=new T.Vector3(0,1,0)
  function pullFinger(rig,trigger,contact,open){
    const {base,middle,tip,joint,end,proximal,distal,pitch,bend}=rig
    // Let the knuckle carry the first part of the pull, then solve the last
    // two phalanges for the remaining travel in the moving knuckle frame.
    desiredTip.addVectors(end,tipTravel).applyAxisAngle(fingerAxis,-trigger.rotation.y)
    const x=joint.x-desiredTip.x,y=desiredTip.y-joint.y,z=desiredTip.z-joint.z
    const lengthSq=x*x+y*y+z*z
    const flex=Math.acos(T.MathUtils.clamp((lengthSq-proximal**2-distal**2)/(2*proximal*distal),-1,1))
    const aim=Math.atan2(z,Math.hypot(x,y))-Math.atan2(distal*Math.sin(flex),proximal+distal*Math.cos(flex))
    const engage=contact*(1-open),rest=(1-contact)*(1-open)
    base.rotation.y=-0.26*open
    middle.rotation.set(0,(aim-pitch)*engage+0.055*rest-0.48*open,-Math.atan2(y,x)*engage,'ZYX')
    tip.rotation.y=(flex-bend)*engage+0.35*rest-0.54*open
  }
  function coverFinger(point,rig,index){
    if(index>3)point.sub(rig.hinge).applyQuaternion(rig.tip.quaternion).add(rig.hinge)
    if(index>2)point.sub(rig.joint).applyQuaternion(rig.middle.quaternion).add(rig.joint)
    point.sub(rig.base.position).applyQuaternion(rig.base.quaternion).add(rig.base.position)
  }
  const lowerLength=0.302,upperLength=0.326
  function bindSleeve(sleeve,name,side){
    const wrist=bone(name+'-wrist'),forearm=bone(name+'-forearm',wrist)
    const elbow=bone(name+'-elbow',forearm,0,0,lowerLength),upper=bone(name+'-upper-arm',elbow)
    for(const mesh of sleeve.children){
      const {position}=mesh.geometry.attributes
      skinWeights(mesh.geometry,index=>{
        const depth=position.getZ(index)
        if(depth<0.178)return [0,1,T.MathUtils.smoothstep(depth,0.006,0.144)]
        if(depth<lowerLength)return [1,2,sleeveElbowBlend(depth,lowerLength)]
        return [2,3,sleeveElbowBlend(depth,lowerLength)]
      })
    }
    prepareSleeveMorphs(sleeve,lowerLength)
    bindDriver(sleeve,[wrist,forearm,elbow,upper])
    const sleeveShape=[0,0,0,0,0]
    for(const mesh of sleeve.children)if(mesh.isSkinnedMesh)mesh.morphTargetInfluences=sleeveShape
    const cuff=new T.Vector3(side*0.3,-0.44,1).normalize()
    return {wrist,forearm,elbow,upper,cuff,sleeveShape}
  }
  const shoulder=new T.Vector3(),pole=new T.Vector3(),jointPosition=new T.Vector3(),upperAxis=new T.Vector3()
  const [halfShoulders,shoulderHeight,shoulderDepth]=driverEyes[car.id]?.shoulder??
    (formulaGrip?[.176,-.17,.101]:car.type==='U'?[.191,-.228,.018]:[.184,-.199,.039])
  const seatOffset=new T.Vector3()
  const inverseArm=new T.Quaternion(),cuffRotation=new T.Quaternion(),wristRoll=new T.Quaternion()
  // Two-link reach from a fixed shoulder to the tracked cuff. Solve the elbow
  // in a downward/outboard plane, preserving forearm length through each turn.
  function moveSleeve(sleeve,rig,pivot,side,crossed,leading,bracing,lateral,braking){
    const {wrist,forearm,elbow,upper,cuff,sleeveShape}=rig
    shoulder.set(side*halfShoulders+lateral*.006,shoulderHeight+.004*bracing,shoulderDepth-.011*braking).add(seatOffset)
    toward.subVectors(shoulder,sleeve.position)
    const distance=Math.max(0.001,toward.length())
    toward.divideScalar(distance)
    const stretch=Math.max(1,(distance+0.002)/(lowerLength+upperLength))
    const fore=lowerLength*stretch,arm=upperLength*stretch
    const reach=(fore*fore-arm*arm+distance*distance)/(2*distance)
    const height=Math.sqrt(Math.max(0,fore*fore-reach*reach))
    pole.set(side*(0.36-0.09*bracing-0.19*crossed),-1,0.055+(leading?0.13:-0.21)*crossed)
    pole.addScaledVector(toward,-pole.dot(toward))
    if(pole.lengthSq()<0.001)pole.set(side,0,0).addScaledVector(toward,-side*toward.x)
    jointPosition.copy(sleeve.position).addScaledVector(toward,reach).addScaledVector(pole.normalize(),height)
    toward.subVectors(jointPosition,sleeve.position).normalize()
    sleeve.scale.setScalar(stretch)
    sleeve.quaternion.setFromUnitVectors(axis,toward)
    inverseArm.copy(sleeve.quaternion).invert()
    // Separate swing from twist. A whole-quaternion interpolation flips the
    // cuff's roll when the wheel crosses 180 degrees during a tight turn.
    upperAxis.copy(cuff).applyQuaternion(pivot.quaternion).applyQuaternion(inverseArm)
    cuffRotation.setFromUnitVectors(axis,upperAxis)
    const wristAngle=identity.angleTo(cuffRotation)
    wrist.quaternion.slerpQuaternions(identity,cuffRotation,Math.min(0.57-0.1*bracing,0.73/Math.max(0.001,wristAngle)))
    wrist.quaternion.multiply(wristRoll.setFromAxisAngle(axis,0.49*Math.sin(pivot.rotation.z)))
    forearm.quaternion.copy(wrist.quaternion).invert()
    upperAxis.subVectors(shoulder,jointPosition).normalize().applyQuaternion(inverseArm)
    sleeveMorphWeights(sleeveShape,upperAxis.x,upperAxis.y,upperAxis.z)
    elbow.quaternion.setFromUnitVectors(axis,upperAxis).slerp(identity,0.5)
    upper.quaternion.copy(elbow.quaternion)
  }
  function section(group,material,rings,start=0,end=Math.PI*2,lift=0,fold=false){
    const positions=[],uv=[],indices=[],count=fold?Math.round((end-start)*12/Math.PI)||1:24
    for(let index=0;index<rings.length;index++){
      const [south,east,up,width,height]=rings[index]
      for(let across=0;across<=count;across++){
        const angle=T.MathUtils.lerp(start,end,across/count)
        const depth=fold?0.0053*Math.sin(3*angle+south*49)+0.0027*Math.cos(5*angle-south*35):0
        const gathered=fold?Math.exp(-(((south-0.096)/0.06)**2)):0
        const ridge=fold?0.0019*Math.cos(7*angle+south*32)+0.0012*Math.sin(2*angle-south*42)+0.0015*gathered*Math.cos(5*angle+south*168):0
        positions.push(east+(width+lift+ridge)*Math.cos(angle),up+(height+lift+ridge)*Math.sin(angle),south+depth)
        uv.push(across/count*(end-start)/(2*Math.PI),south*9.3)
        if(!index||!across)continue
        const last=index*(count+1)+across
        indices.push(last-count-2,last-count-1,last,last-count-2,last,last-1)
      }
    }
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    shape.setIndex(indices);shape.computeVertexNormals();add(group,shape,material)
  }
  function stripe(group,material,points,thickness){
    const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
    add(group,new T.TubeGeometry(curve,22,thickness,8),material)
  }
  function fingerShape(group,points,finger,rig){
    const path=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
    const radius=[0.0118,0.0115,0.0109,0.0102][finger]
    const rings=[],count=20,up=new T.Vector3(0,1,0)
    const lengths=rig&&path.getLengths(100)
    const middle=rig&&lengths[40]/lengths[100],distal=rig&&lengths[80]/lengths[100]
    for(let row=-3;row<=count+4;row++){
      const along=T.MathUtils.clamp(row/count,0,1)
      const tip=row<0?row*Math.PI/6:Math.max(0,row-count)*Math.PI/8
      const tangent=path.getTangentAt(along),across=up.clone().cross(tangent).normalize()
      const center=path.getPointAt(along).addScaledVector(tangent,radius*Math.sin(tip))
      const joint=station=>Math.exp(-((along-station)**2)/0.0045)
      const knuckle=joint(0.37)+joint(0.72)
      const taper=1-0.084*T.MathUtils.smoothstep(along,0.58,0.94)
      const roll=Math.cos(tip)*radius
      const width=roll*(taper+0.096*knuckle),height=roll*(taper*0.891+0.054*knuckle)
      rings.push({center,across,width,height,knuckle,along})
    }
    function strip(material,first,last,start,end,columns,lift){
      const shape=new T.PlaneGeometry(1,1,columns,last-first),{position,uv}=shape.attributes
      if(rig)skinWeights(shape,vertex=>{
        const row=Math.round(T.MathUtils.lerp(first,last,uv.getY(vertex)))
        const along=rings[row].along
        if(along<(middle+distal)*0.5)return [rig.first,rig.first+1,T.MathUtils.smoothstep(along,middle-0.13,middle+0.13)]
        return [rig.first+1,rig.first+2,T.MathUtils.smoothstep(along,distal-0.12,distal+0.12)]
      })
      for(let index=0;index<position.count;index++){
        const row=Math.round(T.MathUtils.lerp(first,last,uv.getY(index)))
        const {center,across,width,height,knuckle,along}=rings[row]
        const angle=T.MathUtils.lerp(start,end,uv.getX(index)),inside=Math.cos(angle)
        const crease=knuckle*Math.max(0,inside)*0.0017
        const reach=(width+lift-crease)*inside
        position.setXYZ(index,center.x+across.x*reach,center.y+(height+lift)*Math.sin(angle),center.z+across.z*reach)
        uv.setXY(index,angle/(2*Math.PI),0.12*row/count+along*0.47)
      }
      shape.computeVertexNormals();add(group,shape,material)
    }
    strip(fabric,0,count+7,0,Math.PI*2,12,0)
    strip(rubber,4,count+5,-0.8,0.8,4,0.00063)
    strip(stitch,4,count+4,1.68,1.78,1,0.00064)
    if(finger===0)strip(stitch,6,count+3,1.98,2.08,1,0.00063)
  }
  function thumbShape(group,points,rig){
    const path=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
    const rings=[],count=24,reference=new T.Vector3(0,0,1)
    const transport=new T.Quaternion(),prior=path.getTangentAt(0)
    for(let row=0;row<=count+6;row++){
      const amount=Math.min(1,row/count),tip=Math.max(0,row-count)*Math.PI/12
      const along=path.getTangentAt(amount)
      reference.applyQuaternion(transport.setFromUnitVectors(prior,along));prior.copy(along)
      const side=new T.Vector3().crossVectors(reference,along).normalize()
      const front=new T.Vector3().crossVectors(along,side).normalize()
      const center=path.getPointAt(amount).addScaledVector(along,0.0144*Math.sin(tip))
      const crease=0.00107*Math.cos(53*amount)*Math.exp(-((amount-0.54)**2)/0.011)
      const root=0.0079*(1-T.MathUtils.smoothstep(amount,0,0.48))
      const width=(0.0144+root+crease)*Math.cos(tip)
      const depth=(0.0144+root*0.61+crease*0.64)*Math.cos(tip)
      rings.push((angle,lift)=>center.clone().addScaledVector(side,(width+lift)*Math.cos(angle)).addScaledVector(front,(depth+lift)*Math.sin(angle)))
    }
    function strip(material,first,last,start,end,columns,lift){
      const vertices=[],indices=[],uv=[]
      for(let row=first;row<=last;row++)for(let column=0;column<=columns;column++){
        const angle=T.MathUtils.lerp(start,end,column/columns)
        vertices.push(...rings[row](angle,lift).toArray());uv.push(angle/(2*Math.PI),row/count)
        if(row===first||column===0)continue
        const index=vertices.length/3-1
        indices.push(index-columns-2,index-columns-1,index,index-columns-2,index,index-1)
      }
      const surface=new T.BufferGeometry()
      surface.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
      surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      if(rig)skinWeights(surface,index=>{
        const along=surface.attributes.uv.getY(index)
        if(along<0.5)return [rig.first,rig.first+1,T.MathUtils.smoothstep(along,0.17,0.41)]
        return [rig.first+1,rig.first+2,T.MathUtils.smoothstep(along,0.62,0.86)]
      })
      surface.setIndex(indices);surface.computeVertexNormals();add(group,surface,material)
    }
    strip(fabric,0,count+6,0,Math.PI*2,18,0)
    strip(palm,5,count+3,3.21,5.81,10,0.00046)
    strip(piping,3,count+1,1.91,2.19,3,0.00062)
    strip(stitch,3,count+2,2.28,2.36,1,0.00073)
    strip(rubber,14,15,0.37,1.86,8,0.00045)
    for(let row=5;row<=24;row+=2)strip(stitch,row,row+1,0.56,0.63,1,0.00058)
  }
  function shapeContact(position,normal,clearance){
    const point=new T.Vector3(),direction=new T.Vector3()
    let moved=false
    for(let vertex=0;vertex<position.count;vertex++){
      point.fromBufferAttribute(position,vertex)
      const length=point.length()
      if(length>=clearance)continue
      point.normalize();direction.fromBufferAttribute(normal,vertex)
      direction.addScaledVector(point,-T.MathUtils.smoothstep(clearance-length,0,0.002)).normalize()
      normal.setXYZ(vertex,direction.x,direction.y,direction.z)
      point.multiplyScalar(clearance);position.setXYZ(vertex,point.x,point.y,point.z)
      moved=true
    }
    return moved
  }
  function fitRim(mesh,origin){
    if(!mesh.isMesh)return
    const {position,normal}=mesh.geometry.attributes
    const x=origin?.x??0,y=origin?.y??0,z=origin?.z??0
    const slim=wheel.userData.rim?.slim??classic
    const point=new T.Vector3(),direction=new T.Vector3()
    for(let index=0;index<position.count;index++){
      point.fromBufferAttribute(position,index);point.x+=radius+x;point.y+=y;point.z+=z
      const radial=Math.hypot(point.x,point.y),reach=radial-radius
      const gap=Math.hypot(reach,point.z)
      if(gap>=0.028||gap===0)continue
      const east=point.x/radial,level=point.y/radial,inside=reach/gap
      const clearance=rimThickness(level,inside,slim)+0.00024
      if(gap>=clearance)continue
      const distance=radius+inside*clearance
      position.setXYZ(index,east*distance-radius-x,level*distance-y,point.z*clearance/gap-z)
      direction.set(-east*inside,-level*inside,-point.z/gap)
      point.fromBufferAttribute(normal,index).lerp(direction,T.MathUtils.smoothstep(clearance-gap,0,0.0018)).normalize()
      normal.setXYZ(index,point.x,point.y,point.z)
    }
  }
  function handPose(group,target,clearance=0){
    batch(target)
    group.children.forEach(({geometry},index)=>{
      const pose=target.children[index].geometry
      if(clearance)shapeContact(pose.attributes.position,pose.attributes.normal,clearance)
      for(const key of ['position','normal'])(geometry.morphAttributes[key]??=[]).push(pose.attributes[key])
      pose.dispose()
    })
  }
  let advanceThumb
  function drsThumb(hand,button,rest){
    const thumb=new T.Group();thumb.name='drs-thumb';hand.add(thumb)
    thumbShape(thumb,rest);batch(thumb)
    const east=Math.abs(button.position.x)-radius,up=button.position.y
    const poses=round?[
      [rest[0],[-0.007,0.021,0.062],[-0.029,0.033,0.062],[-0.044,0.038,0.055],[-0.055,0.038,0.046]],
      [rest[0],[-0.006,0,0.063],[-0.03,-0.008,0.064],[-0.049,-0.019,0.06],[-0.059,-0.034,0.052]],
      [rest[0],[-0.006,-0.008,0.061],[-0.027,-0.022,0.058],[east+0.006,up+0.013,0.052],[east,up,0.0393]]
    ]:[
      [rest[0],[-0.002,0.022,0.056],[-0.022,0.04,0.053],[-0.035,0.05,0.048],[-0.044,0.054,0.043]],
      [rest[0],[-0.007,0.027,0.062],[-0.032,0.046,0.056],[east+0.012,up-0.005,0.046],[east,up,0.0313]]
    ]
    for(const points of poses){
      const target=new T.Group();thumbShape(target,points);handPose(thumb,target)
    }
    for(const mesh of thumb.children)mesh.updateMorphTargets()
    let position=0,previous=-1,reset,player,pressed=false
    advanceThumb=sim=>{
      const delta=sim.clock-previous,press=drsButtonPressed(sim)
      const fresh=previous<0||delta<0||delta>0.4||sim.resetSerial!==reset||sim.player!==player
      if(fresh||sim.finished||delta===0&&pressed&&!press)position=press?1:0
      else position=T.MathUtils.clamp(position+delta*(press?9:-7)*(round?0.64:1),0,1)
      previous=sim.clock;reset=sim.resetSerial;player=sim.player;pressed=press
    }
    return (sim,alignment)=>{
      advanceThumb(sim)
      const travel=position*alignment
      const lift=T.MathUtils.smoothstep(travel,0,round?0.31:0.48),reach=round?T.MathUtils.smoothstep(travel,0.31,0.71):lift
      const contact=T.MathUtils.smoothstep(travel,round?0.71:0.48,1)
      for(const mesh of thumb.children){
        const weights=mesh.morphTargetInfluences
        weights[0]=lift-(round?reach:contact)
        if(round)weights[1]=reach-contact
        weights[weights.length-1]=contact
      }
      button.position.z=-0.0016*T.MathUtils.smoothstep(contact,0.86,1)
    }
  }
  const button=wheel.getObjectByName('drs-switch')
  const grip=[[-0.012,0.03,0.011,0.005,0.025],[0.001,0.034,0.008,0.011,0.039],
    [0.016,0.03,0.009,0.018,0.046],[0.032,0.025,0.007,0.027,0.048],
    [0.048,0.023,0.003,0.031,0.047],[0.066,0.026,-0.005,0.033,0.042],
    [0.078,0.03,-0.011,0.032,0.038],[0.088,0.034,-0.016,0.031,0.035],
    [0.101,0.038,-0.022,0.032,0.034],[0.114,0.042,-0.028,0.033,0.035],
    [0.116,0.042,-0.028,0.019,0.021],[0.116,0.042,-0.028,0,0]]
  function cuff(hand){
    const strap=(angle,ratio,lift)=>{
      const [south,east,up,width,height]=grip[7].map((start,index)=>T.MathUtils.lerp(start,grip[8][index],ratio))
      return new T.Vector3(east+(width+lift)*Math.cos(angle),up+(height+lift)*Math.sin(angle),south)
    }
    const threadRun=new T.CylinderGeometry(0.00033,0.00033,0.0023,6),along=new T.Vector3(0,1,0)
    for(const row of [0.11,0.89])for(let index=0;index<22;index++){
      const angle=0.53+index*0.095,point=strap(angle,row,0.00385)
      const tangent=strap(angle+0.03,row,0.00385).sub(strap(angle-0.03,row,0.00385)).normalize()
      add(hand,threadRun,stitch,...point.toArray()).quaternion.setFromUnitVectors(along,tangent)
    }
    const angle=1.94,base=strap(angle,0.5,0.0036)
    const tangent=strap(angle+0.02,0.5,0.0036).sub(strap(angle-0.02,0.5,0.0036))
    const normal=tangent.cross(strap(angle,1,0.0036).sub(base)).normalize()
    for(const [material,radius,height,lift] of [[rubber,0.0057,0.0017,0],[fastener,0.0046,0.0016,0.0016],[rubber,0.002,0.0004,0.0024]]){
      const point=base.clone().addScaledVector(normal,lift)
      add(hand,new T.CylinderGeometry(radius*0.93,radius,height,24),material,...point.toArray()).quaternion.setFromUnitVectors(along,normal)
    }
  }
  const covers=wheel.userData.racingProfile||wheel.userData.spokePorts&&car.id!==12?[]:null
  if(covers){
    const inverseTurn=new T.Quaternion()
    wheel.userData.gloveCovers=()=>{
      inverseTurn.copy(wheel.quaternion).invert()
      for(const {pivot,rest,center,trigger,side,rig,index} of covers){
        center.copy(rest)
        if(rig){
          coverFinger(center,rig,index)
          if(trigger)center.applyQuaternion(trigger.quaternion).add(trigger.position)
          center.x=side*(radius+center.x)
        }
        if(!pivot.position.equals(wheel.position)||!pivot.quaternion.equals(wheel.quaternion)){
          center.applyQuaternion(pivot.quaternion).multiplyScalar(pivot.scale.x).add(pivot.position)
          center.sub(wheel.position).divideScalar(wheel.scale.x).applyQuaternion(inverseTurn)
        }
      }
      return covers
    }
  }
  for(const side of [-1,1]){
    const pivot=new T.Group(),hand=new T.Group(),sleeve=new T.Group()
    const name=side<0?'left':'right',curling=[]
    const palmBones=[bone(name+'-palm')],triggerBones=[bone(name+'-index')]
    let indexRig
    root.add(pivot,sleeve);pivot.add(hand);pivot.position.copy(wheel.position);pivot.scale.copy(wheel.scale)
    hand.name=side<0?'left-grip':'right-grip'
    sleeve.name=side<0?'left-sleeve':'right-sleeve'
    hand.position.set(radius*side,0,0);hand.scale.x=side
    section(hand,fabric,grip)
    section(hand,palm,grip.slice(2,7),2.01,4.28,0.0006)
    for(const angle of [1.05,1.23,2.02,3.91]){
      const seam=grip.slice(2).map(([south,east,up,width,height])=>[east+width*Math.cos(angle),up+height*Math.sin(angle),south])
      stripe(hand,angle===1.23?piping:angle===1.05?stitch:rubber,seam,angle===1.23?0.0024:0.0009)
    }
    section(hand,rubber,grip.slice(7),0,Math.PI*2,0.003)
    section(hand,retro?palm:piping,grip.slice(7,9),0.42,2.66,0.0033)
    if(classic)cuff(hand)
    else for(const row of [7,8]){
      const [south,east,up,width,height]=grip[row]
      stripe(hand,stitch,Array.from({length:15},(_,index)=>{
        const angle=0.56+index*0.139
        return [east+(width+0.0036)*Math.cos(angle),up+(height+0.0036)*Math.sin(angle),south]
      }),0.00058)
    }
    for(const offset of [0,1,2]){
      const seam=grip.slice(4,7).map(([south,east,up,width,height],index)=>{
        const angle=1.48+offset*0.16+index*0.085
        return [east+width*Math.cos(angle),up+height*Math.sin(angle),south]
      })
      stripe(hand,track&&offset===1?piping:stitch,seam,0.00119)
    }
    const paddle=paddles.find(item=>item.side===side)?.paddle
    const trigger=paddle&&new T.Group()
    const fingers=side===shiftSide?new T.Group():null
    const opened=fingers&&new T.Group(),closed=fingers&&new T.Group()
    if(fingers){fingers.name='shift-fingers';hand.add(fingers)}
    if(trigger){
      trigger.name=side>0?'upshift-finger':'downshift-finger';hand.add(trigger)
      trigger.position.set(0.03,0.039,0.021)
    }
    for(let finger=0;finger<4;finger++){
      const up=0.042-finger*0.022,offset=round?-up*up/0.38:up*0.13
      const pulls=!finger&&trigger,group=pulls?trigger:fingers??hand
      const curl=[[0.034,up-0.003,0.021],[0.033,up,0.002],[0.022,up,-0.024],[-0.002,up,-0.032],[-0.021,up,-0.024],[-0.027,up,-0.009]]
      if(pulls){
        const {height,length,gauge,lean}=paddle.userData.blade,level=up-paddle.position.y-height
        const center=Math.abs(paddle.position.x)+paddleOffset(2*level/length,lean,level)
        const reach=Math.min(0.059,radius+offset-center-(car.id===34?0.0045:0.007))
        const contact=paddle.position.z-gauge*0.5-0.0109
        curl[4]=[-0.017,up,contact];curl[5]=[-reach,up,contact]
        trigger.userData.tip={east:radius+offset-reach,up,south:contact}
      }
      const points=curl.map(([east,height,south])=>pulls?[east+offset-0.03,height-0.039,south-0.021]:[east+offset,height,south])
      const digit=name+'-'+['index','middle','ring','little'][finger]
      let rig
      if(pulls)rig=indexRig=fingerJoints(triggerBones,points,digit)
      else if(!fingers){
        rig=fingerJoints(palmBones,points,digit)
        curling.push(rig)
      }
      fingerShape(group,points,finger,rig)
      if(fingers&&!pulls){
        const height=up-0.005,spread=height*0.26
        const reach=1-Math.abs(finger-1.3)*0.064
        fingerShape(opened,[points[0],points[1],[0.034,height,-0.023],[0.029,height+spread*0.46,-0.047],
          [0.016,height+spread*0.72,-0.069*reach],[-0.004,height+spread,-0.083*reach]],finger)
        const wrap=car.id===40||car.id===41?0.0063:0.009*(1-Math.min(1,Math.abs(height)/0.04))
        const width=0.023+wrap/wheel.scale.x
        fingerShape(closed,[points[0],[width,height,0.004],[width*0.79,height,-width*0.65],
          [0.002,height,-width],[-0.019,height,-width*0.81],[-width,height,-0.007]],finger)
      }
      if(pulls){
        if(covers)for(const [index,point] of points.entries()){
          covers.push({pivot,trigger,side,rig,index,rest:new T.Vector3(...point),center:new T.Vector3(),radius:0.014})
        }
        batch(group)
        if(round)for(const mesh of group.children)fitRim(mesh,trigger.position)
        bindDriver(group,triggerBones)
      }
    }
    const contact=car.type==='C'?0.021:car.type==='R'?0.02:car.id===3?0.022:[5,11].includes(car.id)?0.017:0.019
    const clearance=(contact+0.0003)/wheel.scale.x
    if(fingers){
      batch(fingers);handPose(fingers,opened);handPose(fingers,closed,clearance)
      for(const mesh of fingers.children)mesh.updateMorphTargets()
    }
    const thumb=[[0.018,0.003,0.058],[-0.003,0.02,0.044],[-0.021,0.037,0.031],[-0.028,0.047,0.016],[-0.03,0.047,0.003]]
    const pressDRS=button&&side*button.position.x>0?drsThumb(hand,button,thumb):null
    const thumbRig=pressDRS?null:thumbJoints(palmBones,thumb,name)
    if(thumbRig)thumbShape(hand,thumb,thumbRig)
    if(covers){
      const [depth,east,up,width]=grip[4]
      const [south,across,rise,span,height]=grip[3]
      for(const [x,y,z,size] of [[east,up,depth,width],[-0.002,0.011,-0.01,0.031],
        [across,rise+height-span,south,span]]){
        const rest=new T.Vector3(side*(radius+x),y,z)
        covers.push({pivot,rest,center:rest.clone(),radius:size})
      }
      for(let index=2;index<thumb.length;index++){
        const rest=new T.Vector3(...thumb[index])
        if(!thumbRig)rest.x=side*(radius+rest.x)
        covers.push({pivot,side,rig:thumbRig,index:index+1,rest,center:new T.Vector3(),radius:0.016})
      }
    }
    const fabricRings=[[0,30],[28,38],[43,41],[48,39],[51,41],[56,40],[70,42],[74,44],[78,42],
      [84,47],[89,48],[96,44],[108,49],[119,50],[125,48],[134,52],[161,51],[186,55],[212,54],[235,57],
      [248,55],[262,57],[273,60],[282,59],[292,62],[302,63],[312,62],[323,60],[335,61],[351,60],
      [365,62],[384,60],[416,63],[454,64],[493,66],[535,69],[584,72],[628,73]]
      .map(([depth,width])=>[depth/1000,0,0,width/1000,(width+1.5)/1000])
    section(sleeve,fabric,fabricRings,0,Math.PI*2,0,true)
    const border=retro&&car.type!=='F'?palm:piping
    section(sleeve,border,fabricRings.slice(4,8),0,Math.PI*2,0.0008,true)
    for(const row of [4,6]){
      const [first,last]=fabricRings.slice(row,row+2),ratio=0.001/(last[0]-first[0])
      const inset=first.map((value,index)=>T.MathUtils.lerp(value,last[index],row===4?ratio:1-ratio))
      section(sleeve,stitch,row===4?[first,inset]:[inset,last],0,Math.PI*2,0.0014,true)
    }
    const facing=fabricRings.slice(8),arc=Math.PI/12
    section(sleeve,rubber,facing,3*arc,9*arc,0.0009,true)
    for(const angle of [3*arc,9*arc-0.034])section(sleeve,stitch,facing,angle,angle+0.034,0.0016,true)
    for(const angle of [2*arc,9*arc])section(sleeve,border,facing,angle,angle+arc,0.0008,true)
    if(palmBones.length>1)for(const mesh of hand.children){
      if(mesh.isMesh&&!mesh.geometry.attributes.skinIndex)skinWeights(mesh.geometry,()=>[0,0,0])
    }
    batch(hand);batch(sleeve)
    if(round){
      for(const mesh of hand.children)fitRim(mesh)
      if(fingers)for(const mesh of fingers.children)fitRim(mesh)
    }
    if(palmBones.length>1)bindDriver(hand,palmBones)
    const arm=bindSleeve(sleeve,name,side)
    const pressure=[]
    if(fingers)for(const mesh of hand.children){
      if(!mesh.isMesh)continue
      const {geometry}=mesh,position=geometry.attributes.position.clone(),normal=geometry.attributes.normal.clone()
      if(!shapeContact(position,normal,clearance))continue
      geometry.morphAttributes.position=[position];geometry.morphAttributes.normal=[normal]
      mesh.updateMorphTargets();pressure.push(mesh)
    }
    hands.push({pivot,sleeve,arm,side,paddle,trigger,indexRig,curling,thumbRig,fingers,pressure,pressDRS,wrist:new T.Vector3((radius+0.034)*side,-0.016,0.085)})
  }
  const shiftGrip=new T.Vector3(),approach=new T.Vector3(),reach=new T.Quaternion(),rotation=new T.Euler()
  let pressureClock=-1,pressurePlayer,pressureReset,bracing=0,lateral=0,braking=0
  function update(shift,sim,seat){
    // The adjustment preview can differ from the stored per-car seat. Keep
    // shoulder movement in the cabin frame. Looking up does not move the seat.
    seatOffset.set(seat?.x??0,seat?.y??(sim.seat?.lift??0)/100,seat?.z??(sim.seat?.reach??0)/100)
    const angle=wheel.rotation.z,distance=Math.abs(angle),direction=Math.sign(angle)
    const span=round?1.46:Math.PI
    const deltaTime=sim.clock-pressureClock
    const reset=pressureClock<0||deltaTime<0||deltaTime>0.25||sim.resetSerial!==pressureReset||sim.player!==pressurePlayer
    const speed=T.MathUtils.smoothstep(Math.abs(sim.speed??0),2,48)
    const lateralLoad=T.MathUtils.clamp((sim.lateral??0)/14,-1,1),decel=T.MathUtils.clamp(-(sim.accel??0)/13,0,1)
    const load=T.MathUtils.clamp(0.43*speed+0.42*Math.abs(lateralLoad)+0.36*decel,0,1)
    const response=reset?1:1-Math.exp(-deltaTime*(load>bracing?13:7))
    bracing+=(load-bracing)*response;lateral+=(lateralLoad-lateral)*response;braking+=(decel-braking)*response
    pressureClock=sim.clock;pressureReset=sim.resetSerial;pressurePlayer=sim.player
    for(const {pivot,sleeve,arm,side,wrist,paddle,trigger,indexRig,curling,thumbRig,fingers,pressure,pressDRS} of hands){
      pivot.position.copy(wheel.position)
      const leading=side===direction
      const start=round?leading?0.59:1.28:formulaGrip?Math.PI:leading?1.66:1.82
      const duration=round?0.63:1.21
      const cycle=Math.floor(Math.max(0,distance-start)/span)
      const progress=T.MathUtils.smoothstep(distance-cycle*span,start,start+duration)
      const release=progress>0&&progress<1?Math.sin(progress*Math.PI):0
      const gripAngle=angle-direction*span*(cycle+progress)
      pivot.rotation.set(0,0,gripAngle)
      pivot.position.z+=release*(leading?0.092:0.077)
      pivot.position.x+=release*side*0.022
      if(pressDRS){
        const offset=gripAngle-angle
        const error=Math.abs(Math.atan2(Math.sin(offset),Math.cos(offset)))
        pressDRS(sim,1-T.MathUtils.smoothstep(error+release,0,0.19))
      }
      const uncurl=T.MathUtils.smoothstep(release,0.02,0.69)
      let squeeze=bracing
      if(trigger){
        const delta=gripAngle-(paddle.parent===wheel?angle:0)
        const contact=fingerContact(trigger,paddle,side,delta,tipTravel)
        trigger.rotation.y=0.22*paddle.rotation.x*contact*(1-uncurl)
        pullFinger(indexRig,trigger,contact,uncurl)
        squeeze=Math.min(1,bracing+0.49*contact*paddle.rotation.x/0.145)
      }
      for(const rig of curling){
        const hold=squeeze*(1-uncurl)
        rig.base.rotation.y=0.007*hold-0.29*uncurl
        rig.middle.rotation.y=0.017*hold-0.72*uncurl
        rig.tip.rotation.y=0.024*hold-0.61*uncurl
      }
      let thumbLift=uncurl
      if(fingers){
        const weight=shift.weight,open=T.MathUtils.smoothstep(weight,0.04,0.45),grip=T.MathUtils.smoothstep(weight,0.58,0.98)
        thumbLift=Math.max(uncurl,open)-grip
        for(const mesh of pressure)mesh.morphTargetInfluences[0]=grip
        for(const mesh of fingers.children){
          mesh.morphTargetInfluences[0]=Math.max(uncurl,open)-grip
          mesh.morphTargetInfluences[1]=grip
        }
        if(weight>0){
          const travel=Math.min(1,weight/0.66)
          shiftGrip.set(side*radius*wheel.scale.x,0,0).applyQuaternion(pivot.quaternion).add(pivot.position).sub(shift.knob)
          if(shift.orientation)reach.copy(shift.orientation)
          else reach.setFromEuler(rotation.set(0.36,side*0.39,side*0.68,'YXZ'))
          pivot.quaternion.slerp(reach,T.MathUtils.smoothstep(travel,0.15,0.8))
          approach.set(side*0.05*(1-grip)**2,0,shift.orientation?0.028*(1-grip):0).applyQuaternion(reach)
          const cross=T.MathUtils.smoothstep(travel,0.17,0.83)
          const lift=T.MathUtils.smoothstep(travel,0,0.51)-T.MathUtils.smoothstep(travel,0.51,1)
          shiftGrip.lerp(approach,cross)
          const central=car.id===31
          shiftGrip.x+=side*T.MathUtils.smoothstep(travel,0.47,0.78)*(1-T.MathUtils.smoothstep(travel,0.78,1))*(central?0.018:0.058)
          shiftGrip.y+=lift*(central?0.094:0.157)
          shiftGrip.z+=lift*(central?0.028:0.047)
          shiftGrip.add(shift.knob)
          pivot.position.set(-side*radius*wheel.scale.x,0,0).applyQuaternion(pivot.quaternion).add(shiftGrip)
        }
      }
      if(thumbRig){
        const hold=squeeze*(1-thumbLift)*(fingers?1-shift.weight:1)
        thumbRig.base.rotation.set(0.136*thumbLift,0.245*thumbLift,0)
        thumbRig.middle.rotation.y=0.16*thumbLift-0.009*hold
        thumbRig.tip.rotation.y=-0.075*thumbLift-0.018*hold
      }
      sleeve.position.copy(wrist).multiplyScalar(wheel.scale.x).applyQuaternion(pivot.quaternion).add(pivot.position)
      const crossed=formulaGrip?T.MathUtils.smoothstep(distance,1.41,2.81):0
      moveSleeve(sleeve,arm,pivot,side,crossed,leading,bracing,lateral,braking)
    }
  }
  return {update,advanceThumb,dispose(){
    for(const skeleton of skeletons)skeleton.dispose()
    weave.dispose();if(classic)palm.map.dispose()
  }}
}

const dialFaceDepth=0.0031,bladeDepth=0.0008,bladeHeight=0.0023

function dialDirections(gauges,axes){
  const previous=new Float64Array(gauges.length).fill(NaN)
  return ()=>{
    for(let index=0;index<gauges.length;index++){
      const angle=gauges[index].needle.rotation.z
      if(previous[index]===angle)continue
      previous[index]=angle
      axes[index].x=Math.cos(angle);axes[index].y=Math.sin(angle)
    }
  }
}

function mechanicalLight(gauges,face,needle,native,backlit=false){
  const axes=Array.from({length:8},()=>new T.Vector4()),shadow=new T.Vector4(0,0,0,gauges.length)
  const updateDirections=dialDirections(gauges,axes)
  const heights=new Float32Array(16)
  for(const [index,gauge] of gauges.entries()){
    axes[index].set(0,0,gauge.radius,gauge.bladeWidth/gauge.radius)
    heights[2*index]=(gauge.needle.position.z+bladeDepth/2-dialFaceDepth)/bladeHeight
    heights[2*index+1]=(gauge.rimDepth-dialFaceDepth)/bladeHeight
  }
  const lamps={value:0}
  const tach=gauges[0],profile=new T.Vector4(tach.tail,tach.shoulder,0,0)
  const paint=needle.color.clone(),light=new T.Color(),warm=new T.Color(0xffddaa)
  needle.toneMapped=false
  if(native)face.webgpuInstrument={kind:'mechanical',data:{axes,heights,shadow,profile,lamps}}
  else face.onBeforeCompile=shader=>{
    shader.uniforms.dialAxes={value:axes}
    shader.uniforms.dialHeights={value:heights}
    shader.uniforms.dialShadow={value:shadow}
    shader.uniforms.tachProfile={value:profile}
    shader.uniforms.dialLamps=lamps
    shader.fragmentShader=`uniform vec4 dialAxes[8];
    uniform vec2 dialHeights[8];
    uniform vec4 dialShadow;
    uniform vec4 tachProfile;
    uniform float dialLamps;
    float bladeMask(vec2 point,vec2 axis,float width,float tail,float shoulder,float blur){
      vec2 local=vec2(dot(point,axis),dot(point,vec2(-axis.y,axis.x)));
      float edge=1.-.71*clamp((local.x-.11)/.80,0.,1.);
      if(local.x<.11)edge=shoulder>0.?(local.x < -shoulder?1.55:1.):mix(1.55,1.,clamp((local.x+tail)/(.11+tail),0.,1.));
      float dist=max(abs(local.y)-edge*width,max(-tail-local.x,local.x-.91));
      return 1.-smoothstep(-blur,blur,dist);
    }
    `+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float dialTile=vMapUv.x*dialShadow.w;
      float dialIndex=min(floor(dialTile),dialShadow.w-1.);
      vec4 pointerAxis=dialAxes[int(dialIndex)];
      vec2 onDial=vec2(dialTile-dialIndex,vMapUv.y)*2.-1.;
      vec2 height=dialHeights[int(dialIndex)];
      vec2 offset=dialShadow.xy/pointerAxis.z;
      vec2 castPoint=onDial-height.x*offset;
      float blur=.008+.52*max(fwidth(onDial.y),fwidth(onDial.x));
      vec2 endShape=dialIndex==0.?tachProfile.xy:vec2(.21,0.);
      float cover=bladeMask(castPoint,pointerAxis.xy,pointerAxis.w,endShape.x,endShape.y,blur);
      if(dialIndex==0.&&dot(tachProfile.zw,tachProfile.zw)>.5){
        vec2 peakPoint=onDial-(1.2/2.3)*offset;
        cover=max(cover,bladeMask(peakPoint,tachProfile.zw,pointerAxis.w,endShape.x,endShape.y,blur));
      }
      cover=max(cover,1.-smoothstep(-blur,blur,length(onDial-(3.9/2.3)*offset)-.141));
      float lip=smoothstep(.94,1.01,length(onDial));
      float castLip=smoothstep(.94,1.02,length(onDial-height.y*offset));
      vec3 paintLight=diffuseColor.rgb;
      diffuseColor.rgb*=(1.-.39*lip)*(1.-dialShadow.z*max(cover,castLip));
      if(dialLamps>0.){
        float rimLight=smoothstep(.26,.93,length(onDial))*(1.-lip);
        float lettering=smoothstep(.02,.19,max(paintLight.r,paintLight.g));
        diffuseColor.rgb+=paintLight*vec3(1.,.88,.6)*dialLamps*lettering*(.21+.46*rimLight);
      }`)
  }
  return (ray,wet,shade,adaptation,illumination,visibleSun)=>{
    lamps.value=backlit?(wet ? .13 : .03)+.23*adaptation:illumination
    const offset=-bladeHeight/Math.max(0.42,ray.z)
    const direct=T.MathUtils.smoothstep(ray.z,0,.58)*(wet ? .16 : 1)*(1-shade)*visibleSun
    shadow.set(ray.x*offset,ray.y*offset,0.49*direct,gauges.length)
    light.setScalar(1).lerp(warm,0.56*adaptation).multiplyScalar((0.91+0.09*direct)*(1-0.39*shade+0.14*adaptation))
    if(backlit){
      // The dial markings and the needle have their own light source. Keep a
      // neutral white point as tunnel light warms the surrounding hardware.
      light.setScalar((wet ? .985 : .934+.066*direct)*(1-.235*shade+.068*adaptation))
    }
    face.color.copy(light);needle.color.copy(paint).multiply(light)
    if(tach.peak){
      profile.z=Math.cos(tach.peak.rotation.z);profile.w=Math.sin(tach.peak.rotation.z)
    }
    updateDirections()
  }
}

function compoundDialLight(gauges,face,native){
  const axes=gauges.map(({radius})=>new T.Vector4(0,0,radius-7,1/(radius-7)))
  const updateDirections=dialDirections(gauges,axes)
  const origins=gauges.map(gauge=>new T.Vector2(gauge.east,416-gauge.down))
  const shadeVector=new T.Vector3(),warm=new T.Color(0xffdfb7)
  if(native)face.webgpuInstrument={kind:'compound',data:{axes,origins,shadeVector}}
  else face.onBeforeCompile=shader=>{
    shader.uniforms.dialAxes={value:axes}
    shader.uniforms.dialOrigins={value:origins}
    shader.uniforms.dialShadow={value:shadeVector}
    shader.fragmentShader='uniform vec4 dialAxes[5];\nuniform vec2 dialOrigins[5];\nuniform vec3 dialShadow;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 pointOnGlass=vMapUv*vec2(1440.,416.);
      vec2 castPoint=pointOnGlass-dialShadow.xy;
      float shadowMask=0.;
      float penumbra=1.2+.39*length(fwidth(pointOnGlass));
      for(int index=0;index<5;index++){
        vec4 axis=dialAxes[index];
        vec2 delta=castPoint-dialOrigins[index];
        float along=dot(delta,axis.xy);
        float edge=abs(dot(delta,vec2(-axis.y,axis.x)))-3.7*(1.-clamp(along*axis.w,0.,1.));
        float blade=max(edge,max(-13.-along,along-axis.z));
        float dist=min(blade,length(delta)-11.5);
        shadowMask=max(shadowMask,1.-smoothstep(-penumbra,penumbra,dist));
      }
      diffuseColor.rgb*=1.-dialShadow.z*shadowMask;`)
  }
  return (ray,wet,shade,adaptation,illumination,visibleSun)=>{
    const direct=T.MathUtils.smoothstep(ray.z,0,0.55)*(wet?0.12:1)*(1-shade)*visibleSun
    const offset=-0.002/0.000321/Math.max(0.36,ray.z)
    shadeVector.set(offset*ray.x,offset*ray.y,0.48*direct)
    face.color.setScalar(1).lerp(warm,0.37*adaptation).multiplyScalar((0.81+0.19*direct)*(1-0.36*shade+0.12*adaptation))
    updateDirections()
  }
}

// Project direct glare onto the roof in car space. The bonnet uses the
// same directional light, so only attenuate reflections inside the cabin.
function dashboardExposure(car,rows,root,cluster){
  // The Senna has glazed roof openings between its rails.
  if(!rows?.[0]?.[0]?.normal||car.id===25)return null
  // roofSamples records two stations at 22% and 78% of each roof rail.
  const [[leftFront,leftRear],[rightFront,rightRear]]=rows
  const leading=(leftFront.along+rightFront.along)*.5
  const trailing=(leftRear.along+rightRear.along)*.5
  const span=(leading-trailing)/.56
  if(!(span>0))return null
  const front=-leading-.22*span-eyeDepth(car),rear=front+span
  const middle=(front+rear)*.5,half=span*.5
  const roof=(leftFront.height+leftRear.height+rightFront.height+rightRear.height)*.25-eyeHeight(car)
  const width=(rightFront.across+rightRear.across-leftFront.across-leftRear.across)/4
  // The 57% transverse sample follows the crown. Stop short of the side
  // glass on rounded canopies and feather the edge across the display.
  const edge=Math.min(car.width*.41,width/.74)
  if(!(roof>0&&edge>0))return null
  const eye=roadEye(car.id),panel=new T.Vector3()
  return (ray,point,spread)=>{
    if(ray.y<=.01)return 1
    // Jesko and Valkyrie mount their display on the steering wheel.
    const origin=point??panel.copy(cluster.position)
    if(!point&&cluster.parent!==root){
      const parent=cluster.parent
      origin.multiply(parent.scale).applyQuaternion(parent.quaternion).add(parent.position)
    }
    const distance=(roof-origin.y)/ray.y
    const x=origin.x+eye+distance*ray.x
    const z=origin.z+distance*ray.z
    const gap=Math.max(Math.abs(x)-edge,Math.abs(z-middle)-half)
    return T.MathUtils.smoothstep(gap,-spread,spread)
  }
}

function cabinLight(root,open,renderer,exposureAt,station){
  const native=renderer?.isWebGPURenderer
  const skyPose=new T.Quaternion(),skyAngles=new T.Euler(0,0,0,'YXZ')
  const sky=new T.HemisphereLight(0xf0f6ff,0x615746,0.63),sun=new T.DirectionalLight(0xfff3d9,1.22)
  const daylight=new T.Color(0xffedcf),overcast=new T.Color(0xdbe6ef),strip=new T.Color(0xffeddb)
  const inverse=new T.Quaternion(),ray=new T.Vector3(-1.4,3,0.56).normalize(),ceiling=new T.Vector3(0,1,0.34).normalize()
  const sampleField=cockpitLightField(station,open)
  const upperSky=sky.color.clone(),lowerSky=sky.groundColor.clone(),dayAmbient=new T.Color(),tunnelAxis=new T.Vector3()
  const column=new T.Vector3(0,-.205,-.443),localBounce=new T.Color()
  const scattering=new T.Color()
  const scatter=gain=>scattering.copy(localBounce).multiplyScalar(gain)
  root.add(sky,sun,sun.target)
  let prior=-1,adaptation=0,dials,dialRadius,illumination=0,classicSwitch=false,reset,player,path,priorWet,priorTunnel
  const instrumentMaterials=new Set(),reflected=new T.Color(0xffffff),warm=new T.Color(0xd3b590),spills=[]
  const source={value:new T.Vector4()},skyLight={value:new T.Color()},cabinBasis={value:new T.Matrix3()}
  const vents=new T.Vector3(0,-.227,-.855)
  let wheel,reflectionProfile,trackSun,field
  const wheelAxis={value:new T.Vector2(1,0)}
  function diffuseLED(lamps){
    lamps.material.toneMapped=false
    if(!lamps.geometry.attributes.color)lensTint(lamps)
    if(!lamps.instanceColor){
      const unlit=new T.Color(0x1e2126)
      for(let index=0;index<lamps.count;index++)lamps.setColorAt(index,unlit)
    }
    lamps.instanceColor.setUsage(T.DynamicDrawUsage)
    const bulb=lamps.geometry.parameters.radius,positions=lamps.instanceMatrix.array
    const center=new T.Vector3(),neighbor=new T.Vector3()
    let reach=4.5*bulb
    for(let index=0;index<lamps.count;index++){
      center.fromArray(positions,16*index+12)
      for(let other=0;other<index;other++){
        neighbor.fromArray(positions,16*other+12)
        reach=Math.min(reach,center.distanceTo(neighbor)-bulb)
      }
    }
    const diameter=2*Math.max(1.5*bulb,reach)
    const lens=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
    lens.defines={USE_UV:1}
    if(native)lens.webgpuInstrument={kind:'glow',data:{radius:1.9*bulb/diameter}}
    else lens.onBeforeCompile=shader=>{
      shader.uniforms.bulbRadius={value:1.9*bulb/diameter}
      shader.fragmentShader='uniform float bulbRadius;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 offset=(vUv-.5)*2.;
        float radiusSq=dot(offset,offset);
        float intensity=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        if(intensity<.08||radiusSq>1.)discard;
        float gap=max(0.,sqrt(radiusSq)-bulbRadius)/(1.-bulbRadius);
        diffuseColor.a*=.65*exp(-4.*gap)*(1.-smoothstep(.72,1.,radiusSq));
        #include <opaque_fragment>`)
    }
    const reflection=new T.InstancedMesh(new T.PlaneGeometry(diameter,diameter),lens,lamps.count)
    reflection.name=lamps.name+'-glow';reflection.position.z=bulb*0.315
    reflection.visible=false
    reflection.instanceMatrix=lamps.instanceMatrix
    lamps.parent.add(reflection);spills.push({lamps,reflection,version:-1,lit:false})
  }
  function displayCover(shader){
    shader.uniforms.screenSun=source
    shader.uniforms.screenSky=skyLight
    shader.uniforms.cabinBasis=cabinBasis
    const axes=`varying vec3 screenView;
      varying vec3 screenNormal;
      #ifdef DIAL_COVER
        varying vec3 fromWheel;
      #endif
    `
    if(reflectionProfile){
      shader.uniforms.wheelAxis=wheelAxis
      shader.uniforms.wheelShape=reflectionProfile.shape
      shader.uniforms.spokeCover=reflectionProfile.cover
      shader.uniforms.spokePorts=reflectionProfile.ports
      shader.uniforms.dialToWheel=reflectionProfile.offset
    }
    shader.vertexShader='uniform mat4 dialToWheel;\n'+shader.vertexShader
    shader.vertexShader=axes+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      screenView=-mvPosition.xyz;
      screenNormal=normalMatrix*normal;
      #ifdef DIAL_COVER
        fromWheel=(dialToWheel*vec4(transformed,1.)).xyz;
      #endif`)
    shader.fragmentShader=axes+`uniform vec4 screenSun;
      uniform vec3 screenSky;
      uniform mat3 cabinBasis;
      uniform vec2 wheelAxis;
      uniform vec4 wheelShape;
      uniform vec2 spokeCover;
      uniform vec4 spokePorts[3];
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 normalGlass=normalize(screenNormal);
      vec3 towardEye=normalize(screenView);
      float incidence=clamp(abs(dot(towardEye,normalGlass)),0.,1.);
      float grazing=1.-incidence;
      float grazing4=grazing*grazing*grazing*grazing;
      float fresnel=.016+.32*grazing4*grazing;
      vec3 reflectedGlass=reflect(-towardEye,normalGlass)*mat3(viewMatrix)*cabinBasis;
      float sideWindow=smoothstep(.19,.69,abs(reflectedGlass.x));
      float daylightGlass=smoothstep(-.16,.48,reflectedGlass.y+.17*sideWindow);
      float specularGlass=pow(clamp(dot(screenSun.xyz,reflectedGlass),0.,1.),108.);
      vec3 sheen=screenSky*(.079+.57*daylightGlass+.21*sideWindow);
      sheen+=vec3(1.,.92,.78)*specularGlass*screenSun.w;
      #ifdef DIAL_COVER
        float windowHeight=reflectedGlass.y+.13*abs(reflectedGlass.x);
        float blurGlass=max(.018,.66*fwidth(windowHeight));
        float band=smoothstep(.15-blurGlass,.15+blurGlass,windowHeight)*(1.-smoothstep(.46-blurGlass,.46+blurGlass,windowHeight));
        float opening=smoothstep(.33,.51,abs(reflectedGlass.x))*(1.-smoothstep(.81,.87,abs(reflectedGlass.x)));
        float frame=1.-smoothstep(.006,.014+blurGlass,abs(windowHeight-.154));
        sheen+=screenSky*opening*(.41*band+.28*frame);
        vec2 crossing=fromWheel.xy-fromWheel.z*reflectedGlass.xy/max(.025,reflectedGlass.z);
        float radius=length(crossing);
        vec2 local=vec2(dot(crossing,wheelAxis),dot(crossing,vec2(-wheelAxis.y,wheelAxis.x)));
        float rimGap=abs(radius-wheelShape.x)-wheelShape.y;
        vec2 alongSpoke=vec2(.996881*abs(local.x)+.078918*local.y,.996881*local.y-.078918*abs(local.x));
        bool lower=local.y<0.&&abs(local.x)<abs(alongSpoke.y);
        if(lower)alongSpoke=vec2(-local.y,local.x);
        float spokeGap=abs(alongSpoke.y)-wheelShape.w;
        #ifdef SPOKE_PORTS
          for(int port=0;port<3;port++){
            vec4 openingShape=spokePorts[port];
            vec2 delta=alongSpoke-vec2(clamp(alongSpoke.x,openingShape.x,openingShape.y),0.);
            float aperture=lower?openingShape.w:openingShape.z;
            if(aperture>0.)spokeGap=max(spokeGap,aperture-length(delta));
          }
          if(spokeCover.x>0.||(lower&&spokePorts[0].w==0.)){
            spokeGap=min(spokeGap,max(spokeCover.x-alongSpoke.x,abs(alongSpoke.y)-spokeCover.y));
          }
        #endif
        float gap=min(rimGap,max(radius-wheelShape.x,min(spokeGap,radius-wheelShape.z)));
        float penumbra=max(.003,.7*fwidth(gap));
        float blocked=(1.-smoothstep(-penumbra,penumbra,gap))*smoothstep(.025,.13,reflectedGlass.z);
        sheen*=1.-.94*blocked;
        fresnel=.043+.41*grazing4;
        diffuseColor.a*=.62+.38*max(grazing,opening*band);
      #else
        // Preserve the dark glass reflection while keeping illuminated glyphs
        // legible through daylight glare, including antialiased stroke edges.
        float ink=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        float lit=smoothstep(.014,.34,ink);
        outgoingLight*=1.+.22*lit*(1.-ink)*screenSky.b;
        fresnel*=1.-.54*lit;
      #endif
      outgoingLight=mix(outgoingLight,sheen,fresnel);
      #include <opaque_fragment>`)
  }
  return {
    displays(panel,hud){
      classicSwitch=!!(panel.lightToggle||panel.lightPull)
      const maps=new Set([panel,panel.slim,panel.console,panel.stopwatch,panel.dials,panel.passenger,panel.lower,panel.tires,panel.wheel,hud].filter(Boolean).map(surface=>surface.map))
      for(const strip of ['shift-lights','marshal-lights','corner-alerts','mechanical-warnings']){
        const lamps=root.getObjectByName(strip)
        if(lamps)diffuseLED(lamps)
      }
      root.traverse(node=>{
        if(node.material?.name==='dial-crystal'){
          wheel=root.getObjectByName('steering-wheel')
          const {radius,slim}=wheel.userData.rim,scale=wheel.scale.x
          node.parent.updateMatrix();node.updateMatrix()
          const offset=new T.Matrix4().makeTranslation(-wheel.position.x,-wheel.position.y,-wheel.position.z)
          offset.multiply(node.parent.matrix).multiply(node.matrix)
          const ports=Array.from({length:3},()=>new T.Vector4(0,0,0,0))
          const layout=wheel.userData.spokePorts
          const shape=new T.Vector4(radius,rimThickness(1,1,slim),wheel.userData.hubRadius??0.049,layout?.halfWidth??0.018).multiplyScalar(scale)
          const cover=new T.Vector2(layout?.gripStart??0,layout?.lowerWidth??0.018).multiplyScalar(scale)
          if(layout?.slot){
            const [start,end,radius]=layout.slot
            ports[0].set(start,end,radius,radius).multiplyScalar(scale)
          }
          layout?.holes?.forEach(([distance,radius],index)=>ports[index].set(distance,distance,radius,layout.switches?0:radius).multiplyScalar(scale))
          reflectionProfile={offset:{value:offset},shape:{value:shape},ports:{value:ports},cover:{value:cover}}
          node.material.defines={DIAL_COVER:1}
          if(layout)node.material.defines.SPOKE_PORTS=1
          if(native)node.material.webgpuInstrument={kind:'crystal',data:{source,skyLight,cabinBasis,wheelAxis,reflectionProfile,hasPorts:!!layout}}
          else node.material.onBeforeCompile=displayCover
        }
        if(panel.dialMap&&node.material?.map===panel.dialMap){
          dialRadius=panel.roadDials?.[0].radius
          dials=panel.roadDials?mechanicalLight(panel.roadDials,node.material,panel.needlePaint,native,true):compoundDialLight(panel.mclarenDials,node.material,native)
          return
        }
        if(!node.material?.isMeshBasicMaterial||!maps.has(node.material.map))return
        if(panel.gauges&&node.material.map===panel.map){
          dialRadius=panel.gauges[0].radius
          dials=mechanicalLight(panel.gauges,node.material,panel.needlePaint,native)
          return
        }
        instrumentMaterials.add(node.material)
        if(node.material.map!==hud?.map&&!node.material.userData.behindCrystal){
          if(native)node.material.webgpuInstrument={kind:'display',data:{source,skyLight,cabinBasis}}
          else node.material.onBeforeCompile=displayCover
        }
      })
    },
    glow(){
      const output=1-0.18*adaptation
      for(const spill of spills){
        const {lamps,reflection}=spill,colors=lamps.instanceColor
        lamps.material.color.setScalar(output)
        if(colors!==reflection.instanceColor||colors?.version!==spill.version){
          reflection.instanceColor=colors;spill.version=colors?.version
          spill.lit=!!colors&&colors.array.some(value=>value>0.08)
        }
        reflection.visible=lamps.visible&&spill.lit
        if(reflection.visible)reflection.material.opacity=0.29+0.17*adaptation
      }
      return output
    },
    orient(scene,vehicle){
      if(vehicle.quaternion)inverse.copy(vehicle.quaternion).invert()
      else inverse.identity()
      field=sampleField(scene,vehicle,inverse)
      trackSun=field.sun
      const offset=scene.userData.sunOffset
      if(offset)ray.copy(offset).normalize().applyQuaternion(inverse)
      else ray.set(-1.4,3,0.56).normalize()
      if(root.parent?.isScene){
        const rotation=root.parent.environmentRotation,pose=vehicle.rotation
        // Three negates the Euler components when sampling the environment.
        // Map each cabin ray through the vehicle pose, then into the track sky.
        if(offset&&pose?.order==='YXZ'){
          const yaw=pose.y-scene.environmentRotation.y
          if(root.quaternion.w===1)rotation.set(-pose.x,-yaw,-pose.z,'YXZ')
          else{
            // Direct lights move with the cabin. Undo its motion in the
            // environment lookup so reflections follow the same light.
            skyPose.setFromEuler(skyAngles.set(pose.x,yaw,pose.z))
            skyPose.multiply(inverse.copy(root.quaternion).invert())
            skyAngles.setFromQuaternion(skyPose)
            rotation.set(-skyAngles.x,-skyAngles.y,-skyAngles.z,'YXZ')
          }
        }else rotation.set(0,-Math.atan2(ray.z,ray.x),0,'YXZ')
      }
    },
    update(sim,rainMaterial,base,cover,bonnet){
      const track=sim.path?.track,wet=sim.settings.wet
      const tunnel=track?.id==='MC'?cover:0
      const shade=tunnel||cover**4*0.64,delta=sim.clock-prior
      const fresh=prior<0||delta<0||delta>0.5||sim.resetSerial!==reset||sim.player!==player||sim.path!==path||wet!==priorWet||delta===0&&tunnel!==priorTunnel
      const illuminate=wet||tunnel>0.28
      if(classicSwitch){
        const target=illuminate?0.12+0.88*tunnel:0
        illumination=fresh?target:T.MathUtils.damp(illumination,target,illuminate?13:9,delta)
      }
      if(fresh)adaptation=tunnel
      else adaptation+=(tunnel-adaptation)*(1-Math.exp(-delta*(tunnel>adaptation?2.1:5.4)))
      prior=sim.clock;reset=sim.resetSerial;player=sim.player
      path=sim.path;priorWet=wet;priorTunnel=tunnel
      const cloud=field?.transmission??1,fill=field?.sky
      const skyGain=fill?.visible===false?0:(fill?.intensity??(wet?1.51:1.16))/(wet?1.51:1.16)
      const exposure=1+.29*adaptation+.064*(1-cloud)*(1-shade)
      const diffuse=(wet?.89:.74)*skyGain*(open?1.16:1)
      const front=1-T.MathUtils.smoothstep(ray.z,-0.33,0.78)
      const visibleSun=exposureAt?.(ray,null,.14)??1
      const atWheel=exposureAt?.(ray,column,.25)??visibleSun
      const aperture=.42*visibleSun+.58*atWheel
      const fullSun=wet?.41:2.78
      // The world has already attenuated its sun for passing clouds.
      const incident=trackSun?.visible===false?0:(trackSun?.intensity??fullSun*cloud)
      const strength=incident/fullSun
      // Diffuse light follows the sky and road on each circuit. Warmer
      // reflected daylight stays below the instrument rail, while the sky
      // lobe moves toward the exposed side glass as the car changes heading.
      dayAmbient.copy(upperSky).lerp(fill?.color??upperSky,open?.72:.54)
      sky.color.copy(dayAmbient).lerp(strip,.72*tunnel)
      sky.groundColor.copy(lowerSky).lerp(fill?.groundColor??lowerSky,open?.74:.32).lerp(warm,.17*tunnel)
      if(field)sky.position.copy(field.skyAxis)
      else sky.position.set(0,1,0)
      const windowLight=(open?.06:.29)*strength*(1-shade)
      sky.position.x+=ray.x*windowLight
      sky.position.z+=open?0:.22
      applyCabinIrradiance(sky,dayAmbient,field?.irradiance,open,shade,diffuse)
      const fixtures=field?.fixtures??0
      if(field?.flux)localBounce.copy(field.spill).multiplyScalar(1.08+.62*shade)
      else localBounce.setScalar(0)
      sky.color.add(localBounce)
      sky.groundColor.add(scatter(.17))
      if(field?.flux)sky.position.addScaledVector(field.direction,1.45)
      sky.position.normalize()
      sky.intensity=(diffuse*(1-shade)+.34*shade)*exposure
      // Reuse the single directional source for the tunnel ceiling. Pooled
      // lamps retain their true lateral separation and the longitudinal fade
      // between mounts without creating a new program for each light count.
      const practical=1-Math.exp(-5*fixtures)
      tunnelAxis.copy(ceiling)
      if(fixtures)tunnelAxis.lerp(field.fixtureAxis,.88*practical).normalize()
      sun.position.copy(ray).lerp(tunnelAxis,tunnel).normalize()
      sun.color.copy(trackSun?.color??(wet?overcast:daylight)).lerp(strip,tunnel)
      if(fixtures)sun.color.lerp(field.fixtureTint,tunnel*practical)
      const direct=(open?2.1:(.71+1.01*front)*(.53+.47*aperture))*(wet?.29:1)*strength
      const ceilingLight=(.39-.14*practical+.69*fixtures/(1+fixtures))*tunnel
      // A weather deck and an actual deck triangle describe the same roof.
      // Bound direct sunlight by the darker visibility, leaving the tunnel
      // fixture pool and cloud-dimmed sun at their measured exposure.
      const outdoor=Math.min(1-shade,field?.irradiance?.visibility??1)
      const cabinDirect=direct*outdoor+ceilingLight
      sun.intensity=cabinDirect*exposure
      if(bonnet){
        // The cabin sun is dimmed when it shines through the rear window.
        // The bonnet and halo are outdoors. Restore the track's incident
        // intensity while retaining shelter, tunnel lighting and adaptation.
        const outside=incident*outdoor+ceilingLight
        bonnet.sunGain.value=cabinDirect>0?outside/cabinDirect:1
      }
      if(base){
        base.tint.color.copy(sun.color).add(scatter(.32))
        vents.x=base.tint.webgpuCockpit.bounds.x
        const throughGlass=exposureAt?.(ray,vents,.31)??1
        base.tint.opacity=(.021*skyGain*(1-.92*shade)+.054*front*throughGlass*strength*outdoor)*(wet?.57:1)
      }
      const displayLevel=(1-.28*adaptation)*(1-.065*shade*(1-tunnel))*(.95+.05*cloud)
      for(const surface of instrumentMaterials)surface.color.setScalar(displayLevel)
      if(wheel)wheelAxis.value.set(Math.cos(wheel.rotation.z),Math.sin(wheel.rotation.z))
      root.updateWorldMatrix(true,false)
      cabinBasis.value.setFromMatrix4(root.matrixWorld)
      if(dials){
        // The lens receives glare over the full panel. The short needle
        // casts its shadow only over one dial, using its real face radius.
        // Standalone instrument previews supply only a direction for the
        // reference light, independent of the vehicle's exterior roof.
        const local=!trackSun?1:dialRadius&&exposureAt?exposureAt(ray,null,dialRadius):visibleSun
        const visibility=shade<1?outdoor/(1-shade):0
        dials(ray,wet,shade,adaptation,illumination,local*strength*visibility)
      }
      const solarGlare=(open?5.8:2.6)*(wet?.07:1)*outdoor*(.08+.92*visibleSun)*strength
      const stripGlare=(open?1.6:.85)*practical*tunnel
      source.value.set(sun.position.x,sun.position.y,sun.position.z,solarGlare+stripGlare)
      skyLight.value.setRGB(.58,.77,1).lerp(dayAmbient,.43).lerp(warm,tunnel)
        .multiplyScalar((open?1.15:.84)*(wet?.72:1)*(1-.88*shade)*skyGain).add(scatter(.29))
      rainMaterial.uniforms.reflectionTint.value.copy(reflected).lerp(dayAmbient,.19).lerp(warm,tunnel)
        .multiplyScalar(1-.26*shade).add(scatter(.38))
      rainMaterial.uniforms.lightDirection.value.copy(sun.position).normalize()
      rainMaterial.uniforms.glintStrength.value=(.22+.76*front)*strength*(1-.86*shade)+.19*(field?.flux??0)
      rainMaterial.uniforms.skyStrength.value=(1-.74*shade)*skyGain
      if(root.parent?.isScene)root.parent.environmentIntensity=(wet?.69:.93)*(1-.77*shade)*exposure*(.83+.17*cloud)
      return illuminate
    }
  }
}

const readoutHalfWidth=0.145,flagInset=readoutHalfWidth+0.01,flagOuterEdge=0.465
const readoutShift={WAIT:'换挡未完成',RETRY:'可重新换挡',MIN:'已是最低挡',MAX:'已是最高挡',HIGH:'目标转速过高',LOW:'目标转速过低',RPM:'转速保护'}
const travelCaption={
  'R…':'挂倒挡中','0%':'倒挡电量耗尽',RLIM:'倒车限速',RMAX:'倒车限速',BRAKE:'倒车制动',BWD:'倒车滑行',ROLL:'车辆后溜',
  REAPPLY:'倒车需松刹再长按',HOLD:'制动保持',GAS:'制动保持剩余',HANDBRAKE:'手刹已拉起',OVERLAP:'油门与制动同时踩下'
}
const wingCaption={'DRS OPEN':'DRS 已开启','DRS READY':'DRS 可用',OPENING:'DRS 开启中',CLOSING:'DRS 关闭中'}
const slideCaption={PUSH:'转向不足',SLIP:'后轮侧滑','←CTR':'正在向左反打','CTR→':'正在向右反打','←AST':'辅助向左修正','AST→':'辅助向右修正'}
const assistCaption={BAS:'辅助制动',LIM:'辅助限制油门',CUT:'辅助切断油门','0%':'驱动电量耗尽'}

function wingLamp(sim){
  const state=drsStatus(sim)
  return state==='DRS OPEN'?0x62ffaa:state?0xffdf74:0x43454b
}

function readoutTravel(sim){
  if(sim.finished||sim.speed>0.035&&!sim.reversing)return ''
  if(reverseRequested(sim))return pedalStatus(sim)
  if(sim.speed< -0.035){
    if(sim.reversing||sim.reverseCoast)return brakeRequest(sim)>0?'BRAKE':'BWD'
    return 'ROLL'
  }
  if(sim.speed===0&&!sim.reversing){
    const status=pedalStatus(sim)
    const drive=driveRequest(sim),brake=brakeRequest(sim)
    if(sim.handTravel>=0.045&&(drive>0.05||brake>0.3))return 'HANDBRAKE'
    if(drive>0.05&&brake>0.05&&status!=='BAS')return 'OVERLAP'
    if(status==='HOLD'&&sim.slopeBrake&&sim.handTravel<0.045&&!drive&&brake>0.29)return 'REAPPLY'
    if(status==='GAS'||status==='HOLD')return status
  }
  return ''
}

function drawAuxiliaryReadout(map,line,caption,tint,progress){
  const ctx=map.image.getContext('2d')
  ctx.clearRect(0,0,map.image.width,map.image.height);ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.shadowColor='#0e2127';ctx.shadowBlur=8
  ctx.strokeStyle='#0e2127bb';ctx.lineWidth=7;ctx.lineJoin='round'
  ctx.font='italic 700 58px Arial'
  ctx.fillStyle='#e2fff9'
  ctx.strokeText(line,192,48,367);ctx.fillText(line,192,48,367)
  if(caption){
    ctx.font='bold 39px Microsoft YaHei, sans-serif';ctx.fillStyle=tint;ctx.lineWidth=5
    ctx.strokeText(caption,192,102,367);ctx.fillText(caption,192,102,367)
    if(progress!==null){
      ctx.shadowBlur=0;ctx.fillStyle='#172b34';ctx.fillRect(78,128,228,6)
      ctx.fillStyle=tint;ctx.fillRect(78,128,228*progress,6)
    }
  }
  map.needsUpdate=true
}

function anchorReadout(screen,side){
  const pane=screen.geometry.parameters,restDepth=-screen.position.z
  const viewport=new T.Vector2()
  screen.frustumCulled=false
  screen.onBeforeRender=(renderer,scene,camera)=>{
    const projection=camera.projectionMatrix.elements
    const inset=Math.min(0.01,Math.max(0,camera.far-camera.near)*0.1)
    const depth=T.MathUtils.clamp(restDepth,camera.near+inset,camera.far-inset)
    const ratio=depth/restDepth
    const width=2*restDepth/projection[0],height=2*restDepth/projection[5]
    renderer.getSize(viewport)
    const minimum=Math.min(side?0.065:0.078,(side?24:32)/Math.max(1,viewport.y))
    const target=Math.max(height*minimum,T.MathUtils.clamp(pane.height,height*(side?0.033:0.043),height*(side?0.05:0.058)))
    const maxWidth=side?flagOuterEdge-flagInset:2*readoutHalfWidth
    const scale=Math.min(target/pane.height,maxWidth*width/(pane.width*screen.scale.x))
    const half=pane.width*screen.scale.x*scale/2
    const across=side*T.MathUtils.clamp(Math.abs(screen.position.x),flagInset*width+half,flagOuterEdge*width-half)
    const down=side?T.MathUtils.clamp(screen.position.y,-0.18*height,-0.05*height):-0.039*height-(screen.scale.y-1)*pane.height*scale/2
    screen.matrixWorld.makeScale(scale*screen.scale.x*ratio,scale*screen.scale.y*ratio,1)
      .setPosition((across+projection[8]*width/2)*ratio,(down+projection[9]*height/2)*ratio,-depth)
      .premultiply(camera.matrixWorld)
  }
}

function marshalDisplay(root,side){
  const signals={yellow:['黄旗','#ffda35'],fullCourse:['全场黄旗','#ffda35'],doubleYellow:['双黄旗','#ffd309'],blue:['蓝旗','#348bff'],green:['绿旗','#5dea83'],chequered:['完赛','#eceff1'],
    nextSlow:['NEXT SLOW','#ffda35'],slow80:['SLOW 80','#ff952c']}
  let screen,previous='',lastRange=null,lastExcess=false
  function prepare(){
    if(screen)return screen
    const map=texture(384,128,()=>{})
    const face=new T.MeshBasicMaterial({map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false})
    screen=add(root,new T.PlaneGeometry(0.105,0.035),face,side*0.306,-0.039,-0.912)
    screen.name='marshal-display';screen.renderOrder=9
    screen.visible=false
    anchorReadout(screen,side)
    return screen
  }
  return {
    prepare,
    get signal(){return previous},
    get excess(){return lastExcess},
    update(sim){
      const flag=sim.trackSignal==='chequered'?'chequered':displayedTrackSignal(sim)
      const signal=Object.hasOwn(signals,flag)?flag:''
      const distance=signal==='nextSlow'?sim.slowZoneDistance?.(sim.progress):null
      const range=Number.isFinite(distance)&&distance>0?Math.ceil(distance/10)*10:null
      const excess=signal==='slow80'&&Math.abs(sim.speed)*3.6>80
      if(signal===previous&&range===lastRange&&excess===lastExcess)return
      previous=signal;lastRange=range;lastExcess=excess
      if(!signal){
        if(screen)screen.visible=false
        return
      }
      const [word,tint]=signals[signal],map=prepare().material.map,ctx=map.image.getContext('2d')
      ctx.clearRect(0,0,384,128);ctx.fillStyle='#061017ee';ctx.fillRect(0,0,384,128)
      screen.scale.x=signal==='nextSlow'||signal==='slow80'?1.23:1
      if(signal==='nextSlow'||signal==='slow80'){
        ctx.fillStyle=tint;ctx.fillRect(4,4,376,120)
        if(excess){ctx.fillStyle='#b70013';ctx.fillRect(11,11,362,106)}
        ctx.fillStyle=excess?'#ffffff':'#0a0e12';ctx.textAlign='center';ctx.textBaseline='middle'
        if(range){
          ctx.font='900 51px Arial, sans-serif'
          ctx.fillText('NEXT',84,40,142);ctx.fillText('SLOW',84,94,142)
          ctx.fillRect(163,16,5,96);ctx.font='900 74px Arial, sans-serif';ctx.fillText(range+' m',274,67,194)
        }else if(excess){
          ctx.strokeStyle='#ffffff';ctx.lineWidth=12
          ctx.beginPath()
          for(const top of [33,66]){
            ctx.moveTo(24,top);ctx.lineTo(47,top+23);ctx.lineTo(70,top)
          }
          ctx.stroke()
          ctx.font='900 76px Arial, sans-serif';ctx.fillText(word,221,68,278)
        }else{
          ctx.font='900 76px Arial, sans-serif';ctx.fillText(word,192,68,344)
        }
        screen.visible=true;map.needsUpdate=true
        return
      }
      ctx.fillStyle=tint;ctx.fillRect(0,0,8,128)
      const flags=signal==='doubleYellow'?2:1
      for(let flag=0;flag<flags;flag++){
        const across=34+flag*25,down=flags===1?34:19+flag*32
        if(flag){ctx.fillStyle='#061017';ctx.fillRect(across-12,down-6,84,56)}
        ctx.fillStyle=tint;ctx.fillRect(across-6,down,5,flags===1?78:62)
        const size=flags===1?15:11
        for(let row=0;row<4;row++)for(let column=0;column<6;column++){
          ctx.fillStyle=signal==='chequered'&&(row+column)%2?'#080c13':tint
          ctx.fillRect(across+column*size,down+row*size,size,size)
        }
      }
      ctx.fillStyle='#f6f9fb';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 63px Microsoft YaHei, sans-serif'
      ctx.fillText(word,251,66,242)
      screen.visible=true;map.needsUpdate=true
    },
    illuminate(output){if(screen?.visible)screen.material.color.setScalar(output)},
    dispose(){screen?.material.map.dispose()}
  }
}

function driverMovement(root,competition,eyeOffset,motion,depth){
  const factor=competition?0.68:1,clamp=T.MathUtils.clamp
  let prior=-1,priorWall=-1,previousHit,shockStart=-1,along=0,across=0,reset,player
  return sim=>{
    const delta=sim.clock-prior
    const wall=performance.now()/1000,wallDelta=priorWall<0?0:wall-priorWall
    const latest=sim.damage?.contact
    const fresh=sim.resetSerial!==reset||sim.player!==player
    const seen=previousHit?.serial??0
    const serial=latest?.serial
    const serialAdvanced=latest!==previousHit&&(!Number.isFinite(serial)||serial>seen)
    const serialRewound=latest!==previousHit&&Number.isFinite(serial)&&serial<=seen
    const longGap=delta>0.25||wallDelta>0.25
    prior=sim.clock;priorWall=wall;reset=sim.resetSerial;player=sim.player
    if(fresh||!sim.started||delta<0){
      previousHit=latest;shockStart=-1
      root.position.set(0,0,0);root.rotation.set(0,0,0);return
    }
    if(motion?.matches||longGap){
      const hitClock=Number.isFinite(latest?.clock)?latest.clock:sim.clock
      const resumedImpact=!motion?.matches&&serialAdvanced&&hitClock>=sim.clock-delta
      if(!resumedImpact)previousHit=latest
      shockStart=-1;along=0;across=0
      const settle=1-Math.exp(-Math.min(Math.max(delta,wallDelta),1/30)*18)
      root.position.multiplyScalar(1-settle)
      root.rotation.x*=1-settle;root.rotation.y*=1-settle;root.rotation.z*=1-settle
      return
    }
    if(!delta)return
    let hit=latest
    if(serialRewound){shockStart=-1;along=0;across=0}
    if(serialAdvanced&&latest?.serial>seen+1&&sim.damage.priorContacts){
      for(const {contact} of sim.damage.priorContacts){
        if(contact.serial>seen&&contact.speed>hit.speed)hit=contact
      }
    }
    if(serialAdvanced&&hit?.speed>3&&sim.impact>0){
      const force=T.MathUtils.smoothstep(hit.speed,3,18)
      const side=clamp(hit.right*2/sim.car.width,-1,1),nose=clamp(hit.forward*2/sim.car.length,-1,1)
      const strength=force/Math.max(1,Math.hypot(side,nose))
      const struck=Math.min(Number.isFinite(hit.clock)?hit.clock:sim.clock,sim.clock)
      if(force>0.16||struck-shockStart>0.19){
        across=side*strength;along=nose*strength;shockStart=struck
      }
    }
    previousHit=latest
    const age=sim.clock-shockStart
    const impulse=shockStart<0||age>0.52?0:Math.sin(age*27)*Math.exp(-age*9.1)
    const side=clamp(sim.lateral/9.81,-1.7,1.7),forward=clamp(sim.accel/9.81,-1.55,1.12)
    const tilt=clamp(sim.roll,-0.065,0.065),pitch=clamp(sim.pitch,-0.042,0.042)
    const travel=clamp(sim.heave+eyeOffset*tilt-depth*pitch,-0.031,0.031)
    const roll=clamp(tilt*0.54+(side*0.006+across*impulse*0.009)*factor,-0.035,0.035)
    const response=1-Math.exp(-delta*10.7),damping=1-Math.exp(-delta*21)
    root.position.x+=((side*0.008-across*impulse*0.033)*factor-root.position.x)*response
    root.position.y+=(travel*0.28-Math.abs(impulse)*0.005*factor-root.position.y)*damping
    root.position.z+=((along*impulse*0.046-forward*0.009)*factor-root.position.z)*response
    root.rotation.x+=(pitch*0.32+along*impulse*0.015*factor-root.rotation.x)*damping
    root.rotation.y+=(clamp(sim.yawRate,-1.4,1.4)*0.012*factor-root.rotation.y)*response
    root.rotation.z+=(roll-root.rotation.z)*response
  }
}

export function cockpit(car,bonnet,renderer){
  const native=renderer?.isWebGPURenderer===true
  const root=new T.Group(),wheel=new T.Group(),cluster=new T.Group()
  let wheelPalette
  const eyeOffset=roadEye(car.id),centerline=-eyeOffset
  const formula=car.type==='F',mp44=car.id===3,lotus=car.id===5,vintage=mp44||lotus,gt3=car.id===33,sport='FGP'.includes(car.type)
  const glassShape=formula?null:windscreenShape(bonnet?.screenSample),pane=cabinWindscreen(root,glassShape)
  const roofPoints=bonnet?.roofPoints?.map(pair=>pair.map(([across,height,depth,right,up,back])=>{
    const {fixed,forward,rear}=bonnet
    const stretch=Math.abs(depth)>fixed?(depth<0?forward:rear):1
    const along=Math.abs(depth)>fixed?Math.sign(-depth)*(fixed+(Math.abs(depth)-fixed)*stretch):-depth
    if(up===undefined)return {along,across,height}
    const ahead=-back/stretch,length=Math.hypot(ahead,up,right)
    return {along,across,height,normal:{forward:ahead/length,right:right/length,up:up/length}}
  }))
  const laFerrari=car.id===28,italia=car.id===34||laFerrari,gtTouring=car.id===60,gtStandard=car.id===61,flatSix=gt3||gtTouring||gtStandard
  const openCabin=formula||!!bonnet?.openTop
  const exposureAt=openCabin?null:dashboardExposure(car,roofPoints,root,cluster)
  const lighting=cabinLight(root,openCabin,renderer,exposureAt,new T.Vector3(eyeOffset,eyeHeight(car)-.16,eyeDepth(car)-.42))
  const ultra=car.id===47,chiron=car.id===27,f1=car.id===31,mx5=car.id===39,nsx=car.id===38,spyder=car.id===29,electric=!car.cyl
  const ep9=car.id===50,nevera=car.id===32,quad=ep9||nevera,taycan=car.id===48,ioniq=car.id===51
  const valkyrie=car.id===23,one=car.id===24,senna=car.id===25,jesko=car.id===26,yoke=valkyrie||one||ep9,hyper=yoke||senna||jesko
  const suv=car.type==='U',urus=car.id===52,cayenne=car.id===53,range=car.id===54
  const rotary=car.id===11,prototype=car.type==='P',modern=prototype&&!rotary
  const grandPrix=formula&&!vintage
  const racer=car.type==='G'||modern,huayra=car.id===30
  const classic=car.type==='C',gt40=car.id===13,berlinetta=car.id===14
  if(classic&&!bonnet?.cap)bonnet={...bonnet,...coachCap(car,[kurzheckProfile,gtfortyProfile,maranelloProfile][car.id-12])}
  if(classic&&!gt40&&!bonnet.mirrors){
    const mount=berlinetta?maranelloMirror:kurzheckMirror
    bonnet={...bonnet,mirrors:{[-1]:mount(-1,bonnet.cap),1:mount(1,bonnet.cap)}}
  }
  const civic=car.id===55,blackwing=car.id===46,manualSport=civic||blackwing
  const cooper=car.id===57,gti=car.id===56,supra=car.id===37,compact=cooper||gti||supra
  const revuelto=car.id===35,nismo=car.id===36,m3=car.id===44,avant=car.id===45
  const fit=car.id===58,cvt=fit||car.id===59,sedan=m3||avant||cvt
  const plaid=car.id===49,mirrorSide=valkyrie?0:Math.sign(eyeOffset)
  const touring=car.type==='G'||car.type==='P',rally=car.type==='R',historic=car.type==='C'||car.id===11
  const analogue=vintage||historic||rally&&car.id!==40,competition=touring||rally
  const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const moveDriver=driverMovement(root,competition||formula,eyeOffset,reducedMotion,eyeDepth(car))
  const marshals=marshalDisplay(root,mirrorSide||-1)
  const rubber=metal(0x17181a,0,0.91),facing=metal(0x2a2b2e,0.07,0.79),black=metal(0x090a0d,0.04,0.61)
  const alloy=metal(0xa3a6ac,0.68,0.34),anodized=metal(0x3e4044,0.61,0.33),carbon=metal(0xffffff,0.18,0.43)
  carbon.map=darkWeave()
  const leather=metal(0x444448,0.04,0.74),grille=metal(0xa7acb3,0.33,0.54)
  leather.map=hideGrain();leather.bumpMap=leather.map;leather.bumpScale=0.0026
  grille.map=perforations()
  rubber.map=leather.map.clone();rubber.map.repeat.set(2,1);rubber.color.set(0x34353b)
  rubber.bumpMap=rubber.map;rubber.bumpScale=0.002
  const panel=instrumentPanel(car),screen=new T.MeshBasicMaterial({map:panel.map,toneMapped:false})
  const closeTrim=flatSix||car.id===34||suv||avant||ultra
  const lining=gt3||gtStandard||mp44||f1?brushedFabric():leather
  if(lining!==leather)panel.suede=lining.map
  const thread=basic(gt3||nsx||civic||gti?0xf23228:gtTouring?0x26282b:gtStandard?0xabaeb0:chiron?0x80bff8:car.color),red=metal(0xd71d17,0.1,0.42),yellow=basic(0xffc622)
  const trim992=flatSix?{lining,rubber,thread,anodized,black,alloy,red,amber:metal(0xd5a451,.57,.3)}:null
  const accentHide=huayra||chiron||laFerrari?leather.clone():null
  if(accentHide){
    accentHide.color.setHex(huayra?0x8b2436:chiron?0xb36b3e:0xb71c15)
    accentHide.roughness=huayra?.67:.59
    thread.color.setHex(huayra?0xa63841:chiron?0xdf9868:0xff4027)
  }
  if(f1){
    lining.color.setHex(0x916c4e);lining.sheenColor.setHex(0xc6ae8e)
    thread.color.setHex(0xab7b52)
    leather.color.setHex(0x4f4843)
  }
  if(gtTouring){
    leather.color.set(0x27292c);leather.roughness=0.57
    anodized.map=brushedAluminum();anodized.bumpMap=anodized.map;anodized.bumpScale=0.00035
    anodized.metalness=0.82;anodized.roughness=0.42
  }
  const letters=new Map(),legends=new Map()
  const print=new T.MeshBasicMaterial({toneMapped:false})
  const tileWidth=224,tileHeight=80,marginX=16,marginY=8
  function drawLegend(ctx,word,tint,background,x,y){
    ctx.fillStyle=background;ctx.fillRect(x-marginX,y-marginY,tileWidth,tileHeight)
    ctx.fillStyle=tint;ctx.font='bold 45px Arial'
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(word,x+96,y+33,179)
  }
  function finishLegends(){
    if(!legends.size)return
    const width=tileWidth,height=legends.size*tileHeight
    print.map=texture(width,height,ctx=>{
      for(const {word,tint,background,x,y} of legends.values())drawLegend(ctx,word,tint,background,x,height-y-64)
    })
    print.map.repeat.set(1/width,1/height)
    letters.set('cabin-legends',print);legends.clear()
  }
  function inscription(parent,word,east,up,south,width,height,tint='#ebedf2',background='#15161b',segments=1){
    const key=[word,tint,background].join('|')
    const face=new T.PlaneGeometry(width,height,segments,Math.max(1,segments/2))
    if(background===null){
      if(!letters.has(key)){
        const map=texture(192,64,ctx=>drawLegend(ctx,word,tint,'transparent',0,0))
        letters.set(key,new T.MeshBasicMaterial({map,toneMapped:false,transparent:true}))
      }
      return add(parent,face,letters.get(key),east,up,south)
    }
    if(!legends.has(key)){
      const x=marginX,y=legends.size*tileHeight+marginY
      legends.set(key,{word,tint,background,x,y})
    }
    const {x,y}=legends.get(key),uv=face.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,x+uv.getX(i)*192,y+uv.getY(i)*64)
    return add(parent,face,print,east,up,south)
  }
  const pad=(parent,mat,east,up,south,width,height,depth,bevel=0.003)=>add(parent,roundedPad(width,height,depth,2,bevel),mat,east,up,south)
  function tube(parent,mat,points,radius){
    const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
    return add(parent,new T.TubeGeometry(curve,Math.max(10,points.length*6),radius,10,false),mat)
  }
  function disc(parent,mat,east,up,south,radius,depth,segments=42){
    const mesh=add(parent,discGeometry(radius,depth,segments),mat,east,up,south)
    mesh.rotation.x=Math.PI/2;return mesh
  }
  function dashSwitch(parent,control,east,up,south,length,tip){
    const stalk=new T.Group();parent.add(stalk);panel[control]=stalk
    stalk.name=control;stalk.position.set(east,up,south)
    disc(stalk,alloy,0,0,length*0.5,0.0026,length)
    add(stalk,new T.SphereGeometry(length>0.021?0.005:0.0034,12,8),tip,0,0,length)
    batch(stalk)
  }
  function columnStalks(fluted=false){
    const legend=texture(384,96,context=>{
      context.strokeStyle='#e2e2db';context.lineWidth=5;context.lineJoin='round';context.lineCap='round'
      context.beginPath();context.moveTo(48,26);context.lineTo(48,70);context.bezierCurveTo(95,70,95,26,48,26)
      for(const row of [31,48,65]){context.moveTo(37,row);context.lineTo(13,row)}
      for(const sign of [-1,1]){
        const tip=143+sign*34
        context.moveTo(143+sign*4,41);context.lineTo(tip-sign*17,41);context.lineTo(tip-sign*17,31)
        context.lineTo(tip,48);context.lineTo(tip-sign*17,65);context.lineTo(tip-sign*17,55);context.lineTo(143+sign*4,55)
      }
      for(const center of [242,337]){
        context.moveTo(center-34,31);context.quadraticCurveTo(center,9,center+34,31);context.lineTo(center+21,64)
        context.quadraticCurveTo(center,56,center-21,64);context.lineTo(center-34,31)
        context.moveTo(center,72);context.lineTo(center+19,38)
      }
      for(const row of [39,49,59]){context.moveTo(195,row);context.lineTo(206,row+5)}
      context.stroke()
    })
    const symbols=new T.MeshBasicMaterial({map:legend,transparent:true,depthWrite:false,toneMapped:false})
    letters.set('column-stalks',symbols)
    if(fluted){
      // Fixed column behind the moving PDK paddles. The relieved lip stays
      // below the LCD speed window, even in the normal seated position.
      const lip=[[.042,-.103],[.049,-.095],[.049,-.084],[.043,-.079],[.042,-.071],[.043,-.063],[.041,-.05],[.035,-.044],[.032,-.042],[.029,-.014]]
      // Flatten only the crown of the shroud. Its lower half still clears
      // the steering shaft. The metal ring follows the same section.
      function relieve(shape,depth){
        const {position}=shape.attributes
        for(let i=0;i<position.count;i++){
          const y=position.getY(i)
          if(y>0)position.setY(i,y*(.69+2.95*(position.getZ(i)+depth+.508)))
        }
        shape.computeVertexNormals()
        return shape
      }
      const shroud=new T.LatheGeometry(lip.map(([r,z])=>new T.Vector2(r,z)),40).rotateX(Math.PI/2)
      add(root,relieve(shroud,-.447),black,0,-.207,-.447)
      add(root,relieve(new T.TorusGeometry(.0418,.0014,6,44),-.508),anodized,0,-.207,-.508)
    }
    for(const side of [-1,1]){
      const stalk=new T.Group();root.add(stalk)
      stalk.name=side<0?'indicator-stalk':'wiper-stalk';stalk.position.set(side*0.036,-0.211,-0.506)
      if(fluted){
        stalk.position.set(side*.034,-.205,-.519)
        const stem=[[0,0,0],[.03*side,.0005,.0004],[.054*side,.007,.003],[.075*side,.01,.008]]
        add(stalk,new T.TubeGeometry(new T.CatmullRomCurve3(stem.map(p=>new T.Vector3(...p))),12,.0066,8),black)
        const segments=[[.0069,.044],[.0096,.055],[.0096,.06],[.0114,.066],[.0116,.101],[.0109,.102],[.0115,.105],[.0117,.125],[.0111,.13],[.0076,.132],[0,.132]]
        const grip=new T.LatheGeometry(segments.map(([r,x])=>new T.Vector2(r,x)),20)
        const basis=add(stalk,grip,rubber,0,.009,.006)
        basis.rotation.z=-side*Math.PI/2
        for(const x of [.06,.103,.126])add(stalk,new T.TorusGeometry(.01145,.00066,5,20),black,side*x,.009,.006).rotation.y=Math.PI/2
        for(let mark=-4;mark<=4;mark++){
          const angle=mark*.32
          add(stalk,new T.BoxGeometry(.015,.0008,.00086),black,side*.115,.009+.01168*Math.sin(angle),.006+.01168*Math.cos(angle)).rotation.x=-angle
        }
        const legend=new T.CylinderGeometry(.01186,.01186,.036,10,1,true,-.52,1.32),uv=legend.attributes.uv
        for(let vertex=0;vertex<uv.count;vertex++)uv.setXY(vertex,(Number(side>0)+1-uv.getY(vertex))/2,uv.getX(vertex))
        add(stalk,legend,symbols,side*.084,.009,.006).rotation.z=Math.PI/2
        if(side>0){batch(stalk);panel.wiperStalk=stalk}
        else{
          stalk.updateMatrix()
          for(const part of [...stalk.children]){part.applyMatrix4(stalk.matrix);root.add(part)}
          root.remove(stalk)
        }
        continue
      }
      tube(stalk,rubber,[[0,0,0],[side*0.023,0.004,0],[side*0.056,0.004,0.005]],0.0061)
      for(const [east,length,radius,material] of [[0.042,0.018,0.009,black],[0.066,0.034,0.011,rubber],[0.084,0.003,0.0115,anodized],[0.103,0.034,0.012,rubber],[0.12,0.003,0.011,black]]){
        add(stalk,new T.CylinderGeometry(radius,radius,length,24),material,side*east,0.004,0.005).rotation.z=Math.PI/2
      }
      const face=new T.CylinderGeometry(0.0123,0.0123,0.069,16,1,true,-0.68,1.36),uv=face.attributes.uv
      for(let index=0;index<uv.count;index++)uv.setXY(index,(Number(side>0)+1-uv.getY(index))/2,uv.getX(index))
      add(stalk,face,symbols,side*0.085,0.004,0.005).rotation.z=Math.PI/2
      batch(stalk)
      if(side>0)panel.wiperStalk=stalk
    }
  }
  const fittedPillars=driverEyes[car.id]?.interior&&glassShape
  const pillarPath=(side,shift)=>{
    if(!fittedPillars)return [[0.74*side+shift*1.19,-0.266,-0.632],[0.64*side+shift*1.11,0.009,-0.552],[0.513*side+shift*1.034,0.284,-0.471],[0.457*side+shift*0.86,0.402,-0.438]]
    const path=[]
    for(const fraction of [0,.17,.35,.54,.72,.87,1]){
      const [x,y,z]=bonnet.screenSample(side,fraction)
      const depth=z< -bonnet.fixed?-bonnet.fixed+(z+bonnet.fixed)*bonnet.forward:z
      path.push([x-eyeOffset+.013*side,y-eyeHeight(car)-.012,depth-eyeDepth(car)+.016])
    }
    return path
  }
  function cabinTrim(){
    function piping(parent,material,points,radius){
      const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)))
      add(parent,new T.TubeGeometry(curve,Math.max(12,points.length-1),radius,6,false),material)
    }
    const arch=across=>{
      const span=Math.abs(across)
      const crown=T.MathUtils.smoothstep(span,0.022,0.161)
      const returnEdge=T.MathUtils.smoothstep(span,0.205,0.268)
      return (flatSix?-0.058:avant||suv?-0.052:ultra?-0.078:-0.072)-crown*(flatSix?0.017:0.006)-returnEdge*0.108
    }
    const lip=across=>-0.554+0.018*(across/0.268)**2
    const profile=[[-0.681,0.003],[-0.582,0],[0,0.001],[0.004,0.007],[0,0.013],[-0.62,0.017],[-0.681,0.015]]
    if(flatSix)profile.push([-0.681,0.003])
    const shell=new T.PlaneGeometry(1,1,48,profile.length-1)
    const {position,uv}=shell.attributes
    for(let index=0;index<position.count;index++){
      const across=(uv.getX(index)-0.5)*0.536
      const [depth,rise]=profile[Math.round(uv.getY(index)*(profile.length-1))]
      position.setXYZ(index,across,arch(across)+rise,depth<0?depth:lip(across)+depth)
      uv.setXY(index,uv.getX(index)*3,uv.getY(index))
    }
    shell.computeVertexNormals();add(root,shell,lining)
    const segments=flatSix?48:32
    const edge=Array.from({length:segments+1},(_,index)=>{
      const across=(index/segments-0.5)*0.536
      return [across,arch(across)+0.002,lip(across)]
    })
    if(flatSix){
      const liner=new T.PlaneGeometry(1,1,segments,2)
      const {position,uv}=liner.attributes
      for(let index=0;index<position.count;index++){
        const across=(uv.getX(index)-.5)*.536,level=uv.getY(index)
        const height=arch(across)+.004
        position.setXYZ(index,across,T.MathUtils.lerp(-.245,height,level),-.657+.014*level)
      }
      liner.computeVertexNormals()
      add(root,liner,black).name='instrument-cowl-liner'
    }
    piping(root,gt3?rubber:range||avant||flatSix?anodized:carbon,edge,0.0032)
    const pull=new T.Group()
    pull.position.set(-0.44,-0.219,-0.455);pull.rotation.y=0.57;pull.updateMatrix()
    const inlay=gt3||urus||ultra||avant?carbon:gtStandard?lining:leather
    pad(pull,inlay,0,0,-0.008,0.17,0.076,0.028,0.012)
    pad(pull,black,0,0,0.006,0.141,0.05,0.009,0.004)
    const strap=flatSix?doorPull992(gt3):new T.PlaneGeometry(1,1,18,3)
    if(!flatSix){
      const {position,uv}=strap.attributes
      for(let i=0;i<position.count;i++){
        const along=uv.getX(i),width=uv.getY(i)-.5,bow=Math.sin(along*Math.PI)
        position.setXYZ(i,(along-.5)*.112,width*.014+.003*bow,.011+.021*bow+.002*(1-4*width*width))
      }
      strap.computeVertexNormals()
    }
    const grip=gt3?metal(0xd71d17,0,0.93):gtTouring?anodized:range?metal(0xd7b78f,0.77,0.3):alloy
    if(gt3){
      grip.bumpMap=lining.map;grip.bumpScale=0.00048
    }
    add(pull,strap,grip)
    for(const side of [-1,1])pad(pull,gt3?anodized:grip,side*0.058,0,0.014,0.013,0.027,0.011,0.004)
    if(flatSix)release992(pull,gt3,trim992)
    const switches=suv||avant||ultra?4:gtStandard||gtTouring?2:0
    const switchAt=index=>0.016+(index-1.5)*0.026
    if(switches){
      pad(pull,leather,0.016,-0.054,-0.009,0.17,0.043,0.043,0.012)
      pad(pull,anodized,0.016,-0.048,0.012,0.12,0.03,0.006,0.003)
      pad(pull,black,0.016,-0.048,0.016,0.115,0.027,0.004,0.002)
      for(let index=0;index<switches;index++){
        const across=switchAt(index)
        const rocker=add(pull,new T.BoxGeometry(0.022,0.018,0.005),rubber,across,-0.048,0.021)
        rocker.rotation.x=-0.25
        add(pull,new T.BoxGeometry(0.019,0.002,0.002),grip,across,-0.055,0.025)
      }
      if(flatSix){
        disc(pull,alloy,0.043,-0.048,0.019,0.013,0.004)
        disc(pull,rubber,0.043,-0.048,0.023,0.0112,0.006)
        pad(pull,anodized,0.043,-0.048,0.0265,0.007,0.018,0.003,0.0015)
        pad(pull,alloy,0.043,-0.041,0.028,0.004,0.0015,0.001,0.00045)
      }
      pad(pull,ultra?yellow:range?grip:alloy,0,0.031,0.006,0.147,0.0016,0.002,0.0006)
    }
    for(const part of [...pull.children]){part.applyMatrix4(pull.matrix);root.add(part)}
    let detail
    return quality=>{
      const visible=quality>=1.5
      if(detail){detail.visible=visible;return}
      if(!visible)return
      detail=new T.Group();detail.name='cabin-trim-detail';root.add(detail)
      if(gt3||gtTouring){
        const seat=gt3BucketSeat({rs:gt3,carbon,lining,strap:gt3?thread:anodized,hardware:alloy})
        detail.add(seat)
        if(gt3)detail.add(gt3FireBottle({red,hardware:alloy,black,lettering:thread}))
      }
      const stitch=range?alloy:ultra?yellow:thread
      if(flatSix){
        const stitches=[],indices=[],mapping=[]
        const path=new T.CurvePath()
        const points=edge.map(point=>new T.Vector3(...point))
        for(let index=0;index<segments;index++)path.add(new T.LineCurve3(points[index],points[index+1]))
        const count=Math.round(path.getLength()/.0068)
        for(let index=0;index<count;index++){
          const first=stitches.length/3
          for(const station of [.16,.84]){
            const ratio=(index+station)/count,point=path.getPoint(ratio)
            const {x:along,y:slope}=path.getTangent(ratio)
            for(const offset of [-1,0,1]){
              stitches.push(point.x-.0007*slope*offset,point.y+.0054+.0007*along*offset,point.z+(offset?.0033:.0046))
              mapping.push(station,(offset+1)*.5)
            }
          }
          for(const corner of [first,first+1])indices.push(corner,corner+3,corner+1,corner+1,corner+3,corner+4)
        }
        const seam=new T.BufferGeometry()
        seam.setAttribute('position',new T.Float32BufferAttribute(stitches,3));seam.setIndex(indices)
        seam.setAttribute('uv',new T.Float32BufferAttribute(mapping,2))
        seam.computeVertexNormals();add(detail,seam,stitch)
      }else piping(detail,stitch,edge.map(([east,up,south])=>[east,up+0.007,south+0.0035]),0.00085)
      for(let index=0;index<switches;index++){
        const across=switchAt(index)
        for(const side of [-1,1]){
          const edge=add(detail,new T.BoxGeometry(0.0007,0.0055,0.0006),alloy,across+side*0.004,-0.047,0.024)
          edge.rotation.x=-0.25;edge.applyMatrix4(pull.matrix)
        }
        const top=add(detail,new T.BoxGeometry(0.0086,0.0007,0.0006),alloy,across,-0.0444,0.0234)
        top.applyMatrix4(pull.matrix)
      }
      if(flatSix&&switches)for(let index=-2;index<=2;index++){
        const angle=index*Math.PI/4
        const tick=add(detail,new T.BoxGeometry(0.0009,0.0026,0.0006),alloy,0.043+0.015*Math.sin(angle),-0.048+0.015*Math.cos(angle),0.0186)
        tick.rotation.z=-angle;tick.applyMatrix4(pull.matrix)
      }
      for(const side of [-1,1]){
        const shift=side===mirrorSide?-side*0.221:0,radius=shift?0.027:0.035
        const seal=pillarPath(side,shift)
        piping(detail,rubber,seal.map(([east,up,south])=>[east+side*radius*0.6,up,south+radius*0.74]),0.003)
        piping(detail,stitch,seal.map(([east,up,south])=>[east-side*radius*0.48,up,south+radius*0.875]),0.00075)
        const bolt=disc(detail,alloy,0,0,0,0.0028,0.0008,flatSix?18:42)
        bolt.position.set(side*0.058,0,0.0196);bolt.applyMatrix4(pull.matrix)
        if(flatSix){
          disc(detail,rubber,side*.058,0,.02004,.00143,.00021,6).applyMatrix4(pull.matrix)
          continue
        }
        const seam=Array.from({length:13},(_,index)=>{
          const along=index/12,bow=Math.sin(along*Math.PI)
          return new T.Vector3((along-0.5)*0.112,side*.006+.003*bow,.0118+bow*.021).applyMatrix4(pull.matrix).toArray()
        })
        piping(detail,anodized,seam,0.00075)
      }
      if(flatSix)add(detail,pullEdges992(gt3),gt3?thread:anodized).applyMatrix4(pull.matrix)
      // The trim budget uses the expanded triangle count.
      batch(detail,false)
    }
  }
  function pointer(name,east,length,tint,up=0){
    const spindle=new T.Group();cluster.add(spindle);spindle.name=name
    spindle.userData.length=length
    spindle.position.set(east,up,0.0065)
    const enamel=new T.MeshBasicMaterial({color:tint,toneMapped:false})
    const tip=add(spindle,new T.ConeGeometry(0.0012,length,8),enamel,length/2,0,0)
    tip.rotation.z=-Math.PI/2
    pad(spindle,enamel,-0.004,0,0,0.009,0.0036,0.0018,0.0007)
    disc(cluster,alloy,east,up,0.0075,0.004,0.002)
    disc(cluster,black,east,up,0.0085,0.0032,0.0015)
    batch(spindle);spindle.userData.enamel=enamel.color;return spindle
  }
  const dialStart=spyder?0.735:car.id===59?0.74:0.75
  const dialAngle=fraction=>-Math.PI*(dialStart+(3-2*dialStart)*T.MathUtils.clamp(fraction,0,1))
  const endurance=prototype?prototypeBody(car):null
  const mirror=rearView(root,formula||hyper?carbon:rubber,black,formula,mirrorSide,car.color,valkyrie,f1,car,endurance,bonnet?.mirrors,native,radianceFormat(renderer))
  const wipers=[],paddles=[],frontWheels=[]
  let innerGlass
  const paddleEdge=range?basic(0xdcbc92):null
  function paddleBlade(paddle,material,side,height,width,length,gauge,lean){
    paddle.userData.blade={height,width,length,gauge,lean}
    const bracket=flatSix||racer||grandPrix
    const bevel=Math.min(gauge*0.4,width*0.17)
    const geometry=bracket?new T.BoxGeometry(width,length,gauge,10,22,4):new RoundedBoxGeometry(width,length,gauge,5,bevel)
    const {position}=geometry.attributes
    const shape=(east,up,depth)=>{
      const station=2*up/length,across=2*east/width
      const neck=paddleWidth(station)
      const edge=side*paddleOffset(station,lean,up)
      return [east*neck+edge,height+up,depth+0.0028*across**2-0.0021*station**2]
    }
    const core=new T.Vector3(width/2-bevel,length/2-bevel,gauge/2-bevel)
    const low=core.clone().negate(),surface=new T.Vector3(),nearest=new T.Vector3()
    for(let index=0;index<position.count;index++){
      surface.fromBufferAttribute(position,index)
      if(bracket){
        nearest.copy(surface).clamp(low,core)
        surface.sub(nearest).setLength(bevel).add(nearest)
      }
      position.setXYZ(index,...shape(surface.x,surface.y,surface.z))
    }
    geometry.computeVertexNormals();add(paddle,geometry,material)
    const pinDepth=bracket?0:-gauge*0.55,pinLength=bracket?.054:width*.87
    const hinge=add(paddle,new T.CylinderGeometry(0.0054,0.0054,pinLength,20),anodized,0,0,pinDepth)
    hinge.rotation.z=Math.PI/2
    for(const direction of [-1,1]){
      const cap=add(paddle,new T.CylinderGeometry(0.0033,0.0033,0.001,12),alloy,(bracket?.0274:width*.44)*direction,0,pinDepth)
      cap.rotation.z=Math.PI/2
      if(bracket){
        const {x:east,y:up,z:depth}=paddle.position
        const lug=add(wheel,roundedPad(.004,.017,.027,1,.002),anodized,east+direction*.0245,up+.0045,depth+.009)
        lug.rotation.x=.28
      }
    }
    if(bracket&&!flatSix){
      const {x:east,y:up,z:depth}=paddle.position
      add(wheel,roundedPad(.061,.017,.009,1,.003),anodized,east-side*.002,up+.002,depth+.022)
    }
    for(let band=0;band<6;band++){
      const level=length*(-0.19+band*0.046)
      const ridge=[-0.31,0,0.31].map(offset=>shape(width*offset,level,gauge/2+0.0005))
      if(bracket)add(paddle,new T.TubeGeometry(new T.CatmullRomCurve3(ridge.map(point=>new T.Vector3(...point))),8,.00059,6),anodized)
      else tube(paddle,anodized,ridge,0.00059)
    }
    const marking=shape(0,length*0.308,gauge/2+0.0017)
    const label=inscription(paddle,side<0?'−':'+',...marking,width*0.69,0.015,undefined,undefined,bracket?8:1)
    if(bracket){
      label.position.set(0,0,0)
      const points=label.geometry.attributes.position
      for(let index=0;index<points.count;index++)points.setXYZ(index,...shape(points.getX(index),length*.308+points.getY(index),gauge*.5+.00021))
    }
  }
  function wiper(east,up,south,length,{direction,startAngle,angleSpan}){
    const arm=new T.Group(),angle=-startAngle
    const sloped=pane!==root,contact=0.008,rubberRadius=0.0014,reach=0.356
    arm.name='wiper-'+wipers.length
    pane.add(arm);arm.position.set(direction*east,up,sloped?-0.978:south);arm.rotation.z=direction*angle;arm.scale.x=direction
    disc(arm,black,0,0,0,0.021,0.012);disc(arm,anodized,0,0,0.007,0.009,0.003)
    tube(arm,black,[[0,0,0.003],[-0.071,0.016,0.004],[-0.243,0.026,0.014],[-0.356,0.019,0.022]],0.006)
    tube(arm,anodized,[[-0.065,0.022,0.004],[-0.235,0.032,0.014],[-0.352,0.025,0.022]],0.0012)
    const blade=Array.from({length:15},(_,index)=>{
      const station=index/7-1
      return [-reach+length*station*0.5,0.011,0.004+0.004*(1-station*station)]
    })
    tube(arm,black,blade,0.0033)
    const lip=0.005
    const profile=[
      [contact-0.0004,lip],[contact+0.0004,lip],[contact+rubberRadius,lip-0.0017],
      [0.0099,lip-0.0017],[0.0099,lip-0.0001],[0.0124,lip-0.0001],
      [0.0124,lip-0.0028],[contact-rubberRadius,lip-0.0028]
    ]
    const section=new T.Shape(profile.map(([height,depth])=>new T.Vector2(-depth,height)))
    const seal=new T.ExtrudeGeometry(section,{depth:length,steps:blade.length-1,bevelEnabled:false})
    seal.rotateY(Math.PI/2)
    add(arm,seal,rubber,-reach-length*0.5,0,0)
    for(const direction of [-1,1]){
      const rail=blade.map(([across,height,depth],index)=>[across,height+direction*0.0038,depth+0.002+0.004*Math.sin(index*Math.PI/14)])
      tube(arm,anodized,rail,0.0011)
      for(const index of [1,4,7,10,13]){
        const [east,up,south]=rail[index]
        pad(arm,black,east,up,(south+blade[index][2])*0.5,0.012,0.0043,south-blade[index][2]+0.003,0.001)
      }
      const bracket=[[-0.356,0.011,0.02],[-0.356+direction*0.082,0.011,0.019],[-0.356+direction*0.128,0.011,0.012]]
      tube(arm,black,bracket,0.0031)
      for(const sign of [-1,1])tube(arm,black,[bracket[2],[-0.356+direction*(0.128+sign*0.057),0.011,0.014],[-0.356+direction*(0.128+sign*0.088),0.011,0.009]],0.0024)
      disc(arm,anodized,-0.356+direction*0.128,0.011,0.016,0.0032,0.002)
    }
    pad(arm,black,-0.355,0.015,0.022,0.063,0.016,0.016)
    pad(arm,rubber,-0.355,0.015,0.031,0.038,0.011,0.004,0.001)
    disc(arm,anodized,-0.355,0.015,0.034,0.0038,0.002)
    const inner=reach-length*0.5,outer=reach+length*0.5
    const parked={start:-angle,end:-angle,startCos:Math.cos(angle),endCos:Math.cos(angle),startSin:-Math.sin(angle),endSin:-Math.sin(angle)}
    batch(arm);wipers.push({arm,angle,angleSpan,length,direction,contact,rubber:rubberRadius,inner,outer,parked,
      innerRadius:Math.hypot(inner,contact),outerRadius:Math.hypot(outer,contact)})
  }
  if(!formula){
    const layout=wiperLayout(car)
    const pivot=pane!==root&&layout.pivots.length===1?0.102:0.154
    wiper(pivot,-0.251,-0.966,0.594,layout)
    if(layout.pivots.length>1)wiper(pane===root?0.826:0.613+0.45*Math.abs(eyeOffset),-0.243,-0.976,0.596,layout)
    if(pane!==root)innerGlass=fitWindscreen(pane,root.getObjectsByProperty('name',f1?'twin-mirror-lens':valkyrie?'valkyrie-monitor':'interior-mirror-lens'),wipers)
    if(prototype||classic||flatSix||bonnet?.cap)panel.bonnet=visibleBonnet(root,car,centerline,black,endurance,bonnet,native)
    if(prototype){
      const surround=new T.Group();root.add(surround);surround.name='endurance-surround'
      surround.position.x=centerline
      const width=car.width/2,top=enduranceHeader(car)
      pad(surround,carbon,0,top+0.093,-0.406,1.27,0.186,0.255,0.047)
      for(const side of [-1,1]){
        const seal=[[0,top,-0.521],[0.278,top-0.006,-0.516],[0.416,top-0.031,-0.488],
          [0.49,top-0.064,-0.443],[0.532,0.047,-0.428],[0.568,-0.065,-0.482],[0.634,-0.224,-0.646]]
        const section=(inset,back)=>seal.map(([east,rise,south])=>[side*(east*(width+(rotary?0.106:0))-inset),rise,south+back])
        const header=section(0,0).slice(0,5).map(point=>new T.Vector3(...point))
        const contour=new T.CatmullRomCurve3(header)
        const lining=new T.PlaneGeometry(1,1,32,6),vertices=lining.attributes.position
        const {uv}=lining.attributes,point=new T.Vector3()
        for(let index=0;index<vertices.count;index++){
          const along=side<0?1-uv.getX(index):uv.getX(index),high=uv.getY(index)
          contour.getPoint(along,point)
          vertices.setXYZ(index,point.x+side*0.094*high*along**4,T.MathUtils.lerp(point.y,top+0.084,high),point.z+(0.07+0.024*along)*high)
          uv.setXY(index,along*3,high)
        }
        lining.computeVertexNormals();add(surround,lining,carbon)
        tube(surround,carbon,section(0,0),0.027)
        tube(surround,rubber,section(0.023,-0.009),0.007)
        tube(surround,anodized,section(0.011,0.025),0.0017)
        const anchors=section(0,0.026)
        for(const index of [2,3,4,5]){
          const [east,rise,south]=anchors[index]
          disc(surround,black,east,rise,south,0.0065,0.002)
          disc(surround,anodized,east,rise,south+0.0014,0.0043,0.002)
        }
      }
      batch(surround)
    }
    if(flatSix){
      panel.stopwatch=instrumentPanel(car,'stopwatch')
      const timer=new T.Group();root.add(timer);timer.position.set(0.399,-0.043,-0.647);timer.rotation.y=-0.19
      pad(timer,leather,0,-0.058,-0.008,0.116,0.126,0.106,0.038)
      disc(timer,leather,0,0,0,0.048,0.081);disc(timer,alloy,0,0,0.039,0.041,0.007)
      disc(timer,black,0,0,0.043,0.039,0.004)
      const {visor,shadow,ring,lip,gasket,supports}=chrono992()
      add(timer,visor,leather);add(timer,shadow,black)
      add(timer,ring,anodized);add(timer,lip,alloy);add(timer,gasket,black)
      for(const support of supports)add(timer,support,leather)
      const reveal=[[.039,.0444],[.03885,.0451],[.037,.0457],[.0361,.04635],[.03565,.04635],[.03558,.0458]]
      add(timer,new T.LatheGeometry(reveal.map(([r,z])=>new T.Vector2(r,z)),72),anodized).rotation.x=Math.PI/2
      add(timer,new T.CircleGeometry(0.036,72),new T.MeshBasicMaterial({map:panel.stopwatch.map,toneMapped:false}),0,0,0.046)
      const seconds=new T.Group();timer.add(seconds);seconds.name='lap-seconds';seconds.position.z=0.047
      const luminous=basic(0xf6f9fb)
      pad(seconds,luminous,0,0.013,0,0.00082,0.039,0.0005,0.00024)
      pad(seconds,anodized,0,-0.005,0.0001,0.0026,0.005,0.0007,0.0003)
      add(seconds,new T.BoxGeometry(.00158,.004,.00036),luminous,0,.0303,.00018)
      disc(timer,alloy,0,0,0.0478,0.0024,0.0008)
      disc(timer,black,0,0,0.0483,0.0018,0.0005)
      panel.sweep=sim=>{
        const time=sim.finished?sim.last:sim.time
        seconds.rotation.z=-Math.PI*(time%60)/30
      }
      batch(seconds)
      batch(timer)
    }
    pad(root,leather,0,-0.398,-0.738,2.6,0.335,0.48,0.07)
    pad(root,black,0,-0.311,-0.675,0.624,0.22,0.091,0.023)
    pad(root,classic?anodized:carbon,0,-0.278,-0.597,0.588,0.072,0.055,0.017)
    pad(root,leather,0,-0.29,-0.561,0.193,0.078,0.137,0.028)
    pad(root,facing,0,-0.311,-0.603,2.47,0.088,0.293,0.03)
    pad(root,classic?rubber:carbon,0,-0.28,-0.62,2.43,0.048,0.204,0.01)
    pad(root,alloy,0,-0.25,-0.557,2.43,0.005,0.049)
    for(const side of [-1,1]){
      if(prototype)continue
      const shift=mirrorSide===side?-side*0.221:0
      const slim=senna||valkyrie
      const pillar=pillarPath(side,shift)
      const backing=fittedPillars?pillar.map(([x,y,z])=>[x+side*.009,y+.003,z-.022]):
        [[0.77*side+shift,-0.335,-0.701],[0.671*side+shift,-0.069,-0.616],[0.493*side+shift*0.84,0.322,-0.516],[0.381*side+shift*0.82,0.458,-0.439]]
      const surround=tube(root,black,backing,slim?.033:shift?.037:mirrorSide?.048:.058)
      if(classic){
        const [east,up,south]=pillar[0]
        pillar.unshift([east+side*0.025,up-0.07,south-0.023])
        pad(root,rubber,east,up+0.015,south,0.138,0.072,0.143,0.025)
        pad(root,anodized,east,up+0.039,south,0.113,0.036,0.112,0.015)
      }
      const post=tube(root,hyper?carbon:lining,pillar,slim?0.024:shift?0.027:mirrorSide?0.035:0.046)
      if(fittedPillars){
        mirror.pillar(side,post);mirror.pillar(side,surround)
        tube(root,rubber,pillar.map(([x,y,z])=>[x+side*.023,y,z+.025]),.006)
      }else if(!shift)tube(root,rubber,[[0.746*side,-0.279,-0.581],[0.651*side,0.013,-0.503],[0.529*side,0.285,-0.427]],0.006)
      if(shift){
        const sill=[[side*0.61,-0.21,-0.635],[side*0.62,-0.216,-0.492],[side*0.612,-0.171,-0.307]]
        tube(root,leather,sill,0.037)
        for(const rise of [0.015,0.021])tube(root,thread,sill.map(([east,up,south])=>[east-side*0.032,up+rise,south]),0.0012)
      }
      tube(root,black,[[0.313*side,-0.236,-0.718],[0.589*side,-0.236,-0.714],[0.893*side,-0.194,-0.62]],0.029)
      if(mx5){
        const vent=side<0?-0.29:0.259
        disc(root,black,vent,-0.19,-0.536,0.046,0.051)
        add(root,new T.TorusGeometry(0.042,0.0038,10,56),alloy,vent,-0.19,-0.51)
        for(let bar=-3;bar<=3;bar++){
          const rise=bar*0.01
          pad(root,anodized,vent,-0.19+rise,-0.509,2*Math.sqrt(0.037**2-rise**2),0.003,0.007,0.001).rotation.x=-0.19
        }
        pad(root,alloy,vent,-0.19,-0.503,0.024,0.007,0.006)
      }else if(f1){
        const fascia=leather.clone();fascia.color.setHex(0xbf743c)
        const support=new T.Group();support.position.set(side*0.468,-0.235,-0.52);support.rotation.y=-side*0.198
        root.add(support)
        pad(support,fascia,0,0,0,0.286,0.12,0.074,0.025)
        pad(support,lining,0,0.052,0.007,0.292,0.066,0.084,0.027)
        for(const across of [-0.063,0.063]){
          pad(support,black,across,-0.002,0.036,0.095,0.043,0.014,0.006)
          for(let bar=-1;bar<=1;bar++)pad(support,rubber,across,bar*0.01-0.003,0.045,0.084,0.003,0.01,0.001).rotation.x=-0.26
          pad(support,anodized,across,0.001,0.051,0.022,0.006,0.005,0.002)
        }
        batch(support)
      }else if(!competition&&!classic&&!civic&&!compact&&!revuelto&&!sedan&&!italia&&!quad&&!huayra&&!chiron){
        const vent=side<0?-0.411:flatSix?0.638:electric||suv?0.612:0.478,width=side<0?0.168:0.081
        pad(root,black,vent,-0.241,-0.541,width+0.018,0.098,0.05,0.022)
        if(flatSix)outlet992(root,side,trim992)
        else for(let bar=0;bar<6;bar++)pad(root,anodized,vent,-0.206-bar*0.01,-0.512,width-0.008,0.004,0.009).rotation.x=-0.23
        pad(root,alloy,vent+0.014,-0.233,-0.507,0.036,0.007,0.008)
      }
      const outboard=flatSix&&side>0||classic&&side<0
      const padCenter=gt40&&side<0?0.825:outboard?0.701:0.626
      pad(root,rubber,padCenter*side,-0.211,-0.462,0.29,0.117,0.13,0.029)
      if(competition||classic)continue
      tube(root,thread,[[0.495*side,-0.195,-0.391],[0.612*side,-0.177,-0.392],[0.745*side,-0.164,-0.392]],0.0013)
      const speaker=new T.Group();root.add(speaker);speaker.name='dash-tweeter'
      speaker.position.set(side*0.558,-0.225,-0.599);speaker.rotation.set(-1.125,-side*0.21,0)
      disc(speaker,black,0,0,0,0.041,0.022)
      disc(speaker,grille,0,0,0.011,0.035,0.004)
      add(speaker,new T.TorusGeometry(0.0354,0.0013,7,64),anodized,0,0,0.012)
      batch(speaker)
    }
    if(classic){
      const chassis=gt40?rubber:anodized
      for(const side of [-1,1]){
        const seal=side===mirrorSide?
          [[0,0.244,-0.552],[0.206,0.233,-0.547],[0.313,0.183,-0.54],[0.362,0.092,-0.559],[0.427,-0.081,-0.609],[0.459,-0.198,-0.649]]:
          [[0,0.244,-0.552],[-0.314,0.233,-0.547],[-0.516,0.183,-0.54],[-0.592,0.092,-0.559],[-0.666,-0.169,-0.636]]
        tube(root,rubber,seal,0.015)
        tube(root,alloy,seal.map(([across,rise,south])=>[across,rise+0.008,south+0.011]),0.002)
      }
      const roof=new T.PlaneGeometry(1,1,48,16),{uv,position}=roof.attributes
      const overhead=(span,depth)=>{
        const flank=Math.abs(span),bow=depth*(2-depth)
        const across=span*(span<0?0.563:0.337)*(1+0.066*bow)
        const edge=0.244-0.009*flank**2-0.064*flank**5
        return [across,edge+bow*(0.042-0.018*flank),-0.552+0.01*flank**2+depth*0.704]
      }
      for(let index=0;index<position.count;index++){
        const span=uv.getX(index)*2-1,depth=uv.getY(index)
        position.setXYZ(index,...overhead(span,depth))
        uv.setXY(index,span*2,depth*3)
      }
      roof.computeVertexNormals();add(root,roof,lining)
      for(const side of [-1,1]){
        const rail=Array.from({length:9},(_,index)=>overhead(side,index/8))
        tube(root,rubber,rail,0.019)
        tube(root,anodized,rail.map(([east,up,south])=>[east-0.012*side,up-0.014,south]),0.0022)
      }
      const switches=new T.Group();root.add(switches)
      switches.position.set(-0.362,-0.174,-0.525);switches.rotation.y=0.24
      pad(switches,chassis,0,0,-0.016,0.254,0.118,0.039,0.007)
      if(car.id===12){
        switches.name='kurzheck-switches'
        switches.position.x=-0.41
        pad(switches,rubber,0,0,0.003,0.246,0.107,0.009,0.004)
        for(const [east,up,label,width] of [[-0.078,0.04,'ZUENDUNG H',0.066],[-0.006,0.04,'ZUENDUNG V',0.066],[-0.096,0,'WISCHER',0.037],[-0.043,0,'BENZINP',0.052],[0.011,0,'LICHT',0.036]]){
          pad(switches,anodized,east,up,0.008,width+0.001,0.011,0.0017,0.0007)
          inscription(switches,label,east,up,0.009,width,0.009,'#fffcec','#202022')
        }
        for(const up of [0.022,-0.019])for(let index=0;index<4;index++){
          const across=-0.096+index*0.036,light=up<0&&index===3
          disc(switches,alloy,across,up,0.009,0.008,0.005)
          disc(switches,black,across,up,0.012,0.005,0.003)
          if(light||up<0&&index===0){
            const name=light?'lightPull':'wiperPull',pull=panel[name]=new T.Group()
            switches.add(pull);pull.name=name;pull.position.set(across,up,0.012)
            disc(pull,alloy,0,0,0.001,0.0027,0.02)
            disc(pull,rubber,0,0,0.014,0.01,0.009)
            for(let ridge=0;ridge<32;ridge++){
              const angle=ridge*Math.PI/16
              add(pull,new T.BoxGeometry(0.0008,0.00094,0.0075),rubber,0.00997*Math.cos(angle),0.00997*Math.sin(angle),0.014).rotation.z=angle
            }
            add(pull,new T.TorusGeometry(0.0084,0.00055,6,24),anodized,0,0,0.0185)
            disc(pull,black,0,0,0.0186,0.0075,0.0005)
            if(light){
              add(pull,new T.TorusGeometry(0.0028,0.00047,6,18,Math.PI),alloy,-0.0003,0,0.0189).rotation.z=Math.PI/2
              add(pull,new T.BoxGeometry(0.00085,0.006,0.0007),alloy,-0.0003,0,0.0189)
              for(const rise of [-0.002,0,0.002])add(pull,new T.BoxGeometry(0.003,0.00065,0.0007),alloy,0.0026,rise,0.0189)
            }else{
              add(pull,new T.TorusGeometry(0.0076,0.00045,6,18,1.3),alloy,0,-0.0043,0.0189).rotation.z=Math.PI/2-0.65
              for(const angle of [-0.65,0.65])add(pull,new T.BoxGeometry(0.00085,0.0076,0.0007),alloy,-0.0038*Math.sin(angle),-0.0043+0.0038*Math.cos(angle),0.0189).rotation.z=angle
              add(pull,new T.BoxGeometry(0.00085,0.006,0.0007),alloy,-0.0007,-0.0008,0.0189).rotation.z=0.25
            }
            batch(pull)
          }else{
            disc(switches,anodized,across,up,0.018,0.0027,0.011)
            disc(switches,rubber,across,up,0.026,0.0057,0.009)
          }
        }
        disc(switches,alloy,0.061,-0.003,0.009,0.019,0.004)
        disc(switches,black,0.061,-0.003,0.021,0.015,0.021)
        for(let notch=0;notch<18;notch++){
          const angle=notch*Math.PI/9
          add(switches,new T.BoxGeometry(0.003,0.003,0.019),anodized,0.061+0.015*Math.cos(angle),-0.003+0.015*Math.sin(angle),0.02).rotation.z=angle
        }
        disc(switches,black,0.106,0.001,0.012,0.01,0.009)
        pad(switches,alloy,0.106,0.001,0.026,0.013,0.002,0.024,0.0006).rotation.z=-0.45
        add(switches,new T.TorusGeometry(0.009,0.00075,6,24),alloy,0.109,-0.008,0.039).rotation.y=0.95
        const tag=new T.Group();tag.name='kurzheck-key-tag';switches.add(tag)
        tag.position.set(0.109,-0.016,0.041);tag.rotation.order='ZXY';tag.rotation.y=0.38
        const slip=new T.Shape(),eyelet=new T.Path()
        slip.moveTo(-0.011,-0.064);slip.lineTo(-0.011,-0.011);slip.lineTo(-0.005,-0.004)
        slip.lineTo(0.005,-0.004);slip.lineTo(0.011,-0.011);slip.lineTo(0.011,-0.064);slip.closePath()
        eyelet.absarc(0,-0.01,0.0025,0,2*Math.PI,true);slip.holes.push(eyelet)
        add(tag,new T.ExtrudeGeometry(slip,{depth:0.00072,bevelSize:0.00015,bevelThickness:0.00015,bevelSegments:1}),metal(0xc19053,0.04,0.69))
        add(tag,new T.TorusGeometry(0.0031,0.0007,8,24),alloy,0,-0.01,0.00068)
        add(tag,new T.TorusGeometry(0.0058,0.00049,6,24),alloy,0,-0.005,0).rotation.y=1.53
        batch(tag);panel.moveTag=keyTagMotion(tag)
      }else if(gt40){
        switches.name='gt40-fuseboard'
        switches.position.set(-0.544,-0.183,-0.518)
        const contacts=metal(0xab875a,0.76,0.35)
        const wire=[red,rubber,metal(0xd8b470,0.12,0.53),metal(0x4b7666,0.09,0.5)]
        pad(switches,anodized,-0.035,0,0.005,0.168,0.099,0.01,0.006)
        const glass=new T.MeshPhysicalMaterial({color:0xa3b0bf,roughness:0.19,opacity:0.21,transparent:true,depthWrite:false})
        glass.name='gt40-fuse-glass'
        pad(switches,glass,-0.035,0,0.023,0.155,0.082,0.026,0.005)
        for(let fuse=0;fuse<8;fuse++){
          const east=-0.098+fuse*0.018
          add(switches,new T.CylinderGeometry(0.0037,0.0037,0.046,14),glass,east,0,0.019)
          tube(switches,alloy,[[east,-0.024,0.019],[east,0,0.021],[east,0.024,0.019]],0.0006)
          for(const sign of [-1,1]){
            add(switches,new T.CylinderGeometry(0.0044,0.0044,0.011,14),contacts,east,sign*0.024,0.019)
            pad(switches,alloy,east,sign*0.029,0.015,0.011,0.009,0.013,0.001)
            disc(switches,contacts,east,sign*0.032,0.021,0.003,0.003)
            add(switches,new T.BoxGeometry(0.005,0.00075,0.0004),black,east,sign*0.032,0.0225).rotation.z=fuse*1.77+sign
            const bundle=fuse<4?-0.071:0.001,offset=(fuse%4-1.5)*0.0033
            const lead=new T.CatmullRomCurve3([
              new T.Vector3(east,sign*0.032,0.014),new T.Vector3(east,sign*0.042,0.014),
              new T.Vector3(bundle+offset,sign*0.053,0.014),new T.Vector3(bundle+offset,sign*0.055,0)
            ])
            add(switches,new T.TubeGeometry(lead,16,0.0014,7),wire[(fuse+(sign<0?1:0))%4])
            add(switches,new T.CylinderGeometry(0.002,0.002,0.006,10),black,east,sign*0.036,0.014)
          }
        }
        for(const sign of [-1,1])for(const across of [-0.071,0.001]){
          pad(switches,rubber,across,sign*0.055,0.005,0.021,0.009,0.006,0.002)
          pad(switches,anodized,across,sign*0.054,0.012,0.016,0.003,0.009,0.0013)
        }
        disc(switches,anodized,0.084,0.008,0.005,0.036,0.01)
        add(switches,new T.TorusGeometry(0.034,0.00068,8,64),alloy,0.084,0.008,0.0102)
        add(switches,new T.TorusGeometry(0.013,0.0013,8,48),alloy,0.084,0.008,0.011)
        add(switches,new T.CylinderGeometry(0.012,0.012,0.005,6),alloy,0.084,0.008,0.013).rotation.x=Math.PI/2
        disc(switches,black,0.084,0.008,0.017,0.009,0.004)
        disc(switches,red,0.084,0.008,0.021,0.007,0.006)
        pad(switches,red,0.084,0.013,0.023,0.007,0.024,0.006,0.002)
        pad(switches,alloy,0.084,0.02,0.026,0.0015,0.008,0.0005,0.0002)
        disc(switches,alloy,0.084,0.008,0.026,0.0035,0.001)
        add(switches,new T.BoxGeometry(0.005,0.0007,0.0003),black,0.084,0.008,0.0265).rotation.z=-0.32
        for(const up of [-0.009,0.025]){
          disc(switches,alloy,0.108,up,0.0104,0.0027,0.0014)
          add(switches,new T.BoxGeometry(0.0037,0.00067,0.0003),black,0.108,up,0.0111).rotation.z=up*84
        }
        for(const [east,up,text] of [[0.084,0.034,'ON'],[0.06,0.013,'OFF'],[0.084,-0.019,'MASTER']]){
          inscription(switches,text,east,up,0.0104,text==='MASTER'?0.037:0.019,0.009)
        }
      }else{
        switches.name='p4-switches'
        switches.position.x=-0.393
        pad(switches,black,0,0,0.004,0.248,0.113,0.004,0.0017)
        for(const [index,label] of ['POMPA','LUCI','TERGI','VENT'].entries()){
          const across=-0.094+index*0.038
          disc(switches,alloy,across,-0.006,0.008,0.011,0.005)
          add(switches,new T.CylinderGeometry(0.0096,0.0096,0.005,6),anodized,across,-0.006,0.012).rotation.x=Math.PI/2
          disc(switches,black,across,-0.006,0.014,0.0062,0.003)
          if(index===1||index===2)dashSwitch(switches,index===1?'lightToggle':'wiperToggle',across,-0.006,0.015,0.026,black)
          else{
            tube(switches,alloy,[[across,-0.006,0.015],[across,index?-0.019:0.008,0.038]],0.0024)
            add(switches,new T.SphereGeometry(0.0046,12,8),black,across,index?-0.019:0.008,0.038)
          }
          inscription(switches,label,across,0.023,0.0062,0.032,0.01,'#e9e1cc','#111213')
        }
        for(let index=-4;index<=4;index++){
          const across=index*0.024
          disc(switches,alloy,across,0.047,0.0067,0.0028,0.0019)
          disc(switches,black,across,0.047,0.0076,0.0008,0.0002)
        }
        disc(switches,alloy,0.077,-0.002,0.007,0.031,0.003)
        disc(switches,rubber,0.077,-0.002,0.012,0.028,0.008)
        add(switches,new T.TorusGeometry(0.027,0.00086,8,48),alloy,0.077,-0.002,0.0158)
        add(switches,new T.TorusGeometry(0.019,0.0011,8,48),alloy,0.077,-0.002,0.016)
        add(switches,new T.CylinderGeometry(0.0182,0.0182,0.005,6),anodized,0.077,-0.002,0.018).rotation.x=Math.PI/2
        disc(switches,red,0.077,-0.002,0.023,0.013,0.01)
        pad(switches,red,0.07,0.008,0.031,0.016,0.044,0.017,0.005).rotation.z=0.61
        pad(switches,alloy,0.062,0.0195,0.0395,0.0021,0.009,0.00056,0.0002).rotation.z=0.61
        disc(switches,black,0.077,-0.002,0.0396,0.0038,0.0008)
        const head=new T.Shape(),groove=Math.asin(0.00052/0.0038)
        head.absarc(0,0,0.0038,groove,Math.PI-groove,false);head.closePath()
        for(const turn of [0,Math.PI]){
          const cap=new T.ExtrudeGeometry(head,{depth:0.00088,bevelSize:0.00012,bevelThickness:0.00012,bevelSegments:1})
          add(switches,cap,alloy,0.077,-0.002,0.04).rotation.z=0.61+turn
        }
        inscription(switches,'BATTERIA',0.048,-0.042,0.0062,0.047,0.01,'#e9e1cc','#111213')
      }
      for(const side of [-1,1])for(const end of [-1,1]){
        const depth=gt40?0.007:berlinetta?0.0078:0.009
        disc(switches,alloy,side*0.116,end*0.047,depth-0.002,0.0038,0.004)
        add(switches,new T.BoxGeometry(0.0056,0.00085,0.00036),black,side*0.116,end*0.047,depth).rotation.z=side*0.94+end*0.48
      }
      batch(switches)
      const gate=new T.Group(),lever=new T.Group()
      root.add(gate);gate.add(lever);gate.position.set(0.315,-0.259,-0.424);gate.rotation.x=0.443
      pad(gate,chassis,0,-0.042,0,0.121,0.084,0.194,0.012)
      gatePlate(gate,car,alloy,black)
      tube(lever,alloy,[[0,0,0],[0,0.097,0]],0.0047)
      const knob=gt40?black:berlinetta?anodized:metal(0xffefd4,0.035,0.42)
      if(car.id===12){
        knob.map=texture(256,128,ctx=>{
          const grain=ctx.createImageData(256,128)
          for(let row=0;row<128;row++)for(let column=0;column<256;column++){
            const angle=column*Math.PI/128,band=row+Math.cos(angle*2)*0.9+Math.sin(angle*3+row*0.08)*0.53
            const layer=Math.floor(band/9)%2,noise=Math.sin(row*0.73+column*127.1)*Math.sin(row*2.3+column*7.81)
            const value=layer*46+Math.sin(band*2.7)*11+noise*9
            grain.data.set([175+value,111+value,59+value*0.85,255],(row*256+column)*4)
          }
          ctx.putImageData(grain,0,0)
        })
        knob.map.userData.owned=true
      }
      if(car.id===12)add(lever,new T.SphereGeometry(0.021,48,27),knob,0,0.103,0)
      else classicShiftCap(lever,car,knob,alloy,letters)
      batch(lever);batch(gate)
      manualShift(panel,gate,lever,1,false)
    }else if(competition){
      const rails=metal(rally?0xe2e1da:0x757f8d,0.43,0.4)
      for(const side of [-1,1]){
        if(prototype){
          tube(root,carbon,[[0.191*side,-0.213,-0.667],[0.339*side,-0.202,-0.637],[0.468*side,-0.182,-0.592],[0.645*side,-0.178,-0.538]].map(([east,up,south])=>[east+centerline,up,south]),0.032)
          continue
        }
        const shift=side===mirrorSide?-side*0.129:0
        const support=[[side*0.604,-0.378,-0.55],[side*0.61,-0.118,-0.579],[side*0.558,0.062,-0.558],[side*0.445,0.254,-0.504],[side*0.407,0.308,-0.423]].map(([east,up,south])=>[east+shift,up,south])
        tube(root,rails,support,0.021)
        tube(root,rubber,support.slice(2,4),0.025)
        tube(root,rails,[[side*0.567+shift,-0.305,-0.555],[side*0.606,-0.135,-0.35],[side*0.613,0.092,-0.12]],0.019)
        tube(root,carbon,[[side*0.167,-0.173,-0.667],[side*0.287,-0.168,-0.647],[side*0.493,-0.15,-0.59],[side*0.59,-0.15,-0.565]],0.035)
      }
      if(!prototype)tube(root,rails,[[-0.462+(mirrorSide<0?0.129:0),0.241,-0.521],[-0.268,0.298,-0.491],[0,0.321,-0.493],[0.268,0.298,-0.491],[0.462-(mirrorSide>0?0.129:0),0.241,-0.521]],0.021)
      if(rally){
        panel.console=instrumentPanel(car,'console')
        const book=new T.Group();root.add(book)
        book.name='rally-roadbook';book.position.set(0.391,-0.153,-0.498);book.rotation.y=-0.183;book.rotation.z=-0.049
        pad(book,black,0,0,-0.015,0.245,0.129,0.023,0.005)
        pad(book,metal(0xb3a995,0,1),0,0,-0.003,0.236,0.118,0.01,0.002)
        add(book,new T.PlaneGeometry(0.232,0.117),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0023)
        pad(book,alloy,0,0.061,0.001,0.066,0.009,0.007)
        for(let loop=0;loop<13;loop++)add(book,new T.TorusGeometry(0.0053,0.0009,6,14),anodized,-0.111,loop*0.00886-0.054,0.0025).rotation.x=Math.PI/2
        batch(book)
        const sequential=car.id===40||car.id===41
        const gate=new T.Group(),lever=new T.Group();root.add(gate);gate.add(lever)
        gate.position.set(sequential?0.307:0.333,sequential?-0.305:-0.33,-0.393);gate.rotation.x=0.28
        pad(gate,sequential?carbon:rubber,0,-0.039,0,0.127,0.088,0.173,0.011)
        pad(gate,anodized,0,0.004,0,0.095,0.009,0.136,0.004)
        for(const end of [-1,1])for(const side of [-1,1]){
          const screw=disc(gate,alloy,side*0.039,0.01,end*0.057,0.0037,0.003);screw.rotation.x=0
        }
        if(sequential)pad(gate,black,0,0.009,0,0.019,0.003,0.092)
        tube(lever,alloy,[[0,0,0],[0,0.103,0]],sequential?0.006:0.005)
        if(sequential){
          pad(lever,black,0,0.103,0,0.03,0.079,0.029,0.013)
          pad(lever,thread,0,0.125,0,0.031,0.005,0.03,0.002)
          inscription(lever,'+',0,0.109,0.015,0.012,0.013)
        }else add(lever,new T.SphereGeometry(0.02,24,16),car.id===42?alloy:black,0,0.103,0)
        batch(lever);batch(gate)
        manualShift(panel,gate,lever,1,true,sequential,sequential?null:shiftBoot(gate,rubber,true))
      }else{
        const unit=new T.Group();root.add(unit)
        const side=rotary?-1:1
        unit.position.set(side*0.367,-0.176,-0.487)
        if(modern){
          const angle=car.id===6?0.36:0.305
          unit.rotation.set(-0.108,-side*angle,0,'YXZ')
          for(const edge of [-1,1]){
            const bracket=add(unit,roundedPad(0.023,0.09,0.065,1,0.004),carbon,edge*0.083,-0.061,-0.04)
            bracket.rotation.x=0.24
          }
        }else unit.rotation.y=-side*0.205
        pad(unit,carbon,0,modern?-.005:0,0,0.222,modern?.164:.154,0.023,0.011)
        const colors=[red,yellow,basic(0x2ae6ad),basic(0x50b4ff)]
        for(const side of [-1,1])for(const end of [-1,1])disc(unit,anodized,side*0.102,end*0.068,0.012,0.003,0.004)
        if(modern){
          panel.console=instrumentPanel(car,'console')
          const display=new T.Group();display.name='endurance-power';unit.add(display)
          display.position.set(0,0.022,0.014)
          pad(display,anodized,0,0,0,0.197,0.106,0.007,0.003)
          pad(display,black,0,0,0.004,0.19,0.102,0.004,0.002)
          screenBezel(display,anodized,0.185,0.0925,0.0065)
          add(display,roundedPad(0.198,0.004,0.020,1,0.001),carbon,0,0.053,0.008).rotation.x=-0.108
          add(display,new T.PlaneGeometry(0.185,0.0925),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0065)
          batch(display)
        }
        for(const [index,word] of ['MAIN','PIT','FUEL','MAP','IGN','RAIN','WIPER','FAN','START','RAD','AUX','LIGHT'].entries()){
          if(modern&&index<8)continue
          const across=index%4*0.05-0.075,level=0.044-Math.floor(index/4)*0.049
          disc(unit,anodized,across,level,0.015,0.016,0.008)
          disc(unit,colors[index%4],across,level,0.02,0.012,0.004)
          disc(unit,index%4?rubber:red,across,level,0.023,0.009,0.005)
          inscription(unit,word,across,level-0.022,0.01168,0.035,0.01)
        }
        batch(unit,true,colorBatch(colors.slice(1)))
        tube(root,rubber,[[side*0.481,-0.212,-0.473],[side*0.517,-0.159,-0.485],[side*0.506,-0.123,-0.541],[side*0.486,-0.149,-0.603]],0.005)
        tube(root,thread,[[side*0.481,-0.221,-0.473],[side*0.525,-0.164,-0.494],[side*0.511,-0.125,-0.531],[side*0.491,-0.149,-0.602]],0.002)
      }
    }else if(suv){
      for(const side of [-1,1]){
        const seam=[[side*0.135,-0.18,-0.705],[side*0.27,-0.174,-0.676],[side*0.446,-0.166,-0.653],[side*0.619,-0.148,-0.572]]
        tube(root,range?leather:carbon,seam,0.034)
        tube(root,range?alloy:thread,seam.map(([east,up,south])=>[east,up+0.005,south+0.034]),0.002)
      }
      panel.console=instrumentPanel(car,'console')
      const stack=new T.Group(),width=range?0.296:cayenne?0.278:0.217,height=width*530/1024
      root.add(stack);stack.position.set(0.337,urus?-0.122:-0.148,-0.466)
      stack.rotation.y=range?-0.107:-0.227;stack.rotation.x=-0.14
      pad(stack,range?alloy:carbon,0,urus?-0.046:0,-0.022,width+0.043,height+(urus?0.137:0.042),0.038,0.013)
      pad(stack,black,0,0,-0.003,width+0.019,height+0.019,0.014,0.006)
      add(stack,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0044)
      if(urus){
        panel.tires=instrumentPanel(car,'tires')
        pad(stack,black,0,-0.107,-0.003,0.213,0.08,0.014,0.006)
        add(stack,new T.PlaneGeometry(0.202,0.065),new T.MeshBasicMaterial({map:panel.tires.map,toneMapped:false}),0,-0.107,0.0044)
        for(const side of [-1,1]){
          const across=side*0.059
          const border=[[-0.051,0],[-0.039,0.016],[0.038,0.016],[0.051,0],[0.039,-0.016],[-0.038,-0.016],[-0.051,0]]
          pad(stack,black,across,0.09,-0.013,0.1,0.031,0.021,0.008)
          tube(stack,alloy,border.map(([east,up])=>[east+across,up+0.09,-0.001]),0.002)
          for(const level of [-1,0,1])pad(stack,anodized,across,0.09+level*0.008,0,0.085,0.002,0.006)
        }
      }else if(cayenne){
        pad(stack,anodized,-0.177,0.008,-0.013,0.043,0.102,0.027,0.011)
        pad(stack,black,-0.177,0.008,0.002,0.037,0.092,0.007)
        pad(stack,alloy,-0.177,0.013,0.018,0.032,0.032,0.04,0.008).rotation.x=-0.182
        inscription(stack,'D',-0.177,-0.023,0.006,0.019,0.014)
      }else{
        pad(stack,leather,0,-0.075,-0.027,0.215,0.096,0.042,0.013)
        for(const side of [-1,1])pad(stack,anodized,side*0.089,-0.093,-0.013,0.009,0.057,0.017)
      }
      batch(stack)
    }else if(ioniq){
      panel.console=instrumentPanel(car,'console')
      const center=new T.Group(),width=12.3*0.0254/Math.hypot(1,0.4)
      center.name='center-console';root.add(center);center.position.set(0.314,-0.135,-0.599)
      pad(root,leather,0.157,-0.136,-0.629,0.668,0.163,0.054,0.018)
      pad(root,anodized,0.157,-0.135,-0.608,0.652,0.145,0.013,0.006)
      pad(root,black,0.157,-0.135,-0.603,0.647,0.14,0.006)
      add(center,new T.PlaneGeometry(width,width*0.4),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}))
      pad(root,black,0.327,-0.231,-0.526,0.321,0.031,0.037,0.006)
      for(let fin=-1;fin<=1;fin++)pad(root,anodized,0.327,-0.231+fin*0.008,-0.507,0.312,0.002,0.009)
      for(const across of [0.247,0.407])pad(root,alloy,across,-0.231,-0.501,0.026,0.006,0.006)
      inscription(root,'△',0.327,-0.231,-0.499,0.019,0.017,'#ff5535')
      batch(center)
    }else if(taycan){
      panel.console=instrumentPanel(car,'console');panel.lower=instrumentPanel(car,'lower')
      for(const [lower,surface] of [[false,panel.console],[true,panel.lower]]){
        const frame=new T.Group(),image=surface.map.image
        const scale=(lower?8.4:10.9)*0.0254/Math.hypot(image.width,image.height)
        const width=image.width*scale,height=image.height*scale
        frame.name=lower?'lower-console':'center-console';root.add(frame)
        frame.position.set(0.372,lower?-0.289:-0.129,lower?-0.457:-0.544)
        frame.rotation.y=-0.076;frame.rotation.x=lower?-0.72:-0.109
        pad(frame,leather,0,0,-0.025,width+0.059,height+0.032,0.044,0.011)
        pad(frame,black,0,0,-0.003,width+0.031,height+0.018,0.009,0.004)
        add(frame,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:surface.map,toneMapped:false}),0,0,0.002)
        for(const side of [-1,1])pad(frame,anodized,side*(width/2+0.017),0,-0.004,0.004,height+0.017,0.011)
        batch(frame)
      }
      pad(root,carbon,0.49,-0.155,-0.592,0.496,0.169,0.056,0.011)
      pad(root,black,0.368,-0.226,-0.534,0.246,0.029,0.038,0.006)
      for(let row=-1;row<=1;row++)pad(root,anodized,0.368,-0.226+row*0.007,-0.515,0.239,0.002,0.007)
    }else if(quad){
      panel.console=instrumentPanel(car,'console');panel.passenger=instrumentPanel(car,'passenger')
      for(const [passenger,surface] of [[false,panel.console],[true,panel.passenger]]){
        const display=new T.Group(),width=passenger?0.208:ep9?0.22:0.236,height=width*surface.map.image.height/surface.map.image.width
        display.name=passenger?'passenger-display':'center-console';root.add(display)
        display.position.set(passenger?0.503:0.306,passenger?-0.117:ep9?-0.193:-0.183,passenger?-0.59:-0.512)
        display.rotation.x=passenger?-0.055:-0.226;display.rotation.y=passenger?-0.054:-0.214
        pad(display,carbon,0,-0.019,-0.03,width+0.047,height+0.069,0.055,0.013)
        pad(display,ep9?anodized:alloy,0,0,-0.006,width+0.023,height+0.021,0.012,0.005)
        pad(display,black,0,0,0,width+0.017,height+0.015,0.006)
        add(display,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:surface.map,toneMapped:false}),0,0,0.0036)
        if(nevera&&!passenger)for(const side of [-1,1]){
          const across=side*0.074
          disc(display,anodized,across,-0.105,0,0.031,0.032)
          disc(display,alloy,across,-0.105,0.017,0.028,0.018)
          disc(display,black,across,-0.105,0.026,0.022,0.006)
          for(let mark=0;mark<36;mark++){
            const angle=mark*Math.PI/18
            pad(display,anodized,across+Math.cos(angle)*0.026,-0.105+Math.sin(angle)*0.026,0.026,0.003,0.001,0.002,0.001).rotation.z=angle
          }
          inscription(display,side<0?'MODE':'TORQUE',across,-0.105,0.03,0.036,0.011)
        }
        batch(display)
      }
      const sweep=[[-0.526,-0.187,-0.502],[-0.266,-0.177,-0.553],[0,-0.197,-0.585],[0.291,-0.21,-0.57],[0.505,-0.17,-0.543],[0.685,-0.153,-0.468]]
      tube(root,carbon,sweep,0.026)
      tube(root,nevera?alloy:thread,sweep.map(([east,up,south])=>[east,up+0.003,south+0.026]),0.0018)
    }else if(electric){
      const lightStrip=ultra?yellow:plaid?anodized:basic(0x70d8ff)
      for(const side of [-1,1]){
        const shape=side===1?[[0.137,-0.193,-0.623],[0.268,-0.194,-0.572],[0.37,-0.179,-0.57]]:[[0.137*side,-0.193,-0.623],[0.268*side,-0.194,-0.572],[0.426*side,-0.179,-0.534],[0.612*side,-0.158,-0.491],[0.679*side,-0.15,-0.405]]
        tube(root,leather,shape,0.023)
        tube(root,lightStrip,shape.map(([east,up,south])=>[east,up+0.003,south+0.023]),0.0018)
        tube(root,alloy,shape.map(([east,up,south])=>[east,up-0.006,south+0.022]),0.0013)
      }
      panel.console=instrumentPanel(car,'console')
      const tablet=new T.Group();root.add(tablet)
      tablet.position.set(plaid?0.399:0.351,plaid?-0.177:-0.175,plaid?-0.535:-0.477);tablet.rotation.y=plaid?-0.206:-0.141;tablet.scale.setScalar(plaid?1.29:0.88)
      tablet.name='center-console'
      if(ultra){
        tablet.scale.setScalar(16.1*0.0254/Math.hypot(0.269,0.1614));tablet.position.set(0.405,-0.176,-0.522)
        tablet.rotation.x=-0.109
        for(let index=-2;index<=2;index++){
          const across=index*0.031
          pad(tablet,carbon,across,-0.101,-0.011,0.029,0.022,0.019,0.006)
          pad(tablet,index===0?red:alloy,across,-0.101,0.001,0.019,0.006,0.011).rotation.x=-0.27
        }
      }
      pad(tablet,anodized,0,0,-0.011,0.283,0.174,0.019,0.008)
      pad(tablet,black,0,0,0,0.281,0.172,0.009,0.004)
      add(tablet,new T.PlaneGeometry(0.269,0.1614),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.005)
      disc(tablet,facing,0,0.083,0.004,0.0016,0.003)
      pad(root,anodized,0.398,-0.283,-0.579,0.173,0.061,0.054)
      batch(tablet)
    }else if(hyper){
      panel.console=instrumentPanel(car,'console')
      const tablet=new T.Group(),width=senna||jesko?0.129:valkyrie?0.176:0.222,height=width*(senna||jesko?800/544:530/1024)
      root.add(tablet);tablet.position.set(senna?0.307:valkyrie?0.291:0.349,senna?-0.177:valkyrie?-0.17:-0.159,senna?-0.466:-0.515)
      if(jesko)tablet.position.set(0.311,-0.184,-0.466)
      tablet.rotation.y=senna?-0.35:-0.223;tablet.rotation.x=-0.1
      pad(tablet,carbon,0,0,-0.018,width+0.032,height+0.033,0.027,0.012)
      pad(tablet,anodized,0,0,-0.006,width+0.021,height+0.023,0.015,0.006)
      pad(tablet,black,0,0,0,width+0.018,height+0.02,0.008,0.004)
      add(tablet,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0045)
      for(const side of [-1,1]){
        const guide=[[0.162*side,-0.208,-0.651],[0.3*side,-0.19,-0.584],[0.44*side,-0.187,-0.559],[0.625*side,-0.178,-0.515]]
        tube(root,carbon,guide,0.023)
        tube(root,thread,guide.map(([east,up,south])=>[east,up+0.009,south+0.021]),0.0016)
      }
      if(one){
        tube(root,carbon,[[-0.522,0.309,-0.48],[-0.275,0.311,-0.534],[0,0.315,-0.585],[0.273,0.311,-0.534],[0.522,0.309,-0.48]],0.036)
        for(let key=0;key<7;key++)pad(tablet,anodized,(key-3)*0.026,-height/2-0.02,-0.002,0.024,0.011,0.013)
      }
      if(jesko){
        panel.stopwatch=instrumentPanel(car,'stopwatch')
        const meter=new T.Group();root.add(meter)
        meter.position.set(0.237,-0.086,-0.641);meter.rotation.y=-0.24
        pad(meter,carbon,0,-0.055,-0.028,0.097,0.121,0.081,0.026)
        disc(meter,anodized,0,0,0,0.046,0.05)
        disc(meter,black,0,0,0.025,0.043,0.004)
        add(meter,new T.CircleGeometry(0.04,64),new T.MeshBasicMaterial({map:panel.stopwatch.map,toneMapped:false}),0,0,0.0275)
        add(meter,new T.TorusGeometry(0.041,0.0018,8,64),alloy,0,0,0.028)
        batch(meter)
        const selector=new T.Group();root.add(selector);selector.name='lst-selector'
        selector.position.set(0.299,-0.352,-0.369);selector.rotation.x=0.29
        pad(selector,carbon,0,-0.026,0,0.115,0.068,0.181,0.019)
        pad(selector,anodized,0,0.009,0,0.078,0.009,0.126,0.004)
        pad(selector,black,0,0.014,0,0.021,0.003,0.091)
        pad(selector,alloy,0,0.054,0,0.014,0.081,0.016,0.005)
        pad(selector,carbon,0,0.103,0,0.033,0.055,0.046,0.015)
        pad(selector,alloy,0,0.088,0,0.035,0.004,0.044,0.002)
        for(const side of [-1,1])for(const end of [-1,1])disc(selector,alloy,side*0.031,0.014,end*0.053,0.0034,0.002).rotation.x=0
        batch(selector)
        for(const side of [-1,1]){
          const vent=side*0.098
          disc(tablet,alloy,vent,0.044,-0.015,0.029,0.034)
          disc(tablet,black,vent,0.044,0,0.026,0.01)
          for(let bar=-2;bar<=2;bar++)pad(tablet,anodized,vent,0.044+bar*0.008,0.005,2*Math.sqrt(0.024**2-(bar*0.008)**2),0.003,0.006)
        }
      }
      if(senna){
        for(const side of [-1,1]){
          disc(tablet,anodized,side*0.049,-0.115,0,0.013,0.016)
          disc(tablet,rubber,side*0.049,-0.115,0.009,0.011,0.005)
        }
        inscription(tablet,'TRACK',0,-0.115,0.008,0.048,0.014,'#ff983f')
      }
      batch(tablet)
    }else if(spyder){
      panel.console=instrumentPanel(car,'console')
      const stack=new T.Group();root.add(stack);stack.position.set(0.333,-0.184,-0.511);stack.rotation.y=-0.23;stack.rotation.x=-0.24
      pad(stack,carbon,0,-0.032,-0.028,0.255,0.218,0.066,0.024)
      pad(stack,black,0,-0.034,0.005,0.222,0.201,0.009,0.004)
      add(stack,new T.PlaneGeometry(0.205,0.056),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0.024,0.0105)
      for(const side of [-1,1]){
        const trim=[[0.115*side,0.051,0.009],[0.115*side,-0.05,0.009],[0.104*side,-0.151,0.025]]
        tube(stack,alloy,trim,0.0035)
        disc(stack,anodized,0.081*side,-0.035,0.014,0.019,0.013)
        disc(stack,rubber,0.081*side,-0.035,0.021,0.016,0.01)
        pad(stack,alloy,0.081*side,-0.024,0.0265,0.002,0.006,0.001)
        const arch=[[0,-0.091,-0.639],[0.138*side,-0.122,-0.634],[0.219*side,-0.154,-0.598],[0.25*side,-0.222,-0.584]]
        tube(root,carbon,arch,0.023)
      }
      for(const [index,name] of ['LIFT','PSM','WING','NAV','CLIM','AUDIO'].entries()){
        const east=(index%3-1)*0.067,level=-0.076-Math.floor(index/3)*0.035
        pad(stack,rubber,east,level,0.011,0.062,0.029,0.005)
        inscription(stack,name,east,level,0.014,0.046,0.012)
      }
      batch(stack)
    }else if(huayra){
      const stack=new T.Group();root.add(stack);stack.name='center-console'
      stack.position.set(.366,-.176,-.553);stack.rotation.set(-.105,-.23,0)
      const satin=metal(0xbfbab1,.76,.23)
      panel.console=instrumentPanel(car,'console')
      const outline=[[.001,-.18],[.027,-.172],[.054,-.154],[.073,-.125],[.097,-.062],[.107,-.013],[.109,.044],[.097,.079],[.075,.103],[.039,.111],[.001,.111]]
      const body=add(stack,new T.LatheGeometry(outline.map(p=>new T.Vector2(...p)),36),carbon,0,0,-.009)
      body.scale.z=.365
      pad(stack,black,0,-.009,.025,.166,.089,.014,.006)
      add(stack,new T.PlaneGeometry(.155,.0802),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,-.009,.0325)
      // Three tapered vanes turn in the open ends of four jet-like nozzles.
      function vent(parent,x,y,z,scale,turn){
        const housing=new T.Group();housing.position.set(x,y,z);housing.scale.setScalar(scale)
        housing.rotation.set(-.085,turn,0)
        const barrel=[[.025,-.042],[.031,-.032],[.032,.003],[.031,.01],[.028,.012],[.026,.01],[.024,-.021]]
        add(housing,new T.LatheGeometry(barrel.map(p=>new T.Vector2(...p)),36),anodized).rotation.x=Math.PI/2
        disc(housing,black,0,0,-.015,.026,.01,32)
        add(housing,new T.TorusGeometry(.029,.001,5,32),satin,0,0,.011)
        for(let i=0;i<3;i++){
          const a=i*Math.PI*2/3
          const blade=add(housing,new T.BoxGeometry(.003,.025,.009),anodized,Math.sin(a)*.014,Math.cos(a)*.014,.004)
          blade.rotation.set(.08,.21,-a,'ZXY')
        }
        disc(housing,alloy,0,0,.007,.004,.009,16)
        housing.updateMatrix()
        for(const piece of [...housing.children]){piece.applyMatrix4(housing.matrix);parent.add(piece)}
      }
      for(const side of [-1,1]){
        vent(stack,.038*side,.081,.028,1,-.09*side)
        const edge=outline.slice(0,-1).map(([x,y])=>[x*side,y,.012])
        tube(stack,accentHide,edge,.0088)
        tube(stack,satin,edge.map(([x,y,z])=>[x*.934,y,z+.005]),.00125)
        const arch=[[0,-.103,-.649],[side*.093,-.075,-.647],[side*.17,-.112,-.639],[side*.21,-.208,-.636]]
        tube(root,carbon,arch,.023)
        tube(root,alloy,arch.map(([east,up,south])=>[east,up-.007,south+.022]),.002)
        const x=side<0?-.299:.646,z=side<0?-.551:-.471
        pad(root,carbon,x,-.181,z-.037,.163,.129,.088,.032)
        vent(root,x,-.108,z,.881,-side*.288)
        const cutout=new T.Shape()
        cutout.moveTo(-side*.03,.029)
        cutout.bezierCurveTo(side*.008,.029,side*.042,.015,side*.042,-.002)
        cutout.bezierCurveTo(side*.042,-.021,side*.009,-.028,-side*.024,-.029)
        cutout.quadraticCurveTo(-side*.034,-.029,-side*.035,-.022)
        cutout.lineTo(-side*.039,.018);cutout.quadraticCurveTo(-side*.039,.028,-side*.03,.029)
        add(root,new T.ShapeGeometry(cutout,9),black,x,-.181,z+.009)
        const points=cutout.getSpacedPoints(36).map(p=>new T.Vector3(p.x,p.y,0));points.pop()
        const lip=new T.CatmullRomCurve3(points,true)
        add(root,new T.TubeGeometry(lip,48,.003,6,true),accentHide,x,-.181,z+.01)
      }
      const buttonRow=add(stack,new T.SphereGeometry(.088,32,12),satin,0,.042,.022)
      buttonRow.scale.set(1,.162,.14)
      for(let i=-3;i<=3;i++){
        const x=i*.022
        disc(stack,anodized,x,.042,.032,.009,.008,18)
        disc(stack,i?black:red,x,.042,.037,.006,.005,16)
      }
      inscription(stack,'△',0,.042,.04,.008,.007,'#fff','#b3201a')
      pad(stack,black,0,-.077,.018,.133,.039,.009,.004)
      for(let i=0;i<8;i++){
        const x=(i-3.5)*.0157
        disc(stack,satin,x,-.068,.024,.006,.009,14)
        disc(stack,black,x,-.068,.03,.004,.004,12)
        const pin=add(stack,new T.CylinderGeometry(.0015,.0027,.016,8),satin,x,-.081,.032)
        pin.rotation.x=-.87
      }
      disc(stack,satin,0,-.124,.018,.023,.009,32)
      disc(stack,anodized,0,-.124,.024,.021,.006,32)
      disc(stack,black,0,-.124,.028,.018,.005,32)
      pad(stack,alloy,0,-.111,.031,.002,.006,.001)
      batch(stack)
      const passenger=new T.Group();passenger.position.set(.54,-.163,-.508);passenger.rotation.y=-.292
      pad(passenger,carbon,0,0,-.025,.203,.159,.086,.031)
      pad(passenger,black,0,.018,.018,.147,.085,.009,.004)
      pad(passenger,facing,0,.018,.022,.14,.078,.005,.002)
      pad(passenger,grille,0,.018,.0246,.128,.067,.001,.0005)
      tube(passenger,anodized,[[-.091,-.034,.017],[-.018,-.037,.019],[.039,-.034,.019],[.097,-.03,.012]],.0018)
      tube(passenger,accentHide,[[-.085,-.074,.014],[-.03,-.075,.018],[.063,-.071,.014],[.098,-.064,.007]],.0035)
      inscription(passenger,'Huayra',-.046,-.05,.019,.061,.014,'#b7ada1',null)
      passenger.updateMatrix()
      for(const piece of [...passenger.children]){piece.applyMatrix4(passenger.matrix);root.add(piece)}
      const shift=new T.Group();root.add(shift);shift.position.set(.338,-.363,-.394)
      pad(shift,accentHide,0,-.058,.034,.181,.094,.342,.037)
      pad(shift,carbon,0,-.022,.043,.113,.028,.272,.012)
      for(const side of [-1,1]){
        const ridge=[[.069*side,-.014,-.073],[.063*side,-.009,-.034],[.061*side,-.01,.068],[.059*side,-.014,.167]]
        tube(shift,black,ridge,.0042)
        tube(shift,thread,ridge.map(([x,y,z])=>[x+side*.006,y-.001,z]),.00085)
      }
      const pivot=add(shift,new T.SphereGeometry(.052,32,16),satin)
      pivot.scale.set(.74,.33,1.26)
      add(shift,new T.CylinderGeometry(.006,.008,.075,20),anodized,0,.042,0)
      add(shift,new T.SphereGeometry(.021,24,16),black,0,.082,0)
      add(shift,new T.TorusGeometry(.019,.001,6,32),satin,0,.089,0).rotation.x=Math.PI/2
      for(const side of [-1,1]){
        tube(shift,anodized,[[.017*side,.014,-.013],[.012*side,.035,-.008],[.006*side,.054,0]],.0022)
        add(shift,new T.SphereGeometry(.004,12,6),black,.016*side,.016,-.012)
      }
      batch(shift)
    }else if(cvt){
      const plate=new T.Group(),outer=fit?0.262:0.238
      plate.name='center-console';root.add(plate)
      plate.position.set(fit?0.325:0.345,fit?-0.176:-0.121,-0.517)
      plate.rotation.y=fit?-0.202:-0.102;plate.rotation.x=-0.17
      panel.console=instrumentPanel(car,'console')
      const image=panel.console.map.image,scale=(fit?7:8)*0.0254/Math.hypot(image.width,image.height)
      const width=image.width*scale,height=image.height*scale
      pad(plate,leather,0,-0.067,-0.057,outer,0.253,0.094,0.017)
      pad(plate,anodized,0,0,-0.012,width+0.044,height+0.034,0.028,0.009)
      pad(plate,black,0,0,0,width+0.039,height+0.03,0.008,0.004)
      add(plate,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0045)
      for(const side of [-1,1]){
        const east=side*(width/2+0.011),vent=fit?0.081:-0.094
        disc(plate,alloy,east,-0.028,0.006,0.008,0.009)
        disc(plate,rubber,east,-0.028,0.013,0.007,0.011)
        for(let row=0;row<3;row++)pad(plate,anodized,east,0.034-row*0.015,0.005,0.012,0.012,0.004)
        pad(plate,black,side*0.058,vent,-0.004,0.1,0.034,0.019,0.007)
        for(let fin=-1;fin<=1;fin++)pad(plate,anodized,side*0.058,vent+fin*0.009,0.005,0.091,0.002,0.009)
        pad(plate,alloy,side*0.058,vent,0.011,0.019,0.004,0.005,0.001)
      }
      for(const index of fit?[-1,0,1]:[-1,1]){
        const east=index*(fit?0.064:0.081),up=fit?-0.099:-0.144
        disc(plate,alloy,east,up,0,0.022,0.023)
        disc(plate,black,east,up,0.013,0.019,0.012)
        pad(plate,alloy,east,up+0.013,0.02,0.002,0.009,0.002,0.001)
      }
      batch(plate)
      const lip=[[-0.556,-0.171,-0.463],[-0.306,-0.19,-0.524],[-0.17,-0.232,-0.566],[0,-0.246,-0.592],[0.17,-0.232,-0.586],[0.271,-0.211,-0.586],[0.533,-0.181,-0.516],[0.68,-0.169,-0.44]]
      tube(root,leather,lip,0.031)
      tube(root,anodized,lip.map(([east,up,south])=>[east,up+0.004,south+0.031]),0.002)
      if(fit)tube(root,rubber,[[-0.544,-0.221,-0.665],[-0.46,0.04,-0.634],[-0.36,0.279,-0.579]],0.016)
    }else if(car.id===34){
      // The passenger-side branch of the 458 dash has a wide, tapered vent
      // below the vertical outlet. Its bright edge wraps into the instrument pod.
      const fascia=leather.clone();fascia.color.setHex(0x3f3b39)
      const saddle=leather.clone();saddle.color.setHex(0x996045)
      const wing=[[.296,-.108,-.584],[.352,-.122,-.576],[.468,-.136,-.558],[.635,-.117,-.495],[.816,-.092,-.462]]
      tube(root,fascia,wing,.046)
      tube(root,anodized,wing.map(([x,y,z])=>[x,y-.038,z+.025]),.005)
      for(const row of [.013,.018])tube(root,thread,wing.map(([x,y,z])=>[x,y-row,z+.046-row*.14]),.00067)
      tube(root,fascia,[[.312,-.221,-.573],[.444,-.231,-.545],[.668,-.208,-.486]],.032)
      tube(root,saddle,[[-.614,-.266,-.362],[-.543,-.265,-.415],[-.458,-.271,-.462],[-.317,-.27,-.497]],.032)
      inscription(root,'458  Italia',.493,-.13,-.495,.102,.021,'#ecece6',null).rotation.y=-.29
      function outlet(x,y,z,angle,span,rise,rake,taper,rows){
        // Form the opening and its tapered blades from the same section at t.
        const point=(u,v,depth)=>new T.Vector3(span*u*(1+v*taper)+v*rake,rise*v,depth)
        const profile=new T.Shape(),radius=.115
        profile.moveTo(-.5+radius,-.5)
        profile.lineTo(.5-radius,-.5);profile.quadraticCurveTo(.5,-.5,.5,-.5+radius)
        profile.lineTo(.5,.5-radius);profile.quadraticCurveTo(.5,.5,.5-radius,.5)
        profile.lineTo(-.5+radius,.5);profile.quadraticCurveTo(-.5,.5,-.5,.5-radius)
        profile.lineTo(-.5,-.5+radius);profile.quadraticCurveTo(-.5,-.5,-.5+radius,-.5)
        const contour=profile.getPoints(5).map(({x,y})=>point(x,y,0))
        const outline=new T.Shape(contour.map(v=>new T.Vector2(v.x,v.y)))
        const pieces=new T.Group();pieces.position.set(x,y,z);pieces.rotation.y=angle
        add(pieces,new T.ExtrudeGeometry(outline,{depth:.039,bevelSize:.005,bevelThickness:.003,bevelSegments:2}),black,0,0,-.042)
        const rim=new T.CatmullRomCurve3(contour.slice(0,-1),true)
        add(pieces,new T.TubeGeometry(rim,52,.00285,6,true),alloy,0,0,.002)
        for(let i=0;i<rows;i++){
          const v=(i+.5)/rows-.5
          const p=point(0,v,.003)
          add(pieces,new T.BoxGeometry(span*(1+v*taper)-.006,.0028,.008),anodized,p.x,p.y,p.z).rotation.x=-.22
        }
        pad(pieces,alloy,.002,0,.009,.021,.005,.006,.0016)
        pieces.updateMatrix()
        for(const child of [...pieces.children]){child.applyMatrix4(pieces.matrix);root.add(child)}
      }
      for(const side of [-1,1]){
        tube(root,fascia,[[side*.203,-.083,-.614],[side*.234,-.103,-.579],[side*.258,-.173,-.557],[side*.272,-.237,-.531]],.037)
        outlet(side*.238,-.136,-.525,-side*.27,.051,.1,-side*.009,-.13,8)
        tube(root,alloy,[[side*.174,-.2,-.564],[side*.208,-.19,-.547],[side*.209,-.136,-.533],[side*.202,-.089,-.541]],.0026)
        const x=.231*side
        disc(root,anodized,x,-.215,-.51,.023,.022)
        disc(root,alloy,x,-.215,-.496,.019,.009)
        disc(root,black,x,-.215,-.489,.016,.007)
        pad(root,alloy,x,-.204,-.484,.0015,.006,.0014,.0006)
      }
      outlet(.323,-.18,-.504,-.254,.104,.051,.018,.25,5)
      pad(root,black,.168,-.221,-.547,.085,.059,.079,.02)
      disc(root,anodized,.168,-.221,-.507,.018,.008,36)
      add(root,new T.TorusGeometry(.014,.0013,6,32),alloy,.168,-.221,-.502)
      disc(root,black,.168,-.221,-.502,.012,.005,32)
      pad(root,alloy,.168,-.221,-.499,.006,.016,.0018,.0007).rotation.z=.31
      pad(root,black,.168,-.221,-.4979,.002,.011,.0007,.0003).rotation.z=.31
      const panelBody=new T.Group();root.add(panelBody);panelBody.name='climate-controls'
      panelBody.position.set(.302,-.263,-.478);panelBody.rotation.set(-.18,-.242,0)
      pad(panelBody,carbon,0,0,-.011,.19,.069,.043,.018)
      pad(panelBody,black,0,0,.009,.18,.054,.008,.004)
      for(let i=-2;i<=2;i++){
        const x=i*.036,r=i%2===0?.017:.01
        disc(panelBody,alloy,x,0,.016,r,.009,24)
        disc(panelBody,anodized,x,0,.022,r-.002,.008,24)
        disc(panelBody,black,x,0,.026,r-.004,.003,24)
        pad(panelBody,alloy,x,r-.005,.028,.0015,.005,.001,.0005)
        if(i%2===0)for(let n=0;n<16;n++){
          const a=n*Math.PI/8
          add(panelBody,new T.BoxGeometry(.001,.00135,.005),anodized,x+r*Math.cos(a),r*Math.sin(a),.016).rotation.z=a
        }
      }
      batch(panelBody)
      const bridge=new T.Group();root.add(bridge);bridge.position.set(.321,-.351,-.393);bridge.rotation.x=-.947
      pad(bridge,leather,0,0,-.025,.15,.244,.061,.024)
      pad(bridge,carbon,0,.014,.003,.129,.183,.016,.008)
      for(const [i,word] of ['R','AUTO','LAUNCH'].entries()){
        const x=(i-1)*.039,y=.048-.009*(i-1)**2
        disc(bridge,alloy,x,y,.014,.017,.008,24);disc(bridge,black,x,y,.019,.0145,.004,24)
        inscription(bridge,word,x,y,.0214,.024,.008)
      }
      pad(bridge,red,0,-.008,.016,.026,.018,.009,.003)
      inscription(bridge,'△',0,-.008,.021,.016,.012,'#fff6ee','#cb1015')
      batch(bridge)
    }else if(laFerrari){
      const bridge=new T.Group();root.add(bridge)
      const panelRail=[[.194,-.204,-.569],[.287,-.204,-.546],[.55,-.178,-.502],[.712,-.17,-.44]]
      tube(root,accentHide,panelRail,.049)
      tube(root,carbon,panelRail.map(([x,y,z])=>[x,y+.059,z-.012]),.021)
      tube(root,alloy,panelRail.map(([x,y,z])=>[x,y+.056,z+.01]),.002)
      tube(root,accentHide,[[-.564,-.229,-.422],[-.37,-.205,-.497],[-.25,-.207,-.54],[-.15,-.215,-.572]],.04)
      inscription(root,'LaFerrari',.46,-.19,-.45,.087,.017,'#ddd6cd',null).rotation.y=-.18
      disc(root,anodized,-.271,-.221,-.503,.022,.02)
      disc(root,black,-.271,-.221,-.491,.019,.011)
      pad(root,alloy,-.271,-.21,-.485,.002,.008,.001)
      for(let i=-2;i<=2;i++){
        const angle=i*.47
        add(root,new T.BoxGeometry(.0012,.0025,.0006),alloy,-.271+.016*Math.sin(angle),-.221+.016*Math.cos(angle),-.4854).rotation.z=-angle
      }
      bridge.position.set(0.31,-0.211,-0.492);bridge.rotation.x=-0.56;bridge.rotation.y=-0.17
      pad(bridge,carbon,0,-0.055,-0.012,0.092,0.228,0.038,0.016)
      pad(bridge,black,0,-0.055,0.009,0.069,0.207,0.009,0.004)
      for(const [index,name] of ['R','AUTO','LAUNCH'].entries()){
        const rise=0.006-index*0.062
        disc(bridge,alloy,0,rise,0.015,0.024,0.008)
        disc(bridge,black,0,rise,0.02,0.021,0.005)
        inscription(bridge,name,0,rise,0.023,0.036,0.012)
      }
      batch(bridge)
      for(const side of [-1,1]){
        const brow=[[0,-.061,-.597],[side*.132,-.066,-.607],[side*.183,-.118,-.58],[side*0.222,-0.213,-0.556],[side*0.332,-0.211,-0.535],[side*0.545,-0.159,-0.451]]
        tube(root,carbon,brow,0.021)
        tube(root,thread,brow.map(([east,up,south])=>[east,up+0.002,south+0.021]),0.0012)
        const pod=new T.Group();root.add(pod);pod.position.set(side*0.241,-0.157,-0.539);pod.rotation.y=-side*0.21
        disc(pod,carbon,0,0,0,0.047,0.059)
        disc(pod,black,0,0,0.029,0.042,0.006)
        add(pod,new T.TorusGeometry(.041,.0025,8,56),anodized,0,0,.033)
        add(pod,new T.TorusGeometry(.038,.0009,6,56),alloy,0,0,.036)
        for(let i=-3;i<=3;i++){
          const a=i*.53
          add(pod,new T.BoxGeometry(.002,.004,.004),black,.041*Math.sin(a),.041*Math.cos(a),.0342).rotation.z=-a
        }
        for(let fin=-3;fin<=3;fin++){
          const rise=fin*0.01
          pad(pod,anodized,0,rise,0.034,2*Math.sqrt(0.037**2-rise**2),0.003,0.007,0.001)
        }
        pad(pod,alloy,0,0,0.039,0.022,0.007,0.006)
        batch(pod)
      }
    }else if(avant){
      panel.console=instrumentPanel(car,'console');panel.lower=instrumentPanel(car,'lower')
      for(const [lower,surface] of [[false,panel.console],[true,panel.lower]]){
        const frame=new T.Group(),image=surface.map.image
        const scale=(lower?8.6:10.1)*0.0254/Math.hypot(image.width,image.height)
        const width=image.width*scale,height=image.height*scale
        frame.name=lower?'lower-console':'center-console';root.add(frame)
        frame.position.set(0.334,lower?-0.273:-0.146,lower?-0.453:-0.495)
        frame.rotation.y=-0.158;frame.rotation.x=lower?-0.442:-0.163
        pad(frame,carbon,0,0,-0.029,width+0.056,height+0.033,0.051,0.012)
        pad(frame,anodized,0,0,-0.005,width+0.023,height+0.021,0.011,0.005)
        pad(frame,black,0,0,0,width+0.018,height+0.016,0.005,0.002)
        add(frame,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:surface.map,toneMapped:false}),0,0,0.003)
        batch(frame)
      }
      for(const [across,width] of [[-0.341,0.18],[0.427,0.512]]){
        pad(root,black,across,-0.065,-0.563,width,0.039,0.047,0.006)
        for(let fin=-1;fin<=1;fin++)pad(root,anodized,across,-0.065+fin*0.009,-0.537,width-0.009,0.002,0.008)
        pad(root,alloy,across,-0.083,-0.535,width-0.004,0.003,0.003)
        for(const side of [-1,1])pad(root,alloy,across+side*width*0.277,-0.065,-0.532,0.022,0.006,0.006)
      }
    }else if(m3){
      const accent=basic(0x3885ec)
      pad(root,carbon,0.069,-0.24,-0.537,1.32,0.095,0.096,0.019)
      pad(root,accent,0.069,-0.197,-0.495,1.285,0.0024,0.006,0.001)
      for(const [across,span] of [[-0.365,0.164],[0.249,0.125],[0.403,0.125]]){
        pad(root,anodized,across,-0.245,-0.481,span+0.009,0.053,0.023,0.008)
        pad(root,black,across,-0.245,-0.473,span,0.045,0.011)
        for(let fin=-2;fin<=2;fin++)pad(root,anodized,across,-0.245+fin*0.008,-0.467,span-0.006,0.002,0.006,0.001)
        pad(root,alloy,across,-0.245,-0.463,0.022,0.006,0.007)
      }
      inscription(root,'△',0.326,-0.245,-0.469,0.018,0.018,'#ff5039')
    }else if(revuelto){
      panel.console=instrumentPanel(car,'console');panel.passenger=instrumentPanel(car,'passenger')
      for(const [passenger,surface] of [[false,panel.console],[true,panel.passenger]]){
        const frame=new T.Group(),ratio=surface.map.image.width/surface.map.image.height
        const height=(passenger?9.1:8.4)*0.0254/Math.hypot(1,ratio),width=height*ratio
        root.add(frame);frame.name=passenger?'passenger-display':'center-console'
        frame.position.set(passenger?0.536:0.329,passenger?-0.131:-0.19,passenger?-0.568:-0.488)
        frame.rotation.y=passenger?-0.061:-0.21;frame.rotation.x=passenger?-0.067:-0.24
        pad(frame,carbon,0,0,-0.028,width+0.043,height+0.036,0.047,0.008)
        pad(frame,anodized,0,0,-0.006,width+0.018,height+0.018,0.009,0.003)
        pad(frame,black,0,0,-0.001,width+0.012,height+0.012,0.005,0.002)
        add(frame,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:surface.map,toneMapped:false}),0,0,0.002)
        if(!passenger){
          for(const side of [-1,1]){
            const strut=[[side*0.069,-0.101,0],[side*0.071,0.086,0],[side*0.113,0.128,-0.055],[side*0.172,0.1,-0.074]]
            tube(frame,anodized,strut,0.006)
            tube(frame,thread,strut.map(([across,rise,depth])=>[across,rise,depth+0.006]),0.0014)
          }
          pad(frame,black,0,0.112,-0.026,0.164,0.039,0.018,0.007)
          for(let fin=-2;fin<=2;fin++)pad(frame,anodized,0,0.112+fin*0.006,-0.015,0.15,0.002,0.005)
        }
        batch(frame)
      }
    }else if(cooper){
      const knit=metal(0xb2b9c4,0,0.88),edge=basic(0x74cbb5)
      knit.map=texture(256,128,ctx=>{
        ctx.fillStyle='#262931';ctx.fillRect(0,0,256,128)
        for(let row=0;row<=16;row++)for(let column=0;column<32;column++){
          const across=column*8,rise=row*8
          ctx.strokeStyle=(row+column)%2?'#656970':'#484f56';ctx.lineWidth=2.5
          ctx.beginPath();ctx.moveTo(across,rise-6);ctx.quadraticCurveTo(across+4,rise+5,across+8,rise-6);ctx.stroke()
        }
      })
      knit.map.wrapS=knit.map.wrapT=T.RepeatWrapping;knit.map.repeat.set(13,3);knit.map.userData.owned=true
      knit.bumpMap=knit.map;knit.bumpScale=0.0012
      pad(root,knit,0.054,-0.247,-0.552,1.51,0.17,0.151,0.052)
      pad(root,edge,0.041,-0.186,-0.484,1.44,0.002,0.005,0.001)
      for(const across of [-0.343,0.579]){
        pad(root,black,across,-0.205,-0.467,0.068,0.111,0.035,0.017)
        for(let fin=-2;fin<=2;fin++)pad(root,anodized,across+fin*0.011,-0.205,-0.448,0.002,0.093,0.009)
        pad(root,alloy,across,-0.205,-0.441,0.058,0.008,0.008)
      }
      pad(root,rubber,0,-0.184,-0.594,0.234,0.047,0.118,0.019)
      pad(root,anodized,0,-0.161,-0.582,0.193,0.007,0.034)
      const glass=new T.MeshBasicMaterial({color:0xa1d5e5,transparent:true,opacity:0.145,depthWrite:false})
      pad(root,glass,0,-0.102,-0.589,0.188,0.122,0.003,0.0015).rotation.x=-0.19
    }else if(flatSix){
      const cloth=gt3?carbon:gtStandard?anodized:metal(0x48494b,0.02,0.94)
      if(gtTouring){
        cloth.map=panel.upholstery=texture(128,128,ctx=>{
          ctx.fillStyle='#3f4245';ctx.fillRect(0,0,128,128)
          for(let row=0;row<32;row++)for(let column=0;column<32;column++){
            const over=((row+column)%4)<2
            ctx.fillStyle=over?'#a5a5a1':'#696b6d'
            ctx.fillRect(column*4,row*4,over?3:4,over?4:3)
            ctx.fillStyle='#c2c3c4';ctx.fillRect(column*4,row*4,over?1:3,over?3:1)
          }
        })
        cloth.map.wrapS=cloth.map.wrapT=T.RepeatWrapping;cloth.map.repeat.set(5,2)
        cloth.bumpMap=cloth.map;cloth.bumpScale=0.001
      }
      const center=new T.Group(),width=10.9*0.0254/Math.hypot(1,530/1024),height=width*530/1024
      panel.console=instrumentPanel(car,'console')
      root.add(center);center.name='center-console';center.position.set(0.386,-0.159,-0.545);center.rotation.y=-0.196
      pad(center,leather,0,-0.055,-0.038,width+0.036,0.265,0.066,0.014)
      pad(center,anodized,0,0,-0.007,width+0.019,height+0.021,0.018,0.006)
      pad(center,black,0,0,0.002,width+0.014,height+0.016,0.006,0.002)
      media992(center,trim992)
      add(center,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0055)
      const ignition=mountIgnition(root,pad,add,black,anodized,alloy,red)
      ignition.userData.offline992='ignition'
      batch(ignition)
      const air=offlineTrim(center,'air'),keys=offlineTrim(center,'keys')
      const leftDial=offlineTrim(center,'leftDial'),rightDial=offlineTrim(center,'rightDial')
      mountConsoleAir(center,pad,black,anodized,alloy,air)
      mountConsoleControls(center,pad,add,black,anodized,alloy,keys,leftDial,rightDial)
      for(const group of [air,keys,leftDial,rightDial])batch(group)
      inscription(center,'△',0,-0.082,0.017,0.021,0.012,'#fd5449')
      batch(center)
      const bridge=new T.Group();bridge.name='pdk-selector';root.add(bridge)
      bridge.position.set(0.332,-0.329,-0.404);bridge.rotation.x=0.35
      pad(bridge,leather,0,-0.032,0,0.172,0.071,0.236,0.024)
      pad(bridge,anodized,0,0,0,.132,.012,.172,.006)
      pad(bridge,lining,0,.002,0,.122,.011,.161,.005)
      selector992(bridge,trim992)
      pdkGrip(bridge,lining,anodized,black,alloy,thread)
      pad(bridge,black,0,-.006,.089,.054,.024,.012,.003)
      inscription(bridge,gt3?'GT3 RS':'GT3',0,-.005,.0954,.04,.012,gtTouring?'#e6e6e2':'#f5da69','#111215')
      batch(bridge)
      const band=[[-0.57,-0.202,-0.47],[-0.311,-0.201,-0.527],[-0.192,-0.226,-0.556],[0,-0.237,-0.575],[0.192,-0.226,-0.556],[0.23,-0.213,-0.565]]
      tube(root,leather,band,0.022);tube(root,anodized,band.map(([east,up,depth])=>[east,up+0.003,depth+0.022]),0.002)
      pad(root,cloth,-0.563,-0.287,-0.451,0.236,0.108,0.068,0.016).rotation.y=0.387
      pad(root,cloth,0.759,-0.237,-0.55,0.427,0.077,0.059,0.013).rotation.y=-0.116
      const brow=[[-0.265,-0.189,-0.604],[-0.178,-0.101,-0.624],[0,-0.075,-0.627],[0.178,-0.101,-0.624],[0.265,-0.189,-0.604]]
      if(!gt3){tube(root,leather,brow,0.017);tube(root,thread,brow.map(([east,up,depth])=>[east,up+0.01,depth+0.013]),0.001)}
    }else if(gti||supra||nismo){
      panel.console=instrumentPanel(car,'console')
      const center=new T.Group(),width=gti?0.226:nismo?0.1771:0.198,height=width*(nismo?540/960:530/1024)
      center.name='center-console'
      root.add(center);center.position.set(gti?0.308:0.367,gti?-0.138:-0.126,-0.535);center.rotation.y=gti?-0.187:-0.251
      pad(center,leather,0,-0.073,-0.039,width+0.055,0.158,0.08,0.023)
      pad(center,anodized,0,0,-0.017,width+0.024,height+0.022,0.033,0.01)
      pad(center,black,0,0,-0.001,width+0.019,height+0.016,0.009,0.004)
      add(center,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.004)
      for(const side of [-1,1]){
        const east=side*0.063
        pad(center,black,east,-0.103,0.002,0.104,0.043,0.019,0.009)
        for(let fin=-2;fin<=2;fin++)pad(center,anodized,east,-0.103+fin*0.008,0.013,0.098,0.002,0.009)
        pad(center,alloy,east,-0.103,0.018,0.021,0.007,0.006)
      }
      inscription(center,'△',0,-0.104,0.012,0.017,0.014,'#ff573d')
      if(nismo){
        for(const side of [-1,1]){
          disc(center,anodized,side*0.105,-0.031,0.012,0.011,0.021)
          disc(center,black,side*0.105,-0.031,0.023,0.009,0.004)
        }
        for(let toggle=-1;toggle<=1;toggle++){
          const east=toggle*0.052
          pad(center,black,east,-0.148,0.012,0.043,0.038,0.022)
          pad(center,alloy,east,-0.151,0.029,0.029,0.012,0.014).rotation.x=0.34
          inscription(center,'R',east,-0.137,0.024,0.021,0.012,'#f43b33')
        }
      }
      batch(center)
      const trim=nismo?
        [[-0.571,-0.17,-0.456],[-0.311,-0.178,-0.508],[-0.17,-0.228,-0.527],[0,-0.236,-0.551],[0.17,-0.228,-0.527],[0.274,-0.187,-0.507],[0.473,-0.18,-0.49],[0.627,-0.164,-0.474]]:
        [[-0.571,-0.17,-0.456],[-0.311,-0.178,-0.508],[0,-0.187,-0.551],[0.223,-0.183,-0.521],[0.473,-0.18,-0.49],[0.627,-0.164,-0.474]]
      tube(root,leather,trim,0.021)
      tube(root,gti?thread:alloy,trim.map(([across,rise,depth])=>[across,rise+0.002,depth+0.021]),0.0019)
    }else if(f1||mx5||nsx||manualSport){
      if(manualSport){
        panel.console=instrumentPanel(car,'console')
        const center=new T.Group(),width=civic?0.203:0.226,height=width*530/1024
        center.name='center-console'
        root.add(center);center.position.set(0.36,civic?-0.122:-0.144,-0.527);center.rotation.y=-0.247
        pad(center,leather,0,-0.046,-0.043,width+0.043,height+0.106,0.059,0.019)
        pad(center,anodized,0,0,-0.009,width+0.022,height+0.023,0.017,0.008)
        pad(center,black,0,0,0,width+0.017,height+0.018,0.006)
        add(center,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0035)
        if(civic){
          for(const [east,span] of [[-0.359,0.195],[0.457,0.517]]){
            pad(root,black,east,-0.206,-0.501,span,0.045,0.022,0.006)
            pad(root,grille,east,-0.206,-0.489,span-0.008,0.038,0.004)
            for(const side of [-1,1])pad(root,alloy,east,-0.206+side*0.021,-0.486,span,0.003,0.005)
            for(const side of [-1,1])pad(root,anodized,east+side*span*0.28,-0.205,-0.476,0.013,0.025,0.034)
          }
          pad(root,red,0.352,-0.205,-0.482,0.027,0.021,0.011)
        }else{
          for(let button=0;button<7;button++)pad(center,anodized,(button-3)*0.026,-0.082,0.002,0.023,0.012,0.009)
          for(const side of [-1,1])disc(center,alloy,side*0.104,-0.081,0.003,0.012,0.017)
        }
        batch(center)
      }else if(nsx){
        const pod=new T.Group();root.add(pod);pod.position.set(-0.353,-0.19,-0.493);pod.rotation.y=0.24
        pad(pod,rubber,0,-0.041,-0.026,0.246,0.198,0.07,0.031)
        pad(pod,carbon,0,-0.045,0.012,0.219,0.168,0.018,0.009)
        for(const side of [-1,1]){
          const across=side*0.054
          pad(pod,black,across,0.006,0.019,0.095,0.049,0.012)
          for(let vane=-3;vane<=3;vane++)pad(pod,facing,across+vane*0.012,0.006,0.025,0.001,0.042,0.002,0.0004)
          for(let bar=-2;bar<=2;bar++)pad(pod,anodized,across,0.006+bar*0.008,0.026,0.088,0.002,0.006,0.001)
          const tab=across-side*0.009
          pad(pod,rubber,tab,0.006,0.031,0.023,0.008,0.009,0.002)
          pad(pod,alloy,tab,0.006,0.035,0.018,0.002,0.002,0.0008)
          disc(pod,anodized,side*0.084,-0.054,0.027,0.019,0.015)
          disc(pod,rubber,side*0.084,-0.054,0.034,0.016,0.012)
          for(let tick=0;tick<=12;tick++){
            const angle=Math.PI*(0.75+tick/8),major=tick%3===0
            const mark=add(pod,new T.BoxGeometry(major?0.0036:0.0019,0.00085,0.0008),alloy,side*0.084+0.022*Math.cos(angle),-0.054-0.022*Math.sin(angle),0.0216)
            mark.rotation.z=-angle
          }
          pad(pod,alloy,side*0.084,-0.043,0.041,0.002,0.006,0.001)
        }
        for(const [index,name] of ['FAN','AUTO','MODE','OFF'].entries()){
          const east=(index-1.5)*0.03
          pad(pod,rubber,east,-0.054,0.025,0.028,0.019,0.015)
          inscription(pod,name,east,-0.054,0.033,0.025,0.009)
        }
        inscription(pod,'NSX-R',0,-0.096,0.022,0.078,0.018,'#f53637')
        batch(pod)
        const brow=[[-0.268,-0.231,-0.634],[-0.222,-0.129,-0.643],[-0.118,-0.098,-0.654],[0,-0.092,-0.655],[0.118,-0.098,-0.654],[0.222,-0.129,-0.643],[0.268,-0.231,-0.634]]
        tube(root,rubber,brow,0.029)
        tube(root,thread,brow.map(([east,up,south])=>[east,up-0.009,south+0.028]),0.0012)
      }else if(mx5){
        const tablet=new T.Group();root.add(tablet);tablet.name='center-console'
        tablet.position.set(centerline+0.039,-0.097,-0.569);tablet.rotation.y=-0.163
        panel.console=instrumentPanel(car,'console')
        const canvas=panel.console.map.image,unit=8.8*0.0254/Math.hypot(canvas.width,canvas.height)
        const width=canvas.width*unit,height=canvas.height*unit,controlHeight=-height/2-0.045
        pad(tablet,black,0,0,-0.008,width+0.019,height+0.017,0.015,0.007)
        add(tablet,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0)
        pad(tablet,leather,0,controlHeight,-0.011,0.177,0.084,0.038,0.017)
        for(let knob=-1;knob<=1;knob++){
          const across=knob*0.054
          disc(tablet,anodized,across,controlHeight,0.012,0.022,0.015)
          disc(tablet,rubber,across,controlHeight,0.019,0.019,0.012)
          add(tablet,new T.TorusGeometry(0.02,0.0015,8,36),alloy,across,controlHeight,0.023)
          pad(tablet,alloy,across,controlHeight+0.014,0.0255,0.002,0.006,0.001)
        }
        batch(tablet)
        const hood=[[-0.219,-0.218,-0.6],[-0.156,-0.126,-0.622],[0,-0.09,-0.629],[0.156,-0.126,-0.622],[0.219,-0.218,-0.6]]
        tube(root,leather,hood,0.024)
        tube(root,thread,hood.map(([east,up,south])=>[east,up+0.004,south+0.024]),0.001)
      }else for(const side of [-1,1]){
        const arch=[[0,-0.087,-0.649],[side*0.096,-0.106,-0.635],[side*0.19,-0.162,-0.613],[side*0.293,-0.196,-0.576],[side*0.58,-0.186,-0.535]]
        tube(root,lining,arch,0.032)
        tube(root,thread,arch.map(([east,up,south])=>[east,up+0.008,south+0.031]),0.001)
        const pod=new T.Group();root.add(pod);pod.position.set(side*0.253,-0.163,-0.561);pod.rotation.y=-side*0.217
        const profile=new T.Shape()
        profile.moveTo(-side*0.094,0.055);profile.bezierCurveTo(side*0.013,0.06,side*0.059,0.053,side*0.063,-0.037)
        profile.quadraticCurveTo(side*0.063,-0.048,side*0.051,-0.051);profile.lineTo(-side*0.082,-0.081)
        profile.quadraticCurveTo(-side*0.093,-0.083,-side*0.094,-0.065);profile.closePath()
        for(const [material,depth,bevel,scale,south] of [[leather,0.056,0.007,1,-0.043],[anodized,0.003,0.002,0.946,0.02],[carbon,0.003,0.001,0.911,0.025]]){
          const shell=new T.ExtrudeGeometry(profile,{depth,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:12})
          add(pod,shell,material,0,0,south).scale.set(scale,scale,1)
        }
        for(const [index,label] of (side<0?['FAN','FOG','TEMP']:['LIGHT','△','WIP']).entries()){
          const east=side*(index===1?0.024:-0.009),up=0.021-index*0.036,hazard=side>0&&index===1
          disc(pod,black,east,up,0.032,0.019,0.011)
          disc(pod,hazard?red:rubber,east,up,0.039,0.015,0.009)
          if(index!==1){
            pad(pod,alloy,east,up+0.01,0.044,0.0016,0.006,0.001)
            for(let tick=-2;tick<=2;tick++)disc(pod,alloy,east+0.023*Math.sin(tick*0.52),up+0.023*Math.cos(tick*0.52),0.028,0.0012,0.002)
          }
          if(hazard){
            const enamel=basic(0xf5f5ec)
            for(const radius of [0.0073,0.011])for(let vertex=0;vertex<3;vertex++){
              const angle=vertex*Math.PI*2/3
              pad(pod,enamel,east+Math.sin(angle)*radius/2,up-Math.cos(angle)*radius/2,0.044,radius*Math.sqrt(3),0.00115,0.0008,0.0003).rotation.z=angle
            }
          }else inscription(pod,label,east,up,0.044,0.023,0.009)
        }
        batch(pod)
      }
      const gate=new T.Group();root.add(gate);gate.position.set(nsx?-0.293:mx5||manualSport?0.315:0.325,manualSport?-0.308:-0.279,manualSport?-0.427:-0.445);gate.rotation.x=0.41
      pad(gate,nsx||f1?carbon:leather,0,-0.035,0,0.122,0.069,0.188,0.021)
      add(gate,new T.TorusGeometry(0.053,0.003,8,48),f1?anodized:alloy,0,0,0).rotation.x=Math.PI/2
      const lever=new T.Group();gate.add(lever)
      tube(lever,alloy,[[0,0,0],[0,0.093,0]],0.005)
      let bootMaterial=leather
      if(nsx){
        bootMaterial=metal(0x69696b,0,0.94)
        bootMaterial.map=grille.map;bootMaterial.bumpMap=grille.map;bootMaterial.bumpScale=0.0007
      }
      const knob=nsx?metal(0xb5aea2,0.89,0.3):mx5||blackwing?leather:civic||f1?alloy:anodized
      add(lever,new T.SphereGeometry(0.019,48,32),knob,0,0.103,0)
      if(f1){
        add(lever,new T.CylinderGeometry(0.011,0.0065,0.025,32),alloy,0,0.077,0)
        add(lever,new T.CylinderGeometry(0.009,0.009,0.002,32),anodized,0,0.069,0)
        for(const side of [-1,1])for(const end of [-1,1]){
          add(gate,new T.CylinderGeometry(0.0036,0.0036,0.002,16),alloy,side*0.043,0.0007,end*0.064)
          add(gate,new T.CylinderGeometry(0.0016,0.0016,0.0005,6),black,side*0.043,0.0018,end*0.064)
        }
      }else shiftMarking(lever,car,letters)
      if(manualSport){
        const ring=add(lever,new T.TorusGeometry(0.0187,0.0011,6,36),civic?red:alloy,0,0.1,0)
        ring.rotation.x=Math.PI/2
      }
      batch(lever);batch(gate)
      manualShift(panel,gate,lever,nsx?-1:1,true,false,shiftBoot(gate,bootMaterial,false),mx5)
    }else if(chiron){
      const saddle=accentHide,polished=metal(0xe3e8ed,.82,.229)
      const center=new T.Group();root.add(center)
      center.name='climate-spine';center.position.set(.351,-.154,-.509);center.rotation.set(-.674,-.16,0,'YXZ');center.scale.setScalar(.856)
      // The narrow raised alloy strip sits inside a continuous carbon bridge.
      pad(center,carbon,0,-.091,-.019,.137,.442,.066,.027)
      pad(center,polished,0,-.097,.014,.069,.425,.014,.006)
      for(const side of [-1,1]){
        const edge=[[side*.044,-.292,.016],[side*.051,-.178,.013],[side*.056,-.017,.01],[side*.059,.11,.006]]
        tube(center,anodized,edge,.003)
      }
      for(const [side,x,z,yaw] of [[-1,-.307,-.478,.31],[-1,.255,-.533,-.143],[1,.447,-.495,-.27],[1,.648,-.422,-.345]]){
        const holder=new T.Group();holder.position.set(x,-.161,z);holder.rotation.y=yaw
        const edge=[[-.001,-.048,0],[side*.011,-.04,.002],[side*.015,-.012,.004],[side*.013,.027,.002],[side*.005,.044,0],[-side*.002,.047,0]]
        tube(holder,polished,edge,.0125)
        tube(holder,black,edge.map(([x,y,z])=>[x,y,z+.006]),.0085)
        tube(holder,anodized,edge.map(([x,y,z])=>[x,y,z+.014]),.0011)
        pad(holder,alloy,side*.014,-.004,.02,.004,.019,.005,.001)
        holder.updateMatrix()
        for(const piece of [...holder.children]){piece.applyMatrix4(holder.matrix);root.add(piece)}
      }
      panel.dials=instrumentPanel(car,'dials')
      const dialScreens=new T.MeshBasicMaterial({map:panel.dials.map,toneMapped:false})
      for(let index=0;index<4;index++){
        const up=.003-index*.055
        disc(center,black,0,up,.026,.017,.014,24)
        disc(center,anodized,0,up,.034,.023,.01,32)
        disc(center,polished,0,up,.042,.021,.014,32)
        disc(center,black,0,up,.049,.017,.004,32)
        for(let ridge=0;ridge<20;ridge++){
          const angle=ridge*Math.PI/10
          add(center,new T.BoxGeometry(.0014,.0012,.008),anodized,.0208*Math.cos(angle),up+.0208*Math.sin(angle),.044).rotation.z=angle
        }
        const discFace=new T.CircleGeometry(.0165,36),uv=discFace.attributes.uv
        for(let i=0;i<uv.count;i++)uv.setX(i,(index+uv.getX(i))/4)
        add(center,discFace,dialScreens,0,up,.0515)
      }
      // Continue the tan leather over the top of the instrument binnacle.
      // The flat front opening is scalloped at each side screen.
      const crest=t=>-.077-.038*t*t-.095*t**6
      const wrap=new T.PlaneGeometry(1,1,48,7),{uv,position}=wrap.attributes
      for(let i=0;i<position.count;i++){
        const t=uv.getX(i)*2-1,u=uv.getY(i)
        position.setXYZ(i,t*(.228+.02*u),crest(t)-.014*u+.006*Math.sin(Math.PI*u),-.558-.121*u+.009*t*t)
      }
      wrap.computeVertexNormals();add(root,wrap,saddle)
      const brim=Array.from({length:35},(_,i)=>{const t=i/17-1;return [.228*t,crest(t),-.558+.009*t*t]})
      const edgeCurve=(material,points,radius)=>add(root,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),42,radius,6),material)
      edgeCurve(saddle,brim,.01)
      edgeCurve(thread,brim.map(([x,y,z])=>[x,y+.002,z+.0098]),.00062)
      edgeCurve(anodized,brim.map(([x,y,z])=>[x,y-.009,z+.005]),.0019)
      disc(center,anodized,0,-.203,.022,.012,.006,24)
      disc(center,black,0,-.203,.025,.01,.004,24)
      inscription(center,'△',0,-.203,.0274,.014,.014,'#ff5042','#151618')
      disc(center,polished,0,-.253,.025,.033,.013)
      disc(center,black,0,-.253,.033,.03,.009)
      const lever=add(center,new T.SphereGeometry(.023,28,15),saddle,0,-.245,.083)
      lever.scale.set(.86,1.39,1.4)
      const neck=add(center,new T.CylinderGeometry(.012,.019,.061,24),polished,0,-.251,.058)
      neck.rotation.x=Math.PI/2
      tube(center,polished,[[0,-.22,.073],[0,-.216,.094],[0,-.233,.114],[0,-.258,.113],[0,-.272,.094]],.0048)
      batch(center)
      tube(root,saddle,[[.19,-.158,-.612],[.258,-.167,-.589],[.304,-.178,-.564]],.054)
      const dash=[[.405,-.14,-.568],[.474,-.126,-.576],[.568,-.124,-.531],[.69,-.137,-.486]]
      tube(root,carbon,dash,.059)
      tube(root,polished,dash.map(([x,y,z])=>[x,y+.044,z+.04]),.0032)
      tube(root,saddle,dash.map(([x,y,z])=>[x,y-.051,z+.004]),.067)
      tube(root,thread,dash.map(([x,y,z])=>[x,y-.026,z+.0665]),.00087)
      tube(root,anodized,dash.map(([x,y,z])=>[x,y-.071,z+.068]),.0017)
      tube(root,saddle,[[-.587,-.231,-.419],[-.505,-.229,-.454],[-.39,-.189,-.516],[-.266,-.168,-.556]],.055)
      tube(root,polished,[[-.573,-.205,-.369],[-.518,-.187,-.414],[-.409,-.164,-.47],[-.314,-.152,-.492]],.0027)
    }else{
    const trim=[[0.29,-0.162,-0.537],[0.394,-0.172,-0.528],[0.493,-0.179,-0.502],[0.585,-0.164,-0.474]]
    tube(root,carbon,trim,0.011)
    tube(root,alloy,trim.map(([east,up,south])=>[east,up+0.008,south+0.009]),0.0016)
    pad(root,carbon,0.37,-0.259,-0.497,0.234,0.164,0.03,0.008)
    pad(root,black,0.37,-0.233,-0.483,0.219,0.094,0.009,0.008)
    const timeScreen=instrumentPanel(car,'console')
    const consoleMaterial=new T.MeshBasicMaterial({map:timeScreen.map,toneMapped:false})
    add(root,new T.PlaneGeometry(0.205,0.056),consoleMaterial,0.37,-0.221,-0.477)
    for(const side of [-1,1]){
      const east=0.37+side*0.094
      disc(root,anodized,east,-0.268,-0.473,0.013,0.016)
      disc(root,black,east,-0.268,-0.462,0.011,0.008)
      pad(root,alloy,east,-0.261,-0.457,0.0015,0.005,0.001)
      for(let key=1;key<4;key++)pad(root,anodized,0.37+side*key*0.021,-0.266,-0.477,0.0197,0.011,0.009,0.001)
    }
    inscription(root,'△',0.37,-0.266,-0.469,0.015,0.015,'#ff5049','#24252b')
    panel.console=timeScreen
    const hood=[[-0.328,-0.274,-0.643],[-0.269,-0.19,-0.637],[-0.154,-0.14,-0.636],[0,-0.124,-0.635],[0.154,-0.14,-0.636],[0.269,-0.19,-0.637],[0.328,-0.274,-0.643]]
    tube(root,leather,hood.map(([east,up,south])=>[east,up+0.036,south]),0.031)
    tube(root,anodized,hood.map(([east,up,south])=>[east,up+0.013,south+0.021]),0.004)
    for(let segment=0;segment<72;segment++){
      const ratio=(segment-35.5)/36
      const stitch=add(root,new T.BoxGeometry(0.0046,0.0012,0.0013),thread,ratio*0.262,-0.088-ratio*ratio*0.062,-0.602)
      stitch.rotation.z=-0.365*ratio
    }
    }
  }else{
    const [trackWidth,wheelWidth,frontRadius]=car.wheels?.[0]??[car.width-0.32,0.32,car.wheelRadius??0.36]
    const rest=frontRadius-car.height*0.801
    const bodywork=metal(mp44?0xf6f3ea:car.color,mp44?0.18:0.46,0.237)
    if(bonnet)panel.bonnet=visibleBonnet(root,car,centerline,black,null,bonnet,native)
    for(const side of [-1,1]){
      const hub=new T.Group(),axle=new T.Group()
      root.add(hub);hub.add(axle)
      hub.position.set(side*trackWidth/2,rest,-car.base/2)
      hub.name=side<0?'cockpit-front-left':'cockpit-front-right'
      if(vintage)forgedWheel(hub,axle,side,wheelWidth,frontRadius,true,car.id,{silver:alloy,black,rubber:metal(0x171719,0,0.84)})
      else slick(hub,axle,side,wheelWidth,frontRadius,true,car)
      for(const mesh of axle.children)if(mesh.isMesh)mesh.geometry.deleteAttribute('uv')
      batch(axle)
      const align=frontWishbones(root,car,hub,side,wheelWidth,frontRadius,carbon,alloy,black,bonnet)
      frontWheels.push({hub,axle,rest,align})
    }
    if(!vintage){
      const transformHalo=([east,up,south])=>[east*1.72,up-0.574-0.193*T.MathUtils.smoothstep(south,-0.187,0.311),south*1.06-0.4]
      const frames=bonnet?.halo?.frame
      const hoop=frames?.[-1]?.length&&frames?.[1]?.length
        ?[...frames[-1].slice().reverse().map(transformHalo),...frames[1].slice(1).map(transformHalo)]
        :[[-0.387,-0.161,-0.068],[-0.44,0.038,-0.218],[-0.443,0.145,-0.461],[-0.332,0.187,-0.681],[0,0.199,-0.814],[0.332,0.187,-0.681],[0.443,0.145,-0.461],[0.44,0.038,-0.218],[0.387,-0.161,-0.068]]
      const halo=new T.Group();halo.name='formula-halo';root.add(halo)
      const laminate=new T.MeshPhysicalMaterial({color:0xffffff,map:carbon.map,metalness:0.18,roughness:0.43,clearcoat:0.37,clearcoatRoughness:0.19})
      laminate.name='halo-carbon';panel.bonnet?.coat(laminate)
      tube(halo,laminate,hoop,0.024)
      tube(halo,bodywork,hoop.map(([east,up,south])=>[east,up-0.023,south]),0.003)
      const stem=bonnet?.halo?.stem?.map(transformHalo)??[[0,0.005,-0.88],[0,0.201,-0.812]]
      const mast=new T.CatmullRomCurve3([[0,-0.26,-0.976],[0,-0.068,-0.967],...stem].map(vertex=>new T.Vector3(...vertex)))
      const casing=new T.TubeGeometry(mast,48,0.018,20,false)
      const skin=casing.attributes.position,center=new T.Vector3()
      for(let row=0;row<=48;row++){
        const along=row/48
        mast.getPointAt(along,center)
        const shoulder=T.MathUtils.smoothstep(along,0.83,1),foot=1-T.MathUtils.smoothstep(along,0.24,0.4)
        for(let column=0;column<=20;column++){
          const index=row*21+column
          skin.setX(index,center.x+(skin.getX(index)-center.x)*(0.88+0.96*shoulder**3+foot**2))
          skin.setZ(index,center.z+(skin.getZ(index)-center.z)*(1.39+0.24*shoulder+0.42*foot))
        }
      }
      casing.computeVertexNormals();add(halo,casing,laminate)
      for(const side of [-1,1]){
        const brace=mast.getPointAt(0.903).toArray(),apex=stem[1]
        tube(halo,laminate,[brace,[side*0.038,apex[1]-0.014,apex[2]-0.012],[side*0.123,apex[1]-0.002,apex[2]+0.022]],0.012)
      }
      for(const end of [hoop[0],hoop.at(-1)]){
        const [east,up,south]=end
        pad(halo,anodized,east*0.976,up,south,0.028,0.052,0.047,0.007)
        for(const offset of [-0.014,0.014]){
          const fastener=add(halo,new T.CylinderGeometry(0.004,0.004,0.0018,8),alloy,east*0.976,up+offset,south+0.024)
          fastener.geometry.userData.byCorner=true
          fastener.rotation.x=Math.PI/2
        }
      }
      batch(halo)
    }
    const tub=lotus?type79Lining():carbon
    pad(root,tub,0,-0.47,-0.789,2.63,0.371,0.139,0.068)
    if(bonnet?.visor)panel.visor=historicVisor(root,bonnet.visor,rubber,alloy,panel.bonnet.paint,lotus)
    if(bonnet?.coaming)formulaRim(root,car,bonnet.coaming,tub,black,rubber,alloy,bodywork)
    for(const side of [-1,1]){
      if(!bonnet?.coaming){
        const coaming=[[side*0.69,-0.229,-0.55],[side*0.46,-0.192,-0.715],[side*0.095,-0.144,-0.965]]
        tube(root,bodywork,coaming,0.044)
        if(lotus)tube(root,metal(0xd9b677,0.618,0.238),coaming.map(([east,up,south])=>[east,up+0.0432,south+0.009]),0.0023)
        const rail=coaming.map(([east,up,south])=>[east,up-0.067,south+0.037])
        if(lotus)type79Sill(root,rail,tub,alloy)
        else tube(root,tub,rail,0.07)
      }
      const bolster=pad(root,tub,side*0.407,-0.405,-0.649,0.49,0.291,0.183,0.038)
      bolster.rotation.z=-side*0.214
      if(lotus)type79Seam(root,bolster,anodized,alloy)
    }
  }
  cluster.name='instrument-cluster'
  root.add(cluster);cluster.position.set(0,formula?-0.156:-0.165,-0.591)
  if(grandPrix){
    const height=4.3*0.0254/Math.hypot(1,800/480)/0.963
    const width=height*800/480
    wheel.add(cluster);cluster.position.set(0,0.02,0.009)
    pad(cluster,anodized,0,0,0,0.124,0.077,0.012,0.006)
    pad(cluster,black,0,0,0.0048,0.121,0.074,0.004,0.005)
    for(const side of [-1,1]){
      for(const sign of [-1,1]){
        disc(cluster,alloy,side*0.055,sign*0.03,0.0071,0.0025,0.001)
        add(cluster,new T.CylinderGeometry(0.0012,0.0012,0.001,6),black,side*0.055,sign*0.03,0.0073).rotation.x=Math.PI/2
      }
    }
    screenBezel(cluster,anodized,width,height,0.0075)
    add(cluster,new T.PlaneGeometry(width,height),screen,0,0,0.0075)
    panel.alerts=formulaWarnings(cluster,marshals,anodized)
    batch(cluster)
  }else if(jesko){
    wheel.add(cluster);cluster.position.set(0,0.095,-0.009)
    pad(cluster,carbon,0,-0.054,-0.009,0.051,0.115,0.019,0.007)
    const width=0.108/0.925,height=0.0648/0.925
    pad(cluster,anodized,0,0,-0.008,width+0.016,height+0.014,0.023,0.011)
    pad(cluster,black,0,0,0.003,width+0.013,height+0.011,0.006)
    add(cluster,new T.PlaneGeometry(width,height),screen,0,0,0.0065)
    batch(cluster)
  }else if(valkyrie){
    wheel.add(cluster);cluster.position.set(0,0.007,0.029)
    pad(cluster,carbon,0,0,-0.012,0.179,0.122,0.025,0.012)
    pad(cluster,black,0,0,0.001,0.16,0.099,0.006)
    add(cluster,new T.PlaneGeometry(0.146,0.08245),screen,0,0,0.0045)
    batch(cluster)
  }else if(one){
    cluster.position.set(0,-0.113,-0.616)
    pad(cluster,carbon,0,-0.084,-0.024,0.118,0.103,0.043,0.015)
    pad(cluster,anodized,0,0,-0.016,0.289,0.126,0.026,0.008)
    pad(cluster,black,0,0,-0.003,0.285,0.121,0.008)
    add(cluster,new T.PlaneGeometry(0.271,0.104),screen,0,0,0.002)
    batch(cluster)
  }else if(senna){
    cluster.position.set(0,-0.152,-0.61)
    pad(root,carbon,0,-0.221,-0.649,0.235,0.086,0.071,0.018)
    const hinge=new T.Group();cluster.add(hinge)
    pad(hinge,carbon,0,0,0,0.303,0.123,0.052,0.009)
    pad(hinge,black,0,0,0.026,0.297,0.119,0.006)
    add(hinge,new T.PlaneGeometry(0.285,0.10925),screen,0,0,0.0295)
    panel.slim=instrumentPanel(car,'slim')
    const band=new T.MeshBasicMaterial({map:panel.slim.map,toneMapped:false})
    add(hinge,new T.PlaneGeometry(0.285,0.04133),band,0,0.0619,0).rotation.x=-Math.PI/2
    for(const side of [-1,1]){
      const pivot=add(cluster,new T.CylinderGeometry(0.015,0.015,0.027,28),anodized,side*0.161,0,0)
      pivot.rotation.z=Math.PI/2
      pad(cluster,carbon,side*0.17,-0.047,0,0.023,0.121,0.041,0.01)
    }
    batch(hinge);batch(cluster)
    const fullEdge=displaySightline(hinge,screen),slimEdge=displaySightline(hinge,band)
    panel.displayEdge=camera=>{
      if(!camera)return 0
      const angle=hinge.rotation.x
      const transition=T.MathUtils.smoothstep(Math.min(angle,Math.PI/2-angle),0.35,Math.PI/4)
      return Math.max(transition,(angle<Math.PI/4?fullEdge:slimEdge)(camera))
    }
    let folded=false,previous=-1,reset,player
    panel.advance=sim=>{
      const speed=Math.abs(sim.speed),elapsed=sim.clock-previous
      const fresh=previous<0||elapsed<0||sim.resetSerial!==reset||sim.player!==player
      if(fresh||speed>17||speed<7)folded=speed>17
      const goal=folded?Math.PI/2:0
      const rate=fresh?Math.PI/2:elapsed*3.46
      hinge.rotation.x+=T.MathUtils.clamp(goal-hinge.rotation.x,-rate,rate)
      previous=sim.clock;reset=sim.resetSerial;player=sim.player
    }
    panel.flip=(sim,frame)=>{
      panel.advance(sim)
      if(hinge.rotation.x<Math.PI/2)panel.update(sim,frame)
      if(hinge.rotation.x>0)panel.slim.update(sim,frame)
    }
  }else if(racer){
    const width=modern?[0.297,0.3,0.315,0.282,0.287][car.id-6]:[0.352,0.327,0.312,0.336,0.326,0.303,0.329,0.317][car.id-15]??0.32
    const height=width*416/1440
    cluster.position.set(0,-0.129,-0.589)
    pad(cluster,carbon,0,-0.019,-0.019,width+0.039,height+0.081,0.033,0.011)
    pad(cluster,black,0,0,-0.003,width+0.017,height+0.013,0.009,0.004)
    screenBezel(cluster,anodized,width,height,0.002,car.id===6?0.0025:0.001)
    const shelf=height*.5+.011
    add(cluster,roundedPad(.151,.074-shelf,.018,1,.002),carbon,0,(shelf+.074)*.5,-.009)
    add(cluster,roundedPad(.156,.014,.013,1,.004),rubber,0,.073,.003)
    for(const side of [-1,1]){
      disc(cluster,anodized,side*.071,.073,.0096,.0025,.0016,12)
      add(cluster,new T.CylinderGeometry(.0012,.0012,.0007,6),black,side*.071,.073,.0106).rotation.x=Math.PI/2
    }
    add(cluster,new T.PlaneGeometry(width,height),screen,0,0,0.002)
    for(const side of [-1,1]){
      pad(cluster,anodized,side*0.104,-0.101,-0.047,0.026,0.111,0.051,0.005)
      if(!modern){
        pad(cluster,anodized,side*(width/2+0.012),0,-0.002,0.012,height*0.75,0.007,0.003)
        pad(cluster,black,side*(width/2+0.012),0,0.002,0.01,height*0.7,0.003,0.001)
        const rail=pad(cluster,carbon,side*(width/2+0.019),0.048,0.012,0.004,0.052,0.035,0.001)
        rail.rotation.x=0.33
      }
      for(const edge of [-1,1]){
        const across=side*(width/2+0.012),rise=edge*height/2
        disc(cluster,alloy,across,rise,-0.001,0.0038,0.005,20)
        add(cluster,new T.CylinderGeometry(.0016,.0016,.001,6),black,across,rise,.002).rotation.x=Math.PI/2
      }
    }
    if(!modern)panel.alerts=gtWarnings(cluster,width/2+0.012,height*0.197,anodized)
  }else if(ioniq){
    cluster.position.set(0,-0.135,-0.599)
    const width=12.3*0.0254/Math.hypot(1,0.4)
    add(cluster,new T.PlaneGeometry(width,width*0.4),screen)
    batch(cluster)
  }else if(ultra){
    const width=7.1*0.0254/Math.hypot(1,324/1152),height=width*324/1152
    cluster.position.set(0,-0.136,-0.568)
    pad(cluster,carbon,0,-0.044,-0.022,0.206,0.089,0.066,0.014)
    pad(cluster,anodized,0,0,0.009,width+0.018,height+0.018,0.022,0.009)
    pad(cluster,black,0,0,0.02,width+0.014,height+0.014,0.005,0.002)
    add(cluster,new T.PlaneGeometry(width,height),screen,0,0,0.023)
    for(const side of [-1,1])pad(cluster,anodized,side*0.098,0,0.01,0.011,0.019,0.019,0.005)
    batch(cluster)
  }else if(taycan){
    const {width,height}=panel.map.image,scale=16.8*0.0254/Math.hypot(width,height)
    cluster.position.set(0,-0.137,-0.63)
    add(cluster,curve(new T.PlaneGeometry(width*scale,height*scale,80),0,0.002,0.79),screen)
    add(cluster,curve(new T.BoxGeometry(width*scale+0.014,height*scale+0.016,0.024,80),0,-0.012,0.79),black)
    for(const side of [-1,1]){
      add(cluster,curve(new T.BoxGeometry(width*scale+0.015,0.003,0.021,80),0,-0.012,0.79),anodized,0,side*(height*scale/2+0.008),0)
      pad(cluster,leather,side*0.102,-0.072,-0.035,0.109,0.089,0.072,0.015)
    }
    batch(cluster)
  }else if(m3){
    cluster.position.set(0,-0.131,-0.609)
    const radius=1.86,center=new T.Group()
    center.name='center-console';root.add(center);center.position.copy(cluster.position)
    panel.console=instrumentPanel(car,'console')
    for(const [parent,material,inches,offset] of [[cluster,screen,12.3,0],[center,new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),14.9,0.338]]){
      const {width,height}=material.map.image,scale=inches*0.0254/Math.hypot(width,height)
      add(parent,curve(new T.PlaneGeometry(width*scale,height*scale,48),offset,0.002),material)
    }
    add(cluster,curve(new T.BoxGeometry(0.675,0.154,0.021,80),0.178,-0.011),black)
    for(const side of [-1,1])add(cluster,curve(new T.BoxGeometry(0.677,0.003,0.022,80),0.178,-0.011),anodized,0,side*0.078,0)
    for(const across of [-0.104,0.243,0.429])pad(cluster,black,across,-0.084,-0.038+across*across/(2*radius),0.062,0.089,0.052,0.009)
    batch(cluster);batch(center)
  }else if(cooper){
    const radius=9.4*0.0254/2
    cluster.position.set(0.333,-0.119,-0.449);cluster.rotation.y=-0.199
    disc(cluster,black,0,0,-0.017,radius+0.008,0.037)
    add(cluster,new T.TorusGeometry(radius+0.003,0.0028,10,96),anodized,0,0,0.002)
    add(cluster,new T.CircleGeometry(radius,112),screen,0,0,0.0025)
    pad(cluster,rubber,0,-0.149,0.003,0.243,0.046,0.025,0.012)
    for(let index=-2;index<=2;index++){
      const across=index*0.045
      disc(cluster,anodized,across,-0.149,0.016,0.017,0.006)
      if(!index){
        pad(cluster,red,0,-0.149,0.022,0.024,0.022,0.009)
        inscription(cluster,'START',0,-0.149,0.027,0.022,0.008,'#fff','#c62217')
      }else{
        pad(cluster,alloy,across,-0.149,0.022,0.024,0.011,0.021)
        pad(cluster,black,across,-0.149,0.033,0.021,0.008,0.005)
      }
    }
    batch(cluster)
  }else if(laFerrari){
    const {width,height}=panel.map.image,scale=12.3*.0254/Math.hypot(width,height)
    panel.driveWindows=[[-390*scale,19*scale,.003,224*scale,96*scale],[0,-14*scale,.003,105*scale,106*scale]]
    cluster.position.set(0,-0.133,-0.602)
    pad(cluster,carbon,0,-0.036,-0.032,0.338,0.167,0.059,0.02)
    pad(cluster,black,0,0,-0.003,0.315,0.104,0.011,0.005)
    add(cluster,new T.PlaneGeometry(width*scale,height*scale),screen,0,0,.003)
    batch(cluster)
  }else if(suv||manualSport||gti||supra||revuelto||avant){
    const width=range?0.318:cayenne?0.307:civic?0.267:gti?0.246:supra?0.254:revuelto||avant?0.2933:0.302,height=width*(cayenne?416/1440:440/1200)
    cluster.position.set(0,-0.137,-0.621)
    pad(cluster,leather,0,-0.042,-0.05,width+0.052,height+0.068,0.07,0.026)
    pad(cluster,anodized,0,0,-0.011,width+0.021,height+0.023,0.021,0.009)
    pad(cluster,black,0,0,0,width+0.015,height+0.017,0.006)
    add(cluster,new T.PlaneGeometry(width,height),screen,0,0,0.0036)
    if(civic)pad(cluster,rubber,0,0.073,0.003,0.156,0.014,0.012,0.006)
    batch(cluster)
  }else if(quad){
    const width=ep9?0.308:0.285,height=width*400/1280
    cluster.position.set(0,ep9?-0.102:-0.133,-0.604)
    pad(cluster,carbon,0,-0.05,-0.031,width+0.048,height+0.126,0.055,0.014)
    pad(cluster,nevera?alloy:anodized,0,0,-0.005,width+0.019,height+0.018,0.012,0.005)
    pad(cluster,black,0,0,0,width+0.014,height+0.013,0.006)
    add(cluster,new T.PlaneGeometry(width,height),screen,0,0,0.0036)
    batch(cluster)
  }else if(electric){
    cluster.position.y=plaid?-0.122:-0.136
    if(plaid){
      cluster.scale.setScalar(1.12)
      pad(cluster,leather,0,-0.003,-0.056,0.295,0.119,0.093,0.028)
    }
    pad(cluster,anodized,0,0,-0.013,0.265,0.085,0.024,0.011)
    pad(cluster,black,0,0,-0.003,0.262,0.083,0.009,0.004)
    pad(cluster,black,0,-0.065,-0.024,0.194,0.076,0.044,0.013)
    add(cluster,new T.PlaneGeometry(0.25,0.0703),screen,0,0,0.002)
  }else if(mp44){
    cluster.position.set(0,-0.157,-0.596)
    pad(cluster,carbon,0,-0.006,-0.041,0.351,0.216,0.065,0.022)
    pad(cluster,black,0,-0.008,-0.014,0.221,0.108,0.023,0.01)
    const crystal=new T.MeshBasicMaterial({name:'dial-crystal',color:0x293744,transparent:true,opacity:0.14,depthWrite:false,toneMapped:false})
    screen.userData.behindCrystal=true
    for(const upper of [false,true]){
      const width=upper?0.237:0.124,height=upper?0.034:0.03,rise=upper?0.117:0.006
      const body=new T.Group();body.name=upper?'mp44-tach':'mp44-lcd';cluster.add(body)
      body.position.y=rise
      pad(body,anodized,0,0,-0.028,width+0.021,height+0.018,0.055,0.008)
      pad(body,black,0,0,0,width+0.009,height+0.006,0.006,0.002)
      const display=new T.PlaneGeometry(width,height),uv=display.attributes.uv
      for(let index=0;index<uv.count;index++)uv.setY(index,(Number(upper)+uv.getY(index))*0.5)
      add(body,display,screen,0,0,0.00325)
      add(cluster,new T.PlaneGeometry(width,height),crystal,0,rise,0.0045)
      batch(body)
    }
    pad(cluster,carbon,0,0.068,-0.027,0.255,0.063,0.041,0.007)
    for(const side of [-1,1]){
      for(const up of [0.032,-0.021]){
        disc(cluster,alloy,side*0.097,up,-0.001,0.0035,0.004)
        disc(cluster,black,side*0.097,up,0.001,0.0016,0.002)
      }
      const across=side*0.118
      disc(cluster,anodized,across,0.001,-0.005,0.009,0.009)
      add(cluster,new T.CylinderGeometry(0.002,0.0014,0.026,10),alloy,across,0.004,0.008).rotation.x=1.28
    }
    for(const [east,tint,word] of [[-0.059,0x294bbd],[-0.035,0x171917],[0.057,0x008d69,'FUEL'],[0.081,0xe54437,'OIL']]){
      disc(cluster,anodized,east,-0.041,-0.001,0.0097,0.006)
      const lamp=add(cluster,new T.SphereGeometry(0.0073,18,10),metal(tint,0.2,0.21),east,-0.041,0.002)
      lamp.scale.z=0.63
      if(word)inscription(cluster,word,east,-0.027,0.001,0.022,0.008)
    }
    disc(cluster,red,-0.118,-0.026,-0.005,0.014,0.011)
    disc(cluster,black,-0.118,-0.026,0.001,0.011,0.004)
    disc(cluster,red,-0.118,-0.026,0.004,0.008,0.005)
    inscription(cluster,'FIRE',-0.118,-0.046,0.001,0.026,0.01)
    batch(cluster)
    for(const side of [-1,1]){
      const cheek=new T.Group();cheek.name=side<0?'mp44-adjuster':'mp44-gate-card';root.add(cheek)
      cheek.position.set(side*0.293,side<0?-0.227:-0.197,-0.498);cheek.rotation.y=-side*0.715
      pad(cheek,carbon,0,-0.041,-0.021,0.159,0.201,0.039,0.018)
      const left=side<0
      const diagram=texture(384,224,ctx=>{
        ctx.fillStyle=left?'#0c0c0c':'#424852';ctx.fillRect(0,0,384,224)
        ctx.strokeStyle='#d4d3c9';ctx.lineWidth=4;ctx.strokeRect(3,3,378,218)
        ctx.fillStyle='#f1eee2';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 29px Arial'
        if(left){
          for(let index=0;index<8;index++){
            const angle=0.28+index*0.172
            ctx.fillText(index+1,258-221*Math.cos(angle),241-212*Math.sin(angle))
          }
          ctx.font='bold 23px Arial';ctx.fillText('SOFT',49,208);ctx.fillText('HARD',334,27)
        }else{
          ctx.beginPath();ctx.moveTo(76,112);ctx.lineTo(309,112);ctx.lineTo(309,155)
          for(let index=0;index<3;index++){
            const across=76+index*78
            ctx.moveTo(across,68);ctx.lineTo(across,155)
            ctx.fillText(index*2+1,across,38);ctx.fillText(index*2+2,across,187)
          }
          ctx.stroke();ctx.fillText('R',309,187)
        }
      })
      const material=new T.MeshBasicMaterial({map:diagram,toneMapped:false})
      letters.set(cheek.name,material)
      add(cheek,new T.PlaneGeometry(left?0.138:0.078,left?0.081:0.043),material,left?0:0.005,left?0.009:0.023,0.001)
      for(const across of [-0.069,0.069]){
        disc(cheek,alloy,across,-0.046,0.001,0.004,0.004)
        disc(cheek,black,across,-0.046,0.003,0.002,0.001)
      }
      if(left){
        disc(cheek,anodized,0.021,-0.039,0.004,0.012,0.009)
        tube(cheek,alloy,[[0.021,-0.039,0.012],[-0.004,-0.017,0.016],[-0.015,0,0.033]],0.004)
        disc(cheek,rubber,-0.016,0,0.037,0.011,0.025)
        disc(cheek,anodized,-0.016,0,0.049,0.007,0.003)
      }
      batch(cheek)
    }
  }else if(classic||lotus||rotary){
    cluster.position.set(0,lotus?-0.176:-0.158,-0.596)
    if(!lotus)cluster.scale.setScalar(0.83)
    const layout=classicGaugeLayout[car.id]??{
      5:[[0,0],[-0.094,-0.003],[0.085,0.012],[0.136,-0.029]],
      11:[[-0.024,0],[-0.128,-0.005],[0.076,0.008]]
    }[car.id]
    const width=classic?0.54:rotary?0.485:0.44
    if(car.id===12||berlinetta)historicBinnacle(cluster,lining,anodized,black,berlinetta)
    else if(gt40){
      pad(cluster,leather,-0.156,-0.021,-0.058,0.798,0.187,0.102,0.043)
      pad(cluster,anodized,-0.156,0.001,-0.012,0.747,0.128,0.018,0.008)
      pad(cluster,rubber,-0.156,0.075,-0.021,0.772,0.023,0.089,0.011)
      const outlet=new T.Group();outlet.name='gt40-vent';cluster.add(outlet)
      outlet.position.set(0.372,-0.044,0.019);outlet.rotation.y=-0.39
      pad(cluster,leather,0.283,-0.037,-0.036,0.137,0.099,0.076,0.011)
      pad(outlet,leather,0,0,-0.028,0.11,0.103,0.072,0.019)
      disc(outlet,black,0,0,.009,.041,.003)
      const rim=[[.041,.007],[.042,.01],[.042,.015],[.041,.018],[.039,.019],[.035,.019],[.034,.018],[.034,.01]]
      add(outlet,new T.LatheGeometry(rim.map(([size,depth])=>new T.Vector2(size,depth)),48),rubber).rotation.x=Math.PI/2
      add(outlet,new T.TorusGeometry(.0346,.00085,6,48),anodized,0,0,.0185)
      for(const offset of [-.024,-.012,0,.012,.024]){
        const span=Math.sqrt(.035**2-offset**2)
        const fin=add(outlet,roundedPad(.0027,2*span,.0068,1,.0009),anodized,offset,0,.0146)
        fin.rotation.y=-.29
      }
      add(outlet,roundedPad(.069,.0031,.0037,1,.001),anodized,0,0,.0181)
      add(outlet,roundedPad(.014,.0075,.0062,1,.0017),rubber,0,0,.022)
      for(let tooth=-2;tooth<=2;tooth++)add(outlet,new T.BoxGeometry(.00072,.005,.001),anodized,tooth*.002,0,.025)
      batch(outlet)
      const switchLegend=texture(1024,64,ctx=>{
        ctx.fillStyle='#171819';ctx.fillRect(0,0,1024,64)
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 43px Arial'
        for(const [index,word] of ['WIPER','LIGHT','PUMP','IGN','FAN','AUX','OIL','FUEL'].entries()){
          const center=index*128+64
          ctx.fillStyle='#050506';ctx.fillText(word,center+1,35,113)
          ctx.fillStyle='#e6ddc5';ctx.fillText(word,center,33,113)
        }
      })
      const engraving=metal(0xe3e2db,0.05,0.55)
      engraving.map=switchLegend;engraving.name='gt40-switch-legend';letters.set(engraving.name,engraving)
      for(const side of [-1,1]){
        pad(cluster,black,side*0.146,-0.057,0.002,0.172,0.065,0.041,0.007)
        for(const up of [-0.036,-0.078])for(const offset of [-0.076,0.076]){
          const east=side*0.146+offset
          disc(cluster,alloy,east,up,0.0228,0.0029,0.0014)
          add(cluster,new T.BoxGeometry(0.0042,0.00072,0.00034),black,east,up,0.0235).rotation.z=side*up*23+offset*74
        }
        for(let index=0;index<4;index++){
          const east=side*(0.088+index*0.038),up=index===0?-0.043:-0.073
          const plate=new T.PlaneGeometry(0.032,0.012),uv=plate.attributes.uv,tile=side<0?3-index:4+index
          plate.userData.byCorner=true
          for(let vertex=0;vertex<uv.count;vertex++)uv.setX(vertex,(tile+uv.getX(vertex))/8)
          add(cluster,plate,engraving,east,-0.038,0.0228)
          disc(cluster,anodized,east,-0.058,0.0233,0.0102,0.0015)
          add(cluster,new T.TorusGeometry(0.00955,0.00058,8,24),alloy,east,-0.058,0.024)
          const nut=new T.CylinderGeometry(0.0081,0.0089,0.0034,6)
          nut.rotateY(side*(index*0.35+0.16));nut.rotateX(Math.PI/2)
          add(cluster,nut,alloy,east,-0.058,0.0257)
          disc(cluster,black,east,-0.058,0.028,0.006,0.003)
          add(cluster,new T.TorusGeometry(0.0043,0.00049,6,24),anodized,east,-0.058,0.0295)
          if(side<0&&index>=2){
            dashSwitch(cluster,index===2?'lightToggle':'wiperToggle',east,-0.058,0.029,0.021,alloy)
            continue
          }
          tube(cluster,alloy,[[east,-0.058,0.029],[east,up,0.045]],0.0024)
          add(cluster,new T.SphereGeometry(0.0034,12,8),alloy,east,up,0.045)
        }
      }
    }
    else{
      pad(cluster,rotary?carbon:anodized,0,-0.029,-0.044,width+0.009,lotus?0.177:0.207,0.069,0.024)
      pad(cluster,black,0,-0.006,-0.013,width,lotus?0.135:0.158,0.019,0.014)
    }
    const tint=panel.needlePaint=basic(gt40||lotus||car.id===12?0xf8f2ce:berlinetta?0xf4cf8f:0xef6624)
    if(car.id===12){
      const lamps=[]
      for(const [east,up,word,tint] of [[-0.144,0.036,'BR',0x865321],[-0.091,0.049,'BEN',0x76231b],[0.084,0.053,'LK',0x76231b],[0.137,0.037,'LK',0x76231b],[0.093,0.011,'OIL',0x0e4b34]]){
        disc(cluster,rubber,east,up,-0.001,0.021,0.009)
        const material=metal(tint,0.18,0.2)
        material.name='kurzheck-lamp-'+lamps.length
        const lens=add(cluster,new T.SphereGeometry(0.018,24,12),material,east,up,0.003)
        lens.scale.z=0.47
        inscription(cluster,word,east,up,0.0116,0.026,0.015,'#ffe498',null)
        lamps.push(material)
      }
      panel.sweep=sim=>{
        lamps[0].emissive.setHex(sim.wheels.some(wheel=>brakeHeatLevel(sim,wheel.brakeTemp,wheel))?0xff7002:0)
        lamps[1].emissive.setHex(panel.engine.lowFuel?0xff1503:0)
        lamps[2].emissive.setHex(sim.rev>=0.94?0xff1503:0)
        lamps[3].emissive.setHex(sim.rev>=0.98?0xff1503:0)
        lamps[4].emissive.setHex(panel.gauges[2].fraction<0.09?0x00ae42:0)
      }
    }
    if(lotus||rotary){
      if(rotary){
        const aux=new T.Group();aux.name='segment-display';cluster.add(aux)
        aux.position.set(0.168,-0.039,0)
        panel.console=instrumentPanel(car,'aux')
        pad(aux,anodized,0,0,-0.005,0.106,0.053,0.015,0.005)
        pad(aux,rubber,0,0,0.002,0.102,0.05,0.004,0.002)
        add(aux,new T.PlaneGeometry(0.094,0.0387),new T.MeshBasicMaterial({map:panel.console.map,toneMapped:false}),0,0,0.0045)
        batch(aux)
      }
      for(const side of [-1,1])for(const edge of [-1,1]){
        const across=side*(width*0.5-0.012),rise=edge*0.042
        disc(cluster,alloy,across,rise,-0.002,0.003,0.005)
        pad(cluster,black,across,rise,0.00065,0.004,0.0008,0.0005).rotation.z=side*edge*0.6
      }
      const center=layout[1][0]
      panel.alerts=mechanicalWarnings(cluster,center)
      const bezel=[[0.0067,-0.004],[0.0067,0.0019],[0.0063,0.0027],[0.0058,0.003],[0.0052,0.0026],[0.0052,0.001]].map(point=>new T.Vector2(...point))
      for(const [index,caption] of ['BRK','TYR','RPM'].entries()){
        const lamp=center+(index-1)*0.024
        add(cluster,new T.LatheGeometry(bezel,36),alloy,lamp,0.052,0).rotation.x=Math.PI/2
        disc(cluster,rubber,lamp,0.052,0.0023,0.0057,0.0019)
        inscription(cluster,caption,lamp,0.0406,0.001,0.021,0.0084,lotus?'#e9d29f':'#fafafa','#0e0e10')
        const across=(rotary?-0.208:-0.192)+index*0.014
        disc(cluster,anodized,across,-0.015,-0.0026,0.006,0.0022)
        add(cluster,new T.CylinderGeometry(0.005,0.005,0.0035,6),alloy,across,-0.015,0).rotation.x=Math.PI/2
        add(cluster,new T.SphereGeometry(0.0033,16,10),rubber,across,-0.015,0.0018)
        const pivot=new T.Vector3(across,-0.015,0.002),axis=new T.Vector3(0,index===1?-0.52:0.52,0.85).normalize()
        const stem=add(cluster,new T.CylinderGeometry(0.00125,0.00185,0.016,12),alloy)
        stem.quaternion.setFromUnitVectors(stem.up,axis);stem.position.copy(pivot).addScaledVector(axis,0.008)
        const tip=add(cluster,new T.CapsuleGeometry(0.00215,0.004,4,12),rotary?rubber:alloy)
        tip.quaternion.copy(stem.quaternion);tip.position.copy(pivot).addScaledVector(axis,0.016)
      }
    }
    const crystal=new T.MeshBasicMaterial({color:0x192836,transparent:true,depthWrite:false,opacity:0.19,toneMapped:false})
    crystal.name='dial-crystal'
    panel.gauges.forEach((gauge,index)=>{
      const {radius}=gauge,[east,up]=layout[index]
      const dial=new T.CircleGeometry(radius,72),uv=dial.attributes.uv
      for(let vertex=0;vertex<uv.count;vertex++)uv.setX(vertex,(index+uv.getX(vertex))/panel.gauges.length)
      if(gt40){
        const gasket=[[0.0056,-0.0034],[0.0056,0.0015],[0.0051,0.0028],[0.0045,0.003],[0,0.003]]
        const seat=new T.LatheGeometry(gasket.map(([offset,depth])=>new T.Vector2(radius+offset,depth)),48)
        add(cluster,seat,black,east,up,0).rotation.x=Math.PI/2
      }else disc(cluster,black,east,up,-0.002,radius+0.005,0.01)
      add(cluster,dial,screen,east,up,dialFaceDepth)
      const rim=[[0.0048,0.001],[0.0048,0.007],[0.0041,0.0083],[0.0034,0.0089],[0.0019,0.0089],[0.0001,0.0077],[-0.0004,0.0066],[-0.0004,0.0031]]
      const flush=gt40&&index>=5
      const seating=depth=>flush&&depth>dialFaceDepth?dialFaceDepth+(depth-dialFaceDepth)*0.51:depth
      gauge.rimDepth=seating(0.0077)
      const bezel=new T.LatheGeometry(rim.map(([offset,depth])=>new T.Vector2(radius+offset,seating(depth))),64)
      add(cluster,bezel,berlinetta||car.id===12&&index?alloy:anodized,east,up,0).rotation.x=Math.PI/2
      const lip=seating(0.0071),rise=flush?0.0057:0.0045
      const lens=new T.LatheGeometry(Array.from({length:11},(_,sample)=>{
        const ratio=sample/10
        return new T.Vector2(radius*ratio,lip+rise*(1-ratio**2))
      }).reverse(),48)
      add(cluster,lens,crystal,east,up,0).rotation.x=Math.PI/2
      const needle=gauge.needle=new T.Group();cluster.add(needle)
      // Set the blade lower under flush auxiliary glass to preserve tip clearance.
      needle.name='gauge-'+index;needle.position.set(east,up,dialFaceDepth+bladeHeight-bladeDepth/2-(flush?0.00045:0))
      needle.userData.radius=radius
      const blade=new T.Shape(),width=Math.min(0.002,radius*0.047)
      gauge.bladeWidth=width
      gauge.shoulder=gt40&&!index?0.15:0
      gauge.tail=gauge.shoulder?0.32:0.21
      const tail=-gauge.tail*radius,shoulder=-gauge.shoulder*radius
      blade.moveTo(tail,-width*1.55);blade.lineTo(tail,width*1.55)
      if(shoulder){blade.lineTo(shoulder,width*1.55);blade.lineTo(shoulder,width)}
      blade.lineTo(0.11*radius,width);blade.lineTo(0.91*radius,width*0.29)
      blade.lineTo(0.91*radius,-width*0.29);blade.lineTo(0.11*radius,-width)
      if(shoulder){blade.lineTo(shoulder,-width);blade.lineTo(shoulder,-width*1.55)}
      blade.closePath()
      add(needle,new T.ExtrudeGeometry(blade,{depth:bladeDepth,bevelEnabled:false}),tint)
      if(car.id===12&&!index){
        const peak=gauge.peak=new T.Group();cluster.add(peak)
        peak.name='peak-rpm';peak.position.set(east,up,0.004)
        add(peak,new T.ExtrudeGeometry(blade,{depth:0.0006,bevelEnabled:false}),metal(0xe73a29,0.04,0.43))
      }
      if(gt40){
        const boss=[[.082,.0026],[.082,.0038],[.061,.0042],[.061,.0061],[.141,.0061],[.141,.0079],[.132,.0085],[.061,.0085]]
        const sleeve=new T.LatheGeometry(boss.map(([size,depth])=>new T.Vector2(size*radius,depth)),20)
        add(cluster,sleeve,black,east,up,0).rotation.x=Math.PI/2
      }else disc(cluster,car.id===12&&!index?alloy:black,east,up,0.007,radius*0.141,0.003)
      const finish=car.id===12&&!index?alloy:anodized,cap=radius*0.071
      disc(cluster,finish,east,up,0.00887,cap,0.00148,gt40?20:42)
      disc(cluster,black,east,up,0.00963,cap*0.99,0.00006,gt40?20:42)
      const notch=Math.asin(0.00035/cap)
      for(const rotation of [0,Math.PI]){
        const shape=new T.Shape()
        shape.absarc(0,0,cap,notch,Math.PI-notch,false);shape.closePath()
        const lobe=add(cluster,new T.ExtrudeGeometry(shape,{depth:0.0004,bevelEnabled:false,curveSegments:12}),finish,east,up,0.0096)
        lobe.rotation.z=0.4+index*2.4+rotation
      }
    })
    batch(cluster)
  }else if(panel.roadDials){
    // One static scale texture, one dynamic atlas and one cover material. The
    // latter remains a single draw even across the separated Chiron displays.
    const face=new T.MeshBasicMaterial({map:panel.dialMap,toneMapped:false})
    const cover=new T.MeshBasicMaterial({name:'dial-crystal',color:italia?0x374253:0x445566,transparent:true,opacity:.132,depthWrite:false,toneMapped:false})
    const paint=panel.needlePaint=basic(italia?0x241c12:chiron?0xff4d36:0xa31322)
    screen.userData.behindCrystal=true
    const scale=huayra ? .000286 : chiron ? .000298 : .000304
    cluster.position.set(0,huayra?-.155:chiron?-.154:-.151,huayra?-.607:-.591)
    pad(cluster,huayra?carbon:black,0,-.028,-.039,italia?.379:.344,.147,.065,.025)
    const atlas=(geometry,x,y,width,height)=>{
      const uv=geometry.attributes.uv,image=panel.map.image
      for(let i=0;i<uv.count;i++)uv.setXY(i,(x+width*uv.getX(i))/image.width,1-(y+height*(1-uv.getY(i)))/image.height)
      return geometry
    }
    if(huayra){
      // The brushed fasteners break up the long dark side cheeks of the binnacle.
      for(const side of [-1,1]){
        const wing=new T.Shape()
        wing.moveTo(.096*side,.053)
        wing.bezierCurveTo(.172*side,.053,.239*side,.025,.239*side,-.002)
        wing.bezierCurveTo(.239*side,-.025,.18*side,-.04,.114*side,-.043)
        wing.lineTo(.096*side,.053)
        const cheek=new T.ExtrudeGeometry(wing,{depth:.015,bevelSize:.0016,bevelThickness:.0015,bevelSegments:2,curveSegments:12})
        add(cluster,cheek,anodized,0,0,-.018)
        const seam=wing.getSpacedPoints(40).map(p=>new T.Vector3(p.x,p.y,-.001));seam.pop()
        add(cluster,new T.TubeGeometry(new T.CatmullRomCurve3(seam,true),52,.00125,6,true),alloy)
        disc(cluster,black,.202*side,-.001,-.001,.011,.007,24)
        disc(cluster,alloy,.202*side,-.001,.0025,.008,.003,24)
        disc(cluster,anodized,.202*side,-.001,.004,.0035,.001,6)
      }
      pad(cluster,anodized,0,0,-.001,.087,.091,.009)
      pad(cluster,black,0,0,.003,.082,.087,.002)
      add(cluster,new T.PlaneGeometry(.079,.0835),screen,0,0,.00435)
      add(cluster,new T.PlaneGeometry(.079,.0835),cover,0,0,.0054)
      panel.driveWindows=[[0,.0124,.00435,.05,.021],[-.0262,-.0178,.00435,.013,.014]]
    }else{
      for(const side of [-1,1]){
        const east=side*(italia ? .121 : .114)
        if(chiron){
          const r=.0472
          disc(cluster,anodized,east,0,-.018,r+.003,.038)
          const dial=atlas(new T.CircleGeometry(r,72),side<0?4:328,4,320,320)
          add(cluster,dial,screen,east,0,.00155)
          add(cluster,dialLens(r),cover,east,0,-.0056).rotation.x=Math.PI/2
          add(cluster,new T.TorusGeometry(r+.0003,.0015,6,72),anodized,east,0,.0027)
        }else{
          pad(cluster,anodized,east,0,-.004,.116,.085,.012,.005)
          pad(cluster,black,east,0,.0011,.113,.082,.003,.0014)
          add(cluster,atlas(new T.PlaneGeometry(.1098,.078),side<0?4:368,4,360,256),screen,east,0,.0029)
          add(cluster,new T.PlaneGeometry(.1098,.078),cover,east,0,.004)
        }
      }
      const w=italia?104:120,h=italia?103:68
      const window=atlas(new T.PlaneGeometry(w*scale,h*scale),italia?732:656,italia?7:5,w,h)
      const level=-(italia?99:87)*scale,depth=dialFaceDepth+.00027
      add(cluster,window,screen,0,level,depth)
      panel.driveWindows=italia?
        [[-.121,-.004,.0029,.065,.028],[0,level,depth,.02,.022]]:
        [[0,level,depth,.031,.014],[-.114,-.0047,.00155,.019,.021]]
    }
    for(const [index,dial] of panel.roadDials.entries()){
      const radius=dial.small ? .0265 : 208*scale
      const side=index%2===0?-1:1
      const east=huayra?side*(dial.small ? .172 : .108):0,up=dial.small?-.074:0
      const segments=dial.small?48:96
      const dialFace=new T.CircleGeometry(radius,segments),uv=dialFace.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setX(i,(index+uv.getX(i))/panel.roadDials.length)
      disc(cluster,black,east,up,-.014,radius+.0038,.033,segments/2)
      add(cluster,dialFace,face,east,up,dialFaceDepth)
      const lip=[[.004,-.004],[.004,.0059],[.0031,.0084],[.0018,.0091],[-.0002,.0091],[-.0015,.0081],[-.0015,.0031]]
      add(cluster,new T.LatheGeometry(lip.map(([x,z])=>new T.Vector2(radius+x,z)),segments),italia?anodized:alloy,east,up).rotation.x=Math.PI/2
      add(cluster,new T.TorusGeometry(radius+.0017,.00066,6,segments),huayra?anodized:alloy,east,up,.0091)
      add(cluster,dialLens(radius-.0009),cover,east,up).rotation.x=Math.PI/2
      const needle=dial.needle=new T.Group();cluster.add(needle)
      needle.name=dial.name+'-needle';needle.userData.length=.91*radius
      needle.position.set(east,up,dialFaceDepth+bladeHeight-bladeDepth/2)
      const width=dial.small ? .00097 : italia ? .00163 : .00138,tail=.21
      Object.assign(dial,{radius,bladeWidth:width,rimDepth:.0081,tail,shoulder:0})
      const blade=new T.Shape()
      for(const [station,girth] of [[-tail,-1.55],[.11,-1],[.91,-.29],[.91,.29],[.11,1],[-tail,1.55]]){
        if(station===-tail&&girth<0)blade.moveTo(station*radius,girth*width)
        else blade.lineTo(station*radius,girth*width)
      }
      blade.closePath()
      add(needle,new T.ExtrudeGeometry(blade,{depth:bladeDepth,bevelEnabled:false}),paint)
      disc(cluster,anodized,east,up,.0065,radius*.141,.0024,32)
      disc(cluster,alloy,east,up,.008,radius*.111,.0012,32)
      disc(cluster,italia?black:anodized,east,up,.0089,radius*.089,.0009,28)
      if(huayra)disc(cluster,alloy,east,up,.0095,radius*.048,.00055,16)
    }
    batch(cluster)
  }else if(panel.rallyDials){
    const scale=0.000284
    const crystal=new T.MeshBasicMaterial({name:'dial-crystal',color:0x778999,transparent:true,opacity:0.12,depthWrite:false,toneMapped:false})
    screen.userData.behindCrystal=true
    cluster.position.set(0,-0.161,-0.592)
    pad(cluster,rubber,0,-0.014,-0.039,0.455,0.161,0.069,0.012)
    for(const dial of panel.rallyDials){
      const {east,radius,title}=dial
      const across=(east-720)*scale,discFace=new T.CircleGeometry(radius*scale,80),uv=discFace.attributes.uv
      for(let vertex=0;vertex<uv.count;vertex++)uv.setXY(vertex,(east+2*radius*(uv.getX(vertex)-0.5))/1440,0.5+2*radius*(uv.getY(vertex)-0.5)/416)
      disc(cluster,black,across,0,-0.004,(radius+8)*scale,0.016)
      add(cluster,discFace,screen,across,0,0.0045)
      add(cluster,dialLens(radius*scale),crystal,across,0,0).rotation.x=Math.PI/2
      add(cluster,new T.TorusGeometry((radius+2)*scale,0.0016,8,64),anodized,across,0,0.0078)
      add(cluster,new T.CylinderGeometry((radius+2)*scale,(radius+2)*scale,0.004,64,1,true),anodized,across,0,0.0058).rotation.x=Math.PI/2
      dial.needle=pointer(title.toLowerCase()+'-needle',across,(radius-22)*scale,0xff4a1b)
      dial.needle.userData.scaleRadius=(radius-15)*scale
    }
    for(const side of [-1,1])for(const end of [-1,1])disc(cluster,alloy,side*0.211,end*0.057,-0.003,0.004,0.005)
    batch(cluster)
  }else if(fit){
    cluster.position.set(0,-0.139,-0.599)
    const scale=0.000269
    for(const [east,radius] of [[339,151],[720,201],[1100,150]]){
      const discFace=new T.CircleGeometry(radius*scale,96),uv=discFace.attributes.uv
      for(let index=0;index<uv.count;index++)uv.setXY(index,(east+2*radius*(uv.getX(index)-0.5))/1440,0.5+2*radius*(uv.getY(index)-0.5)/416)
      const across=(east-720)*scale
      disc(cluster,black,across,0,-0.035,(radius+12)*scale,0.074)
      add(cluster,discFace,screen,across,0,0.003)
      add(cluster,new T.TorusGeometry((radius+4)*scale,0.0017,8,72),anodized,across,0,0.004)
    }
    const tach=pointer('tach-needle',-381*scale,123*scale,0xef6134)
    const speed=pointer('speed-needle',0,172*scale,0xf45130)
    panel.tach=sim=>{
      tach.rotation.z=dialAngle(sim.rev*car.rpm/8000)
      speed.rotation.z=dialAngle(Math.abs(sim.speed)*3.6/220)
    }
    batch(cluster)
  }else if(f1||mx5||spyder||nismo){
    pad(cluster,f1?carbon:black,0,-0.022,-0.04,0.398,0.164,0.069,0.024)
    const scale=mx5?roadsterDialScale:0.000321,spacing=spyder?398:mx5?389:410
    const centerDistance=mx5?roadsterDialSpacing:spacing*scale
    const face=f1?new T.MeshBasicMaterial({map:panel.dialMap,toneMapped:false}):screen
    const crystal=new T.MeshBasicMaterial({name:'dial-crystal',color:0x778999,transparent:true,opacity:0.12,depthWrite:false,toneMapped:false})
    face.userData.behindCrystal=true
    for(const offset of [-spacing,0,spacing]){
      const radius=spyder?offset?149:199:mx5?offset?148:196:offset?155:204,east=Math.sign(offset)*centerDistance
      disc(cluster,anodized,east,0,-0.012,(radius+12)*scale,0.022)
      disc(cluster,black,east,0,0.001,(radius+6)*scale,0.006)
      const dial=new T.CircleGeometry(radius*scale,80),uv=dial.attributes.uv
      for(let vertex=0;vertex<uv.count;vertex++)uv.setXY(vertex,(720+offset+(uv.getX(vertex)-0.5)*2*radius)/1440,0.5+(uv.getY(vertex)-0.5)*2*radius/416)
      add(cluster,dial,face,east,0,0.0045)
      add(cluster,dialLens(radius*scale),crystal,east,0,0).rotation.x=Math.PI/2
      const lip=(radius+5)*scale
      add(cluster,new T.TorusGeometry(lip,0.0021,10,64),f1?anodized:alloy,east,0,0.0078)
      add(cluster,new T.CylinderGeometry(lip,lip,0.004,64,1,true),anodized,east,0,0.0058).rotation.x=Math.PI/2
    }
    if(f1){
      columnStalks()
      for(const dial of panel.mclarenDials){
        dial.needle=pointer(dial.name+'-needle',(dial.east-720)*scale,(dial.radius-7)*scale,0x211d1d,(208-dial.down)*scale)
      }
      for(const side of [-1,1]){
        const across=side*centerDistance,up=-0.067
        pad(cluster,anodized,across,up,-0.0005,0.091,0.024,0.012,0.004)
        pad(cluster,black,across,up,0.006,0.085,0.019,0.002)
        const geometry=new T.PlaneGeometry(250*scale,48*scale),uv=geometry.attributes.uv
        for(let index=0;index<uv.count;index++)uv.setXY(index,(256+side*128+(uv.getX(index)-0.5)*250)/512,(2+uv.getY(index)*48)/52)
        add(cluster,geometry,screen,across,up,0.0072)
      }
    }else if(mx5){
      const tach=pointer('tach-needle',0,163*scale,0xef4134)
      const speed=pointer('speed-needle',centerDistance,119*scale,0xf2f2ec)
      panel.tach=sim=>{
        tach.rotation.z=dialAngle(sim.rev*car.rpm/8000)
        speed.rotation.z=dialAngle(Math.abs(sim.speed)*3.6/240)
      }
    }else{
      const length=(spyder?121:132)*scale
      const speed=pointer('speed-needle',-centerDistance,length,spyder?0xe8e7dc:0xec6432)
      const tach=pointer('tach-needle',0,(spyder?165:174)*scale,nismo?0xffffff:spyder?0xf3f0e7:0xec6432)
      const auxiliary=pointer('aux-needle',centerDistance,length,spyder?0xb9f947:0xec6432)
      panel.tach=sim=>{
        speed.rotation.z=dialAngle(Math.abs(sim.speed)*3.6/(spyder?350:360))
        tach.rotation.z=dialAngle(sim.rev*car.rpm/(spyder?10000:8000))
        if(spyder){
          tach.userData.enamel.setHex(sim.rev>0.95?0xff4135:0xf3f0e7)
          const battery=sim.energy
          if(battery){
            const net=Number.isFinite(battery.driveKW)&&Number.isFinite(battery.regenKW)?netBatteryPower(sim):null
            const capacity=(net<0?battery.recovery:battery.peak/0.93)*0.001
            auxiliary.visible=net!==null&&Number.isFinite(capacity)&&capacity>0
            if(!auxiliary.visible)return
            auxiliary.userData.enamel.setHex(net<0?0x49eeb2:0xb9f947)
            auxiliary.rotation.z=dialAngle(Math.abs(net)/capacity)
          }else{
            const brake=brakeRequest(sim),braking=brake>0.01
            auxiliary.visible=true
            auxiliary.userData.enamel.setHex(braking?0xff4135:0xb9f947)
            auxiliary.rotation.z=dialAngle(braking?brake:driveRequest(sim))
          }
        }else auxiliary.rotation.z=dialAngle(sim.boost)
      }
    }
    batch(cluster)
  }else{
  pad(cluster,formula||competition?carbon:black,0,-0.023,-0.034,0.502,0.182,0.063,0.031)
  if(formula||competition)pad(cluster,black,0,0,-0.01,0.459,0.145,0.022,0.012)
  if(!flatSix)add(cluster,new T.PlaneGeometry(0.44,0.127),screen,0,0,0.002)
  if(panel.bezel==='dual'){
    if(cvt){cluster.position.y=-0.15;cluster.scale.setScalar(0.91)}
    for(const side of [-1,1])add(cluster,new T.TorusGeometry(0.0605,0.0012,8,80),anodized,0.10633*side,0,0.004)
    if(cvt){
      const scale=0.44/1440,speedRange=Math.ceil(car.limit/40)*40,rpmRange=(Math.ceil(car.rpm/1000)+1)*1000
      const tach=pointer('tach-needle',-348*scale,169*scale,0xff303e)
      const speed=pointer('speed-needle',348*scale,169*scale,0xff303e)
      panel.tach=sim=>{
        tach.rotation.z=dialAngle(sim.rev*car.rpm/rpmRange)
        speed.rotation.z=dialAngle(Math.abs(sim.speed)*3.6/speedRange)
      }
      batch(cluster)
    }else if(nsx){
      const scale=0.44/1440,off=0x231e1d
      const tach=pointer('tach-needle',-348*scale,168*scale,0xffdd21)
      const speed=pointer('speed-needle',348*scale,168*scale,0xffdd21)
      for(const side of [-1,1])disc(cluster,black,side*0.031,0.041,0.0035,0.0065,0.002)
      batch(cluster)
      const lamp=(name,east)=>{
        const lens=disc(cluster,new T.MeshBasicMaterial({color:off,toneMapped:false}),east,0.041,0.0048,0.0048,0.001)
        lens.name=name
        return lens.material.color
      }
      const power=lamp('nsx-power-lamp',-0.031),limit=lamp('nsx-limit-lamp',0.031)
      panel.tach=sim=>{
        const rpm=sim.rev*car.rpm,redline=sim.gear<=2?7500:7700
        tach.rotation.z=dialAngle(rpm/9000)
        speed.rotation.z=dialAngle(Math.abs(sim.speed)*3.6/320)
        const enabled=sim.gear>0&&!sim.reversing&&sim.shift<=0&&driveRequest(sim)*90>=17
        const flash=reducedMotion?.matches||sim.clock%0.25<0.125,turns=Math.round(rpm)
        power.setHex(enabled&&(turns>=7100||flash&&turns>=6900)?0x4aff67:off)
        limit.setHex(enabled&&(turns>=redline||flash&&turns>=redline-200)?0xff3122:off)
      }
    }
  }else if(flatSix){
    columnStalks(true)
    binnacle992(cluster,trim992)
    const scale=7*0.0254/Math.hypot(493,343),width=493*scale,height=343*scale
    // One cover material, so the three pieces batch into a single draw.
    // Keeping the LCD and the physical needle behind it lets the reflected
    // steering wheel move over both as the driver turns into a corner.
    const crystal=new T.MeshBasicMaterial({name:'dial-crystal',color:0x344054,transparent:true,opacity:0.145,depthWrite:false,toneMapped:false})
    screen.userData.behindCrystal=true
    for(const side of [-1,1]){
      const offset=side*461.5*scale,up=-2.5*scale
      pad(cluster,anodized,offset,up,-0.003,width+0.006,height+0.006,0.009,0.003)
      const display=new T.PlaneGeometry(width,height),uv=display.attributes.uv
      for(let index=0;index<uv.count;index++)uv.setXY(index,((side<0?12:935)+493*uv.getX(index))/1440,(34+343*uv.getY(index))/416)
      add(cluster,display,screen,offset,up,0.002)
      add(cluster,new T.PlaneGeometry(width,height),crystal,offset,up,0.0037)
    }
    const dial=new T.CircleGeometry(0.0624,112),uv=dial.attributes.uv
    for(let index=0;index<uv.count;index++)uv.setXY(index,0.5+(uv.getX(index)-0.5)*408/1440,0.5+(uv.getY(index)-0.5)*408/416)
    disc(cluster,black,0,0,-0.002,0.064,0.01)
    add(cluster,dial,screen,0,0,0.0035)
    const rim=[[.0649,.001],[.0649,.007],[.0638,.0092],[.0622,.0092],[.061,.0085],[.0594,.0053],[.0592,.0034]]
    add(cluster,new T.LatheGeometry(rim.map(([radius,z])=>new T.Vector2(radius,z)),112),anodized).rotation.x=Math.PI/2
    add(cluster,new T.TorusGeometry(0.0641,0.00057,6,112),alloy,0,0,0.0087)
    add(cluster,dialLens(0.0612),crystal).rotation.x=Math.PI/2
    const tach=new T.Group();tach.name='tach-needle';cluster.add(tach);tach.position.z=0.006
    const enamel=basic(gtTouring?0xf5f7f9:0xffdc34)
    // Two tapered layers distinguish the luminous core and the dark blade,
    // including the short counterweight on the far side of the spindle.
    for(const lit of [false,true]){
      const tip=lit ? .049 : .052,tail=lit ? -.008 : -.0126
      const w=lit ? .0009 : .00155,end=lit ? .00033 : .00068
      const blade=new T.Shape()
      blade.moveTo(tail,-w);blade.lineTo(.002,-w);blade.lineTo(tip,-end)
      blade.lineTo(tip,end);blade.lineTo(.002,w);blade.lineTo(tail,w);blade.closePath()
      const geometry=new T.ExtrudeGeometry(blade,{depth:lit ? .00034 : .00091,bevelEnabled:false})
      add(tach,geometry,lit?enamel:anodized,0,0,lit ? .00045 : -.0005)
    }
    pad(tach,anodized,-0.011,0,0.0003,0.0035,0.0038,0.0014,0.0005)
    disc(cluster,anodized,0,0,0.0078,0.00455,0.0017)
    const pin=add(cluster,new T.SphereGeometry(.00397,32,12),alloy,0,0,.00864)
    pin.scale.z=.226
    const {lamps,update:updateShiftStrips}=tachShiftStrips()
    panel.tach=sim=>{
      tach.rotation.z=-Math.PI*(0.875+Math.min(1.111,sim.rev)*1.125)
      updateShiftStrips(sim.rev)
    }
    batch(tach);batch(cluster)
    cluster.add(lamps)
  }else if(!formula&&!competition||analogue){
    for(const radius of [0.064,0.0665])add(cluster,new T.TorusGeometry(radius,0.0014,8,80),radius===0.064?alloy:black,0,0,0.006)
    if(!italia&&panel.bezel!=='single')for(const side of [-1,1])add(cluster,new T.TorusGeometry(0.048,0.001,6,72),anodized,0.092*side,0,0.004)
  }
  }
  wheel.name='steering-wheel'
  root.add(wheel);wheel.position.set(0,-0.236,-0.447)
  if(plaid){
    for(const side of [-1,1]){
      const grip=[[0.126*side,0.072,0.004],[0.144*side,0.063,0.005],[0.153*side,0.027,0.005],[0.15*side,-0.041,0.006],[0.136*side,-0.08,0.003],[0.105*side,-0.104,0],[0.04*side,-0.11,0],[0,-0.11,0]]
      tube(wheel,leather,grip,0.022)
      add(wheel,new T.SphereGeometry(0.022,20,16),leather,side*0.126,0.072,0.004)
      tube(wheel,anodized,grip.slice(2).map(([east,up,south])=>[east*0.916,up*0.925,south+0.018]),0.0014)
      pad(wheel,black,side*0.102,0.004,0,0.096,0.066,0.036,0.014).rotation.z=side*0.113
      pad(wheel,anodized,side*0.103,0.006,0.016,0.077,0.055,0.01,0.009)
      pad(wheel,black,side*0.103,0.006,0.019,0.074,0.052,0.008,0.009)
      pad(wheel,rubber,side*0.052,-0.071,-0.004,0.04,0.085,0.028,0.013).rotation.z=side*0.49
      const control=side*0.102
      add(wheel,new T.CylinderGeometry(0.009,0.009,0.02,20),anodized,control,0.006,0.024).rotation.z=Math.PI/2
      for(let step=-3;step<=3;step++)pad(wheel,alloy,control,0.006+step*0.0025,0.024+Math.sqrt(0.009**2-(step*0.0025)**2),0.017,0.0008,0.001)
      inscription(wheel,side<0?'◀  ▶':'＋  −',control,0.024,0.024,0.046,0.009)
    }
    pad(wheel,leather,0,-0.001,0.006,0.153,0.119,0.043,0.021)
    pad(wheel,rubber,0,0.005,0.023,0.141,0.106,0.02,0.01)
    inscription(wheel,'T E S L A',0,0.012,0.0335,0.093,0.017,'#c2c8cc','#17181b')
  }else if(yoke){
    const yokeMetal=metal(valkyrie?0xc8d1b0:0xabb6bf,0.76,0.27)
    pad(wheel,carbon,0,valkyrie?0.078:0.094,0,valkyrie?0.267:0.304,0.043,0.038,0.014)
    pad(wheel,carbon,0,-0.094,0,valkyrie?0.209:0.265,0.055,0.038,0.014)
    pad(wheel,carbon,0,0,-0.004,0.262,0.117,0.035,0.016)
    for(const side of [-1,1]){
      const grip=[[0.099*side,0.079,0],[0.145*side,0.076,0],[0.155*side,0.037,0.004],[0.152*side,-0.019,0.006],[0.136*side,-0.074,0],[0.088*side,-0.094,0]]
      tube(wheel,rubber,grip,0.021)
      tube(wheel,thread,grip.map(([east,up,south])=>[east-side*0.008,up,south+0.0194]),0.00095)
      pad(wheel,yokeMetal,side*0.092,0.075,0.026,0.032,0.019,0.014,0.004)
      pad(wheel,yokeMetal,side*0.092,-0.075,0.026,0.032,0.019,0.014,0.004)
      const upper=ep9?side<0?'MAP':'PIT':side>0?valkyrie?'LAUNCH':'OVTK':valkyrie?'MODE':'PIT'
      inscription(wheel,upper,side*0.092,0.075,0.033,0.035,0.011,'#091015',ep9?'#61e2dc':valkyrie?'#baf05c':'#ff933c')
      inscription(wheel,side>0?'+':'−',side*0.092,-0.075,0.033,0.023,0.014)
      const knob=side*0.104
      disc(wheel,anodized,knob,-0.019,0.019,0.019,0.013)
      disc(wheel,side<0?thread:red,knob,-0.019,0.027,0.016,0.008)
      disc(wheel,rubber,knob,-0.019,0.033,0.013,0.006)
      inscription(wheel,ep9?side<0?'RGEN':'TQ':valkyrie?side<0?'LIFT':'WIPER':side<0?'DRS':'MODE',knob,-0.019,0.0365,0.022,0.008)
      disc(wheel,side>0?yellow:thread,knob,0.028,0.02,0.011,0.009)
      const paddle=new T.Group();wheel.add(paddle);paddle.position.set(side*0.128,-0.017,-0.03)
      paddleBlade(paddle,yokeMetal,side,0.053,0.026,0.108,0.014,0.12)
      batch(paddle);paddles.push({paddle,side})
    }
    const rail=valkyrie?0.079:0.094
    pad(wheel,black,0,rail,0.021,0.149,0.013,0.006)
    if(ep9){
      panel.wheel=instrumentPanel(car,'wheel')
      const inset=new T.Group();inset.name='wheel-display';wheel.add(inset)
      pad(inset,anodized,0,0.009,0.019,0.153,0.073,0.019,0.006)
      pad(inset,black,0,0.009,0.029,0.149,0.069,0.007)
      add(inset,new T.PlaneGeometry(0.141,0.0564),new T.MeshBasicMaterial({map:panel.wheel.map,toneMapped:false}),0,0.009,0.033)
      batch(inset)
    }
    if(one){
      disc(wheel,anodized,0,0.003,0.019,0.058,0.02)
      disc(wheel,black,0,0.003,0.031,0.053,0.014)
      inscription(wheel,'AMG',0,0.006,0.039,0.066,0.017,'#f1f6f9','#151b20')
    }
  }else if(senna||jesko){
    for(const side of [-1,1]){
      const grip=[[0,0.18,0],[0.09*side,0.164,0],[0.163*side,0.102,0],[0.19*side,0.029,0.003],[0.18*side,-0.067,0],[0.125*side,-0.142,0],[0.074*side,-0.156,0],[0,-0.156,0]]
      tube(wheel,rubber,grip,0.019)
      tube(wheel,thread,grip.map(([east,up,south])=>[east*0.944,up*0.944,south+0.016]),0.0012)
      pad(wheel,carbon,side*0.108,-0.004,-0.003,0.148,0.043,0.022,0.008).rotation.z=side*0.17
      pad(wheel,anodized,side*0.112,-0.015,0.009,0.114,0.006,0.004).rotation.z=side*0.17
      pad(wheel,carbon,side*0.027,-0.101,-0.003,0.02,0.117,0.023,0.008).rotation.z=side*0.202
      if(jesko){
        pad(wheel,anodized,side*0.109,0.003,0.014,0.067,0.052,0.011,0.005)
        pad(wheel,black,side*0.109,0.003,0.02,0.063,0.048,0.005,0.002)
        inscription(wheel,side<0?'LIFT':'MODE',side*0.109,0.013,0.023,0.046,0.015,'#e3f18d')
        inscription(wheel,'−   +',side*0.109,-0.008,0.023,0.046,0.012)
      }
      const paddle=new T.Group();wheel.add(paddle);paddle.position.set(side*0.128,-0.024,-0.033)
      if(jesko)pad(paddle,anodized,-side*0.046,0.003,-0.006,0.096,0.023,0.018,0.007)
      paddleBlade(paddle,carbon,side,0.044,0.036,0.143,0.012,0.18)
      batch(paddle);paddles.push({paddle,side})
    }
    pad(wheel,thread,0,0.18,0,0.013,0.039,0.039,0.006)
  }else if(racer||grandPrix){
    const layout=grandPrix?[
      [0.087,0.098,4,3,0xf9d534],[0.091,0.103,4,4,0xff625a],
      [0.083,0.094,4,3,0x42dfc0]
    ]:modern?[
      [0.084,0.101,4,4,0xffd629],[0.078,0.088,4,3,0xe63d41],
      [0.073,0.087,3,4,0xf6f7f7],[0.065,0.093,4,4,0xbdea13],
      [0.075,0.09,3,3,0xc51721]
    ]:[
      [0.078,0.088,4,3,0xee6042],[0.066,0.099,3,2,0x29d8c6],
      [0.069,0.083,4,3,0x63bfff],[0.083,0.097,4,4,0xffdc27],
      [0.077,0.088,3,4,0x9af225],[0.087,0.106,3,2,0xf24442],
      [0.072,0.082,4,2,0xf9d533],[0.068,0.096,3,3,0x7aaaff]
    ]
    const [top,bottom,count,dials,tint]=layout[grandPrix?[1,2,4].indexOf(car.id):car.id-(modern?6:15)]??layout[0]
    const enamel=basic(tint),controlColors=[enamel,yellow,basic(0x52ceff),basic(0x89eb7d)]
    wheelPalette=colorBatch(controlColors)
    const mapping=car.type==='G'?[
      ['PIT RAD WIP ABS','FLA TC ACK LIM','TC ABS MAP'],
      ['RAD LIM WIP','FLA TC OK','ABS TC'],
      ['RAD WIP PIT N','FLA ACK TC LIM','TC ABS MAP BB'],
      ['PIT WIP RAD N','FLA ACK TC BOX','ABS TC MAP BB'],
      ['PIT DRK RAD','WIP TC FLA','ABS MAP TC BB'],
      ['RAD PIT WIP','FLA LIM N','TC ABS'],
      ['LIM PIT RAD N','FLA DRK ACK TC','ABS TC'],
      ['PIT WIP RAD','ACK FLA LIM','TC ABS BB']
    ][car.id-15].map(row=>row.split(' ')):null
    pad(wheel,carbon,0,(top-bottom)/2,-0.007,grandPrix?0.234:0.216,top+bottom-0.015,0.024,0.011)
    const buttonSeat=new T.LatheGeometry([
      [0.013,0.001],[0.013,0.0088],[0.0125,0.0101],[0.0117,0.0108],[0.0106,0.0108]
    ].map(point=>new T.Vector2(...point)),28)
    const buttonCap=new T.LatheGeometry([
      [0.009,0.012],[0.009,0.0167],[0.0086,0.01755],[0.008,0.018],[0,0.018]
    ].map(point=>new T.Vector2(...point)),28)
    const indicatorRing=new T.LatheGeometry([
      [0.011,0.009],[0.011,0.0141],[0.0105,0.015],[0.00945,0.015],[0.0093,0.0146],[0.0093,0.011]
    ].map(point=>new T.Vector2(...point)),28)
    if(grandPrix)pad(wheel,black,0,0.066,0.009,0.121,0.013,0.012,0.004)
    else if(car.id===17){
      disc(wheel,black,0,0.018,0.009,0.031,0.009)
      add(wheel,new T.TorusGeometry(0.027,0.001,8,52),alloy,0,0.018,0.014)
      inscription(wheel,'M4 GT3',0,0.018,0.0145,0.043,0.014)
      for(const side of [-1,1]){
        pad(wheel,black,side*0.052,0.021,0.012,0.023,0.044,0.014,0.006)
        const roller=add(wheel,new T.CylinderGeometry(0.009,0.009,0.03,24),enamel,side*0.052,0.021,0.018)
        for(let ridge=-4;ridge<=4;ridge++)add(wheel,new T.TorusGeometry(0.009,0.0006,6,24),rubber,roller.position.x,0.021+0.003*ridge,0.018).rotation.x=Math.PI/2
        pad(wheel,carbon,side*0.113,-0.06,-0.049,0.05,0.053,0.01,0.005).rotation.z=side*0.337
      }
    }else{
      pad(wheel,black,0,0.016,0.007,0.102,0.056,0.007)
      inscription(wheel,car.brand.toUpperCase(),0,0.024,0.011,0.084,0.02)
      inscription(wheel,car.name,0,0.004,0.011,0.072,0.014)
    }
    for(const side of [-1,1]){
      const grip=[[side*.086,top-.021,-.009],[side*.134,top-.015,0],[side*.153,.03,.004],[side*.147,-.035,.005],[side*.122,-bottom+.017,0],[side*.086,-bottom+.021,-.009]]
      const spine=new T.CatmullRomCurve3(grip.map(point=>new T.Vector3(...point)))
      const handle=new T.TubeGeometry(spine,36,.019,14)
      if(racer&&side>0){
        const path=spine.getSpacedPoints(12),segments=[]
        for(let step=1;step<path.length;step++){
          const {x,y}=path[step-1],dx=path[step].x-x,dy=path[step].y-y
          segments.push({x,y,dx,dy,inverse:1/(dx*dx+dy*dy)})
        }
        wheel.userData.racingProfile={top,bottom:-bottom,grip:segments,paddles}
      }
      const {position,normal}=handle.attributes,indices=Array.from(handle.index.array)
      const thread=[]
      for(let station=0;station<=36;station++){
        const center=spine.getPointAt(station/36)
        const tangent=handle.tangents[station]
        const forward=new T.Vector3(0,0,1).addScaledVector(tangent,-tangent.z).normalize()
        const across=new T.Vector3().crossVectors(forward,tangent)
        const shoulder=T.MathUtils.smoothstep(Math.abs(center.x),.096,.132)
        const thickness=.008+.011*shoulder
        for(let step=0;step<=14;step++){
          const angle=step*Math.PI/7
          const direction=forward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle))
          normal.setXYZ(station*15+step,direction.x,direction.y,direction.z)
          const sample=direction.multiplyScalar(thickness).add(center)
          position.setXYZ(station*15+step,sample.x,sample.y,sample.z)
        }
        if(Math.abs(center.x)>.107)thread.push(new T.Vector3().fromBufferAttribute(position,station*15+(side>0?13:1)))
      }
      for(let step=1;step<13;step++)indices.push(0,step,step+1,540,541+step,540+step)
      handle.setIndex(indices)
      add(wheel,handle,rubber)
      add(wheel,new T.TubeGeometry(new T.CatmullRomCurve3(thread),34,.001,6),enamel)
      const labels=mapping?mapping[side<0?0:1]:grandPrix?(side<0?['PIT','RAD','N','OV']:['DRS','+1','ACK','−1']):side<0?['PIT','RAD','WIP','HYB']:['FLA','TC','ACK','LIM']
      for(let index=0;index<count;index++){
        const base=grandPrix?.093:index===count-1&&dials===4?.091:.082
        const across=side*(base+Math.sin(index*Math.PI/(count-1))*.011)
        const rise=top-0.026-index*(top+bottom-0.068)/(count-1)
        add(wheel,buttonSeat,black,across,rise,0).rotation.x=Math.PI/2
        let mount=wheel,x=across,y=rise
        let ring=controlColors[side>0?3-index:index]
        if(grandPrix&&labels[index]==='DRS'){
          ring=basic(0x43454b);ring.name='drs-indicator'
          panel.dragIndicator=sim=>ring.color.setHex(wingLamp(sim))
          mount=new T.Group();mount.name='drs-switch';wheel.add(mount)
          mount.position.set(across,rise,0);x=0;y=0
        }
        add(wheel,indicatorRing,ring,across,rise,0).rotation.x=Math.PI/2
        add(mount,buttonCap,black,x,y,0).rotation.x=Math.PI/2
        inscription(mount,labels[index],x,y,0.01816,0.014,0.0068)
      }
      const paddle=new T.Group();wheel.add(paddle);paddle.position.set(side*0.117,-0.016,-0.04)
      paddleBlade(paddle,carbon,side,0.037,0.029,0.103,0.011,0.141)
      batch(paddle);paddles.push({paddle,side})
    }
    const dialSeat=new T.LatheGeometry([
      [0.0175,0.003],[0.0175,0.0098],[0.017,0.011],[0.0135,0.011]
    ].map(point=>new T.Vector2(...point)),36)
    const selector=new T.LatheGeometry([
      [0.0117,0.013],[0.0117,0.0154],[0.0106,0.0199],[0.0098,0.0205],[0,0.0205]
    ].map(point=>new T.Vector2(...point)),60)
    const {position}=selector.attributes
    for(let vertex=0;vertex<position.count;vertex++){
      const across=position.getX(vertex),depth=position.getZ(vertex)
      const ridge=1+0.064*Math.cos(15*Math.atan2(across,depth))
      position.setX(vertex,across*ridge);position.setZ(vertex,depth*ridge)
    }
    selector.computeVertexNormals()
    const majorTick=new T.BoxGeometry(0.0026,0.0015,0.0006)
    const minorTick=new T.BoxGeometry(0.0018,0.0008,0.0006)
    for(let index=0;index<dials;index++){
      const east=(index-(dials-1)/2)*0.039,up=0.032-bottom
      add(wheel,dialSeat,anodized,east,up,0).rotation.x=Math.PI/2
      disc(wheel,controlColors[index],east,up,0.012,0.014,0.006)
      add(wheel,selector,black,east,up,0).rotation.x=Math.PI/2
      for(let tick=0;tick<12;tick++){
        const angle=tick*Math.PI/6
        add(wheel,tick%3?minorTick:majorTick,alloy,east+0.0155*Math.cos(angle),up+0.0155*Math.sin(angle),0.0111).rotation.z=angle
      }
      const rotation=(index-1)*Math.PI/6
      pad(wheel,anodized,east,up,0.021,0.0054,0.019,0.0036,0.0014).rotation.z=rotation
      add(wheel,new T.BoxGeometry(0.0016,0.007,0.00055),controlColors[index],east-0.0052*Math.sin(rotation),up+0.0052*Math.cos(rotation),0.0229).rotation.z=rotation
      inscription(wheel,(mapping?mapping[2]:grandPrix?['DIFF','ERS','MAP','BB']:['TC','ERS','MAP','BB'])[index],east,up+0.023,0.00516,0.024,0.008)
    }
  }else if(ultra){
    for(const side of [-1,1]){
      const contour=[[0,0.149,0],[side*0.095,0.147,0],[side*0.155,0.127,0],[side*0.184,0.078,0.003],[side*0.19,0,0.004],[side*0.181,-0.081,0.003],[side*0.148,-0.129,0],[side*0.091,-0.146,0],[0,-0.15,0]]
      tube(wheel,leather,contour,0.021)
      tube(wheel,yellow,contour.map(([east,up,south])=>[east*0.944,up*0.932,south+0.018]),0.0011)
      tube(wheel,carbon,contour.slice(5),0.0213)
    }
    pad(wheel,yellow,0,0.149,0,0.014,0.043,0.043,0.013)
  }else if(mp44){
    sculptRim(wheel,roadRimRadius,lining,basic(0xe4dac7),null,{slim:true})
  }else if(flatSix){
    sculptRim(wheel,roadRimRadius,lining,thread,gtTouring?null:yellow)
    wheel992(wheel,trim992)
  }else if(!sport||analogue){
    const marker=!italia&&!chiron&&!f1&&!mx5&&!nsx&&!spyder&&!range&&!huayra&&!classic&&!sedan&&!lotus
    const flatten=laFerrari ? .025 : italia ? .022 : revuelto||urus ? .019 : avant||gti||nismo||huayra||chiron ? .013 : 0
    const gripMaterial=classic||vintage||nsx?null:rally||huayra||laFerrari?brushedFabric():chiron?accentHide:rubber
    if(rally||huayra||laFerrari)panel.suede=gripMaterial.map
    const composite=italia||huayra||chiron?carbon:null
    sculptRim(wheel,roadRimRadius,chiron?accentHide:leather,thread,marker?yellow:null,{
      gripMaterial,flatten,upperFlatten:laFerrari ? .013 : 0,crown:composite,lower:composite,collar:chiron?alloy:null,slim:classic||vintage
    })
  }else{
    for(const side of [-1,1])tube(wheel,leather,[[0.072*side,0.055,0],[0.146*side,0.062,0],[0.157*side,0.025,0.004],[0.141*side,-0.068,0],[0.097*side,-0.088,0]],0.022)
  }
  if(!hyper&&!plaid&&!racer&&!grandPrix)for(const side of [-1,1]){
    if(nsx){
      pad(wheel,anodized,side*0.108,-0.001,0,0.155,0.041,0.013,0.005).rotation.z=side*0.091
      if(side<0)pad(wheel,anodized,0,-0.115,-0.004,0.042,0.139,0.014,0.006)
      continue
    }
    if(f1){
      pad(wheel,leather,side*0.102,0.006,0,0.155,0.039,0.031,0.014).rotation.z=side*0.046
      if(side<0)pad(wheel,leather,0,-0.106,-0.003,0.041,0.148,0.029,0.013)
      continue
    }
    if(mx5||manualSport||cvt){
      pad(wheel,leather,side*0.107,0.003,0,0.154,0.048,0.028,0.012).rotation.z=side*0.09
      pad(wheel,black,side*0.108,-0.007,0.013,0.086,0.009,0.003)
      pad(wheel,alloy,side*0.019,-0.111,-0.005,0.02,0.145,0.022,0.008).rotation.z=side*0.06
      for(const level of [-1,1]){
        const height=level*0.011+0.004
        pad(wheel,anodized,side*0.107,height,0.016,0.047,0.019,0.006)
        inscription(wheel,side<0?level>0?'VOL +':'VOL −':level>0?'SET +':'SET −',side*0.107,height,0.0195,0.039,0.012)
      }
      continue
    }
    if(electric){
      pad(wheel,alloy,side*0.109,-0.006,0,0.144,0.055,0.019,0.009).rotation.z=side*0.124
      pad(wheel,black,side*0.11,-0.003,0.009,0.135,0.05,0.016,0.008).rotation.z=side*0.124
      pad(wheel,anodized,side*0.11,0,0.02,0.025,0.016,0.008)
      for(let notch=0;notch<7;notch++)pad(wheel,alloy,side*(0.101+notch*0.003),0,0.024,0.0009,0.015,0.001)
      for(const sign of [-1,1])inscription(wheel,sign===1?'▶':'◀',side*0.11+sign*0.025,sign*side*0.003,0.018,0.014,0.01)
      pad(wheel,carbon,side*0.031,-0.109,-0.003,0.031,0.154,0.019,0.008).rotation.z=side*0.13
      if(ioniq){
        disc(wheel,anodized,side*0.083,-0.048,0,0.025,0.029)
        disc(wheel,basic(0x86c6e9),side*0.083,-0.048,0.015,0.021,0.011)
        inscription(wheel,side<0?'N1':'N2',side*0.083,-0.048,0.021,0.024,0.013,'#15263b','#86c6e9')
        if(side>0){
          disc(wheel,red,0.102,0.038,0.006,0.017,0.024)
          inscription(wheel,'NGB',0.102,0.038,0.019,0.021,0.009,'#fff','#d21816')
        }
      }
      if(ultra){
        disc(wheel,anodized,side*0.087,-0.052,0.004,0.027,0.025)
        disc(wheel,side>0?yellow:rubber,side*0.087,-0.052,0.016,0.023,0.012)
        inscription(wheel,side>0?'BOOST':'MODE',side*0.087,-0.052,0.023,0.036,0.013,side>0?'#1a1712':'#ffffff',side>0?'#ffc622':'#131518')
      }
      continue
    }
    if(mp44){
      pad(wheel,lining,side*0.135,0,0,0.091,0.052,0.027,0.012)
      disc(wheel,alloy,side*0.074,0,0.007,0.009,0.006)
      disc(wheel,side<0?basic(0x11baca):red,side*0.074,0,0.011,0.0077,0.006)
      inscription(wheel,side<0?'RADIO':'BOOST',side*0.062,-0.014,0.006,0.035,0.011)
      continue
    }
    if(classic||lotus)continue
    if(analogue||rally){
      const east=side*0.158,up=0.158*Math.tan(0.079)
      disc(wheel,black,east,up,0.003,0.0113,0.009)
      add(wheel,new T.TorusGeometry(0.0098,0.00087,6,32),alloy,east,up,0.0079)
      disc(wheel,side===1?red:yellow,east,up,0.009,0.0084,0.008)
      continue
    }
    const paddle=new T.Group()
    wheel.add(paddle);paddle.position.set(side*0.117,-0.022,-0.026)
    if(italia){
      paddle.position.set(side*.129,-.042,-.041)
      pad(paddle,anodized,-side*0.046,0.003,-0.006,0.096,0.023,0.018,0.007)
      pad(paddle,alloy,side*0.013,0.059,0.001,0.003,0.136,0.004,0.001).rotation.z=-side*0.148
    }
    if(huayra)paddle.position.set(side*0.139,-0.05,-0.026)
    if(flatSix){
      paddle.name=side<0?'pdk-downshift':'pdk-upshift'
      paddle.position.set(side*.117,-.033,-.034)
    }
    const length=laFerrari?.161:car.id===34?.147:chiron||range||huayra||revuelto?.13:.098
    paddleBlade(paddle,chiron||huayra||revuelto||car.id===34?alloy:gtTouring?anodized:carbon,side,italia?.05:.043,.033,length,.011,.148)
    if(range)pad(paddle,paddleEdge,side*0.015,0.043,0.005,0.003,0.118,0.003,0.001).rotation.z=-side*0.148
    batch(paddle);paddles.push({paddle,side})
    if(!huayra&&!italia&&!flatSix){
      pad(wheel,chiron?alloy:anodized,side*.107,-.003,-.005,.141,chiron ? .052 : .064,.022,.011).rotation.z=side*.042
      pad(wheel,chiron?carbon:black,side*.103,-.002,.005,.085,chiron ? .044 : .055,.019,.009)
    }
    if(avant){
      pad(wheel,alloy,side*0.039,-0.1,0,0.029,0.147,0.014,0.006).rotation.z=-side*0.124
      pad(wheel,black,side*0.039,-0.1,0.007,0.021,0.139,0.007).rotation.z=-side*0.124
      pad(wheel,anodized,side*0.103,0.005,0.018,0.028,0.014,0.01)
      for(let slot=-4;slot<=4;slot++)pad(wheel,alloy,side*0.103+slot*0.0026,0.005,0.023,0.001,0.012,0.001)
      inscription(wheel,side<0?'VIEW':'−  VOL  +',side*0.103,-0.014,0.015,0.041,0.009)
      if(side>0){
        disc(wheel,anodized,0.091,-0.042,0,0.021,0.024)
        disc(wheel,black,0.091,-0.042,0.012,0.019,0.008)
        inscription(wheel,'RS',0.091,-0.042,0.017,0.022,0.012,'#ff4f3f')
      }
      continue
    }
    if(m3){
      pad(wheel,anodized,side*0.041,-0.1,-0.004,0.026,0.153,0.022,0.007).rotation.z=-side*0.182
      pad(wheel,carbon,side*0.041,-0.1,0.006,0.019,0.148,0.007).rotation.z=-side*0.182
      pad(wheel,red,side*0.092,0.036,0.001,0.041,0.035,0.026,0.009).rotation.z=-side*0.17
      inscription(wheel,side<0?'M1':'M2',side*0.092,0.04,0.015,0.022,0.012,'#ffffff','#c11b19')
      inscription(wheel,side<0?'SET   RES':'−  VOL  +',side*0.103,-0.012,0.016,0.057,0.011)
      pad(wheel,anodized,side*0.104,0.007,0.019,0.026,0.014,0.012)
      for(let slot=-3;slot<=3;slot++)pad(wheel,alloy,side*0.104+slot*0.003,0.007,0.025,0.001,0.012,0.001)
      continue
    }
    if(revuelto){
      pad(wheel,carbon,side*0.045,-0.095,-0.007,0.044,0.151,0.023,0.009).rotation.z=side*0.297
      pad(wheel,anodized,side*0.108,0.001,0.013,0.069,0.023,0.006)
      inscription(wheel,side<0?'◀':'▶',side*0.108,0.001,0.0165,0.019,0.013)
      for(const level of [-1,1]){
        const east=side*(level>0?0.091:0.065),up=level>0?0.044:-0.053
        pad(wheel,carbon,east,up/2,0.002,0.044,0.068,0.019,0.008)
        disc(wheel,alloy,east,up,0.015,0.024,0.014)
        disc(wheel,level>0?red:anodized,east,up,0.023,0.022,0.007)
        disc(wheel,black,east,up,0.027,0.017,0.006)
        for(let tick=0;tick<10;tick++){
          const phase=Math.PI*(0.82+1.36*tick/9)
          disc(wheel,tick===4?yellow:alloy,east+Math.cos(phase)*0.019,up-Math.sin(phase)*0.019,0.027,0.0011,0.001)
        }
        inscription(wheel,side<0?level>0?'DRIVE':'LIFT':level>0?'HYB':'ESC',east,up,0.0305,0.027,0.011)
      }
      continue
    }
    if(huayra){
      // A pair of tapered pods carry the two metal keys on either side of
      // the leather centre. The lower tongue is a single open carbon fork.
      if(side<0){
        for(const branch of [-1,1]){
          const link=[[branch*.019,-.054,.006],[branch*.018,-.084,.008],[branch*.008,-.122,.007],[0,-.132,.006]]
          tube(wheel,carbon,link,.008)
          tube(wheel,anodized,link.map(([x,y,z])=>[x,y,z+.007]),.00155)
        }
        tube(wheel,carbon,[[0,-.129,.006],[0,-.15,.004],[0,-.172,0]],.008)
      }
      const blade=new T.Shape()
      blade.moveTo(.045*side,.031)
      blade.bezierCurveTo(.09*side,.026,.157*side,.014,.162*side,-.001)
      blade.bezierCurveTo(.162*side,-.015,.091*side,-.024,.045*side,-.026)
      blade.closePath()
      pad(wheel,carbon,side*.111,-.002,-.006,.145,.028,.018,.008)
      const shape=new T.ExtrudeGeometry(blade,{depth:.012,bevelSize:.0021,bevelThickness:.002,bevelSegments:3,curveSegments:9})
      add(wheel,shape,anodized,0,0,.003)
      const face=add(wheel,new T.ShapeGeometry(blade,9),black,.013*side,0,.0172)
      face.scale.set(.84,.7,1)
      for(const x of [.084,.112]){
        disc(wheel,anodized,side*x,0,.018,.009,.004,20)
        const key=add(wheel,new T.SphereGeometry(.0067,16,10),alloy,side*x,0,.02)
        key.scale.z=.68
      }
      disc(wheel,anodized,side*.087,-.041,.004,.019,.024,24)
      disc(wheel,black,side*.087,-.041,.017,.0165,.006,24)
      add(wheel,new T.TorusGeometry(.011,.0015,6,24),alloy,side*.087,-.041,.02)
      pad(wheel,alloy,side*.087,-.034,.021,.002,.005,.001)
      for(let i=-2;i<=2;i++){
        const angle=i*.567
        disc(wheel,i===(side>0?2:-2)?red:alloy,side*.087+Math.sin(angle)*.0143,-.041+Math.cos(angle)*.0143,.02,.0015,.001,10)
      }
      continue
    }
    if(suv){
      pad(wheel,range?alloy:carbon,side*(range?0.071:0.037),-0.107,0,range?0.045:0.029,0.15,0.016,0.006).rotation.z=-side*(range?0.34:0.091)
      pad(wheel,anodized,side*0.103,0.004,0.018,0.026,0.014,0.011)
      for(let slot=0;slot<7;slot++)pad(wheel,alloy,side*(0.094+slot*0.003),0.004,0.024,0.001,0.012,0.001)
      inscription(wheel,side<0?'SET   RES':'−   VOL   +',side*0.103,-0.015,0.015,0.056,0.011)
      if(side>0){
        disc(wheel,anodized,0.084,-0.054,0.005,0.022,0.022)
        disc(wheel,range?red:black,0.084,-0.054,0.019,0.019,0.009)
        inscription(wheel,range?'SV':urus?'ANIMA':'MODE',0.084,-0.054,0.024,0.028,0.011,'#ffffff',range?'#ae1612':'#15161b')
      }
      continue
    }
    if(spyder){
      pad(wheel,alloy,side*0.034,-0.111,-0.004,0.024,0.144,0.016,0.007).rotation.z=-side*0.15
      pad(wheel,carbon,side*0.034,-0.111,0.004,0.014,0.141,0.009,0.004).rotation.z=-side*0.15
      disc(wheel,alloy,side*0.094,0,0.018,0.013,0.009)
      disc(wheel,black,side*0.094,0,0.023,0.01,0.004)
      for(const end of [-1,1])inscription(wheel,end<0?'−':'+',side*0.094+end*0.025,0,0.016,0.014,0.013)
      if(side>0){
        disc(wheel,anodized,0.073,-0.052,0.014,0.025,0.029)
        disc(wheel,black,0.073,-0.052,0.032,0.022,0.012)
        disc(wheel,red,0.073,-0.052,0.039,0.011,0.006)
        for(let step=0;step<5;step++){
          const angle=0.27+step*0.644
          disc(wheel,step===4?red:alloy,0.073+Math.cos(angle)*0.017,-0.052+Math.sin(angle)*0.017,0.039,0.0018,0.002)
        }
        inscription(wheel,'MAP',0.073,-0.052,0.043,0.019,0.008,'#ffffff','#c31210')
      }
      continue
    }
    if(chiron){
      pad(wheel,alloy,side*0.038,-0.111,-0.005,0.024,0.144,0.016,0.007).rotation.z=-side*0.11
      pad(wheel,carbon,side*0.038,-0.111,0.001,0.014,0.142,0.009,0.004).rotation.z=-side*0.11
      disc(wheel,alloy,side*0.076,-0.053,0.009,0.025,0.024)
      disc(wheel,black,side*0.076,-0.053,0.024,0.021,0.009)
      inscription(wheel,side<0?'MODE':'START',side*0.076,-0.053,0.029,0.031,0.012)
      for(const end of [-1,1])inscription(wheel,end<0?'−':'+',side*0.106+end*0.023,0,0.015,0.014,0.014)
      disc(wheel,alloy,side*0.106,0,0.016,0.011,0.006)
      continue
    }
    if(italia){
      // Wings support the switches and sweep down towards the single centre spoke.
      if(side<0){
        pad(wheel,carbon,0,-.119,-.005,.067,.102,.023,.009)
        pad(wheel,carbon,0,-.12,.004,.056,.091,.013,.006)
        if(laFerrari){
          pad(wheel,alloy,0,-.16,.017,.063,.012,.003,.0014)
          inscription(wheel,'LaFerrari',0,-.16,.0187,.054,.009,'#313434','#d6d8d6')
        }
      }
      const cheek=new T.Shape()
      cheek.moveTo(.033*side,.032)
      cheek.bezierCurveTo(.103*side,.04,.124*side,.021,.175*side,.023)
      cheek.lineTo(.18*side,-.009)
      cheek.quadraticCurveTo(.121*side,-.013,.117*side,-.043)
      cheek.quadraticCurveTo(.116*side,-.087,.093*side,-.092)
      cheek.lineTo(.021*side,-.102);cheek.closePath()
      const geometry=new T.ExtrudeGeometry(cheek,{depth:.019,curveSegments:10,bevelThickness:.003,bevelSize:.004,bevelSegments:3})
      add(wheel,geometry,laFerrari?carbon:anodized,0,0,-.011)
      const x=side*.123
      pad(wheel,black,x,.004,.015,.029,.025,.013,.005)
      inscription(wheel,side>0?'▶':'◀',x,.004,.0217,.017,.01,'#f4f4ec','#141518')
      const switchX=side*.088,y=-.056
      disc(wheel,alloy,switchX,y,.012,.028,.019,42)
      disc(wheel,black,switchX,y,.021,.0255,.007,42)
      if(side<0){
        disc(wheel,red,switchX,y,.026,.0205,.011)
        inscription(wheel,'ENGINE',switchX,y+.004,.0318,.026,.007,'#ffe5e3','#ca1612')
        inscription(wheel,'START',switchX,y-.004,.0318,.028,.009,'#fff5e7','#ca1612')
        disc(wheel,anodized,-.1,-.015,.015,.014,.012,24)
        disc(wheel,black,-.1,-.015,.023,.011,.006,24)
        pad(wheel,alloy,-.101,-.014,.0263,.0023,.009,.001).rotation.z=.48
      }else{
        for(let notch=0;notch<5;notch++){
          const a=notch*.63+.31
          pad(wheel,notch<2?red:alloy,switchX+Math.cos(a)*.022,y+Math.sin(a)*.022,.025,.004,.004,.003,.001)
        }
        disc(wheel,red,switchX,y,.027,.0135,.014)
        pad(wheel,red,switchX-.004,y+.004,.033,.011,.033,.006).rotation.z=.786
        pad(wheel,black,.1,-.015,.015,.024,.021,.011,.004)
        inscription(wheel,'+  −',.1,-.015,.0208,.018,.008,'#f5eee4','#16171a')
      }
      continue
    }
    for(const level of [-1,1]){
      pad(wheel,anodized,side*0.101,level*0.014,flatSix?.0147:.016,flatSix?.024:.027,flatSix?.013:.016,.008)
      inscription(wheel,level<0?'▼':'▲',side*0.101,level*0.014,flatSix?.0191:.021,0.022,0.011)
    }
    if(flatSix){
      const roller=offlineTrim(wheel,side<0?'leftRoller':'rightRoller')
      mountThumbRoller(roller,side,pad,add,black,anodized,alloy)
      batch(roller,true,wheelPalette)
    }
    else{
      pad(wheel,alloy,side*0.129,0,0.017,0.012,0.023,0.008)
      for(let ridge=0;ridge<5;ridge++)pad(wheel,black,side*0.129,0.004*(ridge-2),0.021,0.012,0.001,0.001)
    }
    if(!sport)pad(wheel,gtTouring?anodized:carbon,side*0.027,-0.104,-0.007,0.033,0.116,0.016).rotation.z=side*0.15
    const wheelDial=(word,x,y,z,redFace=false)=>{
      // The shallow inner cylinders support both the offline and GLB shells.
      disc(wheel,black,x,y,z+.018,.0237,.0206)
      disc(wheel,anodized,x,y,z+.03,.01984,.007)
      disc(wheel,redFace?red:rubber,x,y,z+.034,.01586,.007)
      const trim=offlineTrim(wheel,'dial-'+word)
      trim.position.set(x,y,z)
      mountWheelDial(trim,add,pad,anodized,alloy,red,redFace)
      batch(trim,true,wheelPalette)
      inscription(wheel,word,x,y,z+.038,.027,.011,'#f7fafc',redFace?'#ad1512':'#121418')
    }
    if(gtTouring||gtStandard){
      pad(wheel,black,side*0.027,-0.104,0.002,0.022,0.115,0.005).rotation.z=side*0.15
      if(side>0){
        pad(wheel,black,0.091,-0.041,0.003,0.041,0.077,0.025,0.009).rotation.z=0.3
        wheelDial('MODE',.099,-.055,-.0028)
      }
      continue
    }
    for(const level of [-1,1]){
      if(!gt3&&level<0)continue
      const east=side*(gt3?level>0?0.102:0.069:0.078),up=gt3?level>0?-0.056:-0.095:0.019
      if(gt3){
        pad(wheel,black,east-side*0.009,up+0.023,0.003,0.046,0.084,0.025,0.009).rotation.z=side*0.389
        if(side<0&&level>0){
          pad(wheel,black,-0.136,-0.056,0.009,0.057,0.032,0.028,0.009)
          const guard=offlineTrim(wheel,'guard')
          mountDrsGuard(guard,pad,add,black,anodized,alloy)
          batch(guard,true,wheelPalette)
          const button=new T.Group();button.name='drs-switch';wheel.add(button)
          button.position.set(-0.14,-0.056,0)
          pad(button,rubber,0,0,0.023,0.029,0.014,0.006,0.003)
          inscription(button,'DRS',0,0,0.0265,0.023,0.009)
          const status=basic(0x43454b)
          status.name='drs-indicator'
          add(wheel,new T.TorusGeometry(0.005,0.0014,8,24),status,-0.14,-0.0445,0.024)
          panel.dragIndicator=sim=>status.color.setHex(sim.airbrake>0.1?0xff4938:wingLamp(sim))
        }
        const word=side>0?(level>0?'MODE':'ESC TC'):(level>0?'PASM':'PTV+')
        wheelDial(word,east,up,0,side>0&&level<0)
        continue
      }
      disc(wheel,black,east,up,0.018,0.024,0.021)
      disc(wheel,anodized,east,up,0.03,0.02,0.007)
      disc(wheel,side>0&&level<0?red:rubber,east,up,0.034,0.016,0.007)
      for(let tick=0;tick<16;tick++){
        const angle=tick*Math.PI/8
        const notch=add(wheel,new T.BoxGeometry(0.0025,0.0011,0.001),tick===5?thread:alloy,east+0.0184*Math.cos(angle),up+0.0184*Math.sin(angle),0.034)
        notch.rotation.z=angle
      }
      const word=formula||touring?(side>0?'BB':'DIFF'):side>0?(level>0?'MODE':'ESC TC'):(level>0?'PASM':'PTV+')
      inscription(wheel,word,east,up,0.038,0.027,0.011,'#f7fafc',side>0&&level<0?'#ad1512':'#121418')
    }
  }
  if(analogue||rally){
    if(mp44){
      const face=new T.Shape()
      face.moveTo(-0.101,0.024);face.lineTo(0.101,0.024);face.lineTo(0.101,-0.022)
      face.bezierCurveTo(0.045,-0.021,0.021,-0.065,0.019,-0.128)
      face.lineTo(-0.019,-0.128);face.bezierCurveTo(-0.021,-0.065,-0.045,-0.021,-0.101,-0.022)
      face.closePath()
      add(wheel,new T.ExtrudeGeometry(face,{depth:0.006,bevelThickness:0.0008,bevelSize:0.0008,bevelSegments:2}),anodized,0,0,-0.003)
      pad(wheel,lining,0,-0.152,0,0.047,0.069,0.023,0.007)
      for(const [east,up] of [[-0.032,0.004],[0.032,0.004],[0,-0.051]]){
        disc(wheel,alloy,east,up,0.005,0.006,0.004)
        add(wheel,new T.CylinderGeometry(0.0033,0.0033,0.001,6),black,east,up,0.007).rotation.x=Math.PI/2
      }
    }else if(gt40)gt40Steering(wheel,leather,alloy,rubber)
    else{
      drilledSpokes(wheel,anodized,rotary||rally,car.id===12)
      if(rotary||rally)pad(wheel,anodized,0,-0.104,-0.005,0.036,0.159,0.013,0.004)
      disc(wheel,black,0,0,0.006,0.049,0.022)
      disc(wheel,anodized,0,0,0.017,0.031,0.009)
      disc(wheel,black,0,0,0.023,0.02,0.008)
      if(!formula)inscription(wheel,car.brand.toUpperCase(),0,0,0.028,0.037,0.012)
      steeringFasteners(wheel,alloy,anodized)
    }
    if(rotary||vintage){
      const gate=new T.Group(),lever=new T.Group()
      root.add(gate);gate.add(lever);gate.position.set(rotary?0.313:mp44?0.225:0.283,-0.284,mp44?-0.442:-0.411);gate.rotation.x=0.28
      pad(gate,rotary?carbon:anodized,0,-0.035,0,0.1,0.067,0.137,0.009)
      pad(gate,black,0,-0.002,0,0.081,0.009,0.102,0.005)
      for(const edge of [-1,1])for(const end of [-1,1]){
        const east=edge*0.04,south=end*0.054
        add(gate,new T.CylinderGeometry(0.0053,0.0053,0.001,20),alloy,east,-0.0011,south)
        add(gate,new T.CylinderGeometry(0.0037,0.0037,0.003,6),alloy,east,0.0008,south)
      }
      add(lever,new T.SphereGeometry(0.013,24,14),anodized)
      add(gate,new T.TorusGeometry(0.014,0.0016,8,32),alloy,0,0.0035,0).rotation.x=Math.PI/2
      tube(lever,alloy,[[0,0,0],[0,0.099,0]],0.0052)
      if(lotus){
        type79Knob(lever)
        add(lever,new T.CylinderGeometry(0.008,0.008,0.005,6),alloy,0,0.083,0)
        add(lever,new T.CylinderGeometry(0.012,0.008,0.0055,24),anodized,0,0.088,0)
      }else{
        const knob=add(lever,new T.SphereGeometry(0.017,24,16),mp44?alloy:rubber,0,0.103,0)
        if(mp44){
          knob.scale.set(0.87,1.29,0.87)
          add(lever,new T.CylinderGeometry(0.0135,0.0055,0.039,24),alloy,0,0.077,0)
        }
        add(lever,new T.CylinderGeometry(0.015,0.013,0.008,24),anodized,0,0.091,0)
      }
      batch(lever);batch(gate)
      manualShift(panel,gate,lever,1,true)
    }
  }else if(!yoke&&!plaid&&!racer&&!grandPrix){
    disc(wheel,anodized,0,0,0.002,0.05,0.024)
    disc(wheel,black,0,0,0.016,0.048,0.017)
    disc(wheel,rubber,0,0,0.026,0.045,0.011)
    add(wheel,new T.TorusGeometry(0.041,0.0012,8,64),facing,0,0,0.032)
    if(electric){
      inscription(wheel,car.brand.toUpperCase(),0,0.01,0.034,0.068,0.018,'#eceff4','#202127')
      if(ultra)inscription(wheel,'ULTRA',0,-0.009,0.034,0.046,0.012,'#ffe130','#202127')
    }else if(huayra){
      wheel.userData.hubRadius=.068
      disc(wheel,anodized,0,0,.012,.068,.024,64)
      const boss=add(wheel,new T.SphereGeometry(.064,40,16),accentHide,0,0,.025)
      boss.scale.z=.24
      add(wheel,new T.TorusGeometry(.065,.0034,7,64),black,0,0,.028)
      add(wheel,new T.TorusGeometry(.061,.0007,5,56),thread,0,0,.03)
      inscription(wheel,'P A G A N I',0,0,.0406,.046,.008,'#531522',null)
    }else if(chiron){
      const boss=add(wheel,new T.SphereGeometry(.052,36,14),accentHide,0,0,.027)
      boss.scale.set(.92,1,.234)
      add(wheel,new T.TorusGeometry(.036,.0015,7,56),alloy,0,0,.036)
      inscription(wheel,'B U G A T T I',0,0,.04,.056,.011,'#c3c5bd',null)
    }else if(italia){
      wheel.userData.hubRadius=.069
      const cushion=new T.SphereGeometry(1,48,26),points=cushion.attributes.position
      const soften=n=>Math.sign(n)*Math.pow(Math.abs(n),.68)
      for(let index=0;index<points.count;index++){
        const t=soften(points.getY(index))
        points.setXYZ(index,soften(points.getX(index))*(.071+.014*t),.077*t-.012,.026*soften(points.getZ(index)))
      }
      cushion.computeVertexNormals()
      add(wheel,cushion,leather,0,0,.016)
      disc(wheel,anodized,0,.002,.039,.029,.009,44)
      add(wheel,new T.TorusGeometry(.024,.0024,7,48),black,0,.002,.044)
      disc(wheel,yellow,0,.002,.044,.0215,.003)
      inscription(wheel,laFerrari?'V12':'458',0,.002,.0459,.03,.015,'#161716','#ffc622')
      inscription(wheel,'AIRBAG',0,-.044,.0413,.034,.007,'#2f2d2c',null).rotation.x=.086
    }else if(nsx||civic){
      const badge=metal(0xe3e3dc,0.63,0.24)
      const cap=add(wheel,new T.SphereGeometry(0.022,48,24),red,0,0,0.031)
      cap.scale.z=0.246
      add(wheel,new T.TorusGeometry(0.022,0.001,8,56),anodized,0,0,0.032)
      const arc=points=>points.map(([east,up])=>[east,up,0.031+0.246*Math.sqrt(0.022**2-east**2-up**2)])
      for(const side of [-1,1]){
        tube(wheel,badge,arc([[side*0.012,0.009],[side*0.009,0.001],[side*0.008,-0.009]]),0.00185)
        tube(wheel,badge,arc([[0,0.012],[side*0.013,0.011],[side*0.016,0.008],[side*0.014,-0.009],[side*0.011,-0.011],[0,-0.012]]),0.00087)
      }
      tube(wheel,badge,arc([[-0.009,0],[0,0.0007],[0.009,0]]),0.0018)
      if(nsx)for(let index=0;index<6;index++){
        const east=0.034*Math.cos(index*Math.PI/3),up=0.034*Math.sin(index*Math.PI/3)
        disc(wheel,anodized,east,up,0.0317,0.0042,0.001)
        disc(wheel,alloy,east,up,0.0324,0.00315,0.001)
        add(wheel,new T.CylinderGeometry(0.0016,0.0016,0.0004,6),black,east,up,0.0329).rotation.x=Math.PI/2
      }
    }else if(blackwing){
      inscription(wheel,'V',0,0.002,0.032,0.034,0.024,'#efefef')
      disc(wheel,alloy,0.106,-0.041,-0.003,0.019,0.02)
      disc(wheel,rubber,0.106,-0.041,0.01,0.016,0.012)
      inscription(wheel,'MODE',0.106,-0.041,0.0164,0.026,0.01)
    }else if(f1){
      disc(wheel,carbon,0,0,0.031,0.04,0.004)
      disc(wheel,black,0,0,0.033,0.017,0.002)
      inscription(wheel,'F1',0,0,0.0342,0.023,0.014,'#e2e2dc')
      for(let index=0;index<6;index++){
        const angle=index*Math.PI/3,east=0.034*Math.cos(angle),up=0.034*Math.sin(angle)
        disc(wheel,anodized,east,up,0.033,0.004,0.002)
        add(wheel,new T.CylinderGeometry(0.0016,0.0016,0.0004,6),black,east,up,0.0342).rotation.x=Math.PI/2
      }
    }else if(flatSix){
      inscription(wheel,'AIRBAG',0,-.028,.03178,.024,.006,'#5c5d60','#191a1d')
    }else inscription(wheel,car.brand.toUpperCase(),0,0.006,0.032,0.061,0.018)
  }
  if(sport)wheel.scale.setScalar(0.87)
  if(mp44){wheel.scale.setScalar(0.729);wheel.position.y=-0.201}
  if(lotus)wheel.position.y=-0.196
  if(classic||rotary){wheel.scale.setScalar(1);wheel.position.y=-0.214}
  if(panel.rallyDials)wheel.position.y=-0.207
  let updateLights
  if(italia)updateLights=ferrariShiftLamps(wheel,anodized,black)
  else if(!analogue&&!electric&&!flatSix&&!chiron&&!senna&&!f1&&!mx5&&!nsx&&!spyder&&!jesko&&!suv&&!huayra&&!blackwing&&!compact&&!revuelto&&!nismo&&!sedan){
    const mount=yoke||grandPrix?wheel:cluster
    const lights=revStrip(mount,car.id,offset=>{
      return [offset*(grandPrix?0.0075:0.008),valkyrie?0.079:one?0.094:grandPrix?0.066:0.073,yoke?0.025:grandPrix?0.017:0.011]
    },0.0023)
    lights.name='shift-lights';updateLights=mount.userData.updateLights
    if(grandPrix||racer||yoke)lampSockets(mount,anodized,lights)
  }
  if(racer)batch(cluster)
  const sightline=mx5||nsx||f1||spyder||nismo?fitDialControls(wheel,cluster,car):null
  if(panel.driveWindows){
    wheel.userData.spokePorts={holes:[],switches:true,halfWidth:huayra ? .023 : .029,lowerWidth:huayra ? .012 : .041}
    panel.displayEdge=driveWindowSightline(cluster,wheel,panel.driveWindows)
  }
  const speedPointer=cvt&&cluster.getObjectByName('speed-needle')
  const speedGauge=panel.gauges&&car.id!==12?panel.gauges[1]:null
  const displayEdge=speedGauge?dialEdge(cluster,speedGauge.needle.position,0.89*speedGauge.radius,wheel,true):
    speedPointer?dialEdge(cluster,speedPointer.position,speedPointer.userData.length,wheel):
    sightline?null:panel.displayEdge??displaySightline(cluster,screen,cluster.parent===wheel?null:wheel,panel.driveCenter)
  if(grandPrix){wheel.position.y=-0.165;wheel.scale.setScalar(0.963)}
  if(flatSix){wheel.scale.setScalar(0.918);wheel.position.y=-0.207;cluster.position.y=-0.15}
  if(yoke){wheel.scale.setScalar(0.92);wheel.position.y=valkyrie?-0.163:ep9?-0.219:-0.237}
  if(senna||jesko){wheel.scale.setScalar(0.925);wheel.position.y=jesko?-0.201:-0.213}
  if(plaid)wheel.position.y=-0.228
  if(nevera||taycan||ioniq)wheel.position.y=-0.217
  if(ultra)wheel.position.y=-0.198
  if(huayra)wheel.position.y=-0.218
  if(chiron||car.id===34)wheel.position.y=chiron?-.212:-.211
  if(laFerrari){wheel.position.y=-0.201;wheel.scale.setScalar(0.913)}
  if(italia||jesko){
    const column=new T.Group();root.add(column);column.name='steering-column'
    column.position.copy(wheel.position);column.scale.copy(wheel.scale)
    for(const {paddle,side} of paddles){
      paddle.name=side<0?'column-downshift':'column-upshift';column.add(paddle)
    }
    disc(column,black,0,-0.031,-0.051,0.069,0.058);batch(column)
  }
  if(suv||manualSport||compact||revuelto||sedan){wheel.scale.setScalar(0.948);wheel.position.y=cooper?-0.235:-0.203}
  const hands=gloves(root,wheel,!yoke&&!plaid&&(!sport||analogue),car,rubber,thread,paddles,bonnet?.suit,panel.shift?.side)
  const base=competition||classic||formula?null:windscreenBase(root,car,f1?0:mirrorSide,rubber,pane)
  const updateTrim=closeTrim?cabinTrim():null
  finishLegends()
  batch(root);batch(wheel,true,wheelPalette)
  if(flatSix)batchWheelTrim(wheel)
  const hud=electric&&!plaid&&!quad||blackwing||cooper?instrumentPanel(car,'projection'):null
  function readout(map,depthTest){
    map.generateMipmaps=false;map.minFilter=T.LinearFilter
    const surface=add(root,new T.PlaneGeometry(0.205,0.05125),new T.MeshBasicMaterial({map,transparent:true,depthTest,depthWrite:false,toneMapped:false}),0,-0.029,-0.931)
    surface.renderOrder=8;surface.visible=false
    return surface
  }
  let hudEdge,headUp,projection,overlay
  if(hud){
    headUp=readout(hud.map,true)
    headUp.scale.set(1.34,1.14,1);headUp.position.set(-0.392,0.043,-0.931)
    if(cooper){headUp.scale.set(0.82,0.85,1);headUp.position.set(0,-0.104,-0.58);headUp.rotation.x=-0.19}
    else if(innerGlass)projectInsideGlass(headUp,innerGlass.plane)
    hudEdge=faceSightline(headUp,wheel)
  }
  function auxiliaryReadout(){
    projection=texture(384,136,()=>{})
    overlay=readout(projection,false)
    overlay.scale.y=projection.image.height/96
    overlay.name='steering-readout';anchorReadout(overlay,0)
  }
  if(!hud)auxiliaryReadout()
  const rejoin=rejoinDisplay(root,headUp,mirror.panes)
  const speedUnit=panel.gauges?.[1]?.title==='MPH'?'mph':'km/h'
  let priorText='',priorCaption='',priorProgress,externalSpeed=false,driverView,driverSeat
  let slideStart=0,slideClock=-1,slidePlayer,slideReset,sliding=''
  function readoutSlide(sim){
    const cue=slideCaption[steeringCue(sim)]
    const fresh=sim.clock<slideClock||sim.clock-slideClock>0.2||sim.player!==slidePlayer||sim.resetSerial!==slideReset
    if(!sliding||fresh||cue!==sliding&&(cue===slideCaption['←AST']||cue===slideCaption['AST→']))slideStart=sim.clock
    slideClock=sim.clock;slidePlayer=sim.player;slideReset=sim.resetSerial;sliding=cue
    return cue&&sim.clock-slideStart>=0.08?cue:''
  }
  function updateReadout(sim,notice){
    const speed=speedReading(sim,speedUnit),manual=manualGear(sim)
    const gear=indicatedGear(sim,manual||!car.cyl||cvt?'D':sim.gear)
    const line=gear+'  /  '+speed+' '+speedUnit
    const motion=readoutTravel(sim),slide=readoutSlide(sim)
    const correction=slide===slideCaption['←AST']||slide===slideCaption['AST→']
    const assist=sim.started!==false&&!sim.finished&&sim.speed>=0&&!sim.reversing?pedalStatus(sim):''
    const shift=manual||sim.shift>0?gearProgress(sim):null
    let caption='',tint='#ffca68',level=null
    if(motion){
      caption=travelCaption[motion]
      if(motion==='R…'){level=sim.reverseTime/0.42;tint='#a5f6df'}
      if(motion==='GAS')level=sim.hillHold/1.25
      if(motion==='GAS'||motion==='HOLD')tint='#92d5ff'
    }else if(notice){
      const target=shiftTarget(sim)
      const direction=target>=1&&target<=sim.setup.gears.length?(target>sim.gear?'↑':'↓')+target+' · ':''
      caption=direction+notice
    }else if(slide&&!correction){
      caption=slide
      if(slide===slideCaption['←CTR']||slide===slideCaption['CTR→'])tint='#70f3b8'
    }else if(sim.started!==false&&digitalAbs(sim)){
      caption='ABS 介入';tint='#ffab5b'
    }else if(sim.started!==false&&digitalTc(sim)){
      caption='牵引力控制介入';tint='#70f3b8'
    }else if(assistCaption[assist]){
      caption=assistCaption[assist]
      if(assist==='BAS'){level=brakeRequest(sim);tint='#ff8972'}
      if(assist==='0%')tint='#ff8972'
    }else if(correction){
      caption=slide;tint='#92d5ff'
    }else if(gt3&&!sim.finished&&sim.airbrake>0.1){
      caption='空气制动';level=sim.airbrake;tint='#ff8972'
    }else if(sim.shift>0&&shift!==null&&(manual||sim.setup.shiftTime>=0.12)){
      caption='换挡中';level=shift;tint='#a5f6df'
    }else if(upshiftLight(sim)){
      caption='↑ 可升挡';tint='#ffd281'
    }else{
      const wing=panel.dragIndicator?drsStatus(sim):''
      if(wing==='OPENING'||wing==='CLOSING'){
        caption=wingCaption[wing];tint='#ffdf74';level=sim.trim
      }else if(manual&&!sim.manualLatched&&shift!==null&&sim.manualHold<=1){
        caption='转自动 '+(Math.ceil(sim.manualHold*10)/10).toFixed(1)+' s';tint='#92d5ff'
      }else if(wing){
        caption=wingCaption[wing];tint=wing==='DRS OPEN'?'#62ffaa':'#ffdf74'
      }
    }
    const progress=level===null?null:Math.round(T.MathUtils.clamp(level,0,1)*12)/12
    if(line===priorText&&caption===priorCaption&&progress===priorProgress)return
    priorText=line;priorCaption=caption;priorProgress=progress
    drawAuxiliaryReadout(projection,line,caption,tint,progress)
  }
  function readoutObstruction(turn){
    if(externalSpeed||car.id===12)return 0
    if(hud){
      driverView?.updateWorldMatrix(true,false)
      return hudEdge(driverView)
    }
    const crossing=panel.gauges&&driverView?T.MathUtils.smoothstep(turn,1.08,1.34):T.MathUtils.smoothstep(turn,0.56,0.92)
    if(crossing===1||!sightline&&!displayEdge)return crossing
    driverView?.updateWorldMatrix(true,false)
    return Math.max(crossing,sightline?.(driverSeat,driverView)??0,displayEdge?.(driverView)??0)
  }
  let readoutClock=-1,readoutReset,readoutPlayer,readoutLevel=0,readoutTarget=0
  function readoutVisibility(sim,target,oneShot){
    const elapsed=sim.clock-readoutClock
    const fresh=readoutClock<0||elapsed<0||elapsed>0.2||readoutReset!==sim.resetSerial||readoutPlayer!==sim.player
    // A high-refresh display can draw the same physics tick more than once.
    const changedView=elapsed===0&&target!==readoutTarget
    readoutClock=sim.clock;readoutReset=sim.resetSerial;readoutPlayer=sim.player;readoutTarget=target
    if(fresh||changedView||oneShot||externalSpeed||reducedMotion?.matches)readoutLevel=target
    else readoutLevel=Math.max(target,readoutLevel-elapsed/0.14)
    return readoutLevel
  }
  const rain=windshield(pane,wipers,formula,panel.bonnet,car,eyeOffset,glassShape,glassShape?bonnet.screenSample:undefined,panel.visor,native),cracks=formula?null:crackedGlass(root,mirrorSide,rain,car,bonnet?.screenSample)
  let disposed=false
  root.userData.releaseMirrorTargets=()=>{rain.releaseFrame();mirror.releaseMirrorTargets()}
  lighting.displays(panel,hud)
  let previousPaddle,paddleReset,paddleClock=-1,paddlePlayer
  const signals={faults:null}
  const screens=[panel.console,panel.passenger,panel.lower,panel.wheel,panel.tires,panel.dials].filter(Boolean)
  const pulls=paddles.map(({paddle,side})=>({paddle,side,start:-1,initial:0}))
  function paddlePull(pull,clock){
    const age=clock-pull.start
    if(pull.start<0||age<0||age>=0.15)return 0
    if(age<0.054)return T.MathUtils.lerp(pull.initial,1,T.MathUtils.smoothstep(age,0,0.054))
    return 1-T.MathUtils.smoothstep(age,0.075,0.15)
  }
  function trackPaddles(sim){
    if(!paddles.length)return
    if(paddleClock<0||sim.resetSerial!==paddleReset||sim.clock<paddleClock||sim.player!==paddlePlayer){
      for(const pull of pulls){pull.start=-1;pull.initial=0}
    }else{
      const request=sim.lastPaddle!==previousPaddle?sim.lastPaddle?.direction:0
      for(const pull of pulls)if(request===pull.side){
        pull.initial=paddlePull(pull,sim.clock);pull.start=sim.clock
      }
    }
    previousPaddle=sim.lastPaddle
    paddleReset=sim.resetSerial;paddleClock=sim.clock;paddlePlayer=sim.player
  }
  let awaySince=null,suspended=false,gaugeOwner,reusedMirror=false
  // Return the driver's eye displacement caused by looking around the neck.
  // The vector is expressed in cockpit/vehicle-local coordinates so callers
  // can add it directly to the local cabin camera position. Keep the neutral
  // pose exactly at zero and clamp malformed input because this method is
  // also used while the loading camera is being reset.
  const headRest=new T.Vector3(0,0.104,-0.074),headPose=new T.Vector3()
  const headEuler=new T.Euler(0,0,0,'YXZ'),headTurn=new T.Quaternion()
  function headOffset(yaw=0,pitch=0,target){
    const east=Number.isFinite(yaw)?T.MathUtils.clamp(yaw,-0.78,0.78):0
    const lift=Number.isFinite(pitch)?T.MathUtils.clamp(pitch,-0.38,0.38):0
    headTurn.setFromEuler(headEuler.set(lift,east,0))
    headPose.copy(headRest).applyQuaternion(headTurn).sub(headRest)
    return (target??new T.Vector3()).copy(headPose)
  }
  return {
    root,hood:panel.bonnet?.hood,eyeOffset,eyeHeight:eyeHeight(car),eyeDepth:eyeDepth(car),fov:mirror.fov,headOffset,
    prepareMarshalDisplay:marshals.prepare,
    wiperBlades:wipers.map(({arm,angle,angleSpan,direction,length})=>({
      plane:pane===root?null:pane.matrix.elements,
      east:arm.position.x,up:arm.position.y,south:arm.position.z,angle,angleSpan,direction,length
    })),
    updateWipers(sim,inCabin=true){
      sim.windscreenShape=glassShape
      sim.roofPoints=roofPoints
      sim.openTop=!!bonnet?.openTop
      mirror.quality(sim.settings)
      if(!inCabin){
        sliding='';readoutClock=-1
        rejoin.leave(sim)
        panel.advance?.(sim);panel.moveLever?.(sim,false);hands.advanceThumb?.(sim);trackPaddles(sim)
      }
      if(classic&&gaugeOwner!==sim){
        if(gaugeOwner&&classicGauges.get(gaugeOwner)===panel.gauges)classicGauges.delete(gaugeOwner)
        classicGauges.set(sim,panel.gauges);gaugeOwner=sim
      }
      if(inCabin){
        if(awaySince!==null)mirror.resume(sim)
        mirror.align(sim)
        awaySince=null;suspended=false
      }
      else if(!suspended){
        // Keep the loading pass's targets resident at fixed 4K. Re-uploading a
        // full wet frame and allocating the mirrors together stalls camera cuts.
        const keepWarm=sim.settings.resolution===3840&&sim.settings.quality>=1.5&&!sim.settings.reducedCabin
        if(awaySince===null||sim.clock<awaySince)awaySince=sim.clock
        if(!keepWarm&&sim.clock-awaySince>=0.75){
          rain.releaseFrame();mirror.releaseMirrorTargets();suspended=true
        }else if(!sim.settings.wet||sim.settings.quality<1.5||sim.settings.reducedCabin)rain.releaseFrame()
      }
      const stroke=rain.updateWipers(sim,inCabin)
      if(!inCabin){
        panel.visor?.advance(sim,rain)
        mirror.advanceRain(sim,rain)
      }
      return stroke
    },
    update(sim,opponents,oneShot=false){
      if(oneShot)mirror.refresh()
      moveDriver(sim)
      updateTrim?.(sim.settings.quality)
      marshals.update(sim)
      mirror.quality(sim.settings)
      wheel.rotation.z=steeringAngle(car,sim.steer)
      panel.level?.(wheel.rotation.z)
      panel.moveLever?.(sim)
      panel.moveTag?.(sim)
      signals.faults=null
      panel.flip?.(sim,signals)
      trackPaddles(sim)
      if(paddleEdge)paddleEdge.color.setHex(upshiftLight(sim)?0xff3429:upshiftLight(sim,0.84)?0xffae33:0xdcbc92)
      for(const pull of pulls)pull.paddle.rotation.x=paddlePull(pull,sim.clock)*0.145
      hands.update(panel.shift,sim,driverSeat)
      const obstruction=readoutObstruction(Math.abs(wheel.rotation.z))
      const mechanical=panel.gauges&&!externalSpeed&&car.id!==12
      const notice=mechanical||obstruction>0.01?readoutShift[shiftCaption(sim)]:''
      const visibility=readoutVisibility(sim,mechanical&&notice?1:obstruction,oneShot)
      if(hud){headUp.visible=true;hud.update(sim,signals)}
      if(!overlay&&visibility>0.01)auxiliaryReadout()
      if(overlay)overlay.visible=visibility>0.01
      if(overlay?.visible){
        overlay.material.opacity=visibility*0.93
        updateReadout(sim,notice)
      }else sliding=''
      frontWheels.forEach(({hub,axle,rest,align},index)=>{
        const suspension=sim.wheels[index]
        hub.userData.updateWheel(suspension)
        hub.rotation.y=-suspension.steer;hub.position.y=rest+T.MathUtils.clamp(suspension.bump-sim.heave,-0.052,0.05)
        axle.rotation.x=suspension.spin;align()
      })
      if(!panel.flip)panel.update(sim,signals)
      // Set the spindle angle before sampling the projected blade shadow.
      panel.tach?.(sim)
      const cover=sim.path?.track?shelter(sim.path.track,sim.progress,sim.side):0
      const illuminate=lighting.update(sim,rain.material,base,cover,panel.bonnet)
      for(const screen of screens)screen.update(sim,signals)
      panel.dragIndicator?.(sim)
      panel.alerts?.update(sim,oneShot)
      panel.stopwatch?.update(sim)
      panel.sweep?.(sim)
      panel.bonnet?.damage(sim)
      rain.update(sim,oneShot)
      const sweepMode=rain.sweepMode
      if(panel.wiperStalk)panel.wiperStalk.rotation.z=-0.046*sweepMode
      if(panel.wiperToggle)panel.wiperToggle.rotation.x=(1-sweepMode)*0.46
      if(panel.wiperPull)panel.wiperPull.position.z=0.012+0.004*sweepMode
      if(panel.lightToggle)panel.lightToggle.rotation.x=illuminate?-0.46:0.46
      if(panel.lightPull)panel.lightPull.position.z=illuminate?0.018:0.012
      panel.visor?.update(sim,rain)
      mirror.weather(sim,rain,opponents,cover)
      cracks?.update(sim)
      updateLights?.(sim.rev,!reducedMotion?.matches&&upshiftLight(sim)?sim.clock:0)
      const output=lighting.glow()
      marshals.illuminate(output)
      rejoin.update(sim,output,reusedMirror)
      reusedMirror=false
      if(overlay?.visible)overlay.material.color.setScalar(output)
    },
    renderMirror(renderer,scene,view,vehicle,now,seat,cabinView,sim,oneShot=false,opponents){
      if(oneShot)mirror.refresh()
      if(sim){mirror.quality(sim.settings);moveDriver(sim);rejoin.prepare(sim)}
      lighting.orient(scene,vehicle)
      externalSpeed=cabinView?.fov<60
      driverView=cabinView;driverSeat=seat??cabinView?.position
      innerGlass?.track(driverSeat,driverView,base?.sheen)
      reusedMirror=mirror.render(renderer,scene,view,vehicle,now,driverSeat,cabinView,sim,rejoin.urgent,opponents)
    },
    dispose(){
      if(disposed)return
      disposed=true
      cracks?.dispose()
      if(gaugeOwner&&classicGauges.get(gaugeOwner)===panel.gauges)classicGauges.delete(gaugeOwner)
      base?.dispose()
      marshals.dispose()
      rejoin.dispose()
      panel.passenger?.map.dispose()
      panel.dialMap?.dispose()
      panel.lower?.map.dispose()
      panel.wheel?.map.dispose()
      panel.slim?.map.dispose()
      panel.tires?.map.dispose()
      panel.upholstery?.dispose()
      panel.suede?.dispose()
      anodized.map?.dispose()
      panel.visor?.dispose()
      panel.bonnet?.dispose()
      for(const material of [carbon,leather,rubber,grille,...letters.values()])material.map.dispose()
      panel.map.dispose();panel.console?.map.dispose();panel.stopwatch?.map.dispose();panel.dials?.map.dispose();projection?.dispose();hud?.map.dispose();mirror.dispose();rain.dispose();hands.dispose()
    }
  }
}
