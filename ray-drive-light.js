import {wetTyreFlash} from './race-rain-lamp.js'
import {Matrix3,Matrix4,Quaternion,Vector3,Vector4} from 'three'
import {driveHierarchy} from './ray-drive-bvh.js'
import {captureDriveShadows,architectureChanged} from './ray-architecture.js'
import {driveConfidence,drivePose,drivePavementConfidence,driveSunVisibility} from './ray-drive-confidence.js'
import {driveEmitterKey,driveEmitterRange,driveEmitters,driveLightSources} from './ray-drive-emitters.js'
import {driveLightWorker} from './ray-drive-light-worker.js'
import {pavementIntegrator} from './ray-drive-light-pavement.js'
import {appendDriveTerrain} from './ray-drive-light-terrain.js'
import {driveRoadPatch} from './ray-drive-road.js'
import {playerShadow} from './ray-drive-self-shadow.js'
import {scheduleWorkers} from './worker-budget.js'
import {shelter} from './weather-cover.js'

// Paint, cockpit and tarmac are receivers of the same worker. Cameras can
// switch every frame without re-uploading the track and nearby vehicles.
const live=new WeakMap()
const noOpponents=[]
export function advanceDriveLight(scene,sim,rig,opponents){
  const quality=sim?.settings?.quality??2
  if(!rig||!scene||!sim?.started||quality<1){
    live.get(rig)?.suspend()
    return
  }
  const source=driveLight(rig,opponents)
  source.advance(scene,sim)
}

export function releaseDriveLight(rig){
  live.get(rig)?.release()
  live.delete(rig)
}

function skyInput(sky,fill,rotation,intensity,covered){
  if(!sky?.diffuse||!sky.horizon||!sky.circumsolar)return
  const factor=covered?.17:1,hemi=fill?.visible?fill.intensity/Math.PI:0
  const up=new Vector3(0,1,0).applyQuaternion(rotation).toArray()
  const diffuse=[],ground=[],horizon=[],circumsolar=[]
  for(let c=0;c<3;c++){
    const name=c===0?'r':c===1?'g':'b'
    const upper=hemi*(fill?.color?.[name]??0),lower=hemi*(fill?.groundColor?.[name]??0)
    diffuse[c]=factor*(upper+intensity*sky.diffuse[c])
    ground[c]=factor*(lower+.14*intensity*sky.diffuse[c])
    horizon[c]=factor*(upper+intensity*sky.horizon[c])
    circumsolar[c]=factor*(upper+intensity*sky.circumsolar[c])
  }
  return {up,diffuse,ground,horizon,circumsolar}
}

const wrapGap=(distance,length)=>distance-length*Math.round(distance/length)
function pavementWindow(field,sim,patch,pressure,reset){
  const {columns,rows}=field,{path,progress}=sim,{step,track}=path
  const period=Math.max(rows,Math.round(track.length/2)),pitch=track.length/period
  const phase=Math.round(progress/pitch)+2
  const start=wrapGap(phase*pitch-patch.center,track.length)+patch.half*step
  return {columns,rows,phase,period,pitch,start,step,reset,samples:pressure<.5?5:pressure<1.5?3:2}
}

// The rendered tyre stacks and padded faces recover for up to .7 seconds
// after a hit. A parked undamaged car need not resend them on every update.
function movingBarrier(sim,vehicle){
  const impact=vehicle.damage?.contact
  if(!impact)return vehicle.impact>.015
  const elapsed=sim.clock-impact.clock
  if(!(elapsed>=0&&elapsed<=.75))return vehicle.impact>.015
  const station=impact.pose?.wallStation??vehicle.distance??sim.progress
  return Math.abs(wrapGap(sim.progress-station,sim.path.track.length))<34
}

// Rival tyres, rims and rotors are packed as normalized Int16 positions.
// Decode only for new geometry, leaving the renderer's buffers untouched.
function copyVectors(p,start,count){
  if(!p.normalized&&!p.isInterleavedBufferAttribute&&!p.isFloat16BufferAttribute)return p.array.slice(3*start,3*(start+count))
  const out=new Float32Array(3*count)
  for(let i=0;i<count;i++){
    out[3*i]=p.getX(start+i);out[3*i+1]=p.getY(start+i);out[3*i+2]=p.getZ(start+i)
  }
  return out
}

// Keep geometry immutable in the worker. Only a changed position buffer,
// draw range or panel transform triggers another copy and BVH build.
function shell(meshes,accept,old,buffers,budget){
  const panels=[],colors=[]
  let remaining=budget,dirty=!old
  for(const mesh of meshes){
    if(!mesh.visible||!mesh.isMesh||mesh.isInstancedMesh||mesh.isSkinnedMesh||!accept(mesh.material))continue
    const {geometry,material}=mesh,p=geometry.attributes.position,index=geometry.index
    if(!material.visible||!material.color||!p||p.itemSize!==3)continue
    const start=geometry.drawRange.start,total=Math.floor(Math.min((index?.count??p.count)-start,geometry.drawRange.count)/3)
    if(total<=0||total>remaining||index&&p.count>255000)continue
    const n=geometry.attributes.normal,normals=n?.itemSize===3&&n.count===p.count?n:null
    const version=p.isInterleavedBufferAttribute?p.data.version:p.version
    const nv=normals?.isInterleavedBufferAttribute?normals.data.version:normals?.version
    const prior=old?.[panels.length],part={p,index,start,total,version,normals,nv,iv:index?.version,pose:mesh.matrix}
    if(!prior||prior.p!==p||prior.index!==index||prior.start!==start||prior.total!==total||prior.version!==version||
       prior.normals!==normals||prior.nv!==nv||prior.iv!==index?.version||!prior.pose.equals(mesh.matrix))dirty=true
    panels.push(part);remaining-=total
    const tint=material.color,gain=1-.6*(material.metalness??0)
    colors.push([gain*tint.r,gain*tint.g,gain*tint.b])
  }
  if(!panels.length)return null
  if(!dirty&&panels.length===old.length)return {cache:old,colors}
  const parts=panels.map(part=>{
    const {p,index,start,total,normals}=part
    part.pose=part.pose.clone()
    const first=index?0:start,count=index?p.count:3*total
    const vertices=buffers.copy(p,first,count,copyVectors)
    const vertexNormals=normals?buffers.copy(normals,first,count,copyVectors):null
    const indices=index?buffers.copy(index,start,3*total,copyIndices):null
    const normalTransform=vertexNormals?new Matrix3().getNormalMatrix(part.pose).toArray():null
    return {vertices,indices,vertexNormals,normalTransform,transform:part.pose.toArray()}
  })
  return {cache:panels,parts,colors}
}

function copyIndices(index,start,count){return index.array.slice(start,start+count)}

// A rival's left and right wheels often share the same packed geometry.
// Decode and transfer each attribute range once per message. The worker's
// independent transforms still place mirrored parts in their own BLAS.
function geometryBuffers(transfers){
  const attributes=new Map()
  return {copy(attribute,start,count,convert){
    let ranges=attributes.get(attribute)
    if(!ranges){ranges=new Map();attributes.set(attribute,ranges)}
    const key=start+':'+count
    if(ranges.has(key))return ranges.get(key)
    const values=convert(attribute,start,count)
    ranges.set(key,values);transfers.push(values.buffer)
    return values
  }}
}

function wheelMaterial(material){
  return material?.isMeshStandardMaterial&&!material.transparent&&material.alphaTest===0
}

function caliperMaterial(material){
  return material?.name==='wheel-caliper'&&wheelMaterial(material)
}

function emitterState(scene,sim,opponents,player){
  const active=[]
  for(const lamp of driveLightSources(scene)){
    const range=driveEmitterRange(lamp)
    if(!range)continue
    const dipped=lamp.isSpotLight&&lamp.name.startsWith('race-rival-dipped-')
    const reach=range+13
    if(player&&lamp.position.distanceToSquared(player.position)>reach*reach)continue
    let owner='player'
    if(dipped){
      let nearest=Infinity
      for(let i=0;i<opponents.length;i++){
        const model=opponents[i]
        if(!model?.root?.visible)continue
        const distance=model.root.position.distanceToSquared(lamp.position)
        if(distance<nearest){nearest=distance;owner=i+1}
      }
    }
    active.push(driveEmitterKey(lamp,owner))
  }
  for(let i=0;i<(sim.rivals?.length??0);i++){
    const rival=sim.rivals[i],formula=(rival.car??sim.car)?.type==='F'
    const rivalRoot=opponents[i]?.root
    if(!rivalRoot?.visible||rivalRoot.position.distanceToSquared(player.position)>=100)continue
    if(formula?wetTyreFlash(rival.wheels,sim.clock):rival.braking)active.push('tail:'+(i+1))
  }
  return active.sort().join('|')
}

export function driveLight(rig,opponents=noOpponents){
  const existing=live.get(rig)
  if(existing?.opponents===opponents)return existing
  existing?.release()
  const blocks=Array.from({length:18},()=>new Vector4(0,0,0,0))
  const rotation=new Quaternion(),packedRotation=new Vector4(),span=new Vector4(0,0,0,0),inverse=new Matrix4(),matrix=new Matrix4()
  const direction=new Vector3(),anchor=new Vector3()
  let worker,url,job,timeout,failed=false,history=false,cache=new Map(),sent=-Infinity,epoch=0,applied=null,lastPose=null
  let stats=null,latest=null,signature='',clock=0,emitterSignature='',emitterStateKey='',lightingState=-1,activePath=null
  let queued=false,architecture=null,timeouts=0,spare=null
  let activeScene,fill,field,patch,roadPose,qualityBias=0,load=0,steady=0,dispatches=0,captureMs=0
  let lastUpdate,lastReset,lastSim,lastScene,lastVisible,lastCovered=false,lastPressure=0
  const cabin={samples:blocks,extent:span,visibility:1}
  function cancelQueued(){
    if(!queued)return
    job.release();job=null;queued=false
  }
  function clear(){
    cancelQueued()
    if(field)field.frame.w=0
    patch=roadPose=null
    cabin.visibility=1
    history=false;epoch++;applied=latest=stats=lastPose=null;sent=-Infinity;span.w=0;emitterSignature='';emitterStateKey='';lightingState=-1;activePath=null
    for(const v of blocks)v.set(0,0,0,0)
  }
  function release(){
    clear();cache.clear();clearTimeout(timeout);architecture=spare=null
    if(activeScene?.driveIrradiance===cabin)delete activeScene.driveIrradiance
    lastUpdate=lastScene=lastSim=activeScene=field=fill=undefined
    job?.release();job=null
    if(worker){worker.onmessage=worker.onerror=worker.onmessageerror=null;worker.terminate();worker=null}
    if(url){URL.revokeObjectURL(url);url=null}
  }
  function fail(){failed=true;release()}
  function suspend(){if(worker||job||activeScene)release()}
  // Photography temporarily takes over the render budget. Invalidate the
  // racing measurements, while retaining the worker's immutable trees.
  // A queued request returns its slot here. A posted request ignores the
  // stale answer and releases its slot when the current traversal finishes.
  function park(){
    if(activePath||queued||lastPose)clear()
    lastUpdate=undefined
  }
  function advance(scene,sim){
    if(lastUpdate===sim.clock&&lastScene===scene&&lastSim===sim&&lastReset===sim.resetSerial&&!latest)return
    const scale=sim.settings?.reflectionScale
    const pressure=Number.isFinite(scale)?Math.round((1-Math.max(.35,Math.min(scale,1)))*12)*.5:0
    const covered=sim.path?.track?.id==='MC'&&shelter(sim.path.track,sim.progress)>(lastCovered?.28:.68)
    update(scene,sim,false,pressure,covered)
  }
  function update(scene,sim,reset,pressure,covered,shadowEdge=false){
    // Paint cubemaps stop ticking in the cockpit and must refresh on exit.
    // Their elapsed time does not apply to a live, world-space road grid.
    // Scene, race, clock, path and lighting cuts are still handled below.
    if(reset&&field&&lastVisible===false&&rig.root.visible&&lastPose&&sim?.clock-lastPose.clock<.32&&
       rig.root.position.distanceToSquared(lastPose.position)<144)reset=false
    lastVisible=rig.root.visible
    reset=reset||lastReset!==sim?.resetSerial||lastSim!==sim||lastScene!==scene
    lastUpdate=sim?.clock;lastSim=sim;lastScene=scene;lastReset=sim?.resetSerial;lastCovered=!!covered
    if(reset||sim?.clock<sent)clear()
    if(failed||typeof Worker==='undefined'||!sim?.started||!sim.path?.get||!sim.path.count||!sim.path.step||
       !sim.car||!Number.isFinite(sim.progress)||!scene.userData?.sun||pressure>=3){
      suspend()
      return
    }
    if(activeScene!==scene){
      if(activeScene?.driveIrradiance===cabin)delete activeScene.driveIrradiance
      activeScene=scene;scene.driveIrradiance=cabin
      fill=scene.userData.driveSky?scene.children?.find(node=>node.isHemisphereLight):null
      architecture=null
    }
    field=scene.drivePavement
    const quality=sim.settings?.quality??2
    pressure=Math.min(2.5,Math.max(pressure,quality>=2?0:quality>=1.35?1:1.5)+qualityBias)
    lastPressure=pressure
    const sun=scene.userData.sun,lit=!covered&&sun.visible!==false&&sun.intensity>0
    // Reject in-flight samples before reading latest, even between two
    // dispatches. A completed job can still supply cached shell geometry.
    const state=(covered?1:0)|(lit?2:0)|(sim.settings?.wet?4:0)
    if(lightingState!==state||activePath!==sim.path){
      if(activePath!==null)clear()
      lightingState=state
      activePath=sim.path
    }
    const liveEmitterState=emitterState(scene,sim,opponents,rig.root)
    if(liveEmitterState!==emitterStateKey){
      cancelQueued()
      emitterStateKey=liveEmitterState
      sent=-Infinity
      epoch++
      history=false
      applied=latest=null
      span.w=0
    }
    const {car,path}=sim,root=rig.root
    clock=sim.clock
    rotation.copy(root.quaternion).conjugate()
    packedRotation.copy(rotation)
    span.set((car.width??1.9)*.49,0,(car.length??4.4)*.485,span.w)
    let confidence
    if(latest){
      if(field&&latest.data.pavement&&latest.window){
        const {phase,pitch,rows,period}=latest.window
        const image=field.texture.image
        if(image.data.length===latest.data.pavement.output.length){
          image.data.set(latest.data.pavement.output)
          field.texture.needsUpdate=true
          field.frame.y=((phase%period+period)%period)*pitch
          field.frame.z=1/((rows-1)*pitch)
          roadPose=latest.pose
        }
      }
      const weight=driveConfidence(latest.pose,root,rotation,scene,clock)
      if(weight>0){
        confidence=weight
        stats=latest.data;applied=latest.pose
        for(let i=0;i<18;i++)blocks[i].fromArray(stats.output,4*i)
      }else history=false
      latest=null
    }
    if(field)field.frame.w=roadPose ? .78*drivePavementConfidence(roadPose,root,clock):0
    if(applied){
      span.w=confidence??driveConfidence(applied,root,rotation,scene,clock)
      if(!span.w){applied=null;history=false}
      else if(shadowEdge&&lit&&pressure<1.5&&!applied.rivals.length&&!stats?.emitters){
        // The receiver can travel a whole station before the previous
        // reply arrives. Reproject the static field onto today's position.
        // Do not move light from a rival or a headlamp with the road.
        const dz=direction.subVectors(root.position,applied.position).applyQuaternion(rotation).z
        const limit=.72*span.z
        span.y=Math.max(-limit,Math.min(limit,dz))
      }
    }
    cabin.visibility=driveSunVisibility(stats?.sunStrip,applied,root,span.w)
    if(job)return
    // At 90 m/s one normal update spans 5.76 m, enough to skip the
    // shadow of a 3 m footbridge. Only spend more samples near an edge,
    // and never ask a busy worker to process another pose.
    const refine=shadowEdge&&lit&&pressure<1.5&&lastPose
    const travel2=refine?root.position.distanceToSquared(lastPose.position):0
    const stride=pressure<.5?1.2:1.9
    // At a standstill the fixed receivers converge. Continue to follow
    // moving cars, clouds and lamps without rebuilding a static grid at 16 Hz.
    const settled=field&&lastPose&&!lastPose.rivals.length&&!liveEmitterState&&stats?.frame>12&&
      root.position.distanceToSquared(lastPose.position)<.001
    if(clock-sent<(settled?.126:.064)+.032*pressure&&(!refine||travel2<stride*stride))return
    const captureStart=field?performance.now():0
    if(scene.matrixWorldAutoUpdate)root.updateMatrixWorld(true)
    inverse.copy(root.matrixWorld).invert()
    const cars=[],transfers=[],next=new Map(),candidates=[],buffers=geometryBuffers(transfers)
    for(let i=0;i<opponents.length;i++){
      const model=opponents[i]
      if(!model?.root?.visible||model.root.parent!==scene||!model.body?.visible)continue
      const d=model.root.position.distanceToSquared(root.position)
      // Prefer an already traced car when two rivals are almost equidistant.
      // Tiny relative motion in a pack need not switch the entire light field.
      if(d<100)candidates.push({model,d:field&&cache.has(i+1)&&i+1!==spare?.id?d*.94:d,id:i+1})
    }
    candidates.sort((a,b)=>a.d-b.d)
    // A change of distance ranking alone does not invalidate either car.
    const nearby=candidates.slice(0,pressure>=1.5?1:2).sort((a,b)=>a.id-b.id)
    for(const {model,id} of nearby){
      if(scene.matrixWorldAutoUpdate)model.root.updateMatrixWorld(true)
      function capture(node,accept,budget,key,wheel=false){
        const result=shell(node.children,accept,cache.get(key),buffers,budget)
        if(!result)return
        next.set(key,result.cache)
        cars.push({id,key,wheel,parts:result.parts,colors:result.colors,m:matrix.multiplyMatrices(inverse,node.matrixWorld).toArray()})
      }
      capture(model.body,material=>model.finish?.includes(material),85000,id)
      for(const {pivot,axle,index} of model.wheels??[]){
        if(pivot?.visible&&pivot.parent===model.root&&axle?.visible&&axle.parent===pivot){
          capture(axle,wheelMaterial,4000,id+':wheel:'+index,true)
          // The casting follows the steered suspension pivot, independent of wheel spin.
          capture(pivot,caliperMaterial,256,id+':caliper:'+index,true)
        }
      }
    }
    const gain=lit?sun.intensity/Math.PI:0
    direction.subVectors(sun.position,sun.target.position).normalize().applyQuaternion(rotation)
    const light=[direction.x,direction.y,direction.z,gain*sun.color.r,gain*sun.color.g,gain*sun.color.b,
      (covered?.055:.32)*(scene.environmentIntensity??1),sim.settings?.wet?.014:.00465]
    const sky=skyInput(scene.userData.driveSky,fill,rotation,scene.environmentIntensity??1,covered)
    const indirect=pressure<1.5&&quality>=1.35
    const occluder=playerShadow(rig,car)
    const key=[path.track.id,indirect,occluder?.mask??0,...cars.map(c=>c.key)].join('/')
    let retention=!lastPose?0:lastPose===applied?span.w:driveConfidence(lastPose,root,rotation,scene,clock)
    if(refine)retention/=1+2*travel2
    let discard=!history||signature!==key||cars.some(c=>c.parts)||!retention
    const emitters=driveEmitters(scene,sim,inverse,nearby,covered)
    const nextEmitterSignature=emitters.map(emitter=>emitter.key).sort().join('|')
    if(nextEmitterSignature!==emitterSignature){
      // Invalidate the previous diffuse result when a lamp pool appears or
      // disappears. Otherwise a completed worker job can leave a one-frame
      // glow after rain lamps or brake lights have gone dark.
      emitterSignature=nextEmitterSignature
      epoch++
      history=false
      latest=null
      applied=null
      span.w=0
      discard=true
    }
    const data={light,sky,emitters,cars,indirect,player:occluder?.parts,
      span:[span.x,(car.height??1.3)*.94,span.z,span.w],samples:pressure<.5?48:pressure<1.5?32:20,reset:discard,retention}
    // A close pack can exchange the second slot on consecutive poses.
    // Retain one recently displaced rival for up to 3/4 s, out of traversal.
    // A returning car still passes every geometry/visibility check in shell.
    let nextSpare=null
    if(field&&pressure<1.5&&!reset){
      for(const [key] of cache){
        if(typeof key!=='number'||nearby.some(car=>car.id===key))continue
        const model=opponents[key-1],node=model?.root
        if(!node?.visible||node.parent!==scene||!model.body?.visible||node.position.distanceToSquared(root.position)>144)continue
        const expiry=spare?.id===key?spare.expiry:clock+.75
        if(clock>=expiry)continue
        nextSpare={id:key,expiry}
        data.inactive=[]
        for(const [part,geometry] of cache){
          if(part!==key&&!String(part).startsWith(key+':'))continue
          next.set(part,geometry);data.inactive.push(part)
        }
        break
      }
    }
    const station=scene.driveCockpitStation
    if(station&&!root.visible&&lit){
      // Project only the short interval that a live pose can cover. Motion
      // is in the vehicle frame, so slopes, spins and reversing all work.
      const dt=lastPose?clock-lastPose.clock:0
      if(dt>.001&&dt<.3&&!reset){
        direction.subVectors(root.position,lastPose.position).applyQuaternion(rotation).multiplyScalar(1/dt)
      }else direction.set(0,0,-(sim.speed??0))
      direction.multiplyScalar(Math.min(.034,2.35/Math.max(1,direction.length())))
      data.cabin={station:station.toArray(),step:direction.toArray(),samples:pressure<1.5?8:4}
    }
    if(!discard&&!cars.length&&!emitters.length&&lastPose){
      data.motion=direction.subVectors(root.position,lastPose.position).applyQuaternion(lastPose.rotation).toArray()
    }
    // Only publish a new patch to the main-thread cache after the transfer
    // succeeds. A cancelled scheduler ticket never populated the worker.
    let nextPatch=patch
    const moving=field&&(movingBarrier(sim,sim)||sim.rivals?.some(rival=>movingBarrier(sim,rival)))
    const reuse=field&&patch&&!moving&&!patch.moving&&patch.path===path&&clock-patch.clock<1.8&&clock>=patch.clock&&
      Math.abs(wrapGap(sim.progress-patch.center,path.track.length))<5.4&&root.position.distanceToSquared(patch.position)<100&&
      Math.abs((sim.side??0)-patch.side)<3.5
    if(reuse){
      data.roadBasis=matrix.multiplyMatrices(patch.inverse,root.matrixWorld).toArray()
    }else{
      // Centre the strip between this pose and the next expected dispatch.
      // Dynamic protection, bridges and sensors still use the actual pose.
      const lead=field?Math.max(-3.5,Math.min(3.5,(sim.speed??0)*(.032+.016*pressure))):0
      const center=Math.round((sim.progress+lead)/path.step)*path.step
      data.road=driveRoadPatch(sim,inverse,transfers,field?28:18,center)
      nextPatch=field?{path,clock,inverse:inverse.clone(),position:root.position.clone(),moving,side:sim.side??0,
        center,half:data.road[0].vertices.length/36}:null
    }
    if(field)data.pavement=pavementWindow(field,sim,nextPatch,pressure,!patch||moving||patch.moving)
    // Static architecture lives in its own world-aligned tree. Send only a
    // rigid transform between rebuilds. Never transfer source mesh buffers.
    let nextArchitecture=architecture
    if(pressure<2&&(lit||emitters.length||sky||field)){
      // The paint cubemap may be parked in cockpit mode. Advance the same
      // static scene index here so geometry changes remain visible there.
      const geometryChanged=architecture&&architectureChanged(architecture,scene,reset,clock*1000)
      if(!architecture||geometryChanged||architecture.center.distanceToSquared(root.position)>24**2||
         pressure<1.5&&scene.driveTerrain&&architecture.terrain!==scene.driveTerrain){
        // At racing speed put the anchor ahead, at most 14 m inside the
        // existing 24 m envelope. Keep the actual rigid pose on every ray.
        // Derive motion from consecutive world poses, including reverse.
        anchor.copy(root.position)
        const dt=lastPose?clock-lastPose.clock:0
        if(field&&dt>.001&&dt<.28&&!reset){
          direction.subVectors(root.position,lastPose.position)
          const travel=direction.length(),speed=travel/dt
          if(speed>6&&speed<145)anchor.addScaledVector(direction,Math.min(14,speed*.28)/travel)
        }
        const snapshot=captureDriveShadows(scene,anchor,transfers)
        data.structures=snapshot.parts;nextArchitecture=snapshot.state
        if(pressure<1.5&&scene.driveTerrain){
          data.terrainTriangles=appendDriveTerrain(scene.driveTerrain,anchor,snapshot.parts,transfers)
          nextArchitecture.terrain=scene.driveTerrain
          nextArchitecture.triangles+=data.terrainTriangles
        }
        // A visibility or transform edit can reveal a previously occluded
        // surface. Do not keep the now invalid stationary irradiance.
        if(geometryChanged){
          data.reset=true
          if(data.pavement)data.pavement.reset=true
        }
      }
      if(nextArchitecture.triangles){
        const basis=data.structureBasis=root.matrixWorld.toArray(),center=nextArchitecture.center
        basis[12]-=center.x;basis[13]-=center.y;basis[14]-=center.z
      }
    }
    const revision=epoch,pose=drivePose(root,rotation,nearby,clock)
    captureMs=field?performance.now()-captureStart:0
    sent=clock;queued=true
    // A parked worker keeps its BLAS but never reserves a scheduler slot.
    job=scheduleWorkers(()=>{
      queued=false
      // A photo or mesh bake can hold the final worker slot beyond the
      // useful life of this pose. Never dispatch an already expired sample.
      if(clock!==pose.clock&&!driveConfidence(pose,root,rotation,scene,clock)){
        job.release();job=null;history=false;sent=-Infinity
        return
      }
      try{
        if(!worker){
          const script='('+driveLightWorker.toString()+')('+driveHierarchy.toString()+',self,'+pavementIntegrator.toString()+')'
          url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
          worker=new Worker(url)
          worker.onerror=event=>{event.preventDefault();fail()}
          worker.onmessageerror=fail
        }
        const source=worker,ticket=job
        worker.onmessage=event=>{
          if(source!==worker||ticket!==job)return
          timeouts=0
          clearTimeout(timeout);job.release();job=null
          if(epoch===revision){
            latest={data:event.data,pose,window:data.pavement}
            // Hysteresis keeps costly initial BLAS builds and short OS
            // scheduling stalls from toggling ray quality every frame.
            const ms=event.data.workerMs
            if(field&&ms>0&&++dispatches>2){
              // Main-thread extraction uses the renderer's time budget.
              // Charge it more heavily than parallel worker traversal.
              load+=.18*(Math.min(60,ms+3*captureMs)-load)
              if(load>13&&qualityBias<2){qualityBias+=.5;steady=0;load=8}
              else if(load<5&&qualityBias&&++steady>24){qualityBias-=.5;steady=0;load=7}
              else if(load>=5)steady=0
            }
          }
        }
        // Shader compilation or a suspended tab can delay the first reply
        // beyond the watchdog. Release that worker and its mesh ownership,
        // then rebuild on the next live pose. Repeated hangs still back off.
        timeout=setTimeout(()=>{
          if(source!==worker||ticket!==job)return
          if(++timeouts>=3)fail()
          else release()
        },2500)
        worker.postMessage(data,transfers)
        // A cancelled queue entry never populated the worker's mesh cache.
        cache=next;spare=nextSpare;patch=nextPatch;architecture=nextArchitecture;signature=key;history=true;lastPose=pose
      }catch{fail()}
    },0)
  }
  const source={update,advance,park,suspend,release,opponents,uniforms:{bounceSamples:{value:blocks},bounceRotation:{value:packedRotation},bounceExtent:{value:span}},
    status(){return {active:!!span.w,confidence:span.w,failed,timeouts,rays:stats?.rays??0,triangles:stats?.triangles??0,contacts:stats?.contacts??0,
      pressure:lastPressure,qualityBias,terrainTriangles:stats?.terrainTriangles??0,terrainHits:stats?.terrainHits??0,
      roadReuse:!!stats?.roadReuse,pavementRays:stats?.pavementRays??0,pavementHits:stats?.pavement?.hits??0,
      pavementLookups:stats?.pavementLookups??0,windowVisibility:cabin.visibility,
      pavementReuse:stats?.pavement?.reused??0,pavementConfidence:field?.frame.w??0,
      secondaryRays:stats?.secondaryRays??0,secondaryHits:stats?.secondaryHits??0,
      structureTriangles:stats?.structureTriangles??0,structureBlocked:stats?.structureBlocked??0,
      structureHits:stats?.structureHits??0,structureBounces:stats?.structureBounces??0,
      shadows:stats?.shadows??0,playerBlocked:stats?.playerBlocked??0,emitters:stats?.emitters??0,emitterRays:stats?.emitterRays??0,
      emitterCandidates:stats?.emitterCandidates??0,temporalReuse:stats?.temporalReuse??0,spatialReuse:stats?.spatialReuse??0,
      emitterBlocked:stats?.emitterBlocked??0,wheelContacts:stats?.wheelContacts??0,frame:stats?.frame??0}},
    // Keep timing telemetry out of deterministic geometry and light state.
    timing(){return {workerMs:stats?.workerMs??0,captureMs}}}
  live.set(rig,source)
  return source
}
