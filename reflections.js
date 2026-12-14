import * as T from 'three'
import {reflectionHulls,hullIntersection} from './reflection-hulls.js'
import {coveredSection,deckPlanes,rainfallWind,shelter,sprayWash} from './weather-cover.js'
import {wetFinish,updateWetFinish} from './vehicle-finish.js'
import {lampPower} from './scrape.js'
import {roadFrame} from './road-frame.js'
import {concreteWall,guardrailPaint,hasCatchFence,roadHeight,speedwayWall} from './surface.js'

const reflectionType=renderer=>renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
const roadWakes=new WeakMap()

function tyreWake(path){
  const columns=192,rows=256,span=64,length=path.track.length
  const data=new Uint8Array(columns*rows),texture=new T.DataTexture(data,columns,rows,T.RedFormat)
  texture.wrapT=T.RepeatWrapping
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  const frame=new T.Vector4(length,1/span,0,0),amounts=new Float32Array(data.length)
  const history=new Map()
  let time=-1,center=0,lastPrint=-1,age=0,ageScale=1
  function trace(vehicle,position,angle,dt){
    if(!vehicle.wheels)return
    const sine=Math.sin(angle),cosine=Math.cos(angle),speed=Math.abs(vehicle.speed)
    const delta=position-center,local=center+delta-length*Math.round(delta/length)
    for(const wheel of vehicle.wheels){
      if(Math.abs(local-center)>span/2+4||!(wheel.load>0&&wheel.water>0&&speed>.3)){
        history.delete(wheel)
        continue
      }
      const along=wheel.arm*cosine-wheel.offset*sine
      const across=vehicle.side+wheel.arm*sine+wheel.offset*cosine-.5*vehicle.road.curve*along*along
      const width=wheel.surface?.width??vehicle.road.width??path.track.width
      const column=(.5+.5*across/width)*columns-.5,row=(local+along)*rows/span-.5
      const radius=.25*columns*wheel.treadWidth/width
      const contact=Math.min(1,Math.sqrt(wheel.load/wheel.staticLoad))*(1-wheel.looseShare)*(1-wheel.hydro)
      const pressure=163*contact*Math.min(1,speed/8)*Math.min(1,wheel.water/.38)
      const previous=history.get(wheel)
      if(!previous){history.set(wheel,{column,row,radius,pressure,time});continue}
      const lateral=column-previous.column,longitudinal=row-previous.row
      const distance=Math.hypot(lateral*2*width/columns,longitudinal*span/rows)
      const steps=distance<.6+dt*(speed*1.6+10)?Math.ceil(Math.max(Math.abs(lateral),Math.abs(longitudinal)*2)):0
      for(let step=1;step<=steps;step++){
        const ratio=step/steps,station=Math.round(previous.row+longitudinal*ratio)
        if(Math.abs((station+.5)*span/rows-center)>=span/2-.5)continue
        const offset=(station&(rows-1))*columns,middle=previous.column+lateral*ratio
        const footprint=previous.radius+(radius-previous.radius)*ratio
        const force=(previous.pressure+(pressure-previous.pressure)*ratio)*Math.exp(-dt*(1-ratio)*2.4)
        const first=Math.max(0,Math.ceil(middle-footprint-.5)),last=Math.min(columns-1,Math.floor(middle+footprint+.5))
        for(let index=first;index<=last;index++){
          const displaced=force*Math.min(1,footprint+.5-Math.abs(index-middle))
          const cell=offset+index
          if(displaced*ageScale>amounts[cell]){
            amounts[cell]=displaced*ageScale
            data[cell]=Math.round(displaced)
          }
        }
        if(first<=last)lastPrint=time
      }
      previous.column=column;previous.row=row;previous.radius=radius;previous.pressure=pressure;previous.time=time
    }
  }
  function update(clock,sim){
    if(!sim?.road||!Number.isFinite(sim.progress)||!Number.isFinite(clock)||clock===time)return
    const dt=clock-time,next=sim.progress
    const start=Math.floor(center*rows/span),end=Math.floor(next*rows/span)
    if(time<0||dt<0||dt>.3||Math.abs(end-start)>=rows){
      data.fill(0);amounts.fill(0);history.clear();age=0;lastPrint=-1
    }else{
      for(let row=Math.min(start,end);row<Math.max(start,end);row++){
        const offset=((row+rows/2)&(rows-1))*columns
        data.fill(0,offset,offset+columns)
        amounts.fill(0,offset,offset+columns)
      }
      age+=dt
      if(age>=1/30){
        if(lastPrint>=0&&clock-lastPrint>2){data.fill(0);amounts.fill(0);lastPrint=-1}
        if(lastPrint>=0){
          const recovery=Math.exp(-age*2.4)
          for(let index=0;index<data.length;index++)if(amounts[index]>0){
            amounts[index]*=recovery
            data[index]=Math.round(amounts[index])
            if(!data[index])amounts[index]=0
          }
        }
        age=0
      }
    }
    center=next;time=clock;ageScale=Math.exp(age*2.4)
    trace(sim,center,sim.yaw-sim.road.yaw,dt)
    for(const rival of sim.rivals??[])if(rival.road)trace(rival,rival.distance,rival.heading,dt)
    for(const [wheel,position] of history)if(position.time!==time)history.delete(wheel)
    const active=lastPrint>=0&&time-lastPrint<2
    if(active||frame.w!==0)texture.needsUpdate=true
    frame.set(length,1/span,center%length,active?center%span+span*2:0)
  }
  return {texture,frame,update,dispose:()=>texture.dispose()}
}

export function roadWater(path,writeMask=true){
  const length=path.track.length
  const wake=tyreWake(path)
  roadWakes.set(path,wake)
  const frequency=new T.Vector2(Math.round(length/153),Math.round(length/42)).multiplyScalar(2*Math.PI/length)
  let bound=false
  function applyWater(shader){
    shader.uniforms.tyreDisplacement={value:wake.texture}
    shader.uniforms.wakeFrame={value:wake.frame}
    shader.uniforms.poolFrequency={value:frequency}
    shader.uniforms.roadSpan={value:2*path.track.width}
    const surfaceData=bound?'varying vec3 roadGradient;':'varying vec3 roadPoint;'
    const gradientInput=bound?'attribute vec3 pavementGradient;':''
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
      uniform sampler2D tyreDisplacement; uniform vec4 wakeFrame;\n`+
      shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        ${gradient}
        float shoulder=roadPosition.x;
        float drainage=clamp(1.-slope*6.+bank*shoulder*5.,.37,1.29);
        vec2 phase=roadPosition.y*poolFrequency+vec2(1.71,.61);
        float pool=clamp((sin(phase.x)*.54+cos(phase.y)*.46-.49)/.51,0.,1.);
        float film=(.41+.24*shoulder*shoulder+1.9*pool*pool)*drainage*exposure;
        if(wakeFrame.w>0.){
          float gap=roadPosition.y-wakeFrame.z;
          gap-=wakeFrame.x*floor(gap/wakeFrame.x+.5);
          if(abs(gap)*wakeFrame.y<.5){
            vec2 wakeUV=vec2(.5+.5*shoulder,(wakeFrame.w+gap)*wakeFrame.y);
            film*=1.-texture2D(tyreDisplacement,wakeUV).r*(1.-smoothstep(.39,.49,abs(gap)*wakeFrame.y));
          }
        }
        float standingWater=smoothstep(.24,1.8,film);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.71,.74),standingWater);
        roughnessFactor=mix(roughnessFactor,.097,standingWater);`)
        .replace('#include <normal_fragment_maps>',`vec3 drySurfaceNormal=normal;
          #include <normal_fragment_maps>
          normal=normalize(mix(normal,drySurfaceNormal,.82*standingWater));`)
    if(writeMask)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`#include <opaque_fragment>
          float mirrorFinish=clamp((.26-roughnessFactor)/.163,0.,1.);
          gl_FragColor.a=.24-.09*mirrorFinish;`)
  }
  applyWater.bindRoad=geometry=>{
    geometry.addEventListener('dispose',wake.dispose)
    const {uv}=geometry.attributes
    const gradients=new T.BufferAttribute(new Float32Array(uv.count*3),3)
    const distanceScale=2*path.track.width/path.step
    for(let index=0;index<uv.count;index++){
      const station=Math.round(uv.getY(index)*distanceScale)
      const sample=path.get(station)
      const cover=path.track.id==='MC'?shelter(path.track,station*path.step):0
      gradients.setXYZ(index,sample.grade,sample.bank,1-.9*cover)
    }
    geometry.setAttribute('pavementGradient',gradients)
    bound=true
  }
  applyWater.update=wake.update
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
    frame.w=truss?28.05:track.width+12.2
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

const probeLighting=`
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    uniform samplerCube probeBefore,probeAfter;
    uniform vec3 roadCenter,roadNormal,beforeShift,afterShift;
    uniform vec4 barrierFrame,barrierLimits;
    uniform vec2 fenceCoverage,wallTaper;
    uniform vec4 deckOrigin,deckAxis;
    uniform vec2 deckSlope;
    uniform vec3 previousEye,latestEye;
    uniform float probeMix,probeResolution,roadBend;
    struct ProbeTraffic{
      vec4 center;
      vec3 samplePosition;
      mat3 localFrame,captured;
    };
    uniform ProbeTraffic trafficBefore[2],trafficAfter[2];
    uniform vec3 trafficSize;
    vec4 trafficLookup(vec3 direction,vec3 offset,ProbeTraffic pose,float opaqueDistance,out float depth){
      depth=18.;
      if(pose.center.w<.5)return vec4(0.);
      vec3 delta=pose.localFrame*(offset-pose.center.xyz);
      vec3 start=delta/trafficSize;
      vec3 velocity=pose.localFrame*direction;
      vec3 ray=velocity/trafficSize;
      float speed=dot(ray,ray),nearPoint=-dot(start,ray)/speed;
      if(nearPoint<=0.)return vec4(0.);
      vec3 side=start+nearPoint*ray;
      float chord=1.-dot(side,side);
      if(chord<=0.)return vec4(0.);
      float travel=nearPoint-sqrt(chord/speed);
      if(travel<=.04||travel>=min(8.,opaqueDistance+.03))return vec4(0.);
      depth=travel;
      float weight=smoothstep(.0,.24,chord)*smoothstep(.04,.4,travel)*(1.-smoothstep(4.5,8.,travel));
      weight*=smoothstep(-.03,.16,opaqueDistance-travel);
      vec3 hit=delta+velocity*travel;
      vec3 corrected=normalize(pose.captured*hit+pose.samplePosition);
      return vec4(corrected,weight);
    }
    vec4 probeLookup(vec3 direction,vec3 offset,vec3 shift,vec3 eye,float roughness,ProbeTraffic poses[2]){
      float down=-dot(direction,roadNormal);
      float travel=clamp(dot(offset,roadNormal)/max(.02,down),.1,18.);
      float opaqueDistance=down>.02?travel:18.;
      vec3 correction=offset-roadNormal*1.05+shift;
      vec3 ground=normalize(direction*travel+correction);
      vec3 horizon=normalize(direction*13.+correction);
      vec3 lookup=mix(direction,horizon,.65*(1.-smoothstep(.025,.32,abs(down))));
      if(barrierLimits.w>0.){
        float above=barrierLimits.w-dot(offset,roadNormal);
        float distanceUp=above/max(.05,-down);
        if(down<-.05)opaqueDistance=min(opaqueDistance,distanceUp);
        float roof=smoothstep(.21,.49,-down)*(1.-smoothstep(12.,23.,distanceUp));
        lookup=mix(lookup,normalize(direction*distanceUp+correction),roof);
      }
      if(deckOrigin.w>0.&&direction.y>.1){
        vec2 sideways=vec2(-deckAxis.y,deckAxis.x);
        vec3 source=roadCenter-deckOrigin.xyz+offset;
        float distanceUp;
        if(deckAxis.w<0.){
          vec2 start=vec2(dot(source.xz,sideways),source.y);
          vec2 rate=vec2(dot(direction.xz,sideways),direction.y);
          float speed=dot(rate,rate),approach=dot(start,rate);
          float discriminant=approach*approach-speed*(dot(start,start)-deckAxis.z*deckAxis.z);
          distanceUp=discriminant>0.?(sqrt(max(0.,discriminant))-approach)/speed:0.;
        }else{
          float climb=direction.y-dot(direction.xz,deckSlope);
          distanceUp=(dot(source.xz,deckSlope)-source.y)/max(.001,climb);
        }
        vec3 hit=offset+direction*distanceUp;
        vec2 local=roadCenter.xz-deckOrigin.xz+hit.xz;
        float along=abs(dot(local,deckAxis.xy));
        float across=abs(dot(local,sideways));
        float edge=min(deckOrigin.w-along,deckAxis.z-across);
        if(deckAxis.w>0.)edge=min(edge,along-deckAxis.w);
        if(deckAxis.w<0.)edge=min(edge,source.y+direction.y*distanceUp-.474*deckAxis.z);
        float contact=smoothstep(-.42,.18,edge)*smoothstep(.1,.4,direction.y);
        contact*=smoothstep(.1,1.,distanceUp)*(1.-smoothstep(16.,24.,distanceUp));
        vec3 shiftEye=roadCenter-eye;
        float weight=contact*(1.-smoothstep(6.,17.,length(shiftEye)));
        if(weight>0.)lookup=mix(lookup,normalize(hit+shiftEye),weight);
        opaqueDistance=min(opaqueDistance,max(.1,distanceUp)+(1.-contact)*18.);
      }
      if(barrierFrame.w>0.){
        float lateral=dot(direction.xz,barrierFrame.xy);
        float side=sign(lateral);
        float width=barrierFrame.w-side*(barrierFrame.z+dot(offset.xz,barrierFrame.xy));
        float taper=side<0.?wallTaper.x:wallTaper.y;
        vec2 forward=vec2(barrierFrame.y,-barrierFrame.x);
        float lead=dot(offset.xz,forward),rate=dot(direction.xz,forward);
        float approach=abs(lateral);
        if(abs(taper)>.0001){
          mat2 rotation=mat2(1.,taper,-taper,1.)*inversesqrt(1.+taper*taper);
          vec2 gap=rotation*vec2(width,-lead);
          vec2 velocity=rotation*vec2(approach,rate);
          width=gap.x;lead=-gap.y;approach=velocity.x;rate=velocity.y;
        }
        float reach=width/max(.02,approach);
        float contact=smoothstep(.02,.12,approach);
        if(abs(roadBend)>.0001&&approach>.2&&width>.08){
          float across=side*barrierFrame.w;
          float curvature=side*roadBend/max(.25,1.-roadBend*across);
          float linear=approach+curvature*(width*approach-lead*rate);
          float constant=2.*width+curvature*(width*width+lead*lead);
          float discriminant=linear*linear-curvature*dot(direction.xz,direction.xz)*constant;
          float divisor=linear+sqrt(max(0.,discriminant));
          reach=constant/max(.02,divisor);
          contact=smoothstep(.001,.045,discriminant)*smoothstep(.02,.12,divisor);
        }
        float height=(dot(offset,roadNormal)-down*reach)/max(.45,roadNormal.y);
        float wallHeight=side<0.?barrierLimits.x:barrierLimits.y;
        float meshHeight=mix(wallHeight,barrierLimits.z,side<0.?fenceCoverage.x:fenceCoverage.y);
        float solid=1.-smoothstep(wallHeight-.12,wallHeight+.12,height);
        if(reach>.01&&abs(lateral)>.02&&height>0.){
          float coverage=solid*contact;
          opaqueDistance=min(opaqueDistance,reach+(1.-coverage)*8.);
        }
        float mesh=1.-smoothstep(meshHeight-.25,meshHeight+.04,height);
        float confidence=smoothstep(.08,.5,width)*smoothstep(.2,.62,approach)*(1.-smoothstep(9.,16.,reach));
        confidence*=contact*smoothstep(.0,.23,height)*max(solid,.29*mesh);
        vec3 wall=normalize(direction*max(.1,reach)+correction);
        lookup=mix(lookup,wall,confidence);
      }
      lookup=normalize(mix(lookup,ground,smoothstep(.045,.32,down)));
      float firstDepth,secondDepth;
      vec4 first=trafficLookup(direction,offset,poses[0],opaqueDistance,firstDepth);
      vec4 second=trafficLookup(direction,offset,poses[1],opaqueDistance,secondDepth);
      vec4 nearHit=firstDepth<secondDepth?first:second;
      vec4 farHit=firstDepth<secondDepth?second:first;
      lookup=mix(lookup,farHit.xyz,farHit.w);
      lookup=normalize(mix(lookup,nearHit.xyz,nearHit.w));
      float footprint=probeResolution*.5*max(length(dFdx(lookup)),length(dFdy(lookup)));
      float level=log2(max(footprint,1.+roughness*roughness*probeResolution));
      return vec4(lookup,level);
    }
    vec4 localRadiance(vec3 direction,float roughness){
      vec3 offset=(cameraPosition-roadCenter)-vViewPosition*mat3(viewMatrix);
      vec4 current=probeLookup(direction,offset,afterShift,latestEye,roughness,trafficAfter);
      vec3 local=textureLod(probeAfter,current.xyz,current.w).rgb;
      if(probeMix<1.){
        vec4 prior=probeLookup(direction,offset,beforeShift,previousEye,roughness,trafficBefore);
        local=mix(textureLod(probeBefore,prior.xyz,prior.w).rgb,local,probeMix);
      }
      vec3 sky=textureCubeUV(envMap,envMapRotation*direction,roughness).rgb;
      float weight=.94*(1.-smoothstep(.24,.6,roughness));
      return vec4(mix(sky,local*(1.06/max(.05,envMapIntensity)),weight),1.);
    }
  #endif
`+T.ShaderChunk.envmap_physical_pars_fragment.replace('textureCubeUV( envMap, envMapRotation * reflectVec, roughness )','localRadiance( reflectVec, roughness )')

const probeCallbacks=new WeakMap()
const roadCaptures=new WeakMap()

function trafficPose(){
  return {center:new T.Vector4(0,0,0,0),samplePosition:new T.Vector3(),localFrame:new T.Matrix3(),captured:new T.Matrix3(),
    origin:new T.Vector3(),reference:new T.Quaternion(),rival:null}
}

function restoreProbe(surface){
  const layer=probeCallbacks.get(surface.onBeforeCompile)
  if(!layer||layer.active)return
  surface.onBeforeCompile=layer.compile
  if(surface.customProgramCacheKey===layer.cacheKey)surface.customProgramCacheKey=layer.key
}

function barrierTaper(target,path,progress,bend,left,right){
  target.set(0,0)
  if(!path?.points||!Number.isFinite(progress)||!path.count||!path.step)return
  const station=progress/path.step,index=Math.floor(station),phase=station-index
  const before=path.get(index-1),start=path.get(index),end=path.get(index+1),after=path.get(index+2)
  if(!before||!start||!end||!after)return
  for(const side of [-1,1]){
    const field=side<0?'wallInsetLeft':'wallInsetRight'
    const incoming=(end.width??path.track.width)-(end[field]??0)-(before.width??path.track.width)+(before[field]??0)
    const outgoing=(after.width??path.track.width)-(after[field]??0)-(start.width??path.track.width)+(start[field]??0)
    const scale=Math.max(.25,1.-bend*side*(side<0?left:right))
    target.setComponent(side<0?0:1,T.MathUtils.clamp(T.MathUtils.lerp(incoming,outgoing,phase)/(2*path.step*scale),-.8,.8))
  }
}

export function paintProbe(renderer,rig,quality){
  const resolution=quality>=2?256:128
  const targets=[],camera=new T.CubeCamera(.32,420,null),last=new T.Vector3(),lastNormal=new T.Vector3()
  const previousPosition=new T.Vector3(),frameNormal=new T.Vector3()
  const deckOrigin=new T.Vector4(0,0,0,0),deckAxis=new T.Vector4(),deckSlope=new T.Vector2()
  const deckStart=new T.Vector4(),deckEnd=new T.Vector4(),deckBounds=new T.Vector4()
  let deckSection=null,deckPath=null
  const traffic=[],relative=new T.Vector3()
  const alignment={},angles=new T.Euler(),basis=new T.Matrix4(),orientation=new T.Quaternion(),lean=new T.Quaternion(),lift=new T.Vector3()
  const surfaces=new Map()
  const uniforms={probeBefore:{value:null},probeAfter:{value:null},probeMix:{value:1},probeResolution:{value:resolution},
    roadCenter:{value:new T.Vector3()},roadNormal:{value:new T.Vector3()},barrierFrame:{value:new T.Vector4()},
    deckOrigin:{value:deckOrigin},deckAxis:{value:deckAxis},deckSlope:{value:deckSlope},previousEye:{value:new T.Vector3()},latestEye:{value:new T.Vector3()},
    barrierLimits:{value:new T.Vector4(1.02,1.02,4.54,0)},fenceCoverage:{value:new T.Vector2(1,1)},roadBend:{value:0},wallTaper:{value:new T.Vector2()},
    trafficBefore:{value:[trafficPose(),trafficPose()]},trafficAfter:{value:[trafficPose(),trafficPose()]},trafficSize:{value:new T.Vector3()},
    beforeShift:{value:new T.Vector3()},afterShift:{value:new T.Vector3()}}
  let timestamp=-Infinity,lastUpdate=-Infinity,duration=1,activeIndex=-1,disposed=false,covered=null,lastClock=null
  let lastClearance=Infinity,captureClock=null
  const capture={renderer,scene:null,clock:null,uniforms,current:uniforms.latestEye.value,prior:uniforms.previousEye.value}
  function invalidate(){
    timestamp=-Infinity
    if(roadCaptures.get(rig)===capture)roadCaptures.delete(rig)
  }
  renderer.domElement.addEventListener('webglcontextrestored',invalidate)
  function attach(surface){
    const attached=surfaces.get(surface)
    if(attached&&surface.onBeforeCompile===attached.inject)return
    restoreProbe(surface)
    const compile=surface.onBeforeCompile,key=surface.customProgramCacheKey,cache=key.call(surface)
    if(attached){
      if(cache.includes(attached.signature))return
      attached.active=false
    }
    const layer={compile,key,active:true}
    surfaces.set(surface,layer)
    layer.inject=function(shader,context){
      if(!layer.active)restoreProbe(this)
      compile.call(this,shader,context)
      if(!layer.active)return
      Object.assign(shader.uniforms,uniforms)
      shader.fragmentShader=shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',probeLighting)
    }
    layer.signature=cache+'-local-probe-v8'
    layer.cacheKey=()=>layer.active?layer.signature:cache
    probeCallbacks.set(layer.inject,layer)
    surface.onBeforeCompile=layer.inject
    surface.customProgramCacheKey=layer.cacheKey
    surface.needsUpdate=true
  }
  function sampleShift(shift,capture){
    shift.subVectors(uniforms.roadCenter.value,capture).projectOnPlane(uniforms.roadNormal.value)
    shift.multiplyScalar(1/Math.sqrt(1+shift.lengthSq()/6.25))
  }
  function rivalOffset(road,side,position){
    relative.set(road.x+road.rx*side,road.y+.008-road.bank*side,road.z+road.rz*side).sub(position)
    return Math.abs(relative.dot(frameNormal))<2
  }
  function trackRival(rivals,pose,position,store=false){
    const rival=pose.rival
    if(!rival)return
    const {road,heading=0,side}=rival
    if(!road||!Number.isFinite(side)||!rivals?.includes(rival)){
      pose.center.w=0
      pose.rival=null
      return
    }
    if(!rivalOffset(road,side,position)){
      pose.center.w=0
      return
    }
    const height=uniforms.trafficSize.value.y
    const yaw=(road.yaw??Math.atan2(road.rz,road.rx))+heading
    if(Number.isFinite(road.grade)&&Number.isFinite(road.yaw))roadFrame(road,yaw,alignment)
    else {alignment.pitch=0;alignment.roll=-Math.atan(road.bank)}
    orientation.setFromEuler(angles.set(alignment.pitch,-yaw,alignment.roll,'YXZ'))
    lean.setFromEuler(angles.set(rival.pitch??0,0,rival.roll??0,'XYZ'))
    lift.set(0,height,0).applyQuaternion(lean)
    lift.y+=rival.heave??0
    relative.add(lift.applyQuaternion(orientation))
    orientation.multiply(lean)
    if(store){
      pose.origin.copy(relative)
      pose.reference.copy(orientation)
      pose.samplePosition.copy(relative).addScaledVector(frameNormal,-1.05)
      pose.captured.setFromMatrix4(basis.makeRotationFromQuaternion(orientation))
      pose.localFrame.copy(pose.captured).transpose()
    }else{
      const cosine=orientation.dot(pose.reference)
      const turn=4*uniforms.trafficSize.value.z**2*Math.max(0,1-cosine*cosine)
      const fade=T.MathUtils.smoothstep(Math.max(relative.distanceToSquared(pose.origin),turn),.16,1.96)
      relative.lerp(pose.origin,fade)
      orientation.slerp(pose.reference,fade)
      pose.localFrame.setFromMatrix4(basis.makeRotationFromQuaternion(orientation)).transpose()
    }
    pose.center.set(relative.x,relative.y,relative.z,1)
  }
  function trafficChanged(sim,position,store=false){
    const rivals=sim?.rivals
    const count=rivals?.length??0
    const formula=sim?.car?.type==='F'
    let closest=64,second=64
    const [primary,secondary]=uniforms.trafficAfter.value
    if(store){
      primary.center.w=secondary.center.w=0
      primary.rival=secondary.rival=null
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
      const tailLit=formula?Boolean(wheels?.[0]?.wetTyre&&sim.clock%.5<.18):braking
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
        sample.leftTail=lampPower(damage,-1)
        sample.rightTail=lampPower(damage,1)
        sample.leftHead=lampPower(damage,-1,true)
        sample.rightHead=lampPower(damage,1,true)
      }else if(nearby||lastSample?.nearby){
        if(!lastSample||lastSample.sameDeck!==sameDeck||lastSample.offset.distanceToSquared(relative)>1.15**2)return true
        const end=(sim.car?.length??4.4)*.5
        const turn=2*end*Math.sin((yaw-lastSample.yaw)*.5)
        if(Math.abs(turn)>.48)return true
        const damaged=!formula&&(damage?.total||lastSample.damaged)
        if(lastSample.tailLit!==tailLit||damaged){
          const ahead=relative.x*Math.sin(yaw)-relative.z*Math.cos(yaw)
          if(ahead>end&&lastSample.tailLit!==tailLit)return true
          if(damaged&&Math.abs(ahead)>end){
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
    const now=performance.now(),position=rig.root.position
    const detailed=renderer.getPixelRatio()>=2
    if(!detailed&&!force){
      if(activeIndex>=0)release()
      return
    }
    if(activeIndex>=0)for(const surface of rig.finish)if(!surface.envMap)attach(surface)
    const elapsed=now-timestamp,distance=position.distanceTo(last)
    const resumed=now-lastUpdate>650&&elapsed>650
    const first=activeIndex<0,reset=first||force||resumed||distance>54||elapsed>2600
    const road=sim?.road
    const section=sim?.path?.track&&sim.path.get&&Number.isFinite(sim.progress)?coveredSection(sim.path.track,sim.progress):null
    if(section!==deckSection||deckPath!==sim?.path){
      deckSection=section;deckPath=sim?.path
      const height=section?bridgeFrame(deckPath,section,deckStart,deckEnd,deckBounds):undefined
      if(Number.isFinite(height)){
        const id=deckPath.track.id
        if(id==='JP'){
          deckOrigin.set(deckEnd.x,height,deckEnd.y,deckEnd.w)
          deckAxis.set(deckStart.z,deckStart.w,deckBounds.w,0)
          deckSlope.set(-deckStart.w,deckStart.z).multiplyScalar(deckEnd.z)
        }else{
          const banking=id==='IT'&&section[1]===15
          const extent=section[1]===4?1.54:id==='CN'?10.76:banking?7.255*Math.cos(.046):id==='US5'&&section[1]===7.35?3.17:section[1]*.5
          const gap=id==='SG'?.605:id==='US2'?.88:id==='FR'?-1:0
          deckOrigin.set((deckStart.x+deckEnd.x)*.5,height,(deckStart.y+deckEnd.y)*.5,extent)
          deckAxis.set(deckStart.z,deckStart.w,deckBounds.w,gap)
          deckSlope.set(deckStart.z,deckStart.w).multiplyScalar(banking?Math.tan(.046):0)
        }
      }else deckOrigin.w=0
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
    const station=code==='JP'&&Number.isFinite(sim.progress)?T.MathUtils.euclideanModulo(sim.progress,sim.path.track.length):0
    uniforms.fenceCoverage.value.set(+hasCatchFence(code,station,-1),+hasCatchFence(code,station,1))
    if(road&&Number.isFinite(sim.side)&&Number.isFinite(road.width)&&Number.isFinite(road.rx)&&Number.isFinite(road.rz)){
      const left=road.wallInsetLeft??0,right=road.wallInsetRight??0
      const halfWidth=road.width+5.52-(tunnel?1.475:oval?.075:0)-(left+right)*.5
      const bend=T.MathUtils.clamp(road.curve??0,-.09,.09)
      barrierTaper(uniforms.wallTaper.value,sim.path,sim.progress,bend,road.width+5.52-left,road.width+5.52-right)
      uniforms.roadBend.value=bend/Math.max(.25,1.-bend*(left-right)*.5)
      uniforms.barrierFrame.value.set(road.rx,road.rz,sim.side+(right-left)*.5,halfWidth)
    }else if(!force)uniforms.barrierFrame.value.set(0,0,0,0)
    const barrier=uniforms.barrierFrame.value
    const clearance=barrier.w>0?barrier.w-Math.abs(barrier.z):Infinity
    const nearWall=clearance<4.8&&Math.abs(clearance-lastClearance)>.95
    const deckEast=position.x-deckOrigin.x,deckSouth=position.z-deckOrigin.z
    const deckNear=deckOrigin.w>0&&distance>5&&Math.abs(deckEast*deckAxis.x+deckSouth*deckAxis.y)<deckOrigin.w+8&&
      Math.abs(deckSouth*deckAxis.x-deckEast*deckAxis.y)<deckAxis.z+3
    const crossing=tunnel!==null&&covered!==null&&covered!==tunnel
    const frozen=lastClock!==null&&lastClock===sim?.clock&&position.distanceToSquared(uniforms.roadCenter.value)<1e-8&&frameNormal.dot(uniforms.roadNormal.value)>.999999
    capture.clock=sim?.clock
    if(!first&&!force&&timestamp!==-Infinity&&frozen&&!crossing)return
    lastClock=sim?.clock??null;lastUpdate=now
    uniforms.roadCenter.value.copy(position)
    uniforms.roadNormal.value.copy(frameNormal)
    uniforms.probeMix.value=T.MathUtils.smoothstep(elapsed,0,duration)
    for(const pose of uniforms.trafficAfter.value)trackRival(sim?.rivals,pose,position)
    if(uniforms.probeMix.value<1)for(const pose of uniforms.trafficBefore.value)trackRival(sim?.rivals,pose,position)
    const nearbyChange=elapsed>=240&&trafficChanged(sim,position)
    const interval=crossing?95:deckNear?150:nearWall?210:nearbyChange?240:320
    if(!reset&&(elapsed<interval||(!crossing&&!deckNear&&!nearWall&&!nearbyChange&&distance<7&&tilt>.998&&elapsed<1500))){
      sampleShift(uniforms.afterShift.value,last)
      if(uniforms.probeMix.value<1)sampleShift(uniforms.beforeShift.value,previousPosition)
      return
    }
    const travelTime=captureClock===null?0:sim?.clock-captureClock
    const expectedTravel=travelTime*Math.abs(sim?.speed??0)
    const fastTravel=travelTime>0&&travelTime<.65&&distance<54&&Math.abs(distance-expectedTravel)<distance*.18
    const blend=!reset&&detailed&&tilt>.9945&&(distance<28||fastTravel)
    const index=blend?1-activeIndex:Math.max(0,activeIndex)
    const target=targets[index]??=new T.WebGLCubeRenderTarget(resolution,{
      type:reflectionType(renderer),generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    })
    const active=renderer.shadowMap.autoUpdate,pending=renderer.shadowMap.needsUpdate,visible=rig.root.visible,xr=renderer.xr.enabled
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    camera.renderTarget=target
    camera.position.copy(position).addScaledVector(uniforms.roadNormal.value,1.05)
    rig.root.visible=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false
    const autoWorld=scene.matrixWorldAutoUpdate
    try{
      if(autoWorld){scene.updateMatrixWorld();scene.matrixWorldAutoUpdate=false}
      camera.update(renderer,scene)
    }catch(error){
      invalidate()
      throw error
    }finally{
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
    duration=blend?T.MathUtils.lerp(T.MathUtils.clamp(elapsed*.6,135,245),45,motion):1
    if(nearbyChange)duration=Math.min(duration,90)
    if(crossing)duration=Math.min(duration,68)
    if(deckNear)duration=Math.min(duration,55)
    uniforms.probeMix.value=blend?0:1
    previousPosition.copy(last)
    if(blend)sampleShift(uniforms.beforeShift.value,previousPosition)
    uniforms.afterShift.value.set(0,0,0)
    activeIndex=index;covered=tunnel;lastClearance=clearance;captureClock=lastClock
    if(blend){
      const next=uniforms.trafficBefore.value
      uniforms.trafficBefore.value=uniforms.trafficAfter.value
      uniforms.trafficAfter.value=next
    }
    trafficChanged(sim,position,true)
    last.copy(position);lastNormal.copy(uniforms.roadNormal.value);timestamp=performance.now()
    if(first)for(const surface of rig.finish)if(!surface.envMap)attach(surface)
  }
  function release(){
    invalidate()
    capture.scene=null
    deckSection=deckPath=null;deckOrigin.w=0
    for(const pose of uniforms.trafficBefore.value)pose.rival=null
    for(const pose of uniforms.trafficAfter.value)pose.rival=null
    for(const [surface,layer] of surfaces){
      layer.active=false
      surface.dispose();surface.needsUpdate=true
    }
    for(const surface of rig.finish)restoreProbe(surface)
    surfaces.clear()
    uniforms.probeBefore.value=uniforms.probeAfter.value=camera.renderTarget=null
    for(const target of targets)target.dispose()
    traffic.length=0;targets.length=0;activeIndex=-1;timestamp=-Infinity;covered=null;lastClock=captureClock=null;lastClearance=Infinity
  }
  return {update,dispose(){
    if(disposed)return
    renderer.domElement.removeEventListener('webglcontextrestored',invalidate)
    release();disposed=true
  }}
}

export function rainReflections(renderer,vehicles=[],path=null,roadReflections=true){
  if(path)wetFinish(vehicles,true)
  let disposed=false
  function updateFinish(clock,progress,speed,sim){
    roadWakes.get(path)?.update(clock,sim)
    if(vehicles.length&&path?.track&&Number.isFinite(progress)){
      updateWetFinish(vehicles[0],clock,shelter(path.track,progress,sim?.side),speed,sim?.rivals?.length?sprayWash(sim):null,sim?.wiperPhase,sim)
    }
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
  let hullEnabled=renderer.getPixelRatio()>=2
  let hulls=hullEnabled?reflectionHulls(vehicles):null
  const size=new T.Vector2(),depth=new T.DepthTexture(1,1,T.UnsignedIntType)
  const target=new T.WebGLRenderTarget(1,1,{type:reflectionType(renderer),depthTexture:depth})
  const scene=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const wallCount=8
  const wallData=Array.from({length:(wallCount+1)*2},()=>new T.Vector4())
  const bends=Array.from({length:wallCount/2},()=>new T.Vector4()),midpoint=new T.Vector4()
  const entrance=new T.Vector4(),exit=new T.Vector4()
  let wallShelter=null
  let wallCursor=-1,wallAnchor=-1,wallEnabled=Boolean(path?.get&&path.count>1&&renderer.getPixelRatio()>=1.35)
  function defines(){
    const options={}
    if(hullEnabled)options.PRECISE_FILTER=1
    if(hullEnabled&&hulls.count)options.VEHICLE_COUNT=hulls.count
    if(hullEnabled&&vehicles.length)options.ROAD_CAPTURE=1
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
    vehicleHulls:{value:hulls?.uniforms.vehicleHulls.value??[]},
    image:{value:target.texture},depth:{value:depth},projection:{value:new T.Matrix4()},toWorld:{value:new T.Matrix4()},
    inverseScreen:{value:new T.Vector4()},inverseDepth:{value:new T.Vector4()},
    rainFrame:{value:new T.Vector4()},wallSegments:{value:wallData},wallFrame:{value:new T.Vector4(0,path?.step??3,0,0)},
    wallBends:{value:bends},rainEntrance:{value:entrance},rainExit:{value:exit},
    localBefore:{value:null},localAfter:{value:null},priorEye:{value:new T.Vector4(0,0,0,0)},currentEye:{value:new T.Vector4(0,0,0,0)}
  },vertexShader:`
    varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
  `,fragmentShader:`
    varying vec2 coord;
    uniform sampler2D image,depth;
    uniform mat4 projection,toWorld;
    uniform vec4 inverseScreen,inverseDepth;
    uniform vec4 rainFrame;
    #define pixelSize rainFrame.xy
    #define strideRatio rainFrame.z
    #define rainClock rainFrame.w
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
        if(distanceSq>=576.)return vec4(0.);
        float along=dot(shift,ray);
        float travel=sqrt(900.-distanceSq+along*along)-along;
        vec3 direction=(shift+ray*travel)/30.;
        float weight=eye.w*(1.-smoothstep(64.,576.,distanceSq))*smoothstep(.045,.19,direction.y);
        if(weight<=0.)return vec4(0.);
        vec3 radiance=textureLod(capture,direction,level).rgb;
        return vec4(min(radiance,vec3(1.65))*weight,weight);
      }
    #endif
    ${hullIntersection}
    vec2 viewDepth(vec2 uv){
      float sampleDepth=texture2D(depth,uv).r*2.-1.;
      return inverseDepth.xy*sampleDepth+inverseDepth.zw;
    }
    vec3 unproject(vec2 uv){
      vec2 projected=viewDepth(uv);
      vec2 lateral=inverseScreen.xy*(uv*2.-1.)+inverseScreen.zw;
      return vec3(lateral,projected.x)/projected.y;
    }
    float depthAt(vec2 uv){
      vec2 projected=viewDepth(uv);
      return projected.x/projected.y;
    }
    bool roadPixel(float mask){return mask>.135&&mask<.54;}
    float hash(vec2 pos){
      vec3 key=fract(pos.xyx*vec3(.1031,.1030,.0973));
      key+=dot(key,key.yzx+33.33);
      return fract((key.x+key.y)*key.z);
    }
    float noise(vec2 pos){
      vec2 cell=floor(pos),part=fract(pos);
      part=part*part*(3.-2.*part);
      return mix(mix(hash(cell),hash(cell+vec2(1,0)),part.x),mix(hash(cell+vec2(0,1)),hash(cell+vec2(1)),part.x),part.y);
    }
    vec2 rainRing(vec2 point,float footprint,vec3 normal){
      float exposure=1.;
      #ifdef WALL_COUNT
        float intoCover=dot(point-rainEntrance.xy,rainEntrance.zw);
        #ifdef SUZUKA_CROSSING
        float outOfCover=intoCover-24.;
        #else
        float outOfCover=dot(point-rainExit.xy,rainExit.zw);
        #endif
        if(dot(rainEntrance.zw,rainEntrance.zw)>.5)exposure=smoothstep(-.85,.85,max(-intoCover,outOfCover));
        if(exposure<=0.)return vec2(0.);
      #endif
      vec2 grid=point*2.7;
      vec2 cell=floor(grid);
      float clock=rainClock+hash(cell);
      float age=fract(clock);
      vec2 seed=cell+mod(floor(clock),256.)*vec2(1.31,3.73);
      vec2 center=.30+.40*vec2(hash(seed+9.),hash(seed.yx-13.));
      vec3 rain=vec3(${rainfallWind.east},-7.65,${rainfallWind.south});
      vec2 drift=(rain-normal*dot(rain,normal)).xz;
      vec2 offset=fract(grid)-center-drift*(.012*age);
      float rise=dot(offset,normal.xz)/normal.y;
      float radius=sqrt(dot(offset,offset)+rise*rise);
      float phase=(radius-age*.26)*23.;
      float echo=phase+1.98;
      float band=phase*exp(-phase*phase)+.37*echo*exp(-echo*echo);
      float gain=smoothstep(.0,.08,age)*(1.-smoothstep(.28,.92,age));
      gain*=1.-smoothstep(.235,.3,length(fract(grid)-center));
      return (offset+rise*normal.xz/normal.y)/max(radius,.01)*band*gain*exposure*(1.-smoothstep(.006,.028,footprint));
    }
    vec3 filterNeighbor(vec2 texel,vec2 colorUV,vec3 center,float reference,float tolerance){
      vec4 neighbor=texture2D(image,colorUV);
      float difference=abs(depthAt(texel)-reference);
      float weight=smoothstep(.68,.96,neighbor.a)*(1.-smoothstep(tolerance,tolerance*2.,difference));
      return mix(center,neighbor.rgb,weight);
    }
    vec3 reflectionTap(vec2 uv,vec3 center,float reference,float tolerance){
      if(strideRatio>1.2)return texture2D(image,uv).rgb;
      vec2 sampleCoord=uv/pixelSize;
      vec2 texel=(floor(sampleCoord)+.5)*pixelSize;
      #ifdef PRECISE_FILTER
        vec3 nearest=filterNeighbor(texel,texel,center,reference,tolerance);
        float offset=fract(sampleCoord.y)-.5;
        if(abs(offset)<.0625)return nearest;
        vec2 adjacent=texel+vec2(0.,sign(offset)*pixelSize.y);
        return mix(nearest,filterNeighbor(adjacent,adjacent,center,reference,tolerance),abs(offset));
      #else
        return filterNeighbor(texel,uv,center,reference,tolerance);
      #endif
    }
    vec3 sampleReflection(vec2 uv,vec3 center,float hitDepth,float travel,float water,float grazing){
      float roughness=mix(.26,.097,water);
      float cone=roughness*roughness;
      float projected=projection[1][1]*.5*travel/max(.25,-hitDepth);
      float extent=clamp(projected*cone*.4,pixelSize.y*.24,.013);
      vec2 spread=extent*vec2((pixelSize.x/pixelSize.y)*mix(.68,.36,grazing),1.+.46*grazing);
      float tolerance=.045-.012*hitDepth;
      vec2 diagonal=vec2(spread.x,-spread.y);
      vec3 outer=reflectionTap(uv+spread,center,hitDepth,tolerance)+reflectionTap(uv-spread,center,hitDepth,tolerance)
        +reflectionTap(uv+diagonal,center,hitDepth,tolerance)+reflectionTap(uv-diagonal,center,hitDepth,tolerance);
      float weight=mix(.78,.49,water);
      if(strideRatio<1.2&&extent>pixelSize.y){
        vec2 inner=vec2(0.,spread.y*.38);
        vec3 middle=reflectionTap(uv+inner,center,hitDepth,tolerance)+reflectionTap(uv-inner,center,hitDepth,tolerance);
        outer=mix(outer,middle*2.,.61*smoothstep(1.,2.5,extent/pixelSize.y));
      }
      return mix(center,outer*.25,weight);
    }
    vec3 roadTangent(vec3 origin,vec3 tangent,vec2 offset){
      vec3 left=origin-unproject(coord-offset);
      vec3 right=unproject(coord+offset)-origin;
      float span=length(tangent)*2.;
      float error=max(abs(left.z+right.z-4.*tangent.z),abs(left.z-right.z));
      float confidence=1.-smoothstep(.12,.42,error/max(.003,span));
      return mix(tangent,(left+right)*.25,confidence);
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
        girderRow(row,slope,spacing,4.,.069,0.,slabRise,spread,.75,contact);
        girderRow(row,slope,spacing,4.,.255,.0065,.0955,spread,1.,contact);
        girderRow(row,slope,spacing,4.,.255,1.2915,1.3805,spread,1.,contact);
        float deckEdge=crossingDeck.w-abs(row+slope*slabRise);
        vec3 panel=vec3(.065,.069,.064),beam=vec3(.042,.067,.058);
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
        if(deckEdge< -spread)slabRise=maxRise+1.;
        if(contact.x>=slabRise)contact.y=-1.;
        #elif defined(QUEBEC_BRIDGE)
        float slabRise=.775;
        girderRow(row,slope,1.71,4.,.29,0.,slabRise,spread,1.,contact);
        float deckEdge=7.45-abs(row+slope*slabRise);
        vec3 panel=vec3(.095,.104,.115),beam=vec3(.03,.042,.057);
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
        #elif defined(MARINA_BRIDGE)
        float slabRise=.065;
        if(abs(lateral)<wallFrame.w-.5)girderRow(row,slope,1.36,4.,.125,0.,slabRise,spread,1.,contact);
        float deckEdge=6.7-abs(row+slope*slabRise);
        vec3 panel=vec3(.21,.224,.252),beam=vec3(.046,.057,.079);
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
        #endif
        float rise=min(contact.x,slabRise);
        travel+=rise/climb;
        if(travel>=nearest)return;
        #ifdef SUZUKA_CROSSING
        lateral=(dot(origin.xz+ray.xz*travel-crossingDeck.xy,across)+grade*(origin.y+ray.y*travel-wallFrame.z))*pitchScale;
        #else
        lateral+=rise*dot(ray.xz,across)/climb;
        #endif
        edge=min(max(deckEdge,contact.y),wallFrame.w-abs(lateral));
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
      void crestLimit(vec3 left,vec3 right,vec3 origin,vec3 ray,vec2 perpendicular,float horizontalScale,inout float nearest){
        float nearSide=dot(left.xz-origin.xz,perpendicular);
        float farSide=dot(right.xz-origin.xz,perpendicular);
        if(nearSide*farSide>=0.)return;
        vec3 pavement=mix(left,right,nearSide/(nearSide-farSide));
        float travel=dot(pavement.xz-origin.xz,ray.xz)*horizontalScale;
        float clearance=origin.y+travel*ray.y-pavement.y;
        if(travel>.4&&travel<nearest&&clearance<-.035&&clearance> -2.5)nearest=travel;
      }
    #endif
    vec3 geometricReflection(vec3 origin,vec3 ray,vec3 base,float strength,float limit,float water,vec3 pavementNormal){
      float nearest=min(limit,26.);
      vec3 background=base;
      vec4 meshLayer=vec4(0.);
      float meshDistance=26.;
      vec4 rearLayer=vec4(0.);
      float rearDistance=26.;
      #if defined(WALL_COUNT) || defined(ROAD_CAPTURE)
        vec3 worldOrigin=(toWorld*vec4(origin,1.)).xyz;
        vec3 worldRay=mat3(toWorld)*ray;
        float exposure=step(26.,nearest);
      #endif
      #ifdef WALL_COUNT
        vec2 perpendicular=vec2(-worldRay.z,worldRay.x);
        float horizontalScale=1./max(.00001,dot(worldRay.xz,worldRay.xz));
        if(worldRay.y<.38){
          for(int section=0;section<WALL_COUNT;section++){
            vec4 left=wallSegments[section],right=wallSegments[section+WALL_COUNT+1];
            if(section>0)crestLimit(left.xyz,right.xyz,worldOrigin,worldRay,perpendicular,horizontalScale,nearest);
            if(max(left.w,right.w)>.012){
              vec3 middleLeft=(left.xyz+wallSegments[section+1].xyz)*.5;
              vec3 middleRight=(right.xyz+wallSegments[section+WALL_COUNT+2].xyz)*.5;
              middleLeft.xz+=wallBend(section);middleRight.xz+=wallBend(section+WALL_COUNT);
              middleLeft.y+=left.w;middleRight.y+=right.w;
              crestLimit(middleLeft,middleRight,worldOrigin,worldRay,perpendicular,horizontalScale,nearest);
            }
          }
        }
        exposure=step(26.,nearest);
        #ifdef MONACO_TUNNEL
          ceilingReflection(worldOrigin,worldRay,base,strength,nearest,background);
          exposure=step(26.,nearest);
        #else
          bridgeReflection(worldOrigin,worldRay,base,strength,water,nearest,background,exposure);
        #endif
        float openSky=exposure;
        for(int side=0;side<2;side++){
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
              #elif defined(SUZUKA_WALL)
                float segment=firstStation+(floor(stepOffset)+.5)*wallStep;
                if(segment>(side==0?2550.:2502.)&&segment<2651.)top=1.02;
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
        if(currentEye.w+priorEye.w>0.&&exposure>0.&&worldRay.y>.06){
          float level=.65+3.7*(1.-water)*(1.-water);
          vec4 local=environmentSample(localAfter,currentEye,worldOrigin,worldRay,level);
          if(priorEye.w>0.)local+=environmentSample(localBefore,priorEye,worldOrigin,worldRay,level);
          float visibility=.68*strength*smoothstep(.06,.22,worldRay.y);
          background+=(local.rgb-local.a*base)*(exposure*visibility);
        }
      #endif
      float cone=.012*(1.-water)*(1.-water);
      float obstacle=nearest;
      vec3 reflected=missingReflection(origin,ray,base,strength,obstacle,background,cone,pavementNormal);
      if(rearDistance<obstacle)reflected=mix(reflected,rearLayer.rgb,rearLayer.w);
      if(meshDistance<obstacle)return mix(reflected,meshLayer.rgb,meshLayer.w);
      return reflected;
    }
    vec3 trace(vec3 origin,vec3 ray,vec3 base,float strength,float water,float bias,float grazing,vec3 pavementNormal){
      float start=bias;
      float stride=max(.052,bias);
      float maxStride=strideRatio<1.2?mix(14.,5.6,grazing):20.;
      float limit=26.,confidence=0.;
      vec3 screenHit=base;
      vec4 clipOrigin=projection*vec4(origin,1.);
      vec4 clipRay=projection*vec4(ray,0.);
      for(int index=0;index<42;index++){
        float travel=start+stride;
        if(travel>90.)break;
        vec4 clip=clipOrigin+travel*clipRay;
        if(clip.w<=0.||clip.z< -clip.w){
          if(ray.z>=0.)break;
          start=travel;stride=min(stride*strideRatio,maxStride);continue;
        }
        if(clip.z>clip.w)break;
        vec2 uv=clip.xy/(2.*clip.w)+.5;
        if(any(lessThanEqual(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(1))))break;
        float gap=depthAt(uv)-(origin.z+travel*ray.z);
        if(gap>0.&&gap<1.8*stride+.25){
          float nearHit=start,farHit=travel;
          for(int stepIndex=0;stepIndex<5;stepIndex++){
            float mid=(nearHit+farHit)*.5;
            vec4 test=clipOrigin+mid*clipRay;
            vec2 midUV=test.w>0.?test.xy/(2.*test.w)+.5:vec2(-1.);
            bool visible=test.w>0.&&test.z>=-test.w&&test.z<=test.w&&
              all(greaterThan(midUV,vec2(0)))&&all(lessThan(midUV,vec2(1)));
            if(visible&&depthAt(midUV)>origin.z+mid*ray.z){farHit=mid;uv=midUV;}else nearHit=mid;
          }
          vec2 centerUV=(floor(uv/pixelSize)+.5)*pixelSize;
          vec4 hit=texture2D(image,centerUV);
          float hitDepth=depthAt(centerUV);
          float error=hitDepth-(origin.z+farHit*ray.z);
          float thickness=.15+.06*stride;
          vec2 separation=(centerUV-coord)/pixelSize;
          if(roadPixel(hit.a)&&error<thickness&&farHit>.42&&dot(separation,separation)>16.){
            limit=farHit-bias;
            break;
          }
          if(hit.a>.7&&error<thickness&&dot(separation,separation)>2.25){
            vec2 margin=min(uv,1.-uv);
            float border=smoothstep(.0,.06,min(margin.x,margin.y));
            #ifdef VEHICLE_COUNT
              float nearVehicle=0.;
              if(uv.y>.75&&hitDepth> -11.&&vehicleAt(origin+farHit*ray))nearVehicle=1.-smoothstep(5.,11.,-hitDepth);
              border=min(border,smoothstep(.0,.06+.19*nearVehicle,1.-uv.y));
            #endif
            float fade=border*(1.-smoothstep(39.,90.,farHit));
            fade*=smoothstep(1.5,4.,length(separation))*(1.-smoothstep(.6*thickness,thickness,error));
            vec3 blurred=sampleReflection(uv,hit.rgb,hitDepth,farHit,water,grazing);
            screenHit=mix(base,blurred,strength);
            if(fade>=1.)return screenHit;
            confidence=fade;
            limit=max(.025,farHit-bias);
            #ifdef VEHICLE_COUNT
              limit+=.32*nearVehicle*(1.-border);
            #endif
            break;
          }
        }
        start=travel;stride=min(stride*strideRatio,maxStride);
      }
      return mix(geometricReflection(origin,ray,base,strength,limit,water,pavementNormal),screenHit,confidence);
    }
    void main(){
      vec4 source=texture2D(image,coord);
      vec3 origin=unproject(coord);
      vec3 horizontal=dFdx(origin),vertical=dFdy(origin);
      float range=strideRatio<1.2?86.:72.;
      bool pavement=roadPixel(source.a)&&origin.z> -range;
      float stabilization=smoothstep(8.,19.,-origin.z);
      if(pavement&&stabilization>0.&&strideRatio<1.2){
        horizontal=mix(horizontal,roadTangent(origin,horizontal,vec2(pixelSize.x*2.,0.)),stabilization);
        vertical=mix(vertical,roadTangent(origin,vertical,vec2(0.,pixelSize.y*2.)),stabilization);
      }
      vec3 gradient=cross(horizontal,vertical);
      vec3 normal=gradient*inversesqrt(max(dot(gradient,gradient),1.e-24));
      vec2 point=(toWorld*vec4(origin,1.)).xz;
      float footprint=max(length(dFdx(point)),length(dFdy(point)));
      vec3 worldNormal=mat3(toWorld)*normal;
      float edgeContinuity=(1.-smoothstep(.04,.32,fwidth(source.a)))*(1.-smoothstep(.24,.54,source.a));
      if(pavement&&worldNormal.y>.65&&edgeContinuity>.01){
        vec3 incident=normalize(origin);
        float puddles=mix(noise(point*1.18),.5,smoothstep(.13,.62,footprint));
        float textureDetail=mix(noise(point*4.),.5,smoothstep(.035,.16,footprint));
        float broadFilm=mix(noise(point*.23),.5,smoothstep(.66,2.5,footprint));
        float localFilm=smoothstep(.28,.78,puddles*.63+textureDetail*.2+broadFilm*.17);
        float pool=clamp((.24-source.a)/.09,0.,1.);
        float water=mix(.69*localFilm,1.,pool);
        vec2 ripple=vec2(noise(point*8.3),noise(point.yx*7.7+18.))-.5;
        vec3 perturbation=vec3(ripple.x,0.,ripple.y)*mix(.022,.005,water)*(1.-smoothstep(.025,.105,footprint));
        if(footprint<.028&&water>.24&&strideRatio<1.2)perturbation.xz+=rainRing(point,footprint,worldNormal)*.034*smoothstep(.24,.8,water);
        perturbation-=worldNormal*dot(perturbation,worldNormal);
        vec3 geometricNormal=normal;
        normal=normalize(normal+perturbation*mat3(toWorld));
        vec3 ray=reflect(incident,normal);
        ray=normalize(mix(reflect(incident,geometricNormal),ray,smoothstep(.005,.035,dot(ray,geometricNormal))));
        float incidence=clamp(dot(normal,-incident),0.,1.);
        float grazing=1.-smoothstep(.05,.52,incidence);
        float fresnel=.15+.85*pow(1.-incidence,3.);
        float fade=1.-smoothstep(48.,range,-origin.z);
        float bias=clamp(footprint*.13,.022,.088);
        vec3 reflected=trace(origin+bias*geometricNormal,ray,source.rgb,fade*fresnel*(.41+.5*water),water,bias,grazing,geometricNormal);
        source.rgb=mix(source.rgb,reflected,edgeContinuity);
      }
      gl_FragColor=vec4(source.rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `})
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material);plane.frustumCulled=false;scene.add(plane)
  function setQuality(ratio){
    const detailed=ratio>=2,walls=Boolean(path?.get&&path.count>1&&ratio>=1.35)
    if(hullEnabled===detailed&&wallEnabled===walls)return
    if(detailed)hulls??=reflectionHulls(vehicles)
    hullEnabled=detailed;wallEnabled=walls;wallCursor=wallAnchor=-1
    material.dispose()
    if(detailed)material.uniforms.vehicleHulls=hulls.uniforms.vehicleHulls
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
    }
  }
  function updateCapture(world,clock,progress){
    const {localBefore,localAfter,priorEye,currentEye}=material.uniforms
    const capture=hullEnabled&&roadCaptures.get(vehicles[0])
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
  return {render(world,camera,clock=performance.now()*.001,progress,speed,sim){
    if(disposed)return
    renderer.getDrawingBufferSize(size)
    if(!size.x||!size.y)return
    target.setSize(size.x,size.y)
    setQuality(renderer.getPixelRatio())
    updateWalls(camera,progress)
    updateFinish(clock,progress??(wallCursor>=0?wallCursor*path.step:null),speed,sim)
    updateCapture(world,clock,progress)
    material.uniforms.rainFrame.value.set(1/size.x,1/size.y,renderer.getPixelRatio()<=1?1.26:1.184,clock*1.85%256)
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    try{renderer.setRenderTarget(target);renderer.render(world,camera)}finally{renderer.setRenderTarget(previous,face,level)}
    if(hullEnabled)hulls.update(camera,clock)
    material.uniforms.projection.value.copy(camera.projectionMatrix)
    const inverse=camera.projectionMatrixInverse.elements
    material.uniforms.inverseScreen.value.set(inverse[0],inverse[5],inverse[12],inverse[13])
    material.uniforms.inverseDepth.value.set(inverse[10],inverse[11],inverse[14],inverse[15])
    material.uniforms.toWorld.value.copy(camera.matrixWorld)
    renderer.render(scene,screen)
  },dispose(){
    if(disposed)return
    disposed=true
    if(path)wetFinish(vehicles,false)
    hulls=null;vehicles=[];path=null;wallShelter=null;wallData.length=bends.length=0
    material.uniforms.vehicleHulls.value=[]
    material.uniforms.image.value=null
    material.uniforms.depth.value=null
    material.uniforms.localBefore.value=material.uniforms.localAfter.value=null
    scene.remove(plane);plane.geometry.dispose();material.dispose();target.dispose()
  }}
}
