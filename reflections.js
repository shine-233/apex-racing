import {wetTyreFlash} from './race-rain-lamp.js'
import * as T from 'three'
import {buildingRays,facadeGLSL,facadeVectors} from './ray-buildings.js'
import {driveLight} from './ray-drive-light.js'
import {driveIrradianceGLSL} from './ray-drive-irradiance.js'
import {paintContact,paintContactGLSL} from './ray-paint-contact.js'
import {roadKeyGLSL,roadResolveGLSL,wetResponseGLSL} from './ray-wet-filter.js'
import {roadSky,roadSkyGLSL} from './ray-road-sky.js'
import {readOptics} from './race-optics-controls.js'
import {driveStrideGLSL} from './ray-drive-stride.js'
import {crownGLSL,crownVectors,fitCrown} from './ray-drive-crown.js'
import {photoField,photoProbeNormal} from './ray-photo.js'
import {photoFilterGLSL} from './ray-photo-filter.js'
import {reflectionHulls,reflectionHullLimit,hullIntersection,hullPlanes,archGeometry,probeEnvelope,rollingProfile,carrierCode,wheelMounted} from './reflection-hulls.js'
import {coveredSection,deckPlanes,rainfallWind,shelter,sprayWash} from './weather-cover.js'
import {wetFinish,updateWetFinish} from './vehicle-finish.js'
import {lampPower} from './scrape.js'
import {roadFrame} from './road-frame.js'
import {circuitDrainage,circuitDrainageGLSL} from './monza-drainage.js'
import {concreteWall,guardrailPaint,hasCatchFence,roadHeight,speedwayWall} from './surface.js'

const reflectionType=renderer=>renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
function fitWetTarget(size,quality,limit,fixedResolution){
  const budget=fixedResolution||quality>=2?5120*2880:quality>1?3840*2160:2560*1440
  const longest=Math.max(size.x,size.y)
  const pixels=size.x*size.y
  const scale=Math.min(pixels>budget?Math.sqrt(budget/pixels):1,limit>0?limit/longest:1)
  if(scale>=1)return false
  size.multiplyScalar(scale).floor().clampScalar(1,longest)
  return true
}
function reflectionPressure(settings){
  const scale=settings?.reflectionScale
  // Half steps keep all seven adaptive settings distinct. Quantization
  // also prevents a stream of tiny changes from reallocating the targets.
  return Number.isFinite(scale)?Math.round((1-T.MathUtils.clamp(scale,.35,1))*12)*.5:0
}
function reflectionSize(output,source,fast,pressure){
  const pixels=source.x*source.y
  const base=fast?Math.min(.5,Math.sqrt(1280*720/pixels)):1
  const floor=fast?640*360:960*540
  const factor=fast?.075:.125
  const scale=pressure?Math.min(base,Math.max(base*(1-pressure*factor),Math.sqrt(floor/pixels))):base
  return output.set(Math.ceil(source.x*scale),Math.ceil(source.y*scale))
}
const roadWakes=new WeakMap()

// Camera-centred streaks and point impacts are drawn in the live colour
// pass. Under load, omit their extra compute/draw work for secondary views.
// Tyre spray, road ripples and the main view keep their own visibility.
function reflectionWeather(){
  const hidden=[]
  return {
    hide(scene){
      const layers=scene.userData?.rainLayers
      if(!layers)return
      for(const layer of layers){
        if(layer?.visible!==true)continue
        hidden.push(layer)
        layer.visible=false
      }
    },
    restore(){
      for(const layer of hidden)layer.visible=true
      hidden.length=0
    }
  }
}

export function tyreWake(path){
  const columns=192,rows=256,span=64,length=path.track.length
  const frame=new T.Vector4(length,1/span,0,0),amounts=new Float32Array(columns*rows)
  let data=null,bytes=null,floating=null
  function makeTexture(buffer,type){
    const texture=new T.DataTexture(buffer,columns,rows,T.RedFormat,type)
    texture.wrapT=T.RepeatWrapping
    texture.minFilter=texture.magFilter=T.LinearFilter
    texture.needsUpdate=true
    return texture
  }
  function byteImage(){
    if(bytes)return bytes
    // A device fallback may switch to the byte texture mid-lap. Preserve
    // existing tracks at their current point in the drainage cycle.
    data=new Uint8Array(amounts.length)
    for(let i=0;i<data.length;i++)data[i]=Math.min(255,Math.round(amounts[i]/ageScale))
    return bytes=makeTexture(data,T.UnsignedByteType)
  }
  const firstWet=new Uint16Array(rows).fill(columns),endWet=new Uint16Array(rows)
  const history=new Map()
  // R32F stores elapsed-time compensated values. A single shader uniform
  // evolves continuously between rebases, including when the car is still.
  const recoveryTick=clock=>Math.floor(clock*(floating&&!bytes?2:30)+1e-8)
  let time=-1,center=0,lastPrint=-1,age=0,ageScale=1
  let session=null,player=null,resetSerial,started,dirty=false
  function clearTracks(){
    if(lastPrint>=0)dirty=true
    data?.fill(0);amounts.fill(0);firstWet.fill(columns);endWet.fill(0);lastPrint=-1
  }
  function recover(factor){
    for(let row=0;row<rows;row++){
      const start=firstWet[row],end=endWet[row]
      if(start>=end)continue
      dirty=true
      const offset=row*columns
      let first=columns,last=0
      for(let column=start;column<end;column++){
        const index=offset+column
        if(amounts[index]<=0)continue
        amounts[index]*=factor
        if(data)data[index]=Math.min(255,Math.round(amounts[index]))
        if(amounts[index]>=(floating ? .001 : .5)){
          first=Math.min(first,column);last=column+1
        }else amounts[index]=0
      }
      firstWet[row]=first;endWet[row]=last
    }
  }
  function trace(vehicle,position,angle,dt){
    if(!vehicle.wheels)return
    const sine=Math.sin(angle),cosine=Math.cos(angle)
    const lateralSpeed=vehicle.lat??((vehicle.sideSpeed??0)*cosine-vehicle.speed*sine)
    const turn=vehicle.yawRate??vehicle.road.curve*vehicle.speed/Math.max(.5,vehicle.scale??1)
    const delta=position-center,local=center+delta-length*Math.round(delta/length)
    for(const wheel of vehicle.wheels){
      const speed=Math.hypot(vehicle.speed-turn*wheel.offset,lateralSpeed+turn*wheel.arm)
      if(Math.abs(local-center)>span/2+4||wheel.airborne||wheel.contactArea===0||wheel.contactLength===0||!(wheel.load>0&&wheel.water>0&&speed>.3)){
        history.delete(wheel)
        continue
      }
      const along=wheel.arm*cosine-wheel.offset*sine
      const across=vehicle.side+wheel.arm*sine+wheel.offset*cosine-.5*vehicle.road.curve*along*along
      const width=wheel.surface?.width??vehicle.road.width??path.track.width
      const column=(.5+.5*across/width)*columns-.5,row=(local+along)*rows/span-.5
      const heading=angle+(wheel.steer??0)
      const cs=Math.cos(heading),sn=Math.sin(heading),tread=wheel.treadWidth*.5,contactLength=(wheel.contactLength??.135)*.5
      const lateralScale=.5*columns/width,stationScale=rows/span
      const columnTread=tread*cs*lateralScale,rowTread=-tread*sn*stationScale
      const columnLength=contactLength*sn*lateralScale,rowLength=contactLength*cs*stationScale
      const depth=Math.hypot(rowTread,rowLength)
      const skew=(columnTread*rowTread+columnLength*rowLength)/Math.max(.0001,depth)
      const aim=tread*contactLength*lateralScale*stationScale/Math.max(.0001,depth)
      const bias=-.75*Math.sign(wheel.offset)*(wheel.shoulderBias??0)/Math.max(.0001,depth)
      const cBias=bias*rowLength,rBias=bias*rowTread
      const paving=path.track.city?1:Math.max(0,1-(wheel.looseShare??0)-.65*(wheel.paverShare??0))
      const contact=Math.min(1,Math.sqrt(wheel.load/wheel.staticLoad))*paving*(1-wheel.hydro)
      const pressure=163*contact*Math.min(1,speed/8)*Math.min(1,wheel.water/.38)
      const previous=history.get(wheel)
      if(!previous){history.set(wheel,{column,row,aim,depth,skew,pressure,cBias,rBias,time});continue}
      const lateral=column-previous.column,longitudinal=row-previous.row
      const distance=Math.hypot(lateral*2*width/columns,longitudinal*span/rows)
      const steps=distance<.6+dt*(speed*1.6+10)?Math.ceil(Math.max(Math.abs(lateral),Math.abs(longitudinal)*2)):0
      for(let step=1;step<=steps;step++){
        const ratio=step/steps,position=previous.row+longitudinal*ratio
        const column=previous.column+lateral*ratio,halfLength=previous.depth+(depth-previous.depth)*ratio
        const halfWidth=previous.aim+(aim-previous.aim)*ratio,offsetX=previous.skew+(skew-previous.skew)*ratio
        const force=(previous.pressure+(pressure-previous.pressure)*ratio)*Math.exp(-dt*(1-ratio)*2.4)
        const acrossBias=previous.cBias+(cBias-previous.cBias)*ratio
        const alongBias=previous.rBias+(rBias-previous.rBias)*ratio
        const interval=Math.max(1,halfLength*2)
        for(let station=Math.ceil(position-halfLength-.5);station<=Math.floor(position+halfLength+.5);station++){
          if(Math.abs((station+.5)*span/rows-center)>=span/2-.5)continue
          const near=Math.max(-halfLength,station-position-.5),far=Math.min(halfLength,station-position+.5)
          if(far<=near)continue
          const phase=(near+far)*.5/halfLength,middle=column+offsetX*phase
          const footprint=halfWidth*Math.sqrt(Math.max(0,1-phase*phase))
          if(!(footprint>0))continue
          const slot=station&(rows-1),offset=slot*columns
          const first=Math.max(0,Math.ceil(middle-footprint-.5)),last=Math.min(columns-1,Math.floor(middle+footprint+.5))
          const pressure=force*Math.min(1,(far-near)*1.4/interval)
          for(let index=first;index<=last;index++){
            const start=Math.max(-footprint,index-middle-.5),end=Math.min(footprint,index-middle+.5)
            const weight=1+alongBias*phase+.5*acrossBias*(start+end)/halfWidth
            const displaced=Math.min(255,pressure*(end-start)*weight)
            const cell=offset+index
            if(displaced*ageScale>amounts[cell]){
              amounts[cell]=displaced*ageScale
              dirty=true
              if(data)data[cell]=Math.min(255,Math.round(displaced))
              firstWet[slot]=Math.min(firstWet[slot],index);endWet[slot]=Math.max(endWet[slot],index+1)
              lastPrint=time
            }
          }
        }
      }
      previous.column=column;previous.row=row;previous.aim=aim;previous.depth=depth;previous.skew=skew
      previous.pressure=pressure;previous.cBias=cBias;previous.rBias=rBias;previous.time=time
    }
  }
  function update(clock,sim){
    if(!sim?.road||!Number.isFinite(sim.progress)||!Number.isFinite(clock))return
    const restart=session!==sim||player!==sim.player||(started&&!sim.started)
    const reset=restart||resetSerial!==sim.resetSerial
    if(clock===time&&!reset)return
    session=sim;player=sim.player;resetSerial=sim.resetSerial;started=sim.started
    // A replay may wrap progress at the finish. Keep the texture origin
    // continuous even when the course length is not a multiple of 64 m.
    const dt=clock-time,delta=sim.progress-center
    const next=restart||dt<0||dt>.3?sim.progress:sim.progress-length*Math.round(delta/length)
    const start=Math.floor(center*rows/span),end=Math.floor(next*rows/span)
    dirty=false
    if(restart||time<0||dt<0||dt>.3||Math.abs(end-start)>=rows){
      clearTracks();history.clear();age=0
    }else{
      // A recovery can occur on a frozen clock. Do not join the old tyre
      // position to the reset pose, but let existing nearby tracks drain.
      if(reset)for(const wheel of sim.wheels??[])history.delete(wheel)
      for(let row=Math.min(start,end);row<Math.max(start,end);row++){
        const slot=(row+rows/2)&(rows-1),offset=slot*columns
        if(firstWet[slot]>=endWet[slot])continue
        dirty=true
        data?.fill(0,offset+firstWet[slot],offset+endWet[slot])
        amounts.fill(0,offset+firstWet[slot],offset+endWet[slot])
        firstWet[slot]=columns;endWet[slot]=0
      }
      age+=dt
      if(recoveryTick(clock)!==recoveryTick(time)){
        if(lastPrint>=0&&clock-lastPrint>2)clearTracks()
        if(lastPrint>=0)recover(Math.exp(-age*2.4))
        age=0
      }
    }
    center=next;time=clock;ageScale=Math.exp(age*2.4)
    trace(sim,center,sim.yaw-sim.road.yaw,dt)
    for(const rival of sim.rivals??[])if(rival.road)trace(rival,rival.distance,rival.heading,dt)
    for(const [wheel,position] of history)if(position.time!==time)history.delete(wheel)
    const active=lastPrint>=0&&time-lastPrint<2
    if(dirty){
      if(bytes)bytes.needsUpdate=true
      if(floating)floating.needsUpdate=true
    }
    frame.set(length,1/span,center%length,active?center%span+span*2:0)
  }
  return {frame,update,
    get texture(){return byteImage()},
    get rawTexture(){return floating??=makeTexture(amounts,T.FloatType)},
    get rawScale(){return 1/(255*ageScale)},
    dispose(){history.clear();session=player=null;bytes?.dispose();floating?.dispose()}
  }
}

export function roadWater(path,writeMask=true){
  const length=path.track.length
  const wake=tyreWake(path)
  const drainSite=circuitDrainage(path),drain=drainSite?new T.Vector2(drainSite.station,drainSite.side):new T.Vector2()
  roadWakes.set(path,wake)
  const heights=new Uint8Array(64*64)
  let seed=74539
  for(let index=0;index<heights.length;index++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    heights[index]=seed>>>24
  }
  const relief=new T.DataTexture(heights,64,64,T.RedFormat)
  relief.wrapS=relief.wrapT=T.RepeatWrapping
  relief.generateMipmaps=true
  relief.minFilter=T.LinearMipmapLinearFilter
  relief.magFilter=T.LinearFilter
  relief.needsUpdate=true
  const reliefCycles=new T.Vector3(...[138,35,7.6].map(span=>Math.max(1,Math.round(length/span))))
  const frequency=new T.Vector2(Math.round(length/153),Math.round(length/42)).multiplyScalar(2*Math.PI/length)
  let bound=false
  function applyWater(shader){
    shader.uniforms.tyreDisplacement={value:wake.texture}
    shader.uniforms.pavementRelief={value:relief}
    shader.uniforms.reliefCycles={value:reliefCycles}
    shader.uniforms.wakeFrame={value:wake.frame}
    shader.uniforms.poolFrequency={value:frequency}
    shader.uniforms.roadDrainSite={value:drain}
    shader.uniforms.roadSpan={value:2*path.track.width}
    const surfaceData=bound?'varying vec4 roadGradient;':'varying vec3 roadPoint;'
    const gradientInput=bound?'attribute vec4 pavementGradient;':''
    shader.vertexShader=`${gradientInput} ${surfaceData} varying vec2 roadPosition; uniform float roadSpan;\n`+
      shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        ${bound?'roadGradient=pavementGradient;':'roadPoint=position;'}
        roadPosition=vec2(uv.x*2.-1.,uv.y*roadSpan);`)
    const gradient=bound?'float slope=abs(roadGradient.x),bank=roadGradient.y,exposure=roadGradient.z;':`
        vec2 roadDX=dFdx(roadPosition),roadDY=dFdy(roadPosition);
        vec3 pointDX=dFdx(roadPoint),pointDY=dFdy(roadPoint);
        vec3 across=pointDX*roadDY.y-pointDY*roadDX.y;
        vec3 along=pointDY*roadDX.x-pointDX*roadDY.x;
        float orientation=sign(roadDX.x*roadDY.y-roadDX.y*roadDY.x);
        float slope=abs(along.y)/max(1.e-10,length(along));
        float bank=-orientation*across.y/max(1.e-10,length(across.xz)),exposure=1.;`
    shader.fragmentShader=`${surfaceData} varying vec2 roadPosition; uniform vec2 poolFrequency;
      uniform sampler2D pavementRelief; uniform vec3 reliefCycles; uniform float roadSpan;
      uniform sampler2D tyreDisplacement; uniform vec4 wakeFrame; uniform vec2 roadDrainSite;
      ${circuitDrainageGLSL}\n`+
      shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        ${gradient}
        float shoulder=roadPosition.x;
        float drainage=clamp(1.-slope*6.+bank*shoulder*5.,.37,1.29);
        vec2 phase=roadPosition.y*poolFrequency+vec2(1.71,.61);
        float pool=clamp((sin(phase.x)*.54+cos(phase.y)*.46-.49)/.51,0.,1.);
        float baseFilm=(.41+.24*shoulder*shoulder+1.9*pool*pool)*drainage;
        float film=monzaWaterDepth(baseFilm,roadPosition.y,shoulder,roadDrainSite)*exposure;
        float lateral=.5*shoulder*roadSpan;
        vec3 reliefStation=reliefCycles*(roadPosition.y/wakeFrame.x);
        float basin=texture2D(pavementRelief,vec2(lateral/72.,reliefStation.x+lateral*.004)+.33).r;
        float asphaltPatch=texture2D(pavementRelief,vec2(reliefStation.y-lateral*.013,lateral/18.)+.71).r;
        float grain=texture2D(pavementRelief,vec2(lateral/5.,reliefStation.z+lateral*.056)+.14).r;
        float crests=smoothstep(.32,.72,basin*.46+asphaltPatch*.34+grain*.20);
        if(wakeFrame.w>0.){
          float gap=roadPosition.y-wakeFrame.z;
          gap-=wakeFrame.x*floor(gap/wakeFrame.x+.5);
          if(abs(gap)*wakeFrame.y<.5){
            vec2 wakeUV=vec2(.5+.5*shoulder,(wakeFrame.w+gap)*wakeFrame.y);
            film*=1.-texture2D(tyreDisplacement,wakeUV).r*(1.-smoothstep(.39,.49,abs(gap)*wakeFrame.y));
          }
        }
        float standingWater=smoothstep(.24,1.8,film);
        float exposedStone=crests*(1.-.55*smoothstep(1.6,2.7,film));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.71,.74),standingWater);
        diffuseColor.rgb*=1.+.12*standingWater*exposedStone;
        roughnessFactor=mix(roughnessFactor,.097+.128*exposedStone,standingWater);`)
        .replace('#include <normal_fragment_maps>',`vec3 drySurfaceNormal=normal;
          #include <normal_fragment_maps>
          normal=normalize(mix(normal,drySurfaceNormal,.82*standingWater*(1.-exposedStone)));`)
    if(bound)shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
      reflectedLight.indirectDiffuse*=1.-.68*roadGradient.w;
      reflectedLight.indirectSpecular*=1.-.84*roadGradient.w;`)
    if(writeMask)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`#include <opaque_fragment>
          float mirrorFinish=clamp((.26-roughnessFactor)/.163,0.,1.);
          gl_FragColor.a=.24-.09*mirrorFinish;`)
  }
  applyWater.bindRoad=geometry=>{
    geometry.addEventListener('dispose',wake.dispose)
    geometry.addEventListener('dispose',()=>relief.dispose())
    const {uv}=geometry.attributes
    const gradients=new T.BufferAttribute(new Float32Array(uv.count*4),4)
    const obscured=roadOcclusion(path)
    const distanceScale=2*path.track.width/path.step
    for(let index=0;index<uv.count;index++){
      const station=Math.round(uv.getY(index)*distanceScale)
      const sample=path.get(station)
      const cover=path.track.id==='MC'?shelter(path.track,station*path.step):0
      const side=(uv.getX(index)*2-1)*(sample.width??path.track.width)
      gradients.setXYZW(index,sample.grade,sample.bank,1-.9*cover,obscured(station*path.step,sample,side))
    }
    geometry.setAttribute('pavementGradient',gradients)
    bound=true
  }
  applyWater.update=wake.update
  applyWater.native={wake,relief,reliefCycles,frequency,roadSpan:2*path.track.width,writeMask,drain:drainSite?drain:null}
  return applyWater
}

function bridgeFrame(path,section,entrance,exit,frame){
  frame.z=frame.w=0
  if(!section){
    entrance.set(0,0,0,0);exit.set(0,0,0,0)
    return
  }
  const {track,step,count}=path
  const underside=deckPlanes(path,section,entrance,exit)
  const depth=section[1]
  if(track.id==='US9'){
    frame.z=underside
    frame.w=(section[3]+section[4])*.5
    return underside+(depth===3.92?.2975:.47)
  }
  const point=path.points?.[Math.round(section[0]/step)%count]
  if(!point||track.id==='MC')return
  if(depth===4||track.id==='IT'&&depth===15){
    frame.z=point.y+(depth===4?6.175:6.135)
    frame.w=(point.width??track.width)+(depth===4?8.59:8.82)
    return depth===4?frame.z:point.y+7.18-.465/Math.cos(.046)
  }else if(track.id==='US5'){
    const truss=depth===3.6
    frame.z=point.y+(truss?6.64:6.028)
    frame.w=(section[3]+section[4])*.5-(truss?0:.2)
    return point.y+(truss?6.905:6.67)
  }else if(track.id==='JP'&&depth===24){
    const upper=path.points[Math.round(4691/step)%count]
    exit.set(upper.x,upper.z,upper.grade??0,(upper.width??track.width)+5.83)
    frame.z=upper.y
    frame.w=28
    return frame.z-.76*Math.hypot(1,exit.z)
  }else if(track.id==='FR'){
    frame.z=point.y-3.5
    frame.w=(point.width??track.width)+5.52+2.9-1.56
    return frame.z
  }else if(track.id==='CA'){
    frame.z=point.y+6.76-.455
    frame.w=47
    return frame.z+.775
  }else if(track.id==='AE'){
    frame.z=point.y+8.4-.085
    frame.w=(point.width??track.width)+5.52+5.2+.5
    return frame.z+.065
  }else if(track.id==='CN'){
    const bay=Math.max(1,Math.round(12/step))
    const center=(section[0]>track.length*.5?section[0]-track.length:section[0])/step
    const elevation=index=>T.MathUtils.lerp(path.get(Math.floor(index)).y,path.get(Math.ceil(index)).y,index-Math.floor(index))
    frame.z=(elevation(center-bay)+elevation(center+bay))*.5+16.69-.11
    frame.w=track.width+5.52+20.4+3.5
    return frame.z+2.045
  }else if(track.id==='US2'){
    frame.z=point.y+7.34-.14
    frame.w=80.5
    return frame.z+1.265
  }else if(track.id==='SG'){
    frame.z=point.y+20.14-1.38-1.17
    frame.w=126
    return frame.z+2.305
  }
}

function deckVolume(path,section,start,end,bounds,origin,axis,shape){
  const height=section?bridgeFrame(path,section,start,end,bounds):undefined
  if(!Number.isFinite(height)){origin.w=0;return}
  const id=path.track.id
  if(id==='JP'){
    const depth=.48/Math.hypot(1,end.z),shift=depth*end.z
    origin.set(end.x-start.w*shift,bounds.z-depth,end.y+start.z*shift,end.w)
    axis.set(start.z,start.w,bounds.w+3,0)
    shape.set(0,end.z,.28)
  }else{
    const banking=id==='IT'&&section[1]===15
    const extent=section[1]===4?1.54:id==='CN'?10.76:banking?7.255:id==='US5'&&section[1]===7.35?3.17:section[1]*.5
    const gap=id==='SG'?.605:id==='US2'?.88:id==='FR'?-1:0
    const halfDepth=slabThickness(id,section[1])*.5
    const halfSpan=bounds.w+(id==='US9'?(section[1]===3.92?.12:.17):banking?-.45:0)
    const level=banking?height+halfDepth/Math.cos(.046):height+halfDepth
    origin.set((start.x+end.x)*.5,level,(start.y+end.y)*.5,extent)
    axis.set(start.z,start.w,halfSpan,gap)
    shape.set(banking?Math.tan(.046):0,0,halfDepth)
  }
}

// Estimate the moving shadow footprint only to choose the GI sampling
// cadence. Actual sunlight still intersects the bridge's solid triangles.
export function nearDeckShadow(sun,position,origin,axis,shape){
  if(!(origin.w>0)||!sun?.visible||!(sun.intensity>0))return false
  const {position:p,target:{position:q}}=sun
  const rise=p.y-q.y
  if(!(rise>0))return false
  const height=origin.y-position.y+(axis.w<0?axis.z:-shape.z)
  if(!(height>0))return false
  const dx=position.x-origin.x+(p.x-q.x)*height/rise
  const dz=position.z-origin.z+(p.z-q.z)*height/rise
  const along=Math.abs(dx*axis.x+dz*axis.y),across=Math.abs(dz*axis.x-dx*axis.y)
  const margin=5.5
  if(along>origin.w+margin||across>axis.z+margin)return false
  return along>=origin.w-margin||across>=axis.z-margin||axis.w>0&&along<axis.w+margin
}

function skyCorner(along,across,height){
  const forward=Math.hypot(along,height),lateral=Math.hypot(across,height)
  return (along/forward*Math.atan(across/forward)+across/lateral*Math.atan(along/lateral))/(2*Math.PI)
}

function roadOcclusion(path){
  if(!path.points)return ()=>0
  const {track}=path
  const origin=new T.Vector4(),axis=new T.Vector4(),shape=new T.Vector3()
  const start=new T.Vector4(),end=new T.Vector4(),bounds=new T.Vector4()
  let current=null
  return (distance,sample,side)=>{
    const section=coveredSection(track,distance)
    if(!section)return 0
    const delta=T.MathUtils.euclideanModulo(distance-section[0]+track.length*.5,track.length)-track.length*.5
    const fade=1-T.MathUtils.smoothstep(Math.abs(delta)-section[1]*.5,36,50)
    if(track.id==='MC'){
      const near=section[1]*.5-delta,far=section[1]*.5+delta
      return fade*.5*(near/Math.hypot(7.07,near)+far/Math.hypot(7.07,far))
    }
    if(current!==section){
      current=section
      deckVolume(path,section,start,end,bounds,origin,axis,shape)
    }
    if(!origin.w)return 0
    const east=sample.x+side*sample.rx-origin.x,south=sample.z+side*sample.rz-origin.z
    const along=east*axis.x+south*axis.y,across=south*axis.x-east*axis.y
    const rise=axis.w<0?Math.sqrt(Math.max(0,axis.z**2-across**2)):shape.x*along+shape.y*across-shape.z
    const height=origin.y+rise-roadHeight(sample,side,track.width+5.52)
    if(height<=0)return 0
    const edge=offset=>skyCorner(offset-along,axis.z-across,height)-skyCorner(offset-along,-axis.z-across,height)
    const slot=axis.w>0?edge(axis.w)-edge(-axis.w):0
    return fade*T.MathUtils.clamp(edge(origin.w)-edge(-origin.w)-slot,0,1)
  }
}

// Three's stock r170 maps chunk inlines getIBLRadiance at both interfaces.
// A uniform loop preserves the two distinct normals, lobes and derivatives
// without duplicating the entire road, traffic and probe lookup in ANGLE.
// Keep anisotropic materials on the stock path (they bend the base normal).
const probeMaps=T.ShaderChunk.lights_fragment_maps
  .replace('#ifdef USE_CLEARCOAT','#if defined(USE_CLEARCOAT) && defined(USE_ANISOTROPY)')
  .replace('#ifdef USE_ANISOTROPY',`#if defined(USE_CLEARCOAT) && !defined(USE_ANISOTROPY)
    for(int layerIndex=0;layerIndex<probeLayers;layerIndex++){
      bool baseLayer=layerIndex==0;
      vec3 layerNormal=baseLayer?geometryNormal:geometryClearcoatNormal;
      float layerWidth=baseLayer?material.roughness:material.clearcoatRoughness;
      vec3 layerLight=getIBLRadiance(geometryViewDir,layerNormal,layerWidth);
      if(baseLayer)radiance+=layerLight;
      else clearcoatRadiance+=layerLight;
    }
  #elif defined(USE_ANISOTROPY)`)

// References stay live as poses move, and the two prebuilt orders swap with
// the cubemaps. A flat vec4 array also avoids dynamically copying an entire
// struct with three nested arrays on every iteration of the traffic loop.
function probeRows(newest,prior,crown){
  const rows=[]
  for(const group of [newest,prior])for(const pose of group){
    rows.push(pose.center,pose.localFrame,pose.captured,pose.samplePosition,
      pose.low,pose.high,pose.sumLow,pose.sumHigh,pose.diffLow,pose.diffHigh,
      pose.clipMin,pose.clipMax,pose.wing,...pose.hubs,...pose.axes)
    if(crown)rows.push(...pose.crown)
  }
  return rows
}

const probeLighting=`
  uniform int probeLayers;
  #ifdef PHOTO_TRIANGLES
  `+photoFilterGLSL+`
  #endif
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    uniform samplerCube probeBefore,probeAfter;
    uniform vec3 roadCenter,roadNormal,beforeShift,afterShift;
    uniform vec4 barrierFrame,barrierLimits;
    uniform vec4 facadeBoxes[${facadeVectors}];
    uniform vec2 fenceCoverage,wallTaper;
    uniform vec3 pavementShape;
    uniform vec4 deckOrigin,deckAxis;
    uniform vec3 deckShape;
    uniform vec3 previousEye,latestEye;
    uniform float probeMix,probeResolution,roadBend,rayPressure;
    ${hullPlanes}
    ${driveIrradianceGLSL}
    ${paintContactGLSL}
    ${archGeometry}
    #ifdef PROBE_CROWN
      ${crownGLSL}
    #endif
    #ifdef PROBE_CROWN
      const int trafficStride=25;
    #else
      const int trafficStride=21;
    #endif
    #ifdef PROBE_SNAPSHOT
      uniform vec4 probeTraffic[2*trafficStride];
    #else
      uniform vec4 probeTraffic[4*trafficStride];
    #endif
    uniform vec3 trafficSize;
    vec4 trafficLookup(vec3 direction,vec3 offset,int slot,float opaqueDistance,out float depth){
      depth=18.;
      vec4 center=probeTraffic[slot];
      if(center.w<.5)return vec4(0.);
      vec4 localFrame=probeTraffic[slot+1],captured=probeTraffic[slot+2],samplePosition=probeTraffic[slot+3];
      vec3 delta=turnVector(localFrame,offset-center.xyz);
      vec3 velocity=turnVector(localFrame,direction);
      float travel,chord;
      if(center.w>1.5){
        vec3 start=delta+vec3(0.,trafficSize.y,0.);
        // Cull the complete moving assembly. Keep the shell's exit separate
        // from this short visibility interval for antialiasing at walls.
        vec2 bounds=vec2(0.,min(8.,opaqueDistance+.03));
        vec4 clipMin=probeTraffic[slot+10],clipMax=probeTraffic[slot+11];
        if(!clipSlabs(start,velocity,clipMin.xyz-.002,clipMax.xyz+.002,bounds))return vec4(0.);
        vec4 low=probeTraffic[slot+4],high=probeTraffic[slot+5],wing=probeTraffic[slot+12];
        vec2 interval=vec2(0.,18.);
        travel=18.;
        chord=0.;
        bool intersects=clipBody(start,velocity,low,high,probeTraffic[slot+6],probeTraffic[slot+7],probeTraffic[slot+8],probeTraffic[slot+9],interval);
        if(intersects)intersects=openDeck(start,velocity,wing,high,interval);
        #ifdef PROBE_CROWN
          if(intersects)interval.x=crownEntry(start,velocity,interval,low.xyz,high.xyz,
            probeTraffic[slot+21],probeTraffic[slot+22],probeTraffic[slot+23],probeTraffic[slot+24],rayPressure);
        #endif
        if(center.w>2.&&low.w>0.){
          vec4 floorBox=vec4(mod(low.w,4096.),floor(low.w/4096.),mod(high.w,4096.)-2048.,floor(high.w/4096.));
          floorBox.xyz*=vec3(.0005,.001,.0005);
          floorBox.w+=(center.w-2.)*4096.;
          vec2 underside=vec2(0.,8.);
          if(clipFloor(start,velocity,floorBox,underside)){
            travel=underside.x;
            chord=3.*(underside.y-underside.x);
          }
        }
        if(wing.w>0.){
          vec2 plate=vec2(0.,8.);
          float edge;
          if(clipWing(start,velocity,wing,plate,edge)&&plate.x<travel){
            travel=plate.x;
            chord=18.*(plate.y-plate.x);
          }
        }
        float wheelRange=8.-1.5*rayPressure;
        float rayLow=start.y+velocity.y*(velocity.y<0.?bounds.y:bounds.x);
        if(bounds.x<wheelRange&&rayLow<=clipMin.w+.002)for(int wheel=0;wheel<int(clipMax.w);wheel++){
          vec4 hub=probeTraffic[slot+13+wheel];
          if(hub.w==0.)continue;
          bool hidden=hub.w<0.;
          hub.w=abs(hub.w);
          bool loaded=hub.w>1.;
          float deflation=floor(hub.w/4096.);
          if(loaded)hub.w=mod(hub.w,4096.)/4096.;
          vec3 relative=start-hub.xyz;
          vec3 lateral=relative+velocity*clamp(-dot(relative,velocity),0.,min(travel,opaqueDistance+.03));
          vec4 axle=probeTraffic[slot+17+wheel];
          vec4 axis=axleSize(axle);
          if(intersects&&interval.x<travel){
            float code=axle.x;
            if(code>1.)fixedArch(start,velocity,hub,code,interval);
            else openArch(relative,velocity,axis,hub.w,interval);
          }
          float nominal=axis.w;
          if(loaded)axis.w+=floor(deflation/64.)*.0005;
          if(hidden||dot(lateral,lateral)>hub.w*hub.w+axis.w*axis.w)continue;
          vec2 tread=vec2(0.,8.);
          if(!clipTire(relative,velocity,axis,hub.w,tread)||tread.x>=travel)continue;
          if(loaded){
            float rim=floor(-axle.w/2048.)*.0001;
            tread=contactPatch(relative,velocity,carrierUp(samplePosition.w),hub.w,rim,deflation,nominal,axis,tread).xy;
            if(tread.x>=tread.y||tread.x>=travel)continue;
          }
          travel=tread.x;
          chord=3.*(tread.y-tread.x);
        }
        if(intersects&&interval.x<min(interval.y,travel)){
          travel=interval.x;
          chord=interval.y-interval.x;
        }
      }else{
        vec3 start=delta/trafficSize;
        vec3 ray=velocity/trafficSize;
        float speed=dot(ray,ray),nearPoint=-dot(start,ray)/speed;
        if(nearPoint<=0.)return vec4(0.);
        vec3 side=start+nearPoint*ray;
        chord=1.-dot(side,side);
        if(chord<=0.)return vec4(0.);
        travel=nearPoint-sqrt(chord/speed);
      }
      if(travel<=.04||travel>=min(8.,opaqueDistance+.03))return vec4(0.);
      depth=travel;
      float weight=smoothstep(.0,.24,chord)*smoothstep(.04,.4,travel)*(1.-smoothstep(4.5,8.,travel));
      weight*=smoothstep(-.03,.16,opaqueDistance-travel);
      vec3 hit=delta+velocity*travel;
      vec3 corrected=turnVector(captured,hit)+samplePosition.xyz;
      if(dot(corrected,corrected)<.000001){depth=18.;return vec4(0.);}
      return vec4(normalize(corrected),weight);
    }
    // Intersect the live road geometry once. Eye position, rival pose and
    // cubemap footprint still belong to the individual capture.
    mat3 probeGeometry(vec3 direction,vec3 offset){
      float down=-dot(direction,roadNormal);
      float heightAbove=dot(offset,roadNormal);
      float travel=clamp(heightAbove/max(.02,down),.1,18.);
      vec2 forward=vec2(barrierFrame.y,-barrierFrame.x);
      vec2 start=vec2(dot(offset.xz,forward),dot(offset.xz,barrierFrame.xy));
      vec2 rate=vec2(dot(direction.xz,forward),dot(direction.xz,barrierFrame.xy));
      if(down>.02&&travel<15.&&dot(pavementShape,pavementShape)>1.e-10){
        float grade=dot(start,pavementShape.xy)+pavementShape.z;
        float change=dot(rate,pavementShape.xy);
        float clearance=heightAbove-start.x*grade;
        float descent=down+rate.x*grade+start.x*change;
        float curvature=rate.x*change;
        float discriminant=descent*descent+4.*curvature*clearance;
        float root=2.*clearance/max(.001,descent+sqrt(max(0.,discriminant)));
        float weight=smoothstep(.02,.09,down)*(1.-smoothstep(8.,15.,travel));
        float distance=mix(18.,clamp(root,.1,18.),smoothstep(-.002,.001,discriminant));
        travel=mix(travel,distance,weight);
      }
      float opaqueDistance=down>.02?travel:18.;
      vec3 overhead=vec3(0.),wall=vec3(0.);
      if(barrierLimits.w>0.&&barrierLimits.w>heightAbove&&down<-.05){
        overhead.x=(barrierLimits.w-heightAbove)/(-down);
        opaqueDistance=min(opaqueDistance,overhead.x);
      }
      if(deckOrigin.w>0.&&direction.y>.1){
        vec2 sideways=vec2(-deckAxis.y,deckAxis.x);
        vec3 source=roadCenter-deckOrigin.xyz+offset;
        float distanceUp,edge;
        if(deckAxis.w<0.){
          vec2 start=vec2(dot(source.xz,sideways),source.y);
          vec2 rate=vec2(dot(direction.xz,sideways),direction.y);
          float speed=dot(rate,rate),approach=dot(start,rate);
          float discriminant=approach*approach-speed*(dot(start,start)-deckAxis.z*deckAxis.z);
          distanceUp=discriminant>0.?(sqrt(max(0.,discriminant))-approach)/speed:0.;
          float along=abs(dot(source.xz+direction.xz*distanceUp,deckAxis.xy));
          edge=min(deckOrigin.w-along,source.y+direction.y*distanceUp-.474*deckAxis.z);
        }else if(deckShape.z>0.){
          vec2 base=vec2(dot(source.xz,deckAxis.xy),dot(source.xz,sideways));
          vec2 rate=vec2(dot(direction.xz,deckAxis.xy),dot(direction.xz,sideways));
          float extent=deckOrigin.w;
          if(deckAxis.w>0.){
            float entry=base.x-rate.x*(source.y+deckShape.z)/direction.y;
            float side=abs(entry)<deckAxis.w?sign(rate.x):sign(entry);
            if(side==0.)side=1.;
            base.x-=side*.5*(extent+deckAxis.w);
            extent=.5*(extent-deckAxis.w);
          }
          vec2 grade=deckShape.xy,cosine=inversesqrt(1.+grade*grade);
          float scale=cosine.x*cosine.y;
          vec3 start=vec3((base+source.y*grade)*cosine,(source.y-dot(base,grade))*scale);
          vec3 velocity=vec3((rate+direction.y*grade)*cosine,(direction.y-dot(rate,grade))*scale);
          vec3 inverse=mix(vec3(-1.),vec3(1.),step(vec3(0.),velocity))/max(abs(velocity),vec3(.00001));
          vec3 center=-start*inverse,radius=abs(inverse)*vec3(extent,deckAxis.z,deckShape.z);
          vec3 nearFace=center-radius,farFace=center+radius;
          distanceUp=max(max(nearFace.x,nearFace.y),nearFace.z);
          edge=min(min(farFace.x,farFace.y),farFace.z)-distanceUp;
        }else{
          distanceUp=-source.y/direction.y;
          vec2 local=source.xz+direction.xz*distanceUp;
          float along=abs(dot(local,deckAxis.xy));
          edge=min(deckOrigin.w-along,deckAxis.z-abs(dot(local,sideways)));
          if(deckAxis.w>0.)edge=min(edge,along-deckAxis.w);
        }
        float contact=smoothstep(-.42,.18,edge)*smoothstep(.1,.4,direction.y);
        contact*=smoothstep(.1,1.,distanceUp)*(1.-smoothstep(16.,24.,distanceUp));
        contact*=smoothstep(-.16,0.,opaqueDistance-distanceUp);
        overhead.yz=vec2(distanceUp,contact);
        opaqueDistance=min(opaqueDistance,max(.1,distanceUp)+(1.-contact)*18.);
      }
      if(barrierFrame.w>0.&&abs(rate.y)>.02){
        float lateral=rate.y;
        float side=sign(lateral);
        float width=barrierFrame.w-side*(barrierFrame.z+start.y);
        float taper=side<0.?wallTaper.x:wallTaper.y;
        float lead=start.x,along=rate.x;
        float approach=abs(lateral);
        if(abs(taper)>.0001){
          mat2 rotation=mat2(1.,taper,-taper,1.)*inversesqrt(1.+taper*taper);
          vec2 gap=rotation*vec2(width,-lead);
          vec2 velocity=rotation*vec2(approach,along);
          width=gap.x;lead=-gap.y;approach=velocity.x;along=velocity.y;
        }
        float reach=width/max(.02,approach);
        float contact=smoothstep(.02,.12,approach);
        if(abs(roadBend)>.0001&&approach>.2&&width>.08){
          float across=side*barrierFrame.w;
          float curvature=side*roadBend/max(.25,1.-roadBend*across);
          float linear=approach+curvature*(width*approach-lead*along);
          float constant=2.*width+curvature*(width*width+lead*lead);
          float discriminant=linear*linear-curvature*dot(direction.xz,direction.xz)*constant;
          float divisor=linear+sqrt(max(0.,discriminant));
          reach=constant/max(.02,divisor);
          contact=smoothstep(.001,.045,discriminant)*smoothstep(.02,.12,divisor);
        }
        // Evaluate the bank and vertical curvature at the post. Fade the
        // fitted patch beyond its baseline instead of extrapolating a crest.
        vec2 post=start+rate*reach;
        float rise=post.x*(dot(post,pavementShape.xy)+pavementShape.z)*(1.-smoothstep(8.,15.,abs(post.x)));
        float height=(heightAbove-down*reach-rise)/max(.45,roadNormal.y);
        float wallHeight=side<0.?barrierLimits.x:barrierLimits.y;
        float meshHeight=mix(wallHeight,barrierLimits.z,side<0.?fenceCoverage.x:fenceCoverage.y);
        float solid=1.-smoothstep(wallHeight-.12,wallHeight+.12,height);
        if(reach>.01&&abs(lateral)>.02&&height>0.&&solid*contact>.001){
          float coverage=solid*contact;
          opaqueDistance=min(opaqueDistance,reach+(1.-coverage)*18.);
        }
        float mesh=1.-smoothstep(meshHeight-.25,meshHeight+.04,height);
        float confidence=smoothstep(.08,.5,width)*smoothstep(.2,.62,approach)*(1.-smoothstep(9.,16.,reach));
        confidence*=contact*smoothstep(.0,.23,height)*max(solid,.29*mesh);
        confidence*=smoothstep(-.16,0.,opaqueDistance-reach);
        wall=vec3(max(.1,reach),confidence,0.);
      }
      float surface=down>.035&&travel==opaqueDistance?-opaqueDistance:opaqueDistance;
      return mat3(vec3(down,travel,surface),overhead,wall);
    }
    ${facadeGLSL}
    vec4 probeLookup(mat3 intersections,vec3 facade,vec3 direction,vec3 offset,vec3 shift,vec3 eye,float roughness,int begin,out float roadHit){
      float down=intersections[0].x,travel=intersections[0].y,opaqueDistance=facade.z;
      vec3 overhead=intersections[1],wall=intersections[2];
      vec3 correction=offset-roadNormal*1.05+shift;
      vec3 lookup=direction;
      if(abs(down)<.32)lookup=mix(direction,normalize(direction*13.+correction),.65*(1.-smoothstep(.025,.32,abs(down))));
      if(down>.045)lookup=mix(lookup,normalize(direction*travel+correction),smoothstep(.045,.32,down));
      if(overhead.x>0.){
        float roof=smoothstep(.21,.49,-down)*(1.-smoothstep(12.,23.,overhead.x));
        lookup=mix(lookup,normalize(direction*overhead.x+correction),roof);
      }
      if(overhead.z>0.){
        vec3 shiftEye=roadCenter-eye;
        float weight=overhead.z*(1.-smoothstep(6.,17.,length(shiftEye)));
        vec3 hit=offset+direction*overhead.y+shiftEye;
        if(dot(hit,hit)>.000001)lookup=mix(lookup,normalize(hit),weight);
      }
      if(wall.y>0.)lookup=mix(lookup,normalize(direction*wall.x+correction),wall.y);
      if(facade.y>0.){
        vec3 eyeDelta=roadCenter-eye;
        float weight=facade.y*(1.-smoothstep(7.,19.,length(eyeDelta)));
        vec3 hit=offset+direction*facade.x+eyeDelta;
        if(dot(hit,hit)>.000001)lookup=mix(lookup,normalize(hit),weight);
      }
      lookup=dot(lookup,lookup)<.000001?direction:normalize(lookup);
      float firstDepth=18.,secondDepth=18.;
      vec4 first=vec4(0.),second=vec4(0.);
      int count=probeTraffic[begin+trafficStride].w>=.5?2:int(probeTraffic[begin].w>=.5);
      for(int car=0;car<count;car++){
        float depth;
        vec4 hit=trafficLookup(direction,offset,begin+car*trafficStride,opaqueDistance,depth);
        if(car==0){first=hit;firstDepth=depth;}
        else{second=hit;secondDepth=depth;}
      }
      vec4 nearHit=firstDepth<secondDepth?first:second;
      vec4 farHit=firstDepth<secondDepth?second:first;
      roadHit=(-intersections[0].z==opaqueDistance&&max(nearHit.w,farHit.w)<.01)?travel:0.;
      lookup=mix(lookup,farHit.xyz,farHit.w);
      lookup=mix(lookup,nearHit.xyz,nearHit.w);
      lookup=dot(lookup,lookup)<.000001?direction:normalize(lookup);
      // A cube texel subtends m^3 times the solid angle at the centre of
      // a face, where m is the largest component of the unit direction.
      // Keep both the reflection cone and its screen footprint continuous
      // when a roof highlight rotates across a cube edge or corner.
      vec3 axis=abs(lookup);
      float major=max(axis.x,max(axis.y,axis.z));
      float density=probeResolution*inversesqrt(major*major*major);
      vec3 dx=dFdx(lookup),dy=dFdy(lookup);
      float footprint=.5*density*sqrt(max(dot(dx,dx),dot(dy,dy)));
      // Map the road area subtended by the paint cone back to the probe's
      // solid angle. Nearby contact patches can be much sharper than the
      // horizon. Keep the derivative floor for moving subpixel highlights.
      float cone=1.;
      if(roadHit>0.&&roadHit<15.){
        vec3 hit=direction*roadHit+correction;
        float invRange=inversesqrt(max(.01,dot(hit,hit)));
        float cosine=clamp(-dot(hit,roadNormal)*invRange,0.,1.);
        float width=roadHit*invRange*sqrt(cosine/max(.045,down));
        float weight=smoothstep(.045,.32,down)*(1.-smoothstep(8.,15.,roadHit));
        cone=mix(1.,clamp(width,.18,1.8),weight);
      }
      float level=log2(max(footprint,1.+roughness*roughness*density*cone));
      return vec4(lookup,level);
    }
    vec4 localRadiance(vec3 direction,float roughness){
      vec3 offset=(cameraPosition-roadCenter)-vViewPosition*mat3(viewMatrix);
      mat3 intersections=probeGeometry(direction,offset);
      vec3 facade=probeFacade(direction,offset,intersections);
      vec3 local=vec3(0.);
      float newRoad=0.,oldRoad=0.;
      // The bounds are uniform across the draw. Derivatives include the
      // same neighbours in both captures. Keep sampler selection explicit
      // because GLSL ES 3.0 cannot index a sampler array with a loop variable.
      #ifdef PROBE_SNAPSHOT
        int fromCapture=0,toCapture=1;
      #else
        int fromCapture=probeMix>0.?0:1,toCapture=probeMix<1.?2:1;
      #endif
      for(int frame=fromCapture;frame<toCapture;frame++){
        bool recent=frame==0;
        vec3 shift=recent?afterShift:beforeShift;
        vec3 eye=recent?latestEye:previousEye;
        float road;
        vec4 samplePoint=probeLookup(intersections,facade,direction,offset,shift,eye,roughness,frame*2*trafficStride,road);
        if(recent){
          newRoad=road;
          local=textureLod(probeAfter,samplePoint.xyz,samplePoint.w).rgb;
        }
        #ifndef PROBE_SNAPSHOT
        else{
          oldRoad=road;
          local=mix(textureLod(probeBefore,samplePoint.xyz,samplePoint.w).rgb,local,probeMix);
        }
        #endif
      }
      #ifdef PAINT_CONTACT
        float coverage=mix(step(.01,oldRoad),step(.01,newRoad),probeMix);
        local*=groundVisibility(offset,direction,roughness,max(oldRoad,newRoad),coverage);
      #endif
      #ifdef PHOTO_TRIANGLES
      local=photoRadiance(local,direction,offset,roughness,probeAfter,probeResolution);
      #endif
      vec3 sky=textureCubeUV(envMap,envMapRotation*direction,roughness).rgb;
      float weight=.94*(1.-smoothstep(.24,.6,roughness));
      return vec4(mix(sky,local*(1.06/max(.05,envMapIntensity)),weight),1.);
    }
  #endif
`+T.ShaderChunk.envmap_physical_pars_fragment
  .replace('textureCubeUV( envMap, envMapRotation * reflectVec, roughness )','localRadiance( reflectVec, roughness )')
  .replace('return PI * envMapColor.rgb * envMapIntensity;',`
    #ifdef DRIVE_BOUNCE
      envMapColor.rgb=driveIrradiance(envMapColor.rgb,worldNormal);
    #endif
    return PI * envMapColor.rgb * envMapIntensity;`)

const probeCallbacks=new WeakMap()
const roadCaptures=new WeakMap()

function slabThickness(id,depth){
  if(depth===4)return .71
  if(id==='IT'&&depth===15)return .93
  if(id==='CA')return .88
  if(id==='CN')return .59
  if(id==='AE')return .42
  if(id==='SG')return .49
  if(id==='US2')return 1.03
  if(id==='US9')return depth===3.92?.48:.42
  if(id==='US5')return depth===7.35?1.34:.27
  return 0
}

function trafficPose(){
  return {center:new T.Vector4(0,0,0,0),samplePosition:new T.Vector4(),localFrame:new T.Quaternion(),captured:new T.Quaternion(),
    clipMin:new T.Vector4(),clipMax:new T.Vector4(),crown:crownVectors(),
    low:new T.Vector4(),high:new T.Vector4(),sumLow:new T.Vector4(),sumHigh:new T.Vector4(),diffLow:new T.Vector4(),diffHigh:new T.Vector4(),
    hubs:Array.from({length:4},()=>new T.Vector4(0,0,0,0)),axes:Array.from({length:4},()=>new T.Vector4()),wing:new T.Vector4(0,0,0,0),
    origin:new T.Vector3(),rival:null,envelope:null,steering:new T.Vector4(),rideHeight:new T.Vector4(),discPower:new T.Vector4(),
    camber:new T.Vector4(),collapse:new T.Vector4(),rimDamage:new T.Vector4(),wheelDirt:new T.Vector4(),
    wheelWater:new T.Vector4(),rainGrooves:new T.Vector4(),treadWear:new T.Vector4(),brakeDust:new T.Vector4()}
}

// Broad phase for either probe. The paint box alone would discard the
// exposed wheels of open-wheel cars and elevated rear wings. Keep this in
// body coordinates so a moving rival only needs a rigid transform per frame.
function componentBounds(pose,floor,thickness){
  const {low,high,clipMin,clipMax,wing,hubs,axes}=pose
  clipMin.set(Math.min(low.x,-floor.x),Math.min(low.y,floor.w),Math.min(low.z,floor.z-floor.y),0)
  clipMax.set(Math.max(high.x,floor.x),Math.max(high.y,floor.w+thickness),Math.max(high.z,floor.z+floor.y),0)
  if(wing.w>0){
    const span=wing.z%4096/2048,radius=Math.floor(wing.w/4096)%1024*.001+.065
    clipMin.x=Math.min(clipMin.x,-span);clipMax.x=Math.max(clipMax.x,span)
    clipMin.y=Math.min(clipMin.y,wing.x-radius);clipMax.y=Math.max(clipMax.y,wing.x+radius)
    clipMin.z=Math.min(clipMin.z,wing.y-radius);clipMax.z=Math.max(clipMax.z,wing.y+radius)
  }
  for(let i=0;i<4;i++){
    const hub=hubs[i]
    if(!hub.w)continue
    // Include hidden wheels. Their arches still cut the body silhouette.
    clipMax.w=i+1
    const code=Math.abs(hub.w),radius=code>1?code%4096/4096:code
    const half=-axes[i].w%2048/4096+Math.floor(code/262144)*.0005
    const bound=Math.hypot(radius,half)
    // A hidden wheel keeps its cutout, even if all four tyres detach.
    clipMin.w=Math.max(clipMin.w,hub.y+bound+.085,2*radius+.066)
    if(hub.w<0)continue
    clipMin.x=Math.min(clipMin.x,hub.x-bound);clipMax.x=Math.max(clipMax.x,hub.x+bound)
    clipMin.y=Math.min(clipMin.y,hub.y-bound);clipMax.y=Math.max(clipMax.y,hub.y+bound)
    clipMin.z=Math.min(clipMin.z,hub.z-bound);clipMax.z=Math.max(clipMax.z,hub.z+bound)
  }
}

function componentMotion(pose,ahead,end,store=false,across=0){
  const hull=pose?.envelope
  if(!hull)return false
  const hinge=hull.wing?.hinge
  if(hinge&&(store||ahead>-end)){
    if(store){
      pose.deployed=hinge.visible
      pose.wingAngle=hinge.rotation.x
      pose.wingHeight=hinge.position.y
    }else if(hinge.visible!==pose.deployed||hinge.visible&&(
      Math.abs(hinge.rotation.x-pose.wingAngle)>.12||Math.abs(hinge.position.y-pose.wingHeight)>.045))return true
  }
  for(let index=0;index<hull.wheels.length;index++){
    const {axle,pivot,brake,rotor,tread}=hull.wheels[index]
    if(!wheelMounted(hull.wheels[index],hull.rig.root)){
      if(!store&&pose.hubs[index].w!==0)return true
      continue
    }
    if(!store&&pose.hubs[index].w===0)return true
    const power=rotor&&brake.visible&&brake.material.visible?brake.material.emissive.r:0
    const collapse=tread?.footprint?.value.z??0
    const damage=tread?.beadDamage?.value??0,dirt=tread?.dirt?.value??0
    const water=tread?.condition?.value.x??0,rainGrooves=Number(tread?.drainage?.value.x>0)
    const wear=tread?.condition?.value.y??0,dust=tread?.brakeDust?.value??0
    if(store){
      pose.steering.setComponent(index,pivot.rotation.y)
      pose.rideHeight.setComponent(index,pivot.position.y)
      pose.discPower.setComponent(index,power)
      pose.camber.setComponent(index,pivot.rotation.z)
      pose.collapse.setComponent(index,collapse)
      pose.rimDamage.setComponent(index,damage)
      pose.wheelDirt.setComponent(index,dirt)
      pose.wheelWater.setComponent(index,water)
      pose.rainGrooves.setComponent(index,rainGrooves)
      pose.treadWear.setComponent(index,wear)
      pose.brakeDust.setComponent(index,dust)
    }else if(pivot.position.z<0?ahead<end:ahead>-end){
      const visible=pivot.visible&&axle.visible
      if(visible!==(pose.hubs[index].w>0))return true
      if(visible&&pivot.position.x*across<0&&Math.abs(across)>Math.abs(pivot.position.x)+.15){
        if(Math.abs(power-pose.discPower.getComponent(index))>.28||
          Math.abs(pivot.rotation.z-pose.camber.getComponent(index))>.046||
          Math.abs(damage-pose.rimDamage.getComponent(index))>.38||
          Math.abs(dirt-pose.wheelDirt.getComponent(index))>.62||
          Math.abs(water-pose.wheelWater.getComponent(index))>.7||
          Math.abs(wear-pose.treadWear.getComponent(index))>.6||
          Math.abs(dust-pose.brakeDust.getComponent(index))>.55||
          rainGrooves!==pose.rainGrooves.getComponent(index)||
          Math.abs(collapse-pose.collapse.getComponent(index))>.55)return true
      }
      if(visible&&(Math.abs(pivot.rotation.y-pose.steering.getComponent(index))>.15||
        Math.abs(pivot.position.y-pose.rideHeight.getComponent(index))>.019))return true
    }
  }
  return false
}

function restoreProbe(surface){
  const layer=probeCallbacks.get(surface.onBeforeCompile)
  if(!layer||layer.active)return
  surface.onBeforeCompile=layer.compile
  if(surface.customProgramCacheKey===layer.cacheKey)surface.customProgramCacheKey=layer.key
}

function pavementFit(shape,road,behind,before,after,ahead,phase,lateral,twist){
  let firstDistance,firstSlope
  for(let side=0;side<2;side++){
    const start=side?after:behind,end=side?ahead:before
    const east=T.MathUtils.lerp(start.x,end.x,phase)-road.x+lateral*(T.MathUtils.lerp(start.rx,end.rx,phase)-road.rx)
    const south=T.MathUtils.lerp(start.z,end.z,phase)-road.z+lateral*(T.MathUtils.lerp(start.rz,end.rz,phase)-road.rz)
    const along=east*road.rz-south*road.rx,across=east*road.rx+south*road.rz
    if(!(side?along>1:along< -1))return
    const rise=T.MathUtils.lerp(start.y,end.y,phase)-road.y-lateral*(T.MathUtils.lerp(start.bank,end.bank,phase)-road.bank)
    const slope=(rise+road.bank*across)/along-road.grade/Math.sqrt(Math.max(.25,1-road.grade*road.grade))-twist*across
    if(!Number.isFinite(slope))return
    if(!side){firstDistance=along;firstSlope=slope;continue}
    const curve=(slope-firstSlope)/(along-firstDistance)
    shape.set(curve,twist,slope-curve*along)
  }
}

function localRoadShape(target,shape,path,progress,bend,left,right,lateral,normalY,road){
  target.set(0,0)
  shape.set(0,0,0)
  if(!path?.points||!Number.isFinite(progress)||!path.count||!path.step)return
  const station=progress/path.step,index=Math.floor(station),phase=station-index
  const before=path.get(index-1),start=path.get(index),end=path.get(index+1),after=path.get(index+2)
  if(!before||!start||!end||!after)return
  if(Number.isFinite(before.grade+start.grade+end.grade+after.grade+before.bank+start.bank+end.bank+after.bank)){
    const gradient=T.MathUtils.lerp(start.grade,end.grade,phase)
    const bank=T.MathUtils.lerp(start.bank,end.bank,phase)
    const gradeRate=T.MathUtils.lerp(end.grade-before.grade,after.grade-start.grade,phase)/(2*path.step)
    const bankRate=T.MathUtils.lerp(end.bank-before.bank,after.bank-start.bank,phase)/(2*path.step)
    const horizontal=Math.sqrt(Math.max(.25,1-gradient*gradient))
    const scale=Math.max(.45,horizontal-bend*lateral)
    const twist=(gradient*bend/horizontal-bankRate)/scale
    const curve=(gradeRate/(horizontal*horizontal)+bank*bend*scale)/(2*scale*scale)
    shape.set(curve,twist,twist*lateral)
    if(Number.isFinite(road.x+road.y+road.z)){
      const behind=path.get(index-2),ahead=path.get(index+3)
      if(behind&&ahead)pavementFit(shape,road,behind,before,after,ahead,phase,lateral,twist)
    }
    shape.set(T.MathUtils.clamp(shape.x,-.025,.025),T.MathUtils.clamp(shape.y,-.03,.03),T.MathUtils.clamp(shape.z,-.18,.18)).multiplyScalar(normalY)
  }
  for(const side of [-1,1]){
    const field=side<0?'wallInsetLeft':'wallInsetRight'
    const incoming=(end.width??path.track.width)-(end[field]??0)-(before.width??path.track.width)+(before[field]??0)
    const outgoing=(after.width??path.track.width)-(after[field]??0)-(start.width??path.track.width)+(start[field]??0)
    const scale=Math.max(.25,1.-bend*side*(side<0?left:right))
    target.setComponent(side<0?0:1,T.MathUtils.clamp(T.MathUtils.lerp(incoming,outgoing,phase)/(2*path.step*scale),-.8,.8))
  }
}

export function paintProbe(renderer,rig,quality,opponents=[]){
  const native=renderer.isWebGPURenderer?renderer.nativeReflections:null
  const useCrown=Boolean(native)||renderer.capabilities?.maxFragmentUniforms>=256
  const resolution=quality>=2?256:128
  const targets=[],camera=new T.CubeCamera(.32,420,null),last=new T.Vector3(),lastNormal=new T.Vector3()
  const previousPosition=new T.Vector3(),frameNormal=new T.Vector3()
  const deckOrigin=new T.Vector4(0,0,0,0),deckAxis=new T.Vector4(),deckShape=new T.Vector3()
  const deckStart=new T.Vector4(),deckEnd=new T.Vector4(),deckBounds=new T.Vector4()
  let deckSection=null,deckPath=null
  const traffic=[],relative=new T.Vector3()
  const alignment={},angles=new T.Euler(),basis=new T.Matrix4(),orientation=new T.Quaternion(),lean=new T.Quaternion(),lift=new T.Vector3()
  const wheelFrame=new T.Matrix4(),wheelAxis=new T.Vector3()
  const surfaces=new Map()
  const buildings=buildingRays()
  const weather=reflectionWeather()
  const bounce=useCrown&&quality>=2?driveLight(rig,opponents):null
  const contact=useCrown&&quality>=2?paintContact(rig.root):null
  const uniforms={probeBefore:{value:null},probeAfter:{value:null},probeMix:{value:1},probeResolution:{value:resolution},
    ...bounce?.uniforms,
    ...contact?.uniforms,
    facadeBoxes:{value:buildings.vectors},rayPressure:{value:0},
    roadCenter:{value:new T.Vector3()},roadNormal:{value:new T.Vector3()},barrierFrame:{value:new T.Vector4()},
    deckOrigin:{value:deckOrigin},deckAxis:{value:deckAxis},deckShape:{value:deckShape},previousEye:{value:new T.Vector3()},latestEye:{value:new T.Vector3()},
    barrierLimits:{value:new T.Vector4(1.02,1.02,4.54,0)},fenceCoverage:{value:new T.Vector2(1,1)},roadBend:{value:0},wallTaper:{value:new T.Vector2()},pavementShape:{value:new T.Vector3()},
    trafficBefore:{value:[trafficPose(),trafficPose()]},trafficAfter:{value:[trafficPose(),trafficPose()]},trafficSize:{value:new T.Vector3()},
    beforeShift:{value:new T.Vector3()},afterShift:{value:new T.Vector3()}}
  if(!native){
    const latest=uniforms.trafficAfter.value,earlier=uniforms.trafficBefore.value
    const normal=probeRows(latest,earlier,useCrown),swapped=probeRows(earlier,latest,useCrown)
    uniforms.probeTraffic={get value(){return uniforms.trafficAfter.value===latest?normal:swapped}}
  }
  let timestamp=-Infinity,blendStart=-Infinity,lastUpdate=-Infinity,duration=1,activeIndex=-1,disposed=false,covered=null,lastClock=null
  let lastClearance=Infinity,captureClock=null,snapshot=false,captureReset=null
  let captureCost=0
  // Only overwrite an idle cube. The sampled HDR cube and its pose stay
  // untouched until all six faces share one eye and complete mip chain.
  const partial={position:new T.Vector3(),normal:new T.Vector3(),time:-Infinity,cost:0}
  let nativeLayer=null
  const capture={renderer,scene:null,clock:null,uniforms,current:uniforms.latestEye.value,prior:uniforms.previousEye.value}
  function invalidate(){
    partial.time=-Infinity
    timestamp=-Infinity
    if(roadCaptures.get(rig)===capture)roadCaptures.delete(rig)
  }
  function loseContext(){
    invalidate()
    bounce?.release()
    for(const target of targets)target.dispose()
  }
  function restoreContext(){
    invalidate()
    for(const target of targets)target.texture.type=reflectionType(renderer)
  }
  if(!native){
    renderer.domElement.addEventListener('webglcontextlost',loseContext)
    renderer.domElement.addEventListener('webglcontextrestored',restoreContext)
  }
  function attach(surface){
    const attached=surfaces.get(surface)
    if(native){
      if(attached&&surface.nativePaintProbe===attached.inject)return
      const inject=nativeLayer??=native.paintProbe(renderer,uniforms,probeTarget(0),probeTarget(1))
      surfaces.set(surface,{inject})
      surface.nativePaintProbe=inject
      surface.needsUpdate=true
      return
    }
    if(attached&&surface.onBeforeCompile===attached.inject)return
    restoreProbe(surface)
    const compile=surface.onBeforeCompile,key=surface.customProgramCacheKey,cache=key.call(surface)
    if(attached){
      if(cache.includes(attached.signature))return
      attached.active=false
    }
    const layer={compile,key,active:true,snapshot}
    surfaces.set(surface,layer)
    layer.inject=function(shader,context){
      if(!layer.active)restoreProbe(this)
      compile.call(this,shader,context)
      if(!layer.active)return
      Object.assign(shader.uniforms,uniforms)
      if(layer.snapshot)shader.defines={...shader.defines,PROBE_SNAPSHOT:1}
      if(useCrown)shader.defines={...shader.defines,PROBE_CROWN:1}
      if(bounce&&!layer.snapshot)shader.defines={...shader.defines,DRIVE_BOUNCE:1}
      if(contact&&!layer.snapshot)shader.defines={...shader.defines,PAINT_CONTACT:1}
      // r170 can reuse the program on the next visit to photography without
      // running this hook again. Resolve the active texture at draw time.
      if(photoField(surface))shader.defines={...shader.defines,PHOTO_TRIANGLES:1}
      shader.uniforms.photoField={get value(){return photoField(surface)?.texture}}
      shader.uniforms.photoClip={get value(){return photoField(surface)?.clip}}
      shader.uniforms.photoFrame={get value(){return photoField(surface)?.frame}}
      shader.uniforms.probeLayers={value:surface.clearcoat>0?2:1}
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>',probeLighting)
        .replace('#include <lights_fragment_maps>',probeMaps)
    }
    layer.signature=cache+(snapshot?'-photo-probe-v17':'-local-probe-v17')+(useCrown?'-crown':'')+(bounce&&!snapshot?'-gi':'')+(contact&&!snapshot?'-contact':'')
    layer.cacheKey=()=>layer.active?layer.signature+(photoField(surface)?'-photo-bvh':''):cache
    probeCallbacks.set(layer.inject,layer)
    surface.onBeforeCompile=layer.inject
    surface.customProgramCacheKey=layer.cacheKey
    surface.needsUpdate=true
  }
  function attachFinish(){
    for(const surface of rig.finish)if(!surface.envMap)attach(surface)
  }
  function prepare(settings){
    if(disposed||activeIndex>=0||(settings?.quality??renderer.getPixelRatio())<2)return
    snapshot=false
    attachFinish()
    for(const opponent of opponents){
      const hull=probeEnvelope(opponent)
      if(hull&&useCrown&&reflectionPressure(settings)<1.5)hull.crown??=fitCrown(hull)
    }
  }
  function sampleShift(shift,capture){
    shift.subVectors(uniforms.roadCenter.value,capture).projectOnPlane(uniforms.roadNormal.value)
    shift.multiplyScalar(1/Math.sqrt(1+shift.lengthSq()/6.25))
  }
  function probeTarget(index){
    if(native)return targets[index]??=native.probeTarget(renderer,resolution)
    return targets[index]??=new T.WebGLCubeRenderTarget(resolution,{
      type:reflectionType(renderer),generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    })
  }
  function rivalOffset(road,side,position){
    relative.set(road.x+road.rx*side,road.y+.008-road.bank*side,road.z+road.rz*side).sub(position)
    return Math.abs(relative.dot(frameNormal))<2
  }
  function nearTraffic(sim,position){
    if(!sim.rivals?.length)return false
    for(const {road,side} of sim.rivals){
      if(!road||!Number.isFinite(side))continue
      if(rivalOffset(road,side,position)&&relative.lengthSq()<144)return true
    }
    return false
  }
  function trackRival(rivals,pose,position,store=false){
    const rival=pose.rival
    if(!rival)return
    const {road,heading=0,side}=rival
    const slot=rivals?.indexOf(rival)??-1
    if(!road||!Number.isFinite(side)||slot<0){
      pose.center.w=0
      pose.rival=pose.envelope=null
      return
    }
    if(!rivalOffset(road,side,position)){
      pose.center.w=0
      return
    }
    const height=uniforms.trafficSize.value.y
    const model=opponents[slot]
    if(model?.root?.parent?.isScene&&model.body?.parent===model.root){
      const {root,body}=model
      orientation.multiplyQuaternions(root.quaternion,body.quaternion)
      lift.set(0,height,0).applyQuaternion(body.quaternion).add(body.position)
      relative.subVectors(root.position,position).add(lift.applyQuaternion(root.quaternion))
    }else{
      const yaw=(road.yaw??Math.atan2(road.rz,road.rx))+heading
      if(Number.isFinite(road.grade)&&Number.isFinite(road.yaw))roadFrame(road,yaw,alignment)
      else {alignment.pitch=0;alignment.roll=-Math.atan(road.bank)}
      orientation.setFromEuler(angles.set(alignment.pitch,-yaw,alignment.roll,'YXZ'))
      lean.setFromEuler(angles.set(rival.pitch??0,0,rival.roll??0,'XYZ'))
      lift.set(0,height,0).applyQuaternion(lean)
      lift.y+=rival.heave??0
      relative.add(lift.applyQuaternion(orientation))
      orientation.multiply(lean)
    }
    if(store){
      // The main view and all six probe faces already share world matrices.
      // Preview rigs outside that scene still need a standalone update.
      if(model?.root&&model.root.parent!==capture.scene)model.root.updateMatrixWorld(true)
      const hull=probeEnvelope(model,pose.wing)
      pose.envelope=hull
      let normal=0
      if(hull){
        componentMotion(pose,0,0,true)
        for(const field of ['low','high','sumLow','sumHigh','diffLow','diffHigh'])pose[field].copy(hull[field])
        if(useCrown){
          // Keep each cubemap paired with the geometry that was visible at
          // capture. Damage can replace the next envelope during a blend.
          if(uniforms.rayPressure.value<1.5)hull.crown??=fitCrown(hull)
          for(let i=0;i<4;i++){
            if(hull.crown)pose.crown[i].copy(hull.crown[i])
            else pose.crown[i].setScalar(0)
          }
        }
        // All poses refer to the same instant as the cubemap. Probe capture
        // has already propagated the scene's matrices for all six views.
        const floor=hull.tray.floor
        pose.low.w=Math.round(floor.x*2000)+4096*Math.round(floor.y*1000)
        pose.high.w=2048+Math.round(floor.z*2000)+4096*Math.round(floor.w*10000)
        basis.copy(hull.rig.body.matrixWorld).invert()
        normal=carrierCode(wheelAxis.setFromMatrixColumn(hull.rig.root.matrixWorld,1).transformDirection(basis))
        for(let index=0;index<4;index++){
          const wheel=hull.wheels[index],hub=pose.hubs[index]
          if(!wheel||!wheelMounted(wheel,hull.rig.root)){hub.w=0;continue}
          wheelFrame.multiplyMatrices(basis,wheel.axle.matrixWorld)
          wheelAxis.setFromMatrixColumn(wheelFrame,0).normalize()
          const section=Math.round(wheel.halfWidth*4096)+2048*Math.round(wheel.rim*10000)
          pose.axes[index].set(wheel.opening&&wheelAxis.x>.4?wheel.opening:wheelAxis.x,wheelAxis.y,wheelAxis.z,-section)
          const coordinates=wheelFrame.elements
          hub.set(coordinates[12],coordinates[13],coordinates[14],wheel.axle.parent.visible&&wheel.axle.visible?rollingProfile(wheel):-wheel.radius)
        }
        componentBounds(pose,floor,hull.tray.thickness)
      }
      pose.origin.copy(relative)
      pose.captured.copy(orientation)
      pose.samplePosition.set(relative.x-1.05*frameNormal.x,relative.y-1.05*frameNormal.y,relative.z-1.05*frameNormal.z,normal)
    }else{
      const cosine=orientation.dot(pose.captured)
      const turn=4*uniforms.trafficSize.value.z**2*Math.max(0,1-cosine*cosine)
      const fade=T.MathUtils.smoothstep(Math.max(relative.distanceToSquared(pose.origin),turn),.16,1.96)
      relative.lerp(pose.origin,fade)
      orientation.slerp(pose.captured,fade)
    }
    pose.localFrame.copy(orientation).conjugate()
    const classification=pose.envelope?2+Math.round((pose.envelope.tray?.thickness??0)*10000):1
    pose.center.set(relative.x,relative.y,relative.z,classification)
  }
  function trafficChanged(sim,position,store=false){
    const rivals=sim?.rivals
    const count=rivals?.length??0
    let closest=64,second=64
    const [primary,secondary]=uniforms.trafficAfter.value
    if(store){
      primary.center.w=secondary.center.w=0
      primary.rival=secondary.rival=null
      primary.envelope=secondary.envelope=null
      if(sim?.car)uniforms.trafficSize.value.set((sim.car.width??1.9)*.55,(sim.car.height??1.31)*.51,(sim.car.length??4.4)*.54)
    }
    if(!store)for(const sample of traffic){
      if(sample?.nearby&&!rivals?.includes(sample.rival))return true
    }
    for(let index=0;index<count;index++){
      const {road,side,heading=0,braking=false,wheels}=rivals[index]
      const damage=sim.settings?.damage===false?null:rivals[index].damage
      const lastSample=store||traffic[index]?.rival===rivals[index]?traffic[index]:traffic.find(sample=>sample?.rival===rivals[index])
      if(!road||!Number.isFinite(side)){
        if(store)traffic[index]=null
        else if(lastSample?.nearby)return true
        continue
      }
      const car=rivals[index].car??sim.car,formula=car?.type==='F'
      const tailLit=formula?wetTyreFlash(wheels,sim.clock):braking
      const sameDeck=rivalOffset(road,side,position)
      const distance=relative.lengthSq()
      const nearby=distance<64&&sameDeck
      const yaw=(road.yaw??Math.atan2(road.rz,road.rx))+heading
      if(store){
        if(sim?.car&&nearby&&distance<second){
          if(distance<closest){
            second=closest
            secondary.rival=primary.rival
            closest=distance
            primary.rival=rivals[index]
          }else{
            second=distance
            secondary.rival=rivals[index]
          }
        }
        const sample=traffic[index]??={offset:new T.Vector3()}
        sample.rival=rivals[index]
        sample.nearby=nearby
        sample.sameDeck=sameDeck
        sample.offset.copy(relative)
        sample.yaw=yaw
        sample.tailLit=tailLit
        sample.damaged=Boolean(damage?.total)
        sample.frontDent=damage?.front??0
        sample.rearDent=damage?.rear??0
        sample.leftDent=damage?.left??0
        sample.rightDent=damage?.right??0
        sample.leftTail=lampPower(damage,-1)
        sample.rightTail=lampPower(damage,1)
        sample.leftHead=lampPower(damage,-1,true)
        sample.rightHead=lampPower(damage,1,true)
      }else if(nearby||lastSample?.nearby){
        if(!lastSample||lastSample.sameDeck!==sameDeck||lastSample.offset.distanceToSquared(relative)>1.15**2)return true
        const end=(car?.length??4.4)*.5
        const turn=2*end*Math.sin((yaw-lastSample.yaw)*.5)
        if(Math.abs(turn)>.48)return true
        const damaged=damage?.total||lastSample.damaged
        const tracked=primary.rival===rivals[index]?primary:secondary.rival===rivals[index]?secondary:null
        if(lastSample.tailLit!==tailLit||damaged||tracked?.envelope){
          const ahead=relative.x*Math.sin(yaw)-relative.z*Math.cos(yaw)
          const across=relative.x*Math.cos(yaw)+relative.z*Math.sin(yaw)
          if(nearby&&componentMotion(tracked,ahead,end,false,across))return true
          if(tracked?.envelope&&damaged){
            const dent=ahead>end?(damage?.rear??0)-lastSample.rearDent:ahead< -end?(damage?.front??0)-lastSample.frontDent:
              across>0?(damage?.left??0)-lastSample.leftDent:(damage?.right??0)-lastSample.rightDent
            if(Math.abs(dent)>.12)return true
          }
          if(ahead>end&&lastSample.tailLit!==tailLit)return true
          if(!formula&&damaged&&Math.abs(ahead)>end){
            const front=ahead<0
            const left=front?lastSample.leftHead:lastSample.leftTail
            const right=front?lastSample.rightHead:lastSample.rightTail
            if(Math.abs(left-lampPower(damage,-1,front))>.18||Math.abs(right-lampPower(damage,1,front))>.18)return true
          }
        }
      }
    }
    if(store){
      traffic.length=count
      for(const pose of uniforms.trafficAfter.value)trackRival(rivals,pose,position,true)
    }
    return false
  }
  function update(scene,force=false,sim=null){
    if(disposed)return
    // The race clock stops on the grid, in the pause menu and in photo mode.
    // Age both the capture and its blend only while the simulation advances.
    const raceClock=typeof sim?.started==='boolean'&&Number.isFinite(sim.clock)
    const now=raceClock?sim.clock*1000:performance.now(),position=rig.root.position
    const detailed=(sim?.settings?.quality??renderer.getPixelRatio())>=2
    if(!detailed&&!force){
      if(activeIndex>=0||surfaces.size)release()
      return
    }
    const singleFrame=!detailed
    if((activeIndex>=0||surfaces.size)&&snapshot!==singleFrame)release()
    snapshot=singleFrame
    if(activeIndex>=0)attachFinish()
    const distance=position.distanceTo(last)
    const first=activeIndex<0
    const road=sim?.road
    const section=sim?.path?.track&&sim.path.get&&Number.isFinite(sim.progress)?coveredSection(sim.path.track,sim.progress):null
    if(section!==deckSection||deckPath!==sim?.path){
      deckSection=section;deckPath=sim?.path
      deckVolume(deckPath,section,deckStart,deckEnd,deckBounds,deckOrigin,deckAxis,deckShape)
    }
    if(Number.isFinite(road?.rx)&&Number.isFinite(road.rz)&&Number.isFinite(road.bank)&&Number.isFinite(road.grade)){
      const slope=road.grade/Math.sqrt(Math.max(.001,1-road.grade*road.grade))
      frameNormal.set(road.rx*road.bank-road.rz*slope,1,road.rz*road.bank+road.rx*slope).normalize()
    }else frameNormal.set(0,1,0).applyQuaternion(rig.root.quaternion)
    const tilt=lastNormal.dot(frameNormal)
    const threshold=covered ? .28 : .68
    const tunnel=sim?.path?.track?.id==='MC'?shelter(sim.path.track,sim.progress)>threshold:null
    const code=sim?.path?.track?.id,oval=speedwayWall(code)
    const limits=uniforms.barrierLimits.value
    if(tunnel)limits.set(1.54,7.74,7.74,7.07)
    else if(oval)limits.set(.921,1.244,4.54,0)
    else limits.set(1.02,1.02,4.54,0)
    const station=sim?.path?.track?.length&&Number.isFinite(sim.progress)?T.MathUtils.euclideanModulo(sim.progress,sim.path.track.length):0
    uniforms.fenceCoverage.value.set(+hasCatchFence(code,station,-1),+hasCatchFence(code,station,1))
    if(road&&Number.isFinite(sim.side)&&Number.isFinite(road.width)&&Number.isFinite(road.rx)&&Number.isFinite(road.rz)){
      const left=road.wallInsetLeft??0,right=road.wallInsetRight??0
      const halfWidth=road.width+5.52-(tunnel?1.475:oval?.075:0)-(left+right)*.5
      const bend=T.MathUtils.clamp(road.curve??0,-.09,.09)
      localRoadShape(uniforms.wallTaper.value,uniforms.pavementShape.value,sim.path,sim.progress,bend,road.width+5.52-left,road.width+5.52-right,sim.side,frameNormal.y,road)
      uniforms.roadBend.value=bend/Math.max(.25,1.-bend*(left-right)*.5)
      uniforms.barrierFrame.value.set(road.rx,road.rz,sim.side+(right-left)*.5,halfWidth)
    }else if(!force){
      uniforms.barrierFrame.value.set(0,0,0,0)
      uniforms.pavementShape.value.set(0,0,0)
    }
    const barrier=uniforms.barrierFrame.value
    const clearance=barrier.w>0?barrier.w-Math.abs(barrier.z):Infinity
    const nearWall=clearance<4.8&&Math.abs(clearance-lastClearance)>.95
    const deckEast=position.x-deckOrigin.x,deckSouth=position.z-deckOrigin.z
    const deckNear=deckOrigin.w>0&&distance>5&&Math.abs(deckEast*deckAxis.x+deckSouth*deckAxis.y)<deckOrigin.w+8&&
      Math.abs(deckSouth*deckAxis.x-deckEast*deckAxis.y)<deckAxis.z+3
    const crossing=tunnel!==null&&covered!==null&&covered!==tunnel
    const elapsed=now-timestamp
    const resumed=now-lastUpdate>650&&elapsed>650
    const invalid=first||force||timestamp===-Infinity||capture.scene!==scene||captureReset!==sim?.resetSerial||now<lastUpdate
    const reset=invalid||resumed||distance>54||elapsed>2600
    const frozen=lastClock!==null&&lastClock===sim?.clock&&position.distanceToSquared(uniforms.roadCenter.value)<1e-8&&frameNormal.dot(uniforms.roadNormal.value)>.999999
    capture.clock=sim?.clock
    const pressure=force?0:reflectionPressure(sim?.settings)
    contact?.update(pressure,force||singleFrame)
    if(!invalid&&frozen&&!crossing&&pressure===uniforms.rayPressure.value)return
    // Refresh world instances before dispatching a new lighting pose. The
    // same frame may replace an LOD batch or rebuild a crossing on reset.
    buildings.update(scene,position,reset,pressure,now)
    if(bounce){
      if(force)bounce.park()
      else if(singleFrame)bounce.release()
      else bounce.update(scene,sim,reset||crossing,pressure,tunnel,
        nearDeckShadow(scene.userData.sun,position,deckOrigin,deckAxis,deckShape))
    }
    lastClock=sim?.clock??null;lastUpdate=now
    uniforms.roadCenter.value.copy(position)
    uniforms.rayPressure.value=pressure
    uniforms.roadNormal.value.copy(frameNormal)
    uniforms.probeMix.value=T.MathUtils.smoothstep(now-blendStart,0,duration)
    for(const pose of uniforms.trafficAfter.value)trackRival(sim?.rivals,pose,position)
    if(uniforms.probeMix.value<1)for(const pose of uniforms.trafficBefore.value)trackRival(sim?.rivals,pose,position)
    const nearbyInterval=240+pressure*25
    const nearbyChange=elapsed>=nearbyInterval&&trafficChanged(sim,position)
    const delay=pressure?pressure*75*(1-T.MathUtils.smoothstep(distance,22,42)):0
    const interval=crossing?95:deckNear?150:nearWall?210:nearbyChange?nearbyInterval:320+delay
    // On CPU-bound devices six WebGPU submissions can consume a full frame.
    // Let the prior cubemap's live parallax cover short, nearly level motion.
    // Always refresh at track transitions, large moves or after a reset.
    const timed=native&&raceClock&&sim.started&&!force&&detailed
    const defer=timed&&!crossing&&!deckNear&&!nearWall&&tilt>.998&&distance<18&&
      elapsed<Math.min(nearbyChange?365:540,captureCost*6)
    const pendingFaces=partial.time!==-Infinity
    if(!reset&&!pendingFaces&&(defer||elapsed<interval||(!crossing&&!deckNear&&!nearWall&&!nearbyChange&&distance<7+pressure&&tilt>.998&&elapsed<1500+pressure*140))){
      sampleShift(uniforms.afterShift.value,last)
      if(uniforms.probeMix.value<1)sampleShift(uniforms.beforeShift.value,previousPosition)
      return
    }
    const travelTime=captureClock===null?0:sim?.clock-captureClock
    const expectedTravel=travelTime*Math.abs(sim?.speed??0)
    const fastTravel=travelTime>0&&travelTime<.65&&distance<54&&Math.abs(distance-expectedTravel)<distance*.18
    const blend=!reset&&detailed&&tilt>.9945&&(distance<28||fastTravel)
    // On slower devices, submit three faces per frame on the open track.
    // Keep all faces synchronous for a cut, nearby moving geometry or an
    // abrupt lighting change. Abort an interrupted capture without showing it.
    const stagger=timed&&Number.isFinite(sim.speed)&&blend&&uniforms.probeMix.value===1&&!crossing&&!section&&!nearbyChange&&
      clearance>=4.8&&tilt>.998&&(pendingFaces||captureCost>4)&&!nearTraffic(sim,position)
    const finish=stagger&&pendingFaces&&now-partial.time<=65&&position.distanceToSquared(partial.position)<16&&
      partial.normal.dot(frameNormal)>.9999
    const begin=stagger&&!pendingFaces
    const omitRain=finish?partial.omitRain:pressure>=1.5&&!force
    const capturedAt=finish?partial.time:now
    partial.time=-Infinity
    const index=blend?1-activeIndex:Math.max(0,activeIndex)
    const target=probeTarget(index)
    const active=renderer.shadowMap.autoUpdate,pending=renderer.shadowMap.needsUpdate,visible=rig.root.visible,xr=renderer.xr.enabled
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    camera.renderTarget=target
    const samplePosition=finish?partial.position:position,sampleNormal=finish?partial.normal:frameNormal
    camera.position.copy(samplePosition).addScaledVector(sampleNormal,1.05)
    // Only a forced photo capture needs the frozen race's road geometry.
    photoProbeNormal(rig,uniforms.roadNormal.value,uniforms,force?sim:null)
    rig.root.visible=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false
    const autoWorld=scene.matrixWorldAutoUpdate
    try{
      if(omitRain)weather.hide(scene)
      // Allocate both sides of the blend while loading. The first transition
      // on track can then reuse six framebuffers and their depth buffers.
      if(detailed&&!force&&sim?.started===false&&timestamp===-Infinity){
        renderer.initRenderTarget?.(probeTarget(1-index))
      }
      if(autoWorld){scene.updateMatrixWorld();scene.matrixWorldAutoUpdate=false}
      if(native){
        const start=performance.now()
        native.captureProbe(renderer,scene,camera,finish?3:0,begin?3:6)
        if(timed){
          const cost=Math.min(90,performance.now()-start+(finish?partial.cost:0))
          if(begin){
            partial.position.copy(position);partial.normal.copy(frameNormal)
            partial.time=now;partial.cost=cost;partial.omitRain=omitRain
            sampleShift(uniforms.afterShift.value,last)
            return
          }
          captureCost=captureCost?T.MathUtils.lerp(captureCost,cost,.35):cost
        }
      }else camera.update(renderer,scene)
    }catch(error){
      invalidate()
      throw error
    }finally{
      weather.restore()
      scene.matrixWorldAutoUpdate=autoWorld
      target.texture.generateMipmaps=true
      renderer.setRenderTarget(previous,face,level)
      rig.root.visible=visible;renderer.shadowMap.autoUpdate=active;renderer.shadowMap.needsUpdate=pending;renderer.xr.enabled=xr
    }
    uniforms.probeBefore.value=blend?targets[activeIndex].texture:target.texture
    uniforms.probeAfter.value=target.texture
    capture.scene=scene
    capture.prior.copy(blend?capture.current:camera.position)
    capture.current.copy(camera.position)
    roadCaptures.set(rig,capture)
    const motion=T.MathUtils.smoothstep(distance,1.25,28)
    duration=blend?T.MathUtils.lerp(T.MathUtils.clamp(elapsed*.6,135,245),78,motion):1
    if(nearbyChange)duration=Math.min(duration,90)
    if(crossing)duration=Math.min(duration,68)
    if(deckNear)duration=Math.min(duration,55)
    uniforms.probeMix.value=blend?0:1
    previousPosition.copy(last)
    if(blend)sampleShift(uniforms.beforeShift.value,previousPosition)
    if(finish)sampleShift(uniforms.afterShift.value,samplePosition)
    else uniforms.afterShift.value.set(0,0,0)
    activeIndex=index;covered=tunnel;lastClearance=clearance;captureClock=finish?capturedAt*.001:lastClock
    captureReset=sim?.resetSerial
    if(blend){
      const next=uniforms.trafficBefore.value
      uniforms.trafficBefore.value=uniforms.trafficAfter.value
      uniforms.trafficAfter.value=next
    }
    trafficChanged(sim,position,true)
    last.copy(samplePosition);lastNormal.copy(sampleNormal);timestamp=raceClock?capturedAt:performance.now()
    // Cadence follows the eye pose. Start the visible blend only when the
    // last face and the mip chain have been published. A slow first batch
    // must never consume most of the transition while its cube is hidden.
    blendStart=finish?now:timestamp
    if(first)attachFinish()
  }
  function release(){
    invalidate()
    buildings.release()
    bounce?.release()
    capture.scene=null
    deckSection=deckPath=null;deckOrigin.w=0
    for(const capture of [uniforms.trafficBefore,uniforms.trafficAfter])for(const pose of capture.value){
      pose.rival=pose.envelope=null
      pose.center.w=0
    }
    for(const [surface,layer] of surfaces){
      if(native&&surface.nativePaintProbe===layer.inject)delete surface.nativePaintProbe
      layer.active=false
      surface.dispose();surface.needsUpdate=true
    }
    if(!native)for(const surface of rig.finish)restoreProbe(surface)
    surfaces.clear()
    nativeLayer=null
    uniforms.probeBefore.value=uniforms.probeAfter.value=camera.renderTarget=null
    for(const target of targets)target.dispose()
    traffic.length=0;targets.length=0;activeIndex=-1;timestamp=-Infinity;covered=null;lastClock=captureClock=null;lastClearance=Infinity
    captureCost=0
  }
  return {prepare,update,driveLightStatus:()=>bounce?.status(),dispose(){
    if(disposed)return
    if(!native){
      renderer.domElement.removeEventListener('webglcontextlost',loseContext)
      renderer.domElement.removeEventListener('webglcontextrestored',restoreContext)
    }
    release();opponents=[];disposed=true
  }}
}

export function rainReflections(renderer,vehicles=[],path=null,roadReflections=true,fastReflections=false,settings=null,compileVehicles=0){
  const compileOnly=compileVehicles>0
  if(compileOnly&&!roadReflections)return {compile(){},dispose(){}}
  if(path&&!compileOnly)wetFinish(vehicles,true)
  let disposed=false
  function updateFinish(clock,progress,speed,sim){
    roadWakes.get(path)?.update(clock,sim)
    if(vehicles.length&&path?.track&&Number.isFinite(progress)){
      updateWetFinish(vehicles[0],clock,shelter(path.track,progress,sim?.side),speed,sim?.rivals?.length?sprayWash(sim):null,sim?.wiperPhase,sim)
    }
  }
  if(renderer.isWebGPURenderer){
    return renderer.nativeReflections.rainReflections({renderer,vehicles,path,settings,compileOnly,
      roadReflections,fastReflections,updateFinish,fitWetTarget,reflectionPressure,reflectionSize,bridgeFrame,
      weather:reflectionWeather(),
      releaseFinish(){
        if(path&&!compileOnly)wetFinish(vehicles,false)
        vehicles=[];path=null
      }})
  }
  if(!roadReflections)return {render(world,camera,clock,progress,speed,sim){
    if(disposed)return
    updateFinish(clock,progress,speed,sim)
    renderer.render(world,camera)
  },dispose(){
    if(disposed)return
    disposed=true
    if(path)wetFinish(vehicles,false)
    vehicles=[];path=null
  }}
  // A fixed 3840 target can have a pixel ratio of 1 on a native 4K panel.
  // Compile and draw the same shader tier regardless of CSS viewport size.
  const initialQuality=settings?.quality??renderer.getPixelRatio()
  const contactMaterials=new Map()
  for(const {root} of vehicles)for(const child of root.children){
    if(child.name!=='underbody-occlusion'&&child.name!=='wheel-contact')continue
    const {material}=child
    if(material)contactMaterials.set(material,{material,enabled:false,source:null,destination:null})
  }
  let fastFilter=initialQuality<=1,hullEnabled=initialQuality>=2
  let hulls=hullEnabled&&!compileOnly?reflectionHulls(vehicles):null
  const size=new T.Vector2(),depth=compileOnly?null:new T.DepthTexture(1,1,T.UnsignedIntType)
  const traceSize=new T.Vector2()
  const target=compileOnly?null:new T.WebGLRenderTarget(1,1,{type:reflectionType(renderer),depthTexture:depth})
  if(target)target.texture.userData.wetRoadMask=true
  // Keep scene color and depth at the requested resolution. Only trace the
  // signed change in road radiance on a smaller grid in frame-rate mode.
  const indirect=fastReflections?new T.WebGLRenderTarget(1,1,{type:target?.texture.type??reflectionType(renderer),depthBuffer:false}):null
  const loseContext=()=>{
    plane.geometry.dispose()
    hulls?.uniforms.rimAtlas.value?.dispose()
    indirect?.dispose()
    target.dispose()
  }
  const restoreContext=()=>{
    target.texture.type=reflectionType(renderer)
    if(indirect&&indirect.texture.type!==target.texture.type){
      indirect.texture.type=target.texture.type
      material.defines=defines()
      combine.defines=reflectionEncoding()
      material.needsUpdate=combine.needsUpdate=true
    }
    const atlas=hulls?.uniforms.rimAtlas.value
    if(atlas)atlas.needsUpdate=true
  }
  if(!compileOnly){
    renderer.domElement?.addEventListener('webglcontextlost',loseContext)
    renderer.domElement?.addEventListener('webglcontextrestored',restoreContext)
  }
  const scene=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const wallCount=8
  const wallData=Array.from({length:(wallCount+1)*2},()=>new T.Vector4())
  const bends=Array.from({length:wallCount/2},()=>new T.Vector4()),midpoint=new T.Vector4()
  const wallRanges=new T.Vector4()
  const wetSky=roadSky()
  const entrance=new T.Vector4(),exit=new T.Vector4()
  let wallShelter=null
  let wallCursor=-1,wallAnchor=-1,wallEnabled=Boolean(path?.get&&path.count>1&&initialQuality>=1.35)
  function reflectionEncoding(){
    return indirect?.texture.type===T.UnsignedByteType?{BYTE_REFLECTION:1}:{}
  }
  function defines(){
    const options=reflectionEncoding()
    if(indirect)options.REFLECTION_PASS=1
    if(fastFilter)options.FAST_FILTER=1
    if(hullEnabled)options.PRECISE_FILTER=1
    const count=compileOnly?Math.min(reflectionHullLimit,Math.floor(compileVehicles)):hulls?.count
    if(hullEnabled&&count)options.VEHICLE_COUNT=count
    if(hullEnabled&&(compileOnly||vehicles.length))options.ROAD_CAPTURE=1
    if(wallEnabled)options.WALL_COUNT=wallCount
    if(wallEnabled&&path.track.id==='MC')options.MONACO_TUNNEL=1
    if(wallEnabled&&path.track.id==='FR')options.ARCH_BRIDGE=1
    if(wallEnabled&&path.track.id==='CA')options.QUEBEC_BRIDGE=1
    if(wallEnabled&&path.track.id==='AE')options.MARINA_BRIDGE=1
    if(wallEnabled&&path.track.id==='CN')options.SHANGHAI_GALLERY=1
    if(wallEnabled&&path.track.id==='US2')options.MIAMI_TURNPIKE=1
    if(wallEnabled&&path.track.id==='SG')options.SHEARES_BRIDGE=1
    if(wallEnabled&&path.track.id==='IT')options.MONZA_BANKING=1
    if(wallEnabled&&path.track.id==='JP'&&path.points)options.SUZUKA_CROSSING=1
    if(wallEnabled&&path.track.id==='US9')options.MONTEREY_BRIDGE=1
    if(wallEnabled&&path.track.id==='US5')options.GLEN_BRIDGE=1
    if(options.QUEBEC_BRIDGE||options.MIAMI_TURNPIKE||options.SHEARES_BRIDGE||options.SHANGHAI_GALLERY||options.MARINA_BRIDGE||options.SUZUKA_CROSSING||options.MONZA_BANKING||options.MONTEREY_BRIDGE||options.GLEN_BRIDGE)options.RIBBED_DECK=1
    if(wallEnabled&&speedwayWall(path.track.id))options.SPEEDWAY_WALL=1
    if(options.SPEEDWAY_WALL||wallEnabled&&concreteWall(path.track.id)){
      options.PANEL_LENGTH=(path.track.length/Math.round(path.track.length/25.6)/4).toFixed(6)
    }else if(wallEnabled){
      const tint=new T.Color(guardrailPaint(path.track.id)).multiplyScalar(.69)
      options.RAIL_TONE='vec3('+tint.toArray().map(component=>component.toFixed(5)).join(',')+')'
      if(path.track.id==='JP')options.SUZUKA_WALL=1
    }
    return options
  }
  const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,defines:defines(),uniforms:{
    skyDome:{value:wetSky.image},skyFrame:{value:wetSky.frame},
    vehicleHulls:{value:hulls?.uniforms.vehicleHulls.value??[]},
    rimAtlas:{value:hulls?.uniforms.rimAtlas.value??null},
    image:{value:target?.texture??null},depth:{value:depth},projection:{value:new T.Matrix4()},toWorld:{value:new T.Matrix4()},
    inverseScreen:{value:new T.Vector4()},inverseDepth:{value:new T.Vector4()},
    rainFrame:{value:new T.Vector4()},wallSegments:{value:wallData},wallFrame:{value:new T.Vector4(0,path?.step??3,0,0)},
    wallBends:{value:bends},rainEntrance:{value:entrance},rainExit:{value:exit},
    localBefore:{value:null},localAfter:{value:null},priorEye:{value:new T.Vector4(0,0,0,0)},currentEye:{value:new T.Vector4(0,0,0,0)}
  },vertexShader:`
    varying vec2 coord;
    void main(){coord=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}
  `,fragmentShader:`
    varying vec2 coord;
    uniform sampler2D image,depth;
    uniform sampler2D skyDome;
    uniform vec4 skyFrame;
    ${roadSkyGLSL}
    ${wetResponseGLSL}
    uniform mat4 projection,toWorld;
    uniform vec4 inverseScreen,inverseDepth;
    uniform vec4 rainFrame;
    #define pixelSize rainFrame.xy
    #define rainClock rainFrame.z
    #ifdef REFLECTION_PASS
    ${roadKeyGLSL}
    #endif
    #define tracePressure (rainFrame.w>0.?rainFrame.w-1.:-rainFrame.w)
    #ifdef FAST_FILTER
      const float strideRatio=1.26;
      const int maxSteps=28;
    #else
      const float strideRatio=1.184;
      const int maxSteps=42;
    #endif
    #ifdef WALL_COUNT
      uniform vec4 wallSegments[(WALL_COUNT+1)*2];
      uniform vec4 wallBends[WALL_COUNT/2];
      uniform vec4 wallFrame;
      uniform vec4 rainEntrance,rainExit;
      #ifdef SUZUKA_CROSSING
      #define crossingDeck rainExit
      #endif
      #define firstStation wallFrame.x
      #define wallStep wallFrame.y
    #endif
    #ifdef ROAD_CAPTURE
      uniform samplerCube localBefore,localAfter;
      uniform vec4 priorEye,currentEye;
      vec4 environmentSample(samplerCube capture,vec4 eye,vec3 origin,vec3 ray,float level){
        if(eye.w<=0.)return vec4(0.);
        vec3 shift=origin-eye.xyz;
        float distanceSq=dot(shift,shift);
        if(distanceSq>=1024.)return vec4(0.);
        float along=dot(shift,ray);
        // The local capture and the receiver can be separated by a whole
        // braking zone. Fade parallax before the receiver approaches the
        // projection sphere, keeping the distant skyline at its true angle.
        float travel=sqrt(1296.-distanceSq+along*along)-along;
        float stale=smoothstep(100.,784.,distanceSq);
        vec3 direction=normalize(mix((shift+ray*travel)/36.,ray,stale*.85));
        float weight=eye.w*(1.-smoothstep(100.,1024.,distanceSq))*smoothstep(.021,.15,direction.y);
        if(weight<=0.)return vec4(0.);
        vec3 radiance=textureLod(capture,direction,level+1.45*stale).rgb;
        // Compress intense lamps by a common RGB scale to preserve hue.
        float peak=max(radiance.r,max(radiance.g,radiance.b));
        float excess=max(0.,peak-1.);
        radiance*=(1.+excess/(1.+1.35*excess))/max(1.,peak);
        return vec4(radiance*weight,weight);
      }
    #endif
    ${hullIntersection}
    // Both screen textures have a single level. Explicit LOD also makes samples
    // inside diverging ray searches independent of neighbouring fragments.
    vec2 viewDepth(vec2 uv){
      float sampleDepth=textureLod(depth,uv,0.).r*2.-1.;
      return inverseDepth.xy*sampleDepth+inverseDepth.zw;
    }
    vec3 viewPoint(vec2 uv,vec2 projected){
      vec2 lateral=inverseScreen.xy*(uv*2.-1.)+inverseScreen.zw;
      return vec3(lateral,projected.x)/projected.y;
    }
    vec3 unproject(vec2 uv){return viewPoint(uv,viewDepth(uv));}
    vec3 surfacePoint(vec2 uv,out float solidEdge){
      solidEdge=0.;
      vec2 projected=vec2(0.);
      if(rainFrame.w>0.){
        vec2 grid=uv/pixelSize-.5;
        vec2 base=(floor(grid)+.5)*pixelSize,blend=fract(grid);
        solidEdge=smoothstep(.246,.34,textureLod(image,base+.5*pixelSize,0.).a);
        vec2 lower=mix(viewDepth(base),viewDepth(base+vec2(pixelSize.x,0.)),blend.x);
        vec2 upper=mix(viewDepth(base+vec2(0.,pixelSize.y)),viewDepth(base+pixelSize),blend.x);
        projected=mix(lower,upper,blend.y);
      }else projected=viewDepth(uv);
      return viewPoint(uv,projected);
    }
    float linearWetDepth(float sampleDepth){
      vec2 projected=inverseDepth.xy*sampleDepth+inverseDepth.zw;
      return projected.x/projected.y;
    }
    float depthAt(ivec2 texel){return linearWetDepth(texelFetch(depth,texel,0).r*2.-1.);}
    bool roadPixel(float mask){return mask>.135&&mask<.54;}
    float hash(vec2 pos){
      vec3 key=fract(pos.xyx*vec3(.1031,.1030,.0973));
      key+=dot(key,key.yzx+33.33);
      return fract((key.x+key.y)*key.z);
    }
    float noise(vec2 pos){
      vec2 cell=floor(pos),part=fract(pos);
      part=part*part*(3.-2.*part);
      // Hash four corners together. The two x and y coordinates are shared
      // across rows and columns, keeping the six-car sampler budget intact.
      vec2 x=cell.xx+vec2(0.,1.),y=cell.yy+vec2(0.,1.);
      vec4 east=fract(x*.1031).xyxy,south=fract(y*.1030).xxyy,third=fract(x*.0973).xyxy;
      vec4 offset=east*(south+33.33)+south*(third+33.33)+third*(east+33.33);
      vec4 values=fract(((east+offset)+(south+offset))*(third+offset));
      vec2 rows=mix(values.xz,values.yw,part.x);
      return mix(rows.x,rows.y,part.y);
    }
    #ifdef WALL_COUNT
      // Trace upwind along the incoming drop's trajectory to the local roof.
      float rainExposure(vec3 position,vec3 rainfall){
        if(dot(rainEntrance.zw,rainEntrance.zw)<.5)return 1.;
        vec2 slope=rainfall.xz/rainfall.y;
        vec2 across=vec2(-rainEntrance.w,rainEntrance.z);
        #ifdef MONACO_TUNNEL
          float rise=7.74;
        #elif defined(SUZUKA_CROSSING)
          float grade=crossingDeck.z;
          float level=wallFrame.z+grade*dot(position.xz-crossingDeck.xy,across);
          float rise=(level-position.y)/max(.1,1.-grade*dot(slope,across));
        #elif defined(ARCH_BRIDGE)
          // Intersect the upwind trajectory with the semicircular canopy.
          // The vertical clearance alone puts the rain edge too far downwind.
          vec2 base=vec2(dot(position.xz-rainEntrance.xy,across),position.y-wallFrame.z);
          vec2 ray=vec2(dot(slope,across),1.);
          float speed=dot(ray,ray),along=dot(base,ray);
          float disc=along*along-speed*(dot(base,base)-wallFrame.w*wallFrame.w);
          if(wallFrame.w>0.&&disc<=0.)return 1.;
          float rise=(sqrt(max(0.,disc))-along)/speed;
        #else
          float rise=wallFrame.z-position.y;
        #endif
        // Standalone tracks can provide portal planes without deck geometry.
        #ifndef MONACO_TUNNEL
        if(wallFrame.w<=0.){
          float start=dot(position.xz-rainEntrance.xy,rainEntrance.zw);
          float end=dot(rainExit.xy-position.xz,rainExit.zw);
          return 1.-smoothstep(-.85,.85,min(start,end));
        }
        #endif
        if(rise<=0.)return 1.;
        vec2 impact=position.xz+rise*slope;
        float entry=dot(impact-rainEntrance.xy,rainEntrance.zw);
        #ifdef SUZUKA_CROSSING
          float remaining=2.*crossingDeck.w-entry;
        #else
          float remaining=dot(rainExit.xy-impact,rainExit.zw);
        #endif
        float clearance=min(entry,remaining);
        #ifdef MONACO_TUNNEL
          return 1.-smoothstep(-1.,4.,clearance);
        #elif defined(ARCH_BRIDGE)
          clearance=min(clearance,wallFrame.w*${Math.sin(Math.PI*12/35)}-abs(dot(impact-rainEntrance.xy,across)));
        #else
          clearance=min(clearance,wallFrame.w-abs(dot(impact-rainEntrance.xy,across)));
        #endif
        #ifdef SHEARES_BRIDGE
          clearance=min(clearance,.5*abs(entry-remaining)-.605);
        #elif defined(MIAMI_TURNPIKE)
          clearance=min(clearance,.5*abs(entry-remaining)-.88);
        #endif
        return 1.-smoothstep(-.85,.85,clearance);
      }
    #endif
    vec2 rainRing(vec3 position,float footprint,vec3 normal){
      vec2 point=position.xz;
      float exposure=1.;
      vec2 grid=point*2.7;
      vec2 cell=floor(grid);
      float clock=rainClock+hash(cell);
      float age=fract(clock);
      if(age>=.92)return vec2(0.);
      vec2 seed=cell+mod(floor(clock),256.)*vec2(1.31,3.73);
      vec2 center=.30+.40*vec2(hash(seed+9.),hash(seed.yx-13.));
      vec2 radial=fract(grid)-center;
      float gain=smoothstep(.0,.08,age)*(1.-smoothstep(.28,.92,age));
      gain*=1.-smoothstep(.235,.3,length(radial));
      if(gain<=0.)return vec2(0.);
      float fallBand=floor(hash(seed+31.)*128.)/127.;
      vec3 rainfall=vec3(${rainfallWind.east}+.63*(fallBand-.5),-6.5-2.31*fallBand,${rainfallWind.south});
      #ifdef WALL_COUNT
        // A single sample at the impact point controls the entire ring.
        float centerHeight=dot(radial,normal.xz)/normal.y;
        vec3 impact=position+vec3(-radial.x,centerHeight,-radial.y)/2.7;
        exposure=rainExposure(impact,rainfall);
        if(exposure<=0.)return vec2(0.);
      #endif
      vec2 drift=(rainfall-normal*dot(rainfall,normal)).xz;
      vec2 offset=radial-drift*(.012*age);
      float rise=dot(offset,normal.xz)/normal.y;
      float radius=sqrt(dot(offset,offset)+rise*rise);
      float phase=(radius-age*.26)*23.;
      float echo=phase+1.98;
      float band=phase*exp(-phase*phase)+.37*echo*exp(-echo*echo);
      return (offset+rise*normal.xz/normal.y)/max(radius,.01)*band*gain*exposure*(1.-smoothstep(.006,.028,footprint));
    }
    vec3 filterNeighbor(ivec2 texel,vec3 center,float reference,float tolerance){
      ivec2 bounded=clamp(texel,ivec2(0),textureSize(image,0)-1);
      vec4 neighbor=texelFetch(image,bounded,0);
      if(neighbor.a<=.68)return center;
      float difference=abs(depthAt(bounded)-reference);
      float weight=smoothstep(.68,.96,neighbor.a)*(1.-smoothstep(tolerance,tolerance*2.,difference));
      return mix(center,neighbor.rgb,weight);
    }
    #ifdef PRECISE_FILTER
      vec3 filterColumn(ivec2 texel,float blend,vec3 center,float reference,float tolerance){
        return mix(filterNeighbor(texel,center,reference,tolerance),
          filterNeighbor(texel+ivec2(0,1),center,reference,tolerance),blend);
      }
      // Two bilinear footprints on the same row share zero, one or both
      // columns. Keep both fractional weights even when the columns coincide.
      void filterPair(vec2 low,vec2 high,vec3 center,float reference,float tolerance,out vec3 left,out vec3 right){
        ivec2 first=ivec2(floor(low)),last=ivec2(floor(high));
        vec2 blend=fract(low);
        vec3 a=filterColumn(first,blend.y,center,reference,tolerance);
        vec3 b=filterColumn(first+ivec2(1,0),blend.y,center,reference,tolerance);
        left=mix(a,b,blend.x);
        if(last.x!=first.x){
          if(last.x==first.x+1)a=b;
          else a=filterColumn(last,blend.y,center,reference,tolerance);
          b=filterColumn(last+ivec2(1,0),blend.y,center,reference,tolerance);
        }
        right=mix(a,b,fract(high.x));
      }
    #endif
    vec3 reflectionTap(vec2 uv,vec3 center,float reference,float tolerance){
      vec2 sampleCoord=uv*vec2(textureSize(image,0));
      #ifdef FAST_FILTER
        return filterNeighbor(ivec2(floor(sampleCoord)),center,reference,tolerance);
      #else
        // Continuous subpixel weights prevent the reflection from jumping as
        // a moving highlight crosses the old nearest-neighbour threshold.
        sampleCoord.y-=.5;
        #ifdef PRECISE_FILTER
          sampleCoord.x-=.5;
        #endif
        ivec2 texel=ivec2(floor(sampleCoord));
        vec2 blend=fract(sampleCoord);
        #ifdef PRECISE_FILTER
          vec3 left=filterColumn(texel,blend.y,center,reference,tolerance);
          vec3 right=filterColumn(texel+ivec2(1,0),blend.y,center,reference,tolerance);
          return mix(left,right,blend.x);
        #else
          return mix(filterNeighbor(texel,center,reference,tolerance),
            filterNeighbor(texel+ivec2(0,1),center,reference,tolerance),blend.y);
        #endif
      #endif
    }
    vec3 sampleReflection(vec2 uv,vec3 center,float hitDepth,float travel,float water,float grazing){
      float cone=wetCone(water);
      float projected=projection[1][1]*.5*travel/max(.25,-hitDepth);
      float extent=clamp(projected*cone*.4,pixelSize.y*.24,.013);
      vec2 spread=extent*vec2((pixelSize.x/pixelSize.y)*mix(.68,.36,grazing),1.+.46*grazing);
      float tolerance=.045-.012*hitDepth;
      // All quality tiers share this fallback. Keep the high-frequency
      // centre and the dominant vertical lobe when the GPU is under load.
      // Use fractional rows at intermediate pressure to avoid lamp popping.
      if(tracePressure>=2.){
        vec2 sampleCoord=uv*vec2(textureSize(image,0));
        float radius=spread.y/pixelSize.y;
        int column=int(floor(sampleCoord.x));
        vec2 rows=sampleCoord.y+vec2(-radius,radius);
        vec2 taps=rows-(tracePressure<3.?.5:0.);
        ivec2 lower=ivec2(column,int(floor(taps.x))),upper=ivec2(column,int(floor(taps.y)));
        vec3 low=filterNeighbor(lower,center,hitDepth,tolerance);
        vec3 high=filterNeighbor(upper,center,hitDepth,tolerance);
        if(tracePressure<3.){
          low=mix(low,filterNeighbor(lower+ivec2(0,1),center,hitDepth,tolerance),fract(taps.x));
          high=mix(high,filterNeighbor(upper+ivec2(0,1),center,hitDepth,tolerance),fract(taps.y));
        }
        return mix(center,(low+high)*.5,mix(.61,.36,water)*smoothstep(.16,.78,radius));
      }
      #ifdef PRECISE_FILTER
        vec2 dimensions=vec2(textureSize(image,0));
        // Keep the reflected highlight locked to its subpixel position.
        // A subpixel cone fits in this core, so omit the four spread taps.
        vec2 samplePosition=uv*dimensions;
        ivec2 cell=ivec2(samplePosition);
        vec2 delta=fract(samplePosition)-.5;
        ivec2 side=ivec2(sign(delta));
        vec3 sideX=filterNeighbor(cell+ivec2(side.x,0),center,hitDepth,tolerance);
        vec3 sideY=filterNeighbor(cell+ivec2(0,side.y),center,hitDepth,tolerance);
        vec3 corner=filterNeighbor(cell+side,center,hitDepth,tolerance);
        vec3 core=mix(mix(center,sideX,abs(delta.x)),mix(sideY,corner,abs(delta.x)),abs(delta.y));
        if(spread.y<=.5*pixelSize.y)return core;
        center=core;
        vec2 low=(uv-spread)*dimensions-.5,high=(uv+spread)*dimensions-.5;
        vec3 lowerLeft,lowerRight,upperLeft,upperRight;
        // Within one bilinear cell, averaging the two vertical taps is
        // exactly the same interpolation at their midpoint.
        bool sameRow=floor(low.y)==floor(high.y);
        if(sameRow)low.y=(low.y+high.y)*.5;
        filterPair(low,vec2(high.x,low.y),center,hitDepth,tolerance,lowerLeft,lowerRight);
        if(sameRow){
          upperLeft=lowerLeft;upperRight=lowerRight;
        }else{
          filterPair(vec2(low.x,high.y),high,center,hitDepth,tolerance,upperLeft,upperRight);
        }
        vec3 outer=upperRight+lowerLeft+lowerRight+upperLeft;
      #else
        vec2 diagonal=vec2(spread.x,-spread.y);
        vec3 outer=reflectionTap(uv+spread,center,hitDepth,tolerance)+reflectionTap(uv-spread,center,hitDepth,tolerance)
          +reflectionTap(uv+diagonal,center,hitDepth,tolerance)+reflectionTap(uv-diagonal,center,hitDepth,tolerance);
      #endif
      float weight=mix(.78,.49,water);
      #ifdef PRECISE_FILTER
        weight*=smoothstep(.5,1.15,spread.y/pixelSize.y);
      #endif
      if(strideRatio<1.2&&tracePressure<1.&&extent>pixelSize.y){
        vec2 inner=vec2(0.,spread.y*.38);
        vec3 middle=reflectionTap(uv+inner,center,hitDepth,tolerance)+reflectionTap(uv-inner,center,hitDepth,tolerance);
        outer=mix(outer,middle*2.,.61*smoothstep(1.,2.5,extent/pixelSize.y));
      }
      return mix(center,outer*.25,weight);
    }
    // Reciprocal depth is affine on a triangle. Differentiate it before
    // unprojection to avoid subtracting two large view-space coordinates.
    // The baseline grows with screen height, not with the camera's speed.
    vec3 roadTangent(vec2 anchor,vec3 origin,vec3 tangent,vec2 stepUV,float scale,float radius){
      if(projection[2][3]==0.)return tangent;
      vec2 offset=stepUV*radius;
      if(any(lessThan(min(anchor,1.-anchor),offset)))return tangent;
      float a=textureLod(depth,anchor-offset,0.).r,b=textureLod(depth,anchor+offset,0.).r;
      float dq=(b-a)*inverseDepth.y*(scale/radius);
      vec3 fit=origin.z*(origin*dq-vec3(2.*stepUV*inverseScreen.xy*scale,0.));
      float leftQ=(2.*a-1.)*inverseDepth.y+inverseDepth.w;
      float diff=(1.+origin.z*leftQ)*origin.z*(scale/radius)+fit.z;
      float error=max(abs(fit.z-tangent.z),abs(diff));
      float confidence=1.-smoothstep(.08,.32,error/max(.003,length(tangent)));
      return mix(tangent,fit,confidence);
    }
    #ifdef MONACO_TUNNEL
      void ceilingReflection(vec3 origin,vec3 ray,vec3 base,float strength,inout float nearest,inout vec3 background){
        if(ray.y<.18||firstStation<1520.||firstStation>1815.)return;
        vec3 first=(wallSegments[0].xyz+wallSegments[WALL_COUNT+1].xyz)*.5;
        vec2 across=normalize(wallSegments[WALL_COUNT+1].xz-wallSegments[0].xz);
        for(int section=1;section<=WALL_COUNT;section++){
          vec3 left=wallSegments[section].xyz,right=wallSegments[section+WALL_COUNT+1].xyz;
          vec3 second=(left+right)*.5;
          vec3 axis=second-first;
          vec2 stationAxis=axis.xz/max(dot(axis.xz,axis.xz),.001);
          float offset=dot(origin.xz-first.xz,stationAxis);
          float rate=dot(ray.xz,stationAxis);
          float travel=(first.y+7.07+axis.y*offset-origin.y)/max(.001,ray.y-axis.y*rate);
          float fraction=offset+rate*travel;
          vec2 nextAcross=normalize(right.xz-left.xz);
          if(fraction>-.3&&fraction<1.3&&travel>.02&&travel<nearest){
            vec2 hit=origin.xz+ray.xz*travel;
            float startSide=dot(hit-first.xz,vec2(across.y,-across.x));
            float endSide=dot(hit-second.xz,vec2(nextAcross.y,-nextAcross.x));
            fraction=startSide/max(.001,startSide-endSide);
            float station=firstStation+(float(section-1)+fraction)*2.*wallStep;
            vec2 shift=hit-mix(first.xz,second.xz,fraction);
            float lateral=abs(abs(dot(shift,mix(across,nextAcross,fraction)))-4.71);
            float softness=mix(.065,.185,smoothstep(6.,26.,travel));
            float lamp=1.-smoothstep(.185-softness,.185+softness,lateral);
            lamp*=1.-smoothstep(2.35-softness,2.35+softness,abs(mod(station-1575.,6.)-3.));
            if(lamp>0.&&fraction>=0.&&fraction<=1.&&station>1575.&&station<1815.){
              float edge=float(section-1)+fraction;
              float fade=smoothstep(0.,1.,min(edge,float(WALL_COUNT)-edge))*(1.-smoothstep(17.,26.,travel));
              background=mix(base,vec3(1.,.907,.68),lamp*strength*fade);
              nearest=travel;
            }
          }
          first=second;across=nextAcross;
        }
      }
    #endif
    #ifdef WALL_COUNT
      #ifdef RIBBED_DECK
      void slabFace(float row,float slope,float extent,float gap,float thickness,float blur,inout float rise,inout float edge,inout vec3 panel){
        if(edge>=0.)return;
        float position=(row+slope*rise)*(slope<0.?-1.:1.);
        float distance=position< -extent?-extent-position:gap-position;
        if(distance<=0.)return;
        float reach=abs(slope)*thickness;
        if(distance>reach+blur)return;
        edge=max(edge,reach-distance);
        rise+=min(thickness,distance/max(.00001,abs(slope)));
        panel*=mix(1.,.61,smoothstep(0.,blur,distance));
      }
      void girderRow(float offset,float slope,float pitch,float count,float width,float bottom,float top,float blur,float tone,inout vec3 contact){
        float speed=max(abs(slope),.00001);
        float start=(offset+slope*bottom)*(slope<0.?-1.:1.);
        float center=clamp(ceil((start-width)/pitch),-count,count)*pitch;
        float reach=speed*(top-bottom);
        float edge=min(center+width-start,start+reach-center+width);
        if(edge<=-blur)return;
        float advance=max(0.,center-width-start);
        float rise=bottom+min(top-bottom,advance/speed);
        if(rise>contact.x)return;
        float shade=mix(1.,.61,smoothstep(-blur,blur,center-width-start));
        contact=vec3(rise,edge,tone*shade);
      }
      #endif
      #ifdef SHEARES_BRIDGE
      void boxFlank(float offset,float slope,float blur,inout vec3 contact){
        mat2 local=mat2(cos(.29),-sin(.29),sin(.29),cos(.29));
        vec2 origin=local*vec2(offset,-1.22);
        vec2 ray=local*vec2(slope,1.);
        vec2 inverse=mix(vec2(-1.),vec2(1.),step(vec2(0.),ray))/max(abs(ray),vec2(.00001));
        vec2 interval=-origin*inverse,radius=vec2(.44,1.21)*abs(inverse);
        vec2 start=interval-radius,end=interval+radius;
        float rise=max(0.,max(start.x,start.y));
        if(rise>contact.x)return;
        float edge=min((end.x-rise)*max(.00001,abs(ray.x)),(end.y-rise)*max(.00001,abs(ray.y)));
        if(edge<=-blur)return;
        contact=vec3(rise,edge,start.x>start.y?.95:1.4);
      }
      #endif
      #if defined(MONZA_BANKING) || (!defined(RIBBED_DECK) && !defined(ARCH_BRIDGE))
      vec3 footbridgeHit(float row,float slope,float spread){
        vec3 contact=vec3(2.755,1.75-abs(row+slope*2.755),1.75);
        float speed=max(abs(slope),.00001);
        float start=row*(slope<0.?-1.:1.);
        float edge=min(1.54-start,start+speed*.71+1.54);
        if(edge> -spread){
          float rise=clamp((-1.54-start)/speed,0.,.71);
          return vec3(rise,max(edge,contact.y),mix(1.,.67,smoothstep(-spread,spread,-1.54-start)));
        }
        float face=(row+1.38)*(slope<0.?-1.:1.);
        edge=min(.09-face-speed*.66,face+speed*2.61+.09);
        if(edge> -spread)contact=vec3(clamp((-.09-face)/speed,.66,2.61),max(edge,contact.y),.62);
        return contact;
      }
      #endif
      void bridgeReflection(vec3 origin,vec3 ray,vec3 base,float strength,float water,inout float nearest,inout vec3 background,inout float exposure){
        if(wallFrame.w<=0.||ray.y<.075)return;
        vec2 across=vec2(-rainEntrance.w,rainEntrance.z);
        #ifdef SUZUKA_CROSSING
        float grade=crossingDeck.z;
        float pitchScale=inversesqrt(1.+grade*grade);
        float height=(origin.y-wallFrame.z-grade*dot(origin.xz-crossingDeck.xy,across))*pitchScale;
        float climb=(ray.y-grade*dot(ray.xz,across))*pitchScale;
        float travel=(-2.155-height)/climb;
        #elif defined(ARCH_BRIDGE)
        vec2 offset=vec2(dot(origin.xz-rainEntrance.xy,across),origin.y-wallFrame.z);
        vec2 direction=vec2(dot(ray.xz,across),ray.y);
        float speed=dot(direction,direction);
        float along=dot(offset,direction);
        float determinant=along*along-speed*(dot(offset,offset)-wallFrame.w*wallFrame.w);
        if(determinant<=0.)return;
        float travel=(sqrt(determinant)-along)/speed;
        if(offset.y+travel*ray.y<.474*wallFrame.w)return;
        #else
        float travel=(wallFrame.z-origin.y)/ray.y;
        #endif
        if(travel<.025||travel>=nearest)return;
        vec2 hit=origin.xz+ray.xz*travel;
        float lateral=dot(hit-rainEntrance.xy,across);
        float spread=.028+travel*(.003+.009*(1.-water));
        #ifdef SUZUKA_CROSSING
        float span=2.*crossingDeck.w;
        float edge=0.;
        #else
        float forward=dot(hit-rainEntrance.xy,rainEntrance.zw);
        float remaining=dot(rainExit.xy-hit,rainExit.zw);
        float edge=min(min(forward,remaining),wallFrame.w-abs(lateral));
        float span=forward+remaining;
        #endif
        #ifdef RIBBED_DECK
        #ifdef SUZUKA_CROSSING
        float row=dot(hit-crossingDeck.xy,rainEntrance.zw);
        float slope=dot(ray.xz,rainEntrance.zw)/climb;
        #else
        float row=forward-.5*span;
        float slope=dot(ray.xz,rainEntrance.zw)/ray.y;
        float climb=ray.y;
        #endif
        #ifdef MONTEREY_BRIDGE
        const float maxRise=3.42,overhang=.3;
        #elif defined(GLEN_BRIDGE)
        const float maxRise=4.822,overhang=.16;
        #elif defined(SHEARES_BRIDGE)
        const float maxRise=2.795,overhang=0.;
        #else
        const float maxRise=2.755,overhang=0.;
        #endif
        float farRow=row+slope*min(maxRise,(nearest-travel)*climb);
        if(min(row,farRow)>.5*span+spread+overhang||max(row,farRow)<-.5*span-spread-overhang)return;
        vec3 contact=vec3(maxRise+1.,-1.,0.);
        #ifdef MONZA_BANKING
        float slabRise=0.;
        float deckEdge=1.54-abs(row);
        vec3 panel=vec3(.055,.063,.069),beam=vec3(.049,.047,.041);
        if(span>14.8){
          float grade=tan(.046);
          float slopeScale=1.-grade*slope;
          slabRise=(1.045-.465/cos(.046)+grade*row)/slopeScale;
          deckEdge=7.255-abs((row+slope*slabRise)/cos(.046)-.465*grade);
          girderRow(row,slope,1.66,4.,.335,0.,.65,spread,1.,contact);
          panel=vec3(.079,.075,.069);
        }else{
          vec3 crossing=footbridgeHit(row,slope,spread);
          slabRise=crossing.x;
          deckEdge=crossing.y;
          panel*=crossing.z;
        }
        #elif defined(SUZUKA_CROSSING)
        float slabRise=1.395;
        float spacing=(crossingDeck.w-.48)*.25;
        float deckLength=(dot(hit-crossingDeck.xy,across)+grade*(origin.y+ray.y*travel-wallFrame.z))*pitchScale;
        float deckRate=(dot(ray.xz,across)+grade*ray.y)*pitchScale/climb;
        girderRow(row,slope,spacing,4.,.069,0.,slabRise,spread,.75,contact);
        girderRow(row,slope,spacing,4.,.255,.0065,.0955,spread,1.,contact);
        girderRow(row,slope,spacing,4.,.255,1.2915,1.3805,spread,1.,contact);
        contact.y=min(contact.y,wallFrame.w-abs(deckLength+deckRate*contact.x));
        if(contact.y< -spread)contact.x=maxRise+1.;
        vec2 local=vec2(row,deckLength),velocity=vec2(slope,deckRate);
        vec2 inverse=mix(vec2(-1.),vec2(1.),step(vec2(0.),velocity))/max(abs(velocity),vec2(.00001));
        vec2 interval=-local*inverse,radius=vec2(crossingDeck.w,wallFrame.w+3.)*abs(inverse);
        vec2 start=interval-radius,end=interval+radius;
        slabRise=max(slabRise,max(start.x,start.y));
        float deckEdge=min(min(end.x-slabRise,end.y-slabRise),1.955-slabRise);
        if(deckEdge< -spread)slabRise=maxRise+1.;
        vec3 panel=vec3(.065,.069,.064),beam=vec3(.042,.067,.058);
        if(slabRise>1.395)panel*=.74;
        #elif defined(MONTEREY_BRIDGE)
        bool paddock=abs(span-3.92)<.02,road=span>5.;
        float halfSpan=.5*span;
        float slabRise=paddock?.2975:.47;
        vec3 panel=road?vec3(.139,.129,.113):vec3(.153,.168,.161);
        vec3 beam=paddock?vec3(.04,.065,.091):vec3(.051,.06,.067);
        float crossSlope=dot(ray.xz,across)/climb;
        float start=(paddock?0.:.175),limit=paddock?1.905:halfSpan;
        float signRay=slope<0.?-1.:1.,speed=max(abs(slope),.00001);
        float bottom=max(start,(-limit-row*signRay)/speed);
        float top=min(slabRise,(limit-row*signRay)/speed);
        if(bottom<top){
          if(paddock)girderRow(lateral-2.1,crossSlope,4.09,4.,.14,bottom,top,spread,.69,contact);
          else girderRow(lateral,crossSlope,2.*wallFrame.w/15.,7.,.083,bottom,top,spread,.72,contact);
        }
        for(int side=0;side<2;side++){
          float flank=row+(side==0?1.:-1.)*(paddock?1.88:halfSpan);
          if(paddock){
            girderRow(flank,slope,1.,0.,.1215,.2175,.3975,spread,2.19,contact);
            girderRow(flank,slope,1.,0.,.095,.7025,2.9925,spread,1.,contact);
            girderRow(flank,slope,1.,0.,.1215,2.975,3.14,spread,2.19,contact);
          }else{
            girderRow(flank,slope,1.,0.,.125,0.,.54,spread,1.,contact);
            girderRow(flank,slope,1.,0.,.12,.905,1.775,spread,1.81,contact);
            if(!road)girderRow(flank,slope,1.,0.,.11,3.26,3.42,spread,1.,contact);
          }
        }
        if(!paddock)girderRow(row+halfSpan+.18,slope,1.,0.,.105,road?.68:.75,road?2.2:3.07,spread,road?.82:2.87,contact);
        float deckEdge=halfSpan-abs(row+slope*slabRise);
        slabFace(row,slope,halfSpan,0.,paddock?.48:.42,spread,slabRise,deckEdge,panel);
        if(deckEdge< -spread)slabRise=maxRise+1.;
        if(contact.x>slabRise)contact.y=-1.;
        #elif defined(GLEN_BRIDGE)
        bool truss=span<5.;
        float slabRise=truss?.265:.642;
        vec3 panel=truss?vec3(.149,.15,.147):vec3(.024,.065,.138);
        vec3 beam=truss?vec3(.025,.069,.129):vec3(.077,.092,.109);
        if(truss){
          float crossSlope=dot(ray.xz,across)/climb;
          float direction=slope<0.?-1.:1.,speed=max(abs(slope),.00001);
          float bottom=max(0.,(-1.79-row*direction)/speed);
          float top=min(slabRise,(1.79-row*direction)/speed);
          if(bottom<top)girderRow(lateral,crossSlope,56.1/18.,9.,.092,bottom,top,spread,1.,contact);
          for(int index=0;index<2;index++){
            float side=index==0?-1.:1.;
            girderRow(row+side*1.69,slope,1.,0.,.105,.06,.32,spread,1.,contact);
            girderRow(row+side*1.69,slope,1.,0.,.105,3.3,3.56,spread,1.65,contact);
            vec3 signHit=contact;
            girderRow(row+side*1.9,slope,1.,0.,.05,.275,2.005,spread,1.24,signHit);
            if(abs(lateral+crossSlope*signHit.x)<15.5833)contact=signHit;
          }
        }else{
          girderRow(row,slope,2.87,1.,.17,0.,.164,spread,1.,contact);
          girderRow(row,slope,1.,0.,3.17,.642,1.982,spread,.84,contact);
          girderRow(row,slope,1.,0.,3.025,2.027,4.497,spread,1.84,contact);
          girderRow(row,slope,1.,0.,3.675,4.482,4.822,spread,3.31,contact);
        }
        float deckEdge=(truss?1.8:3.17)-abs(row+slope*slabRise);
        if(truss)slabFace(row,slope,1.8,0.,.27,spread,slabRise,deckEdge,panel);
        if(deckEdge< -spread)slabRise=maxRise+1.;
        if(contact.x>=slabRise)contact.y=-1.;
        #elif defined(QUEBEC_BRIDGE)
        float slabRise=.775;
        girderRow(row,slope,1.71,4.,.29,0.,slabRise,spread,1.,contact);
        float deckEdge=7.45-abs(row+slope*slabRise);
        vec3 panel=vec3(.095,.104,.115),beam=vec3(.03,.042,.057);
        slabFace(row,slope,7.45,0.,.88,spread,slabRise,deckEdge,panel);
        #elif defined(SHANGHAI_GALLERY)
        float slabRise=2.045;
        float spanHalf=wallFrame.w-3.5;
        float crossSlope=dot(ray.xz,across)/ray.y;
        if(abs(lateral)<spanHalf){
          for(int side=0;side<2;side++){
            float signSide=side==0?-1.:1.;
            girderRow(row+signSide*10.22,slope,1.,0.,.205,0.,.22,spread,1.,contact);
            girderRow(row+signSide*9.77,slope,1.,0.,.34,.005,1.935,spread,.47,contact);
            girderRow(row+signSide*8.71,slope,1.,0.,.36,1.2025,1.3175,spread,1.,contact);
            girderRow(row+signSide*8.71,slope,1.,0.,.12,1.305,1.795,spread,.43,contact);
          }
          girderRow(row,slope,4.36,1.,.36,1.2025,1.3175,spread,1.,contact);
          girderRow(row,slope,4.36,1.,.12,1.305,1.795,spread,.43,contact);
        }
        if(abs(row+slope*1.595)<10.215)girderRow(lateral,crossSlope,spanHalf/14.,15.,.081,1.595,slabRise,spread,.22,contact);
        float deckEdge=10.76-abs(row+slope*slabRise);
        vec3 panel=vec3(.16,.18,.2),beam=vec3(.24,.26,.275);
        slabFace(row,slope,10.76,0.,.59,spread,slabRise,deckEdge,panel);
        #elif defined(MARINA_BRIDGE)
        float slabRise=.065;
        if(abs(lateral)<wallFrame.w-.5)girderRow(row,slope,1.36,4.,.125,0.,slabRise,spread,1.,contact);
        float deckEdge=6.7-abs(row+slope*slabRise);
        vec3 panel=vec3(.21,.224,.252),beam=vec3(.046,.057,.079);
        slabFace(row,slope,6.7,0.,.42,spread,slabRise,deckEdge,panel);
        #elif defined(SHEARES_BRIDGE)
        float slabRise=2.305;
        for(int side=0;side<2;side++){
          float offset=row+(side==0?-8.96:8.96);
          girderRow(offset,slope,1.,0.,5.265,0.,slabRise,spread,1.,contact);
          boxFlank(offset-5.65,slope,spread,contact);
          boxFlank(-offset-5.65,-slope,spread,contact);
        }
        float deckEdge=8.355-abs(abs(row+slope*slabRise)-8.96);
        vec3 panel=vec3(.148,.143,.132),beam=vec3(.086,.082,.073);
        slabFace(row,slope,17.315,.605,.49,spread,slabRise,deckEdge,panel);
        #else
        float slabRise=1.265;
        for(int side=0;side<2;side++){
          float offset=row+(side==0?-10.74:10.74);
          girderRow(offset,slope,2.87,3.,.62,0.,.28,spread,1.,contact);
          girderRow(offset,slope,2.87,3.,.245,.28,slabRise,spread,.59,contact);
          girderRow(offset,slope,2.87,3.,.74,.97,1.25,spread,1.18,contact);
        }
        float deckEdge=9.86-abs(abs(row+slope*slabRise)-10.74);
        vec3 panel=vec3(.085,.082,.073),beam=vec3(.134,.134,.118);
        slabFace(row,slope,20.6,.88,1.03,spread,slabRise,deckEdge,panel);
        #endif
        float rise=min(contact.x,slabRise);
        travel+=rise/climb;
        if(travel>=nearest)return;
        #ifdef SUZUKA_CROSSING
        edge=max(deckEdge,contact.y);
        #else
        lateral+=rise*dot(ray.xz,across)/climb;
        edge=min(max(deckEdge,contact.y),wallFrame.w-abs(lateral));
        #endif
        #elif !defined(ARCH_BRIDGE)
        float row=forward-.5*span;
        vec3 crossing=footbridgeHit(row,dot(ray.xz,rainEntrance.zw)/ray.y,spread);
        float lift=crossing.x/ray.y;
        travel+=lift;
        if(travel>=nearest)return;
        lateral+=lift*dot(ray.xz,across);
        edge=min(crossing.y,wallFrame.w-abs(lateral));
        #endif
        if(edge< -spread||travel<.025)return;
        vec3 underside=vec3(.055,.063,.069);
        #ifdef ARCH_BRIDGE
        float trim=1.-smoothstep(.038,.038+spread,abs(abs(forward-3.)-2.51));
        underside=mix(vec3(.014,.017,.019),vec3(.085,.099,.111),trim);
        #elif defined(RIBBED_DECK)
        underside=mix(panel,beam*contact.z,smoothstep(-spread,spread,contact.y));
        #ifdef SHEARES_BRIDGE
        float seam=abs(fract(lateral/7.+.5)-.5)*7.;
        if(rise==0.)underside*=1.-.33*(1.-smoothstep(.016,.016+spread,seam));
        #endif
        #else
        underside*=crossing.z;
        #endif
        float mask=smoothstep(-spread,spread,edge)*(1.-smoothstep(18.,26.,travel));
        background=mix(base,underside,strength*.73*mask);
        exposure*=1.-mask;
        nearest=travel;
      }
      vec2 wallBend(int slot){
        float code=wallBends[slot/4][slot%4];
        return (vec2(mod(code,4096.),floor(code/4096.))-2048.)/1024.;
      }
      void crestLimit(vec3 left,vec3 right,vec3 origin,vec3 ray,vec2 perpendicular,float horizontalScale,inout vec2 previous,inout float nearest){
        float nearSide=dot(left.xz-origin.xz,perpendicular);
        float farSide=dot(right.xz-origin.xz,perpendicular);
        if(nearSide*farSide>=0.){previous.x=-1.;return;}
        vec3 pavement=mix(left,right,nearSide/(nearSide-farSide));
        float travel=dot(pavement.xz-origin.xz,ray.xz)*horizontalScale;
        float clearance=origin.y+travel*ray.y-pavement.y+.035;
        vec2 current=vec2(travel,clearance);
        if(previous.x>.0&&travel>.0&&abs(previous.x-travel)<9.){
          vec2 start=previous.x<travel?previous:current;
          vec2 end=previous.x<travel?current:previous;
          if(start.y>=0.&&end.y<0.&&end.y> -2.465&&start.x<nearest){
            float contact=mix(start.x,end.x,start.y/(start.y-end.y));
            if(contact>.4)nearest=min(nearest,contact);
          }
        }
        if(travel>.4&&travel<nearest&&clearance<0.&&clearance> -2.465)nearest=travel;
        previous=current;
      }
    #endif
    vec3 geometricReflection(vec3 origin,vec3 ray,vec3 base,float strength,float limit,float water,vec3 surface,float edgeLight){
      float nearest=min(limit,26.);
      float initialLimit=nearest;
      vec3 background=base;
      vec4 meshLayer=vec4(0.);
      float meshDistance=26.;
      vec4 rearLayer=vec4(0.);
      float rearDistance=26.;
      vec3 worldRay=mat3(toWorld)*ray;
      // A grazing hit fading through the screen border still has a valid
      // background. A crest (edgeLight = 0) remains a hard occluder.
      float exposure=max(step(26.,nearest),edgeLight);
      #if defined(WALL_COUNT) || defined(ROAD_CAPTURE)
        vec3 worldOrigin=(toWorld*vec4(origin,1.)).xyz;
      #endif
      #ifdef WALL_COUNT
        vec2 perpendicular=vec2(-worldRay.z,worldRay.x);
        float horizontalScale=1./max(.00001,dot(worldRay.xz,worldRay.xz));
        vec3 leftCenter=wallSegments[WALL_COUNT/2].xyz;
        vec2 across=wallSegments[WALL_COUNT+1+WALL_COUNT/2].xz-leftCenter.xz;
        bool intersectsRoad=true;
        bool checkCrests=worldRay.y<.38;
        #if !defined(SUZUKA_WALL) && !defined(GLEN_BRIDGE)
          // Both fences and every connecting crest lie in this longitudinal
          // interval. Keep bridge and probe lookups independent of the strip.
          vec2 forward=vec2(-across.y,across.x);
          float along=dot(worldOrigin.xz-leftCenter.xz,forward);
          float endAlong=along+dot(worldRay.xz,forward)*nearest;
          float reach=wallSegments[2*WALL_COUNT+1].w;
          intersectsRoad=horizontalScale>=99999.||(min(along,endAlong)<=reach&&max(along,endAlong)>=-reach);
          // A ray above the highest local pavement point for the entire
          // interval cannot be occluded by any intermediate crest.
          float lowest=worldOrigin.y+min(0.,worldRay.y)*nearest;
          checkCrests=checkCrests&&intersectsRoad&&lowest+.035<wallSegments[WALL_COUNT].w;
        #endif
        if(checkCrests){
          vec2 previous=vec2(-1.);
          for(int section=0;section<WALL_COUNT;section++){
            vec4 left=wallSegments[section],right=wallSegments[section+WALL_COUNT+1];
            if(section>0)crestLimit(left.xyz,right.xyz,worldOrigin,worldRay,perpendicular,horizontalScale,previous,nearest);
            if(max(abs(left.w),abs(right.w))>.012){
              vec3 middleLeft=(left.xyz+wallSegments[section+1].xyz)*.5;
              vec3 middleRight=(right.xyz+wallSegments[section+WALL_COUNT+2].xyz)*.5;
              middleLeft.xz+=wallBend(section);middleRight.xz+=wallBend(section+WALL_COUNT);
              middleLeft.y+=left.w;middleRight.y+=right.w;
              crestLimit(middleLeft,middleRight,worldOrigin,worldRay,perpendicular,horizontalScale,previous,nearest);
            }
          }
        }
        exposure*=step(initialLimit,nearest);
        #ifdef MONACO_TUNNEL
          ceilingReflection(worldOrigin,worldRay,base,strength,nearest,background);
          exposure*=step(initialLimit,nearest);
        #else
          bridgeReflection(worldOrigin,worldRay,base,strength,water,nearest,background,exposure);
        #endif
        float openSky=exposure;
        // Each side is contained in a strip along the local road. Reject rays
        // that cannot enter it before testing individual curved fence panels.
        float lateral=dot(worldOrigin.xz-leftCenter.xz,across);
        float endLateral=lateral+dot(worldRay.xz,across)*min(nearest,18.);
        vec4 ranges=vec4(toWorld[0].w,toWorld[1].w,toWorld[2].w,toWorld[3].w);
        for(int side=0;side<2;side++){
          if(!intersectsRoad)break;
          vec2 bounds=side==0?ranges.xy:ranges.zw;
          if(horizontalScale<99999.&&(max(lateral,endLateral)<bounds.x||min(lateral,endLateral)>bounds.y))continue;
          int offset=side*(WALL_COUNT+1);
          vec4 first=wallSegments[offset];
          float start=dot(first.xz-worldOrigin.xz,perpendicular);
          for(int section=1;section<=WALL_COUNT;section++){
            vec4 second=wallSegments[offset+section];
            float end=dot(second.xz-worldOrigin.xz,perpendicular);
            float chord=(start+end)*.5;
            if(start*end>0.&&abs(chord)>2.83){first=second;start=end;continue;}
            vec2 bend=wallBend(side*WALL_COUNT+section-1);
            float mid=chord+dot(bend,perpendicular);
            bool enters=start*mid<=0.&&abs(start-mid)>.00001;
            bool leaves=mid*end<=0.&&abs(mid-end)>.00001;
            for(int halfIndex=0;halfIndex<2;halfIndex++){
              bool early=halfIndex==0;
              if(early ? !enters : !leaves)continue;
              float fraction=early ? .5*start/(start-mid) : .5+.5*mid/(mid-end);
              vec3 crossing=mix(first.xyz,second.xyz,fraction);
              crossing+=vec3(bend.x,first.w,bend.y)*(1.-abs(fraction*2.-1.));
              float stepOffset=(float(section-1)+fraction)*2.;
              float travel=dot(crossing.xz-worldOrigin.xz,worldRay.xz)*horizontalScale;
              float height=worldOrigin.y+travel*worldRay.y-crossing.y;
              float top=4.54;
              #ifdef SPEEDWAY_WALL
                if(side==0)top=.921;
              #elif defined(SUZUKA_WALL) || defined(GLEN_BRIDGE)
                int panel=(section-1)*2+halfIndex;
                int lowPanels=int(wallSegments[offset+WALL_COUNT].w);
                if((lowPanels&(1<<panel))!=0)top=1.02;
              #endif
              #ifdef MONACO_TUNNEL
                float station=firstStation+stepOffset*wallStep;
                bool tunnel=station>=1575.&&station<=1815.;
                if(tunnel)top=7.74;
              #endif
              if(travel>.02&&travel<min(nearest,18.)&&height>-.12&&height<top){
                vec2 tangent=(second.xz-first.xz)*.5+(early?bend:-bend);
                float facing=abs(dot(tangent,perpendicular))/max(.01,length(tangent));
                float fenceHeight=height,railDistance=travel;
                #ifdef MONACO_TUNNEL
                  if(tunnel&&side==0){
                    railDistance+=1.475/max(.01,facing);
                    fenceHeight+=(railDistance-travel)*worldRay.y;
                  }
                #endif
                #ifdef PANEL_LENGTH
                float station=firstStation+stepOffset*wallStep;
                float blur=.008+travel*(.002+.008*(1.-water));
                float joint=abs(fract(station/PANEL_LENGTH+.5)-.5)*PANEL_LENGTH;
                float seam=1.-smoothstep(.003,.033+blur,joint);
                float rub=abs(fenceHeight-.52+.07*sin(station*2.1));
                float streak=(1.-smoothstep(.013,.085+blur,rub))*(.5+.5*sin(station*.71));
                float grain=hash(vec2(floor(station/5.8),float(side)));
                float upright=1.-smoothstep(.03,.105+blur,abs(fract(stepOffset+.5)-.5)*wallStep);
                vec3 wall=vec3(.41,.425,.436)*(.92+.08*grain-.36*seam-.29*streak);
                #ifdef SPEEDWAY_WALL
                float cableGap=min(abs(fenceHeight-4.515),abs(fenceHeight-1.65-.69*clamp(floor((fenceHeight-1.65)/.69+.5),0.,3.)));
                float fence=smoothstep(1.244-blur,1.244+blur,fenceHeight);
                wall*=mix(.08,1.,smoothstep(.076-blur,.076+blur,fenceHeight));
                #else
                float cableGap=min(abs(fenceHeight-4.515),abs(fenceHeight-3.735));
                float fence=smoothstep(1.02-blur,1.02+blur,fenceHeight);
                #endif
                float beam=1.-smoothstep(.01,.042+blur,cableGap);
                wall=mix(wall,vec3(.038,.05,.064),fence);
                float opacity=mix(1.,.16+.84*max(upright,beam),fence);
                #else
                float rail=max(max(1.-smoothstep(.035,.082,abs(fenceHeight-.22)),1.-smoothstep(.035,.082,abs(fenceHeight-.514))),
                  max(1.-smoothstep(.035,.082,abs(fenceHeight-.808)),1.-smoothstep(.035,.082,abs(fenceHeight-.96))));
                float upright=1.-smoothstep(.03,.105,abs(fract(stepOffset+.5)-.5)*wallStep);
                float beam=1.-smoothstep(.015,.061,min(abs(fenceHeight-3.735),abs(fenceHeight-4.515)));
                float fence=smoothstep(.99,1.04,fenceHeight);
                float sheen=pow(clamp(1.-facing,0.,1.),3.);
                vec3 steel=RAIL_TONE+sheen*vec3(.19,.23,.26);
                #ifdef SUZUKA_WALL
                float segment=firstStation+(floor(stepOffset)+.5)*wallStep;
                if(side>0&&abs(segment-2568.)<1.501)steel=vec3(.69,.106,.0034);
                #endif
                vec3 wall=mix(vec3(.028,.032,.036),steel,rail);
                wall=mix(wall,vec3(.061,.072,.084),fence);
                float opacity=mix(1.,.18+.82*max(upright,beam),fence);
                #endif
                #ifdef MONACO_TUNNEL
                  if(tunnel){
                    float pillar=1.-smoothstep(.49,.65,abs(mod(station-1575.,6.)-3.));
                    float panel=1.-smoothstep(.23,.32,abs(height-1.22));
                    float cable=1.-smoothstep(.08,.15,abs(height-2.15));
                    vec3 stripe=mod(station-1575.,18.)<6.?vec3(.325,.02,.015):vec3(.38,.36,.32);
                    vec3 facade=mix(side==0?vec3(.213,.201,.175):vec3(.079,.08,.082),stripe,panel);
                    facade=mix(facade,vec3(.29,.052,.027),cable);
                    float solid=side==0?max(max(pillar,cable),max(panel,smoothstep(5.54,5.65,height))):1.;
                    opacity*=step(railDistance,nearest)*(1.-smoothstep(4.49,4.54,fenceHeight));
                    wall=mix(wall,facade,solid);
                    opacity=mix(opacity,1.,solid);
                    if(solid<=0.)travel=railDistance;
                  }
                #endif
                float edge=float(section-1)+fraction;
                float fade=smoothstep(0.,1.,min(edge,float(WALL_COUNT)-edge))*(1.-smoothstep(10.,18.,travel));
                if(travel<nearest&&opacity>0.&&opacity<.995&&fence>.99){
                  if(travel<meshDistance-.01){
                    rearDistance=meshDistance;
                    rearLayer=meshLayer;
                    meshDistance=travel;
                    meshLayer=vec4(mix(base,wall,strength*.62),fade*opacity);
                  }else if(travel>meshDistance+.01&&travel<rearDistance){
                    rearDistance=travel;
                    rearLayer=vec4(mix(base,wall,strength*.62),fade*opacity);
                  }
                }else if(travel<nearest&&opacity>0.){
                  background=mix(base,wall,strength*fade*opacity*.62);
                  exposure=openSky*(1.-fade*opacity);
                  nearest=travel;
                }
              }
            }
            first=second;start=end;
          }
        }
      #endif
      #ifdef ROAD_CAPTURE
        if(currentEye.w+priorEye.w>0.&&exposure>0.&&worldRay.y>.025){
          float level=.65+3.7*(1.-water)*(1.-water);
          vec4 local=environmentSample(localAfter,currentEye,worldOrigin,worldRay,level);
          if(priorEye.w>0.)local+=environmentSample(localBefore,priorEye,worldOrigin,worldRay,level);
          float visibility=smoothstep(.025,.17,worldRay.y);
          background+=(local.rgb-local.a*base)*(.68*strength*exposure*visibility);
          exposure*=1.-clamp(local.a*visibility,0.,1.);
        }
      #endif
      background+=strength*skyResidual(skyDome,skyFrame,worldRay,base,water,exposure);
      float cone=.012*(1.-water)*(1.-water);
      float obstacle=nearest;
      vec3 reflected=missingReflection(surface,ray,base,strength,obstacle,background,cone);
      if(rearDistance<obstacle)reflected=mix(reflected,rearLayer.rgb,rearLayer.w);
      if(meshDistance<obstacle)return mix(reflected,meshLayer.rgb,meshLayer.w);
      return reflected;
    }
    ${driveStrideGLSL}
    vec3 trace(vec3 surface,vec3 ray,vec3 base,float strength,float water,float bias,float grazing,vec3 pavementNormal){
      vec3 origin=surface+bias*pavementNormal;
      float start=bias;
      float stride=max(.052,bias);
      float maxStride=strideRatio<1.2?mix(14.,5.6,grazing):20.;
      float ratio=strideRatio+tracePressure*(strideRatio<1.2?.024:.032);
      int stepLimit=maxSteps-int(tracePressure*(strideRatio<1.2?4.:2.));
      float limit=26.,confidence=0.,edgeLight=0.;
      vec3 screenHit=base;
      vec2 surfaceUV=vec2(0.);
      float surfaceDepth=0.,surfaceTravel=0.;
      vec4 clipOrigin=projection*vec4(origin,1.);
      vec4 clipRay=projection*vec4(ray,0.);
      vec2 dimensions=vec2(textureSize(depth,0));
      #if !defined(FAST_FILTER) && !defined(REFLECTION_PASS)
        float density=wetSampling(clipOrigin,clipRay,dimensions,bias,stride,tracePressure);
        ratio-=.049*density;
        stepLimit+=int(ceil(9.*density));
      #endif
      for(int index=0;index<stepLimit;){
        // Project four sequential distances together, leaving the step math
        // and all five refinement samples in their original precision/order.
        vec4 strides=vec4(stride);
        strides.y=min(strides.x*ratio,maxStride);
        strides.z=min(strides.y*ratio,maxStride);
        strides.w=min(strides.z*ratio,maxStride);
        vec4 distances=vec4(start+stride);
        distances.y=distances.x+strides.y;
        distances.z=distances.y+strides.z;
        distances.w=distances.z+strides.w;
        vec4 w=clipOrigin.w+distances*clipRay.w;
        vec4 z=clipOrigin.z+distances*clipRay.z;
        vec4 divisor=2.*max(w,vec4(.000001));
        vec4 u=(clipOrigin.x+distances*clipRay.x)/divisor+.5;
        vec4 v=(clipOrigin.y+distances*clipRay.y)/divisor+.5;
        ivec4 x=ivec4(clamp(u*dimensions.x,vec4(0.),vec4(dimensions.x-1.)));
        ivec4 y=ivec4(clamp(v*dimensions.y,vec4(0.),vec4(dimensions.y-1.)));
        // Distant receivers project several coarse intervals onto one texel.
        // Broadcast the exact raw depth, preserving the four individual clip
        // tests and the earliest possible hit even at the viewport boundary.
        vec4 depths=vec4(texelFetch(depth,ivec2(x.x,y.x),0).r);
        if(any(notEqual(x.yzw,x.xxx))||any(notEqual(y.yzw,y.xxx))){
          depths.yzw=vec3(texelFetch(depth,ivec2(x.y,y.y),0).r,
            texelFetch(depth,ivec2(x.z,y.z),0).r,texelFetch(depth,ivec2(x.w,y.w),0).r);
        }
        depths=depths*2.-1.;
        // Compare against both bounds in homogeneous coordinates. Only a
        // surviving lane needs the reciprocal to recover linear view Z.
        vec4 gaps=z-depths*w;
        vec4 front=(depths*projection[2].w-projection[2].z)*(1.8*strides+.25)-gaps;
        vec4 inside=min(min(u,v),1.-max(u,v));
        vec4 margin=min(min(w,w-abs(z)),inside);
        vec4 candidate=min(gaps,front);
        // Stop at the first boundary or potential hit. If rejected, resume at
        // its immediate successor, including the remainder of the quartet.
        bvec4 stop=lessThanEqual(min(margin,-candidate),vec4(0.));
        if(!any(stop)){
          if(distances.w>90.)break;
          index+=4;start=distances.w;stride=min(strides.w*ratio,maxStride);
          continue;
        }
        // Pick the first stopping lane using constant swizzles. ANGLE
        // otherwise emits a dynamic index helper for each component.
        vec4 ranges=stop.x?vec4(start,distances.x,strides.x,depths.x):
                    stop.y?vec4(distances.x,distances.y,strides.y,depths.y):
                    stop.z?vec4(distances.y,distances.z,strides.z,depths.z):
                           vec4(distances.z,distances.w,strides.w,depths.w);
        index+=stop.x?1:stop.y?2:stop.z?3:4;
        float travel=ranges.y;
        if(index>stepLimit||travel>90.)break;
        vec4 clip=stop.x?vec4(u.x,v.x,z.x,w.x):stop.y?vec4(u.y,v.y,z.y,w.y):
                  stop.z?vec4(u.z,v.z,z.z,w.z):vec4(u.w,v.w,z.w,w.w);
        stride=ranges.z;
        if(clip.w<=0.||clip.z< -clip.w){
          if(ray.z>=0.)break;
          start=travel;stride=min(stride*ratio,maxStride);continue;
        }
        vec2 uv=clip.xy;
        if(clip.z>clip.w||min(uv.x,uv.y)<=0.||max(uv.x,uv.y)>=1.)break;
        ivec2 hitTexel=ivec2(uv*dimensions);
        float hitDepth=linearWetDepth(ranges.w);
        start=ranges.x;
        float gap=hitDepth-(origin.z+travel*ray.z);
        if(gap>0.&&gap<1.8*stride+.25){
          float nearHit=start,farHit=travel;
          for(int stepIndex=0;stepIndex<5;stepIndex++){
            float mid=(nearHit+farHit)*.5;
            vec4 test=clipOrigin+mid*clipRay;
            vec2 midUV=test.xy/(2.*max(test.w,.000001))+.5;
            ivec2 midTexel=ivec2(clamp(midUV*dimensions,vec2(0.),dimensions-1.));
            float insideUV=min(min(midUV.x,midUV.y),1.-max(midUV.x,midUV.y));
            if(test.w<=0.||abs(test.z)>test.w||insideUV<=0.){nearHit=mid;continue;}
            bool sameTexel=all(equal(midTexel,hitTexel));
            float midDepth=sameTexel?hitDepth:depthAt(midTexel);
            if(midDepth>origin.z+mid*ray.z){
              farHit=mid;uv=midUV;hitDepth=midDepth;hitTexel=midTexel;
            }else if(sameTexel&&ray.z<-.0001){
              farHit=clamp((hitDepth-origin.z)/ray.z,mid,farHit);
              vec4 exactClip=clipOrigin+farHit*clipRay;
              uv=exactClip.xy/(2.*exactClip.w)+.5;
              break;
            }else nearHit=mid;
          }
          // Nearest depth sampling already returned the far endpoint's texel.
          // Reject self hits and thick gaps before loading the colour buffer.
          float error=hitDepth-(origin.z+farHit*ray.z);
          float thickness=.15+.06*stride;
          vec2 separation=vec2(hitTexel)+.5-coord*dimensions;
          float distanceSq=dot(separation,separation);
          if(error>=thickness||distanceSq<=2.25){
            start=travel;stride=min(stride*ratio,maxStride);continue;
          }
          vec4 hit=texelFetch(image,hitTexel,0);
          if(roadPixel(hit.a)&&farHit>.42&&distanceSq>16.){
            limit=farHit-bias;
            break;
          }
          if(hit.a>.7){
            vec2 margin=min(uv,1.-uv);
            float border=smoothstep(.0,.06,min(margin.x,margin.y));
            #ifdef VEHICLE_COUNT
              float nearVehicle=0.;
              if(uv.y>.75&&hitDepth> -11.&&vehicleAt(origin+farHit*ray))nearVehicle=1.-smoothstep(5.,11.,-hitDepth);
              border=min(border,smoothstep(.0,.06+.19*nearVehicle,1.-uv.y));
            #endif
            float fade=border*(1.-smoothstep(39.,90.,farHit));
            fade*=smoothstep(1.5,4.,sqrt(distanceSq))*(1.-smoothstep(.6*thickness,thickness,error));
            screenHit=hit.rgb;
            surfaceUV=uv;
            surfaceDepth=hitDepth;
            surfaceTravel=farHit;
            confidence=fade;
            edgeLight=1.-border;
            limit=max(.025,farHit-bias);
            #ifdef VEHICLE_COUNT
              limit+=.32*nearVehicle*(1.-border);
            #endif
            break;
          }
        }
        start=travel;stride=min(stride*ratio,maxStride);
      }
      if(confidence>0.){
        vec3 blurred=sampleReflection(surfaceUV,screenHit,surfaceDepth,surfaceTravel,water,grazing);
        screenHit=mix(base,blurred,strength);
      }
      if(confidence<1.){
        vec3 fallback=geometricReflection(origin,ray,base,strength,limit,water,surface,edgeLight);
        screenHit=mix(fallback,screenHit,confidence);
      }
      return screenHit;
    }
    #define roadRange ((strideRatio<1.2?86.:72.)-tracePressure*4.)
    vec3 wetRadiance(vec4 source,vec3 origin,vec3 horizontal,vec3 vertical,vec2 scale){
      // Rotate view-space differentials before adding world translation.
      // Differencing kilometre-scale coordinates loses sub-mm detail.
      vec2 dx=(mat3(toWorld)*horizontal).xz,dy=(mat3(toWorld)*vertical).xz;
      float footprint=sqrt(max(dot(dx,dx),dot(dy,dy)));
      float stabilization=smoothstep(8.,19.,-origin.z);
      if(stabilization>0.&&strideRatio<1.2){
        #ifdef REFLECTION_PASS
        vec2 anchor=(floor(coord/pixelSize+.001)+.5)*pixelSize;
        vec3 center=origin;
        #else
        vec2 anchor=rainFrame.w>0.?(floor(coord/pixelSize)+.5)*pixelSize:coord;
        vec3 center=rainFrame.w>0.?unproject(anchor):origin;
        #endif
        float radius=clamp(floor(.5+.0028/pixelSize.y),2.,6.);
        horizontal=mix(horizontal,roadTangent(anchor,center,horizontal,vec2(pixelSize.x,0.),scale.x,radius),stabilization);
        vertical=mix(vertical,roadTangent(anchor,center,vertical,vec2(0.,pixelSize.y),scale.y,radius),stabilization);
      }
      vec3 gradient=cross(horizontal,vertical);
      vec3 normal=gradient*inversesqrt(max(dot(gradient,gradient),1.e-24));
      vec3 worldNormal=mat3(toWorld)*normal;
      if(worldNormal.y>.65){
        vec3 worldPoint=(toWorld*vec4(origin,1.)).xyz;
        vec2 point=worldPoint.xz;
        vec3 incident=normalize(origin);
        float puddles=footprint>=.62?.5:mix(noise(point*1.18),.5,smoothstep(.13,.62,footprint));
        float textureDetail=footprint>=.16?.5:mix(noise(point*4.),.5,smoothstep(.035,.16,footprint));
        float broadFilm=footprint>=2.5?.5:mix(noise(point*.23),.5,smoothstep(.66,2.5,footprint));
        float localFilm=smoothstep(.28,.78,puddles*.63+textureDetail*.2+broadFilm*.17);
        float pool=clamp((.24-source.a)/.09,0.,1.);
        float water=mix(.69*localFilm,.74+.26*localFilm,pool);
        vec3 perturbation=vec3(0.);
        if(footprint<.105){
          vec2 ripple=vec2(noise(point*8.3),noise(point.yx*7.7+18.))-.5;
          perturbation.xz=ripple*mix(.022,.005,water)*(1.-smoothstep(.025,.105,footprint));
          if(footprint<.028&&water>.24&&strideRatio<1.2)perturbation.xz+=rainRing(worldPoint,footprint,worldNormal)*.034*smoothstep(.24,.8,water);
          perturbation-=worldNormal*dot(perturbation,worldNormal);
        }
        vec3 geometricNormal=normal;
        normal=normalize(normal+perturbation*mat3(toWorld));
        vec3 ray=reflect(incident,normal);
        ray=normalize(mix(reflect(incident,geometricNormal),ray,smoothstep(.005,.035,dot(ray,geometricNormal))));
        float incidence=clamp(dot(normal,-incident),0.,1.);
        float grazing=1.-smoothstep(.05,.52,incidence);
        float response=wetResponse(incidence,water);
        float fade=1.-smoothstep(48.,roadRange,-origin.z);
        float bias=clamp(footprint*.13,.022,.088);
        source.rgb=trace(origin,ray,source.rgb,fade*response,water,bias,grazing,geometricNormal);
      }
      return source.rgb;
    }
    void main(){
      float solidEdge=0.;
      vec3 origin=vec3(0.);
      #ifdef REFLECTION_PASS
        vec2 grid=floor(coord/pixelSize+.001);
        vec4 source=texelFetch(image,ivec2(grid),0);
        if(source.a<.86)origin=unproject((grid+.5)*pixelSize);
        vec2 scale=fwidth(grid);
        vec3 change=vec3(0.);
      #else
        // On matching grids use the exact scene texel. Interpolating mask
        // values across silhouettes can turn a non-road fragment into a hit.
        vec4 source=rainFrame.w>0.?textureLod(image,coord,0.):texelFetch(image,ivec2(coord*vec2(textureSize(image,0))),0);
        if(source.a<.86)origin=surfacePoint(coord,solidEdge);
        vec2 scale=rainFrame.w>0.?fwidth(coord)/pixelSize:vec2(1.);
      #endif
      vec3 horizontal=dFdx(origin),vertical=dFdy(origin);
      float edgeContinuity=(1.-smoothstep(.04,.32,fwidth(source.a)))*(1.-smoothstep(.24,.54,source.a));
      edgeContinuity*=1.-min(1.,solidEdge+fwidth(solidEdge));
      if(roadPixel(source.a)&&origin.z> -roadRange&&edgeContinuity>.01){
        vec3 reflected=wetRadiance(source,origin,horizontal,vertical,scale);
        #ifdef REFLECTION_PASS
          change=(reflected-source.rgb)*edgeContinuity;
        #else
          source.rgb=mix(source.rgb,reflected,edgeContinuity);
        #endif
      }
      #ifdef REFLECTION_PASS
        float receiver=roadPixel(source.a)&&origin.z> -roadRange&&edgeContinuity>.01?wetSurfaceKey(origin.z):0.;
        // Preserve signed HDR deltas directly. The byte fallback uses 128 as
        // exact neutral and leaves 127 levels for either direction.
        #ifdef BYTE_REFLECTION
          gl_FragColor=vec4((change*127.+128.)/255.,receiver);
        #else
          gl_FragColor=vec4(change,receiver);
        #endif
      #else
        gl_FragColor=vec4(max(vec3(0.),source.rgb),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      #endif
    }
  `})
  // Avoid running duplicate derivative quads along the centre diagonal.
  const fullscreen=new T.BufferGeometry()
  fullscreen.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const plane=new T.Mesh(fullscreen,material);plane.frustumCulled=false;scene.add(plane)
  let backdrop=null
  function cabinBackdrop(cabinScene){
    // Draw after opaque cabin groups, before glass and rain. Only samples
    // still at the depth clear value need the full screen-space ray search.
    if(!backdrop){
      backdrop=new T.Group()
      const mesh=new T.Mesh(fullscreen,material)
      mesh.frustumCulled=false
      mesh.renderOrder=backdrop.renderOrder=100000
      backdrop.add(mesh)
    }
    if(backdrop.parent!==cabinScene){
      detachBackdrop()
      cabinScene.add(backdrop)
    }
    material.depthTest=true
    material.depthFunc=T.EqualDepth
    cabinScene.userData.reflectionBackdrop=backdrop
    backdrop.visible=true
    return backdrop
  }
  function detachBackdrop(){
    const data=backdrop?.parent?.userData
    if(data?.reflectionBackdrop===backdrop)delete data.reflectionBackdrop
    backdrop?.removeFromParent()
  }
  const combine=indirect&&new T.ShaderMaterial({
    defines:reflectionEncoding(),
    depthTest:false,depthWrite:false,vertexShader:material.vertexShader,
    uniforms:{image:material.uniforms.image,reflection:{value:indirect.texture},
      depth:material.uniforms.depth,inverseDepth:material.uniforms.inverseDepth,rainFrame:material.uniforms.rainFrame},
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D image,reflection,depth;
      uniform vec4 inverseDepth,rainFrame;
      ${roadResolveGLSL}
      void main(){
        vec4 source=texture2D(image,coord);
        if(source.a>.135&&source.a<.54){
          float raw=textureLod(depth,coord,0.).r*2.-1.;
          vec2 projected=inverseDepth.xy*raw+inverseDepth.zw;
          float pressure=rainFrame.w>0.?rainFrame.w-1.:-rainFrame.w;
          vec2 samples=wetSampleUV(coord,vec2(textureSize(image,0)),vec2(textureSize(reflection,0)));
          vec3 change=wetCorrection(reflection,samples,projected.x/max(.000001,projected.y),pressure);
          float road=smoothstep(.135,.15,source.a)*(1.-smoothstep(.24,.54,source.a));
          source.rgb+=change*road;
        }
        gl_FragColor=vec4(max(vec3(0.),source.rgb),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  function setQuality(quality){
    const detailed=quality>=2,walls=Boolean(path?.get&&path.count>1&&quality>=1.35)
    if(hullEnabled===detailed&&wallEnabled===walls&&fastFilter===(quality<=1))return
    if(detailed)hulls??=reflectionHulls(vehicles)
    if(hullEnabled&&!detailed){
      // Keep CPU projections for re-entry but release the detailed GPU atlas.
      const atlas=hulls.uniforms.rimAtlas.value
      if(atlas){atlas.dispose();atlas.needsUpdate=true}
    }
    fastFilter=quality<=1;hullEnabled=detailed;wallEnabled=walls;wallCursor=wallAnchor=-1
    material.dispose()
    if(detailed)Object.assign(material.uniforms,hulls.uniforms)
    material.defines=defines()
    material.needsUpdate=true
  }
  function wallSample(index,side,target){
    const {get,track,step}=path,point=get(index)
    const tunnel=track.id==='MC'&&index*step>=1575&&index*step<=1815
    const inset=side<0?point.wallInsetLeft:point.wallInsetRight
    const span=(point.width??track.width)+5.52-(tunnel?1.475:speedwayWall(track.id)?.075:0)-(inset??0)
    const height=tunnel?point.y:roadHeight(point,side*span,track.width+5.52)
    target.set(point.x+side*point.rx*span,height,point.z+side*point.rz*span,0)
  }
  function locateWalls(camera){
    const focus=vehicles[0]?.root.position??camera.position
    const {count,get,step}=path
    const previous=wallCursor
    const jumped=previous<0||get(previous).distanceToSquared(focus)>32**2
    let bestDistance=Infinity,closest=previous
    const start=jumped?0:previous-12,end=jumped?count:previous+13
    for(let index=start;index<end;index++){
      const point=get(index)
      const vertical=focus.y-point.y+point.bank*((focus.x-point.x)*point.rx+(focus.z-point.z)*point.rz)
      const separation=jumped?0:Math.max(0,Math.abs(index-previous)-3)*step
      const distance=(focus.x-point.x)**2+(focus.z-point.z)**2+vertical**2*3+separation**2*.18
      if(distance<bestDistance){bestDistance=distance;closest=index}
    }
    return T.MathUtils.euclideanModulo(closest,count)
  }
  function updateWalls(camera,progress){
    if(!wallEnabled)return
    const {count,step,track}=path
    wallCursor=Number.isFinite(progress)?T.MathUtils.euclideanModulo(Math.round(progress/step),count):locateWalls(camera)
    const anchor=wallCursor-wallCursor%2
    if(wallAnchor===anchor)return
    wallAnchor=anchor
    material.uniforms.wallFrame.value.x=(anchor-wallCount)*step
    const section=coveredSection(track,anchor*step)
    if(section!==wallShelter){
      wallShelter=section
      bridgeFrame(path,section,entrance,exit,material.uniforms.wallFrame.value)
    }
    for(const side of [-1,1]){
      const start=side===-1?0:wallCount+1
      for(let slot=0;slot<=wallCount;slot++){
        const index=anchor+slot*2-wallCount,current=wallData[start+slot]
        wallSample(index,side,current)
        if(slot){
          const prior=wallData[start+slot-1]
          wallSample(index-1,side,midpoint)
          prior.w=midpoint.y-(prior.y+current.y)*.5
          const east=Math.round((midpoint.x-(prior.x+current.x)*.5)*1024)
          const south=Math.round((midpoint.z-(prior.z+current.z)*.5)*1024)
          const code=T.MathUtils.clamp(east+2048,0,4095)+4096*T.MathUtils.clamp(south+2048,0,4095)
          const position=(side<0?0:wallCount)+slot-1
          bends[position>>2].setComponent(position%4,code)
        }
      }
      if(track.id==='JP'||track.id==='US5'){
        let lowPanels=0
        for(let panel=0;panel<wallCount*2;panel++){
          const station=(anchor-wallCount+panel+.5)*step
          if(!hasCatchFence(track.id,station,side))lowPanels|=1<<panel
        }
        wallData[start+wallCount].w=lowPanels
      }
    }
    // Project the exact endpoints and the encoded middle of each panel onto
    // the axis through the two central posts. Linear spans stay in this range.
    const left=wallData[wallCount/2],right=wallData[wallCount+1+wallCount/2]
    const dx=right.x-left.x,dz=right.z-left.z
    const margin=.08*(Math.abs(dx)+Math.abs(dz))+.001
    let highest=-Infinity,reach=0
    for(let side=0;side<2;side++){
      const start=side*(wallCount+1)
      let low=Infinity,high=-Infinity,previous=0,previousAlong=0
      for(let slot=0;slot<=wallCount;slot++){
        const post=wallData[start+slot]
        highest=Math.max(highest,post.y)
        const lateral=(post.x-left.x)*dx+(post.z-left.z)*dz
        const along=(post.z-left.z)*dx-(post.x-left.x)*dz
        reach=Math.max(reach,Math.abs(along))
        low=Math.min(low,lateral);high=Math.max(high,lateral)
        if(slot){
          const prior=wallData[start+slot-1]
          highest=Math.max(highest,(prior.y+post.y)*.5+prior.w)
          const position=side*wallCount+slot-1
          const code=bends[position>>2].getComponent(position%4)
          const east=(code%4096-2048)/1024,south=((code>>12)-2048)/1024
          const middle=(previous+lateral)*.5+east*dx+south*dz
          const middleAlong=(previousAlong+along)*.5+south*dx-east*dz
          reach=Math.max(reach,Math.abs(middleAlong))
          low=Math.min(low,middle);high=Math.max(high,middle)
        }
        previous=lateral;previousAlong=along
      }
      wallRanges.setComponent(2*side,low-margin).setComponent(2*side+1,high+margin)
    }
    // The last post has no following bend. Two circuits reserve this slot for
    // their catch-fence mask and keep the unconditional per-section traversal.
    if(track.id!=='JP'&&track.id!=='US5'){
      wallData[wallCount].w=highest+.005
      wallData[2*wallCount+1].w=reach+margin
    }
  }
  function updateCapture(world,clock,progress,sim){
    const {localBefore,localAfter,priorEye,currentEye}=material.uniforms
    // The cockpit can share a frozen clock with an exterior warmup or photo.
    // Standalone road renders can deliberately hide the body to isolate its probe.
    const cockpit=sim&&vehicles[0]?.root.visible===false
    const capture=hullEnabled&&!cockpit&&roadCaptures.get(vehicles[0])
    if(!capture||capture.renderer!==renderer||capture.scene!==world||capture.clock!==clock){
      localBefore.value=localAfter.value=null
      currentEye.value.w=priorEye.value.w=0
      return
    }
    const {probeBefore,probeAfter,probeMix}=capture.uniforms
    localBefore.value=probeBefore.value;localAfter.value=probeAfter.value
    const blend=probeMix.value
    const visibility=path?.track.id==='MC'?1-shelter(path.track,progress??wallCursor*path.step):1
    currentEye.value.copy(capture.current).w=blend*visibility
    priorEye.value.copy(capture.prior).w=(1-blend)*visibility
  }
  function prepareTargets(options){
    const quality=options?.quality??renderer.getPixelRatio()
    setQuality(quality)
    renderer.getDrawingBufferSize(size)
    if(!size.x||!size.y)return false
    const scaled=fitWetTarget(size,quality,renderer.capabilities?.maxTextureSize,options?.resolution)
    const pressure=reflectionPressure(options)
    if(target.width!==size.x||target.height!==size.y)target.setSize(size.x,size.y)
    if(indirect){
      reflectionSize(traceSize,size,true,pressure)
      if(indirect.width!==traceSize.x||indirect.height!==traceSize.y)indirect.setSize(traceSize.x,traceSize.y)
    }
    material.uniforms.rainFrame.value.set(1/size.x,1/size.y,0,scaled?1+pressure:0-pressure)
    return true
  }
  function compile(){
    if(disposed)return
    // Allocate the final HDR/depth pair while loading, including on context
    // restoration. The optional fast pass also starts at its final size.
    if(!compileOnly&&prepareTargets(settings)&&!renderer.getRenderTarget())renderer.initRenderTarget?.(target)
    // A post-processed race resolves into linear HDR. Compiling against
    // the canvas here would link the entire trace twice on first launch.
    const linear=settings?.raceOptics&&readOptics(settings).mode!=='off'&&renderer.extensions.has('EXT_color_buffer_float')
    if(!indirect&&!linear){renderer.compile(scene,screen);return}
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    // compile() only reads output settings. The reduced result and final
    // composite can therefore select the same format without a real draw.
    const output=indirect??new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
    try{
      renderer.setRenderTarget(output)
      renderer.compile(scene,screen)
      if(indirect){
        if(!linear)renderer.setRenderTarget(previous,face,level)
        plane.material=combine
        renderer.compile(scene,screen)
      }
    }finally{
      plane.material=material
      renderer.setRenderTarget(previous,face,level)
      if(!indirect)output.dispose()
    }
  }
  // The garage retains only the shader program until the race material has
  // acquired the same cache key. The fast linear pass needs a 1x1 target.
  if(compileOnly)return {compile,dispose(){
    if(disposed)return
    disposed=true
    scene.remove(plane);fullscreen.dispose();material.dispose()
    wetSky.dispose()
    combine?.dispose();indirect?.dispose()
  }}
  return {compile,get sceneDepth(){return disposed?undefined:target?.depthTexture},render(world,camera,clock=performance.now()*.001,progress,speed,sim,cabinScene){
    if(backdrop)backdrop.visible=false
    const options=settings??sim?.settings
    if(disposed||!prepareTargets(options))return
    updateWalls(camera,progress)
    updateFinish(clock,progress??(wallCursor>=0?wallCursor*path.step:null),speed,sim)
    updateCapture(world,clock,progress,sim)
    wetSky.update(world,path,progress,sim?.side)
    material.uniforms.rainFrame.value.z=clock*1.85%256
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    try{
      renderer.setRenderTarget(target)
      for(const contact of contactMaterials.values()){
        const {material}=contact
        if(material.blending!==T.NormalBlending||material.premultipliedAlpha)continue
        contact.enabled=true
        contact.source=material.blendSrcAlpha
        contact.destination=material.blendDstAlpha
        material.blending=T.CustomBlending
        material.blendSrcAlpha=T.ZeroFactor
        material.blendDstAlpha=T.OneFactor
      }
      renderer.render(world,camera)
    }finally{
      for(const contact of contactMaterials.values()){
        if(!contact.enabled)continue
        contact.enabled=false
        contact.material.blending=T.NormalBlending
        contact.material.blendSrcAlpha=contact.source
        contact.material.blendDstAlpha=contact.destination
      }
      renderer.setRenderTarget(previous,face,level)
    }
    if(hullEnabled)hulls.update(camera,clock,renderer,options?.resolution>=3840,reflectionPressure(options))
    material.uniforms.projection.value.copy(camera.projectionMatrix)
    const inverse=camera.projectionMatrixInverse.elements
    material.uniforms.inverseScreen.value.set(inverse[0],inverse[5],inverse[12],inverse[13])
    material.uniforms.inverseDepth.value.set(inverse[10],inverse[11],inverse[14],inverse[15])
    material.uniforms.toWorld.value.copy(camera.matrixWorld)
    if(wallEnabled){
      // Only xyz is used for view-to-world transforms. Share the unused affine
      // row with the fence bounds to keep the six-car fragment uniform budget.
      const matrix=material.uniforms.toWorld.value.elements
      matrix[3]=wallRanges.x;matrix[7]=wallRanges.y;matrix[11]=wallRanges.z;matrix[15]=wallRanges.w
    }
    if(!indirect){
      if(cabinScene&&!previous)return cabinBackdrop(cabinScene)
      material.depthTest=false
      renderer.render(scene,screen)
      return
    }
    try{
      renderer.setRenderTarget(indirect)
      renderer.render(scene,screen)
    }finally{renderer.setRenderTarget(previous,face,level)}
    plane.material=combine
    try{renderer.render(scene,screen)}finally{plane.material=material}
  },dispose(){
    if(disposed)return
    disposed=true
    if(path)wetFinish(vehicles,false)
    renderer.domElement?.removeEventListener('webglcontextlost',loseContext)
    renderer.domElement?.removeEventListener('webglcontextrestored',restoreContext)
    contactMaterials.clear()
    material.uniforms.rimAtlas.value?.dispose()
    material.uniforms.rimAtlas.value=null
    hulls=null;vehicles=[];path=null;wallShelter=null;wallData.length=bends.length=0
    material.uniforms.vehicleHulls.value=[]
    material.uniforms.image.value=null
    material.uniforms.depth.value=null
    material.uniforms.localBefore.value=material.uniforms.localAfter.value=null
    detachBackdrop()
    backdrop=null
    scene.remove(plane);plane.geometry.dispose();material.dispose();target.dispose()
    wetSky.dispose()
    combine?.dispose();indirect?.dispose()
  }}
}
