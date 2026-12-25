import {BufferAttribute,BufferGeometry,DynamicDrawUsage,MathUtils,Mesh,MeshBasicMaterial,SpotLight,Vector2,Vector3} from 'three'
import {coveredSection} from './weather-cover.js'
import {headLamps,tailLamps} from './reflection-hulls.js'
import {lampPower} from './scrape.js'
import {dippedHeadlightAim} from './race-headlight-aim.js'
import {headlightFlux} from './race-light-state.js'
import {formulaRainLampActive,rainLampOutput} from './race-rain-lamp.js'
import {circuitPracticalLights,lapOffset,rivalLightPool} from './race-local-light-pool.js'

const {clamp,smoothstep}=MathUtils

// Keep a fixed light count so approaching a portal does not require pipeline
// compilation. The car-local axes include road grade, banking and suspension.
function drivingLights(scene,{path,settings}){
  const {track}=path
  // Build the fixed slots even when daylight starts with the lamps off.
  const lamps=[]
  const count=settings.quality>=2?2:1
  for(let i=0;i<count;i++){
    const light=new SpotLight(0xf9f6ec,0,70,.305,.78,2)
    light.name='race-dipped-'+i
    light.position.set(0,1,0);light.target.position.set(0,0,-20)
    lamps.push(light);scene.add(light,light.target)
  }
  const offset=new Vector3(),aim=new Vector3(),vehicleForward=new Vector3(),nominalAim=new Vector2()
  function beamPower(driver,progress=0,sim=driver,rig=null){
    const flux=headlightFlux(track,settings,driver,progress,sim)
    if(!flux)return 0
    if(rig){
      const head=headLamps(rig.body),lens=head.lens
      if(lens&&(!lens.visible||!lens.material.visible))return 0
      const damage=settings.damage===false?null:driver.damage
      const power=settings.damage===false?null:lens?.material.userData.headLight
      const left=power?.x??lampPower(damage,-1,true),right=power?.y??lampPower(damage,1,true)
      if(!(left+right>0.001))return 0
    }
    return flux
  }
  function placeBeam(light,rig,driver,flux,side){
    light.intensity=0
    if(!rig||!flux||(!rig.root.visible&&driver!==lightingState))return
    const car=driver.car
    const {root,body}=rig
    const halfTrack=car.width*.335,height=clamp(car.height*.45,.395,.98)
    const head=headLamps(body),lens=head.lens,tilt=settings.damage===false?null:lens?.material.userData.beamTilt
    if(lens&&(!lens.visible||!lens.material.visible))return
    const power=settings.damage===false?null:lens?.material.userData.headLight,damage=settings.damage===false?null:driver.damage
    const left=power?.x??lampPower(damage,-1,true),right=power?.y??lampPower(damage,1,true)
    const sum=left+right,mix=side?Number(side>0):right/Math.max(.001,sum)
    light.intensity=flux*(side?(side>0?right:left):sum)
    if(!light.intensity)return
    const [a,b]=head.lamps,blend=MathUtils.lerp
    offset.set(blend(a.w>0?a.x:-halfTrack,b.w>0?b.x:halfTrack,mix),
      blend(a.w>0?a.y:height,b.w>0?b.y:height,mix),
      blend(a.w>0?a.z:-car.length*.493,b.w>0?b.z:-car.length*.493,mix)-.055)
    offset.applyQuaternion(body.quaternion).add(body.position)
    // Partial self-levelling limits beam lift under braking or acceleration.
    const yaw=tilt?blend(tilt.x,tilt.z,mix):0,pitch=tilt?blend(tilt.y,tilt.w,mix):0
    const station=driver===lightingState?driver.progress:driver.distance??driver.progress
    vehicleForward.set(0,0,-1).applyQuaternion(root.quaternion)
    dippedHeadlightAim(nominalAim,path,station,vehicleForward,driver,body.rotation.x)
    aim.set(nominalAim.x+side*.045+yaw,nominalAim.y+pitch,-1).normalize()
    aim.applyQuaternion(root.quaternion)
    light.position.copy(offset).applyQuaternion(root.quaternion).add(root.position)
    light.target.position.copy(light.position).addScaledVector(aim,28)
  }
  let lightingState=null
  function rearPositionLevel(driver,station,sim){
    if(driver.car?.type==='F')return 0
    if(settings.night||settings.lowLight||sim.night||sim.lowLight||driver.night||driver.lowLight||settings.headlights)return 1
    const cover=track.id==='MC'?coveredSection(track,station):null
    if(!cover)return 0
    const gap=Math.abs(lapOffset(station,cover[0],track.length))-cover[1]*.5
    return 1-smoothstep(gap,-1,12)
  }
  const stopLights=[]
  for(let side=0;side<count;side++){
    const light=new SpotLight(0xff2532,0,24,.72,.9,2)
    light.name=`race-stop-glow-${side}`
    light.position.set(0,.6,0);light.target.position.set(0,.4,12)
    stopLights.push({light,side:count===1?0:side*2-1});scene.add(light,light.target)
  }
  const rearPosition=new Vector3(),rearDirection=new Vector3()
  function rearPower(driver,station,sim,rig=null){
    // The model uses the rear rain light on a half-second cycle. It is
    // independent of pedal pressure and does not illuminate on dry tyres.
    const formula=driver.car?.type==='F'
    if(formula&&!formulaRainLampActive(driver,sim))return 0
    const car=driver.car
    const braking=formula?1:driver===sim?clamp(driver.brake??0,0,1):driver.braking?
      clamp((driver.brakeForce??0)/Math.max(1,(car?.mass??1)*7.4*(car?.grip??1))*1.35,.52,1):0
    // Share the existing rear spotlights with the position lamps. The low
    // output keeps a braking rival ahead of a similarly placed coasting one.
    const power=Math.max(braking,rearPositionLevel(driver,station,sim)*.12)
    if(!(power>0))return 0
    if(rig){
      const tail=tailLamps(rig.body),lens=tail.lens
      if(lens&&(!lens.visible||!lens.material.visible))return 0
      const damage=settings.damage===false?null:driver.damage
      const brightness=settings.damage===false?null:lens?.material.userData.tailLight
      const left=clamp(brightness?.x??lampPower(damage,-1),0,1)
      const right=clamp(brightness?.y??lampPower(damage,1),0,1)
      if(formula)return rainLampOutput(tail,left,right,0)>.001?power:0
      const lamps=tail.lamps
      const leftLamp=lamps[0]?.w?lamps[0]:lamps[1]
      const rightLamp=lamps[2]?.w?lamps[2]:lamps[1]
      const leftFlux=leftLamp?.w?left*tail.exposure.getComponent(lamps.indexOf(leftLamp)):0
      const rightFlux=rightLamp?.w?right*tail.exposure.getComponent(lamps.indexOf(rightLamp)):0
      if(!(leftFlux+rightFlux>0.001))return 0
    }
    return power
  }
  function placeStop(light,rig,driver,power,side){
    light.intensity=0
    if(!rig||!power||(!rig.root.visible&&driver!==lightingState)||!driver.car)return
    const {root,body}=rig,tail=tailLamps(body),lens=tail.lens
    if(lens&&(!lens.visible||!lens.material.visible))return
    const damage=settings.damage===false?null:driver.damage
    const brightness=settings.damage===false?null:lens?.material.userData.tailLight
    const leftOutput=clamp(brightness?.x??lampPower(damage,-1),0,1)
    const rightOutput=clamp(brightness?.y??lampPower(damage,1),0,1)
    const lamps=tail.lamps
    let intact
    if(driver.car.type==='F'){
      intact=rainLampOutput(tail,leftOutput,rightOutput,side,rearPosition)
    }else if(side){
      let lamp=lamps[side<0?0:2]
      if(!lamp?.w)lamp=lamps[1]?.w?lamps[1]:lamps[side<0?2:0]
      if(!lamp?.w)return
      intact=(side<0?leftOutput:rightOutput)*tail.exposure.getComponent(lamps.indexOf(lamp))
      rearPosition.set(lamp.x,lamp.y,lamp.z)
    }else{
      const left=lamps[0]?.w?lamps[0]:lamps[1],right=lamps[2]?.w?lamps[2]:lamps[1]
      if(!left?.w&&!right?.w)return
      const leftPower=left?.w?leftOutput*tail.exposure.getComponent(lamps.indexOf(left)):0
      const rightPower=right?.w?rightOutput*tail.exposure.getComponent(lamps.indexOf(right)):0
      const total=leftPower+rightPower
      if(!total)return
      intact=total/(Number(!!left?.w)+Number(!!right?.w))
      rearPosition.set((left.x*leftPower+right.x*rightPower)/total,
        (left.y*leftPower+right.y*rightPower)/total,(left.z*leftPower+right.z*rightPower)/total)
    }
    if(!intact)return
    rearPosition.applyQuaternion(body.quaternion).add(body.position)
    light.position.copy(rearPosition).applyQuaternion(root.quaternion).add(root.position)
    rearDirection.set(0,-.025,1).applyQuaternion(body.quaternion).applyQuaternion(root.quaternion).normalize()
    light.target.position.copy(light.position).addScaledVector(rearDirection,16)
    light.position.addScaledVector(rearDirection,.045)
    const low=settings.night||settings.lowLight||lightingState?.night||lightingState?.lowLight||driver.night||driver.lowLight
    const station=driver.progress??driver.distance??0
    const cover=track.id==='MC'?coveredSection(track,station):null
    const tunnel=cover?1-smoothstep(Math.abs(lapOffset(station,cover[0],track.length))-cover[1]*.5,-1,18):0
    const intensity=low?12:Math.max(settings.wet?7:0,tunnel*10,settings.headlights?5:0)
    light.intensity=power*intact*intensity*(driver.car.type==='F'?1:side?1:1.7)
  }
  const service=circuitPracticalLights(scene,path,settings)
  const rivals=rivalLightPool(scene,settings,true,beamPower,placeBeam)
  const stopRivals=rivalLightPool(scene,settings,true,rearPower,placeStop,true)
  function update(sim,vehicles){
    lightingState=sim
    for(let i=0;i<(vehicles?.length??0);i++){
      const rig=vehicles[i],driver=i?sim.rivals?.[i-1]:sim
      if(!driver||!rig)continue
      const station=i?(driver.distance??driver.progress??0):sim.progress
      rig.setRearPositionLights?.(rearPositionLevel(driver,station,sim))
      rig.setHeadlightLevel?.(clamp(headlightFlux(track,settings,driver,station,sim)/116,0,1))
    }
    service.update(sim)
    const strength=beamPower(sim,sim.progress,sim)
    for(let i=0;i<lamps.length;i++){
      placeBeam(lamps[i],vehicles?.[0],sim,strength,lamps.length===1?0:i*2-1)
    }
    rivals.update(sim,vehicles)
    const power=rearPower(sim,sim.progress,sim)
    for(const stop of stopLights)placeStop(stop.light,vehicles?.[0],sim,power,stop.side)
    stopRivals.update(sim,vehicles)
  }
  return {update,dispose(){
    for(const light of lamps){scene.remove(light,light.target);light.dispose()}
    for(const {light} of stopLights){scene.remove(light,light.target);light.dispose()}
    service.dispose();rivals.dispose();stopRivals.dispose()
  }}
}

// One dynamic draw for all nearby rival tyres. The player's contact is
// already projected on the detailed road mesh in groundProjection().
function rivalPatches(scene,atmosphere){
  const {settings,path}=atmosphere
  if(!settings.race)return
  const capacity=32*4,geometry=new BufferGeometry()
  const material=new MeshBasicMaterial({color:0x07090f,vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const mesh=new Mesh(geometry,material)
  mesh.name='race-rival-tyre-contact';mesh.frustumCulled=false;mesh.renderOrder=-1
  const vertices=17,position=new BufferAttribute(new Float32Array(capacity*vertices*3),3).setUsage(DynamicDrawUsage)
  const colors=new BufferAttribute(new Uint8Array(capacity*vertices*4).fill(255),4,true).setUsage(DynamicDrawUsage)
  const index=[],disk=[]
  for(let ring=1;ring<=2;ring++)for(let i=0;i<8;i++){
    const angle=i*Math.PI*.25+Math.PI*.125
    disk.push([Math.cos(angle)*ring*.5,Math.sin(angle)*ring*.5])
  }
  for(let wheel=0;wheel<capacity;wheel++)for(let i=0;i<8;i++){
    const center=wheel*vertices,a=center+1+i,b=center+1+(i+1)%8
    index.push(center,b,a,a,b,b+8,a,b+8,a+8)
    colors.setW(a+8,0)
  }
  geometry.setAttribute('position',position);geometry.setAttribute('color',colors);geometry.setIndex(index)
  geometry.setDrawRange(0,0);scene.add(mesh)
  const center=new Vector3(),across=new Vector3(),along=new Vector3(),gradient=new Vector2()
  const attributes=[position,colors]
  function update(sim,vehicles){
    let count=0
    const limit=42*(settings.detailScale??1)
    const sample=atmosphere.roadHeight
    for(let i=1;i<(vehicles?.length??0)&&count<capacity;i++){
      const rig=vehicles[i],other=sim.rivals?.[i-1]
      if(!other||!rig.root.visible)continue
      const distanceSquared=vehicles[0].root.position.distanceToSquared(rig.root.position)
      if(distanceSquared>=limit*limit)continue
      const distance=Math.sqrt(distanceSquared)
      const weight=1-smoothstep(distance,limit*.6,limit)
      const station=other.distance??other.progress??0
      const heading=other.heading??0,forward=Math.cos(heading),side=Math.sin(heading)
      for(const {index:slot,pivot} of rig.wheels){
        const state=other.wheels?.[slot]
        if(!state||state.airborne||state.contactArea===0||state.contactLength===0||state.load<=0||count>=capacity)continue
        if(pivot.userData?.getContactShadow)continue
        const load=clamp((state.load??1)/Math.max(1,state.staticLoad??1),0,2)
        const opacity=weight*smoothstep(load,0,.85)*.67
        const width=clamp((state.treadWidth??.27)*.84,.14,.42)
        const length=clamp(.115+(state.contactLength??.135)*.61,.125,.34)
        const phase=state.steer??0,cs=Math.cos(phase),sn=Math.sin(phase)
        const {x,z}=pivot.position,rotation=rig.root.quaternion
        const row=Math.floor((station-z*forward-x*side)/path.step)
        const bias=-Math.sign(x)*(state.shoulderBias??0)*.75
        across.set(cs*width,0,sn*width).applyQuaternion(rotation)
        along.set(-sn*length,0,cs*length).applyQuaternion(rotation)
        center.set(x,(rig.deckOffsets?.[slot]??0)+.001+(state.bump??0),z).applyQuaternion(rotation).add(rig.root.position)
        // roadHeight already includes a 9 mm offset. Match the extra 6 mm
        // lift of the player tyre patches and leave suspension travel out.
        const exact=sample&&(distance<limit*.43||state.road&&state.road!=='asphalt'||Math.abs(state.bump??0)>.005)
        if(sample){
          gradient.set(0,0)
          const level=sample(row,center.x,center.z,NaN,gradient)
          if(Number.isFinite(level)){
            center.y=level
            across.y=gradient.x*across.x+gradient.y*across.z
            along.y=gradient.x*along.x+gradient.y*along.z
          }
        }
        const base=count++*vertices
        position.setXYZ(base,center.x,center.y+.006,center.z)
        colors.setW(base,opacity)
        for(let j=1;j<vertices;j++){
          const radial=disk[j-1],u=radial[0],v=radial[1]
          const east=center.x+across.x*u+along.x*v,south=center.z+across.z*u+along.z*v
          const plane=center.y+across.y*u+along.y*v
          const height=exact?sample(row,east,south,plane):plane
          position.setXYZ(base+j,east,(Number.isFinite(height)?height:plane)+.006,south)
          if(j<9)colors.setW(base+j,opacity*.48*(1+bias*u))
        }
      }
    }
    geometry.setDrawRange(0,count*72);mesh.visible=count>0
    if(!count)return
    for(const attr of attributes){
      attr.clearUpdateRanges();attr.addUpdateRange(0,count*vertices*attr.itemSize);attr.needsUpdate=true
    }
  }
  return {update,dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}}
}

export function installRaceLights(scene,atmosphere){
  const lights=drivingLights(scene,atmosphere),contacts=rivalPatches(scene,atmosphere)
  const update=scene.userData.update,release=scene.userData.dispose
  scene.userData.update=sim=>{
    update?.(sim)
    lights.update(sim,atmosphere.vehicles)
    contacts?.update(sim,atmosphere.vehicles)
  }
  scene.userData.dispose=()=>{contacts?.dispose();lights.dispose();release?.()}
}
