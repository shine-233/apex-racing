import {Int16BufferAttribute,Quaternion,Vector3} from 'three'
import {rainfallWind} from './weather-cover.js'

const wetSurfaces=new WeakMap()
const orientation=new Quaternion(),gravity=new Vector3(),inertia=new Vector3()
const strokePhases=Float64Array.from({length:64},(_,index)=>Math.asin(Math.sqrt(index/63))/Math.PI)

export function windshieldProjector(wipers){
  const {sample}=wipers
  const bottom=sample(new Vector3(),0,0),top=sample(new Vector3(),0,1)
  const near=Math.min(bottom.z,top.z)-.26,far=Math.max(bottom.z,top.z)+.26
  const halfWidth=sample(new Vector3(),1,.5).x
  const current=new Vector3(),side=new Vector3(),up=new Vector3(),error=new Vector3()
  return (point,result)=>{
    if(point.z<near||point.z>far||point.y<bottom.y-.26)return false
    let east=Math.min(1,Math.max(-1,point.x/halfWidth))
    let height=Math.min(1,Math.max(0,(point.z-bottom.z)/(top.z-bottom.z)))
    for(let iteration=0;iteration<6;iteration++){
      error.subVectors(point,sample(current,east,height))
      if(error.lengthSq()<1e-8)break
      const step=east>.5?-.001:.001,rise=height>.5?-.001:.001
      sample(side,east+step,height).sub(current).divideScalar(step)
      sample(up,east,height+rise).sub(current).divideScalar(rise)
      const width=side.lengthSq(),depth=up.lengthSq(),cross=side.dot(up)
      const determinant=width*depth-cross*cross
      if(determinant<1e-8)break
      const lateral=side.dot(error),vertical=up.dot(error)
      east=Math.max(-1,Math.min(1,east+(depth*lateral-cross*vertical)/determinant))
      height=Math.max(0,Math.min(1,height+(width*vertical-cross*lateral)/determinant))
    }
    if(!(sample(current,east,height).distanceToSquared(point)<.000016))return false
    result.across=east;result.height=height
    return true
  }
}

function windshieldCoordinates(position,map,wipers,direction){
  const project=windshieldProjector(wipers),point=new Vector3(),result={}
  const cache=new Map()
  for(let index=0;index<position.count;index++){
    point.fromBufferAttribute(position,index)
    const key=Math.round(point.x*4096)+16384*(Math.round(point.y*4096)+16384*Math.round(point.z*4096))
    const cached=cache.get(key)
    if(cached!==undefined){map.copyAt(index,map,cached);continue}
    cache.set(key,index)
    if(project(point,result))map.setXY(index,result.across,direction*result.height)
  }
}

function prepareWipers(rig,wet){
  const wipers=rig.body?.userData?.wipers
  if(!wipers?.sample||wet.wipers===wipers)return
  const {rearWiper,glazing}=rig.body.userData
  for(const {geometry,material} of rig.body.children){
    if(material!==glazing||!geometry||geometry.hasAttribute('windshieldUV'))continue
    const position=geometry.attributes.position
    const map=new Int16BufferAttribute(position.count*2,2,true)
    windshieldCoordinates(position,map,wipers,1)
    if(rearWiper)windshieldCoordinates(position,map,rearWiper,-1)
    geometry.setAttribute('windshieldUV',map)
  }
  wet.wipers=wipers
  const {pivots,scale,pivotHeight,startAngle,angleSpan,minRadius,maxRadius}=wipers
  wet.pivots.value.set([pivots[0],1/scale[0],pivots[1]??0,pivots.length>1?1/scale[1]:0])
  wet.arc.value.set([pivotHeight,startAngle,angleSpan,minRadius])
  wet.tip.value.set([maxRadius,rearWiper?.maxRadius??0])
  if(rearWiper){
    wet.rearHinge.value.set([rearWiper.pivots[0],1/rearWiper.scale[0]])
    wet.rearArc.value.set([rearWiper.pivotHeight,rearWiper.startAngle,rearWiper.angleSpan,rearWiper.minRadius])
  }
}

function sweepGlass(wet,elapsed,cover,wind,phase){
  const sweep=wet.wipers.sweep,previous=wet.previous
  const trace=wet.trace.value
  const rate=.13+(1-cover)*(.74+Math.abs(wind)*.73)+Math.max(wet.spray.value[0],wet.spray.value[1])*1.46
  const fade=Math.exp(-elapsed*rate)
  const timed=Number.isFinite(phase)&&Number.isFinite(wet.phase)
  const fresh=timed&&elapsed>.68
  const end=timed&&phase<wet.phase?1+phase:phase
  for(let index=0;index<trace.length;index++){
    let crossing=-1
    if(fresh)trace[index]=0
    else if(timed&&end>wet.phase){
      const outbound=strokePhases[index]
      const passed=Math.max(outbound+Math.floor(end-outbound),1-outbound+Math.floor(end-(1-outbound)))
      crossing=(passed-wet.phase)/(end-wet.phase)
    }else if(previous!==sweep)crossing=(index/(trace.length-1)-previous)/(sweep-previous)
    trace[index]=crossing>=0&&crossing<=1?Math.exp((crossing-1)*elapsed*rate):trace[index]*fade
  }
  wet.previous=sweep
  wet.phase=phase
}

const sweptGlass=`
  varying vec2 bladePoint;
  uniform float fineMoisture;
  uniform vec4 bladePivots;
  uniform vec4 bladeArc;
  uniform vec2 bladeTip,rearHinge;
  uniform vec4 rearArc;
  uniform vec4 bladeTrace[16];
  float bladePath(vec2 hinge,vec4 arc,float tip){
    vec2 offset=vec2((hinge.x-bladePoint.x)*hinge.y,abs(bladePoint.y)-arc.x);
    float radius=length(offset);
    if(radius<arc.w||radius>tip)return 0.;
    float angle=(atan(offset.y,offset.x)-arc.y)/arc.z;
    if(angle<0.||angle>1.)return 0.;
    float sector=angle*63.;
    int lower=min(int(sector),62),upper=lower+1;
    float recent=mix(bladeTrace[lower/4][lower%4],bladeTrace[upper/4][upper%4],sector-float(lower));
    return recent*smoothstep(0.,.014,min(radius-arc.w,tip-radius));
  }
  float glassWater(){
    float cleaned=0.;
    if(bladePoint.y<0.&&bladeTip.y>0.)cleaned=bladePath(rearHinge,rearArc,bladeTip.y);
    else if(bladePoint.y>bladeArc.x&&bladeTip.x>0.){
      cleaned=bladePath(bladePivots.xy,bladeArc,bladeTip.x);
      if(bladePivots.w!=0.)cleaned=max(cleaned,bladePath(bladePivots.zw,bladeArc,bladeTip.x));
    }
    return 1.-.96*cleaned;
  }
`

const surfaceNoise=`
  varying vec3 finishPoint;
  uniform float finishWet;
  uniform vec3 finishFlow;
  uniform vec3 finishCrossflow;
  uniform vec2 finishSpray;
  #ifndef USE_NORMALMAP_OBJECTSPACE
    uniform mat3 normalMatrix;
  #endif
  vec3 finishGrain(vec3 point){
    vec3 cell=fract(point*vec3(.1031,.1030,.0973));
    cell+=dot(cell,cell.yxz+33.33);
    return fract((cell.xxy+cell.yxx)*cell.zyx)-.5;
  }
  vec3 finishWaves(vec3 point){
    vec3 phase=point.xyz+point.yzx*.57-point.zxy*.31;
    return sin(phase+sin(phase.yzx*.47))*.62+sin(phase.zxy*1.71+phase*.25)*.38;
  }
  vec3 finishNormal(vec3 axis,vec3 slope){
    vec3 offset=normalMatrix*slope;
    return normalize(axis+offset-axis*dot(offset,axis));
  }
  vec2 beadSlope(vec2 plane,float edge,float salt){
    vec3 seed=finishGrain(vec3(floor(plane),salt));
    vec2 delta=fract(plane)-.5-seed.xy*.43;
    float radius=.17+seed.z*.17;
    float coverage=1.-smoothstep(radius-edge,radius+edge,length(delta));
    float retention=fract(dot(seed,vec3(3.1,5.6,2.3)))*.86;
    coverage*=smoothstep(retention,retention+.14,finishWet);
    return delta*(coverage*.27/radius);
  }
  vec2 slidingSlope(vec2 plane,vec2 motion,vec2 velocity,float edge,float salt){
    float rate=length(velocity);
    if(rate<.002)return vec2(0.);
    vec2 cell=plane-motion;
    vec3 seed=finishGrain(vec3(floor(cell),salt));
    vec2 delta=fract(cell)-.5-seed.xy*.36;
    vec2 direction=velocity/rate;
    float stretch=.25+.52*smoothstep(.08,.94,rate);
    float along=dot(delta,direction);
    float tail=1.-smoothstep(-.21,.03,along);
    vec2 ellipse=delta-direction*along*stretch;
    float radius=(.083+seed.z*.045)*(1.-tail*.39);
    float coverage=1.-smoothstep(radius-edge,radius+edge,length(ellipse));
    coverage*=1.-smoothstep(.22,.31,abs(along));
    return ellipse*(coverage*.17/radius)*smoothstep(-.04,.19,seed.x)*finishWet;
  }
  float sprayDensity(){
    float wash=mix(finishSpray.x,finishSpray.y,smoothstep(-.54,.54,finishPoint.x));
    return wash*(1.-smoothstep(-.22,.72,finishPoint.z));
  }
  vec3 wetSlope(vec3 axis,float span){
    vec3 localNormal=normalize(axis*normalMatrix);
    vec3 weight=smoothstep(vec3(.38),vec3(.92),abs(localNormal));
    weight/=max(.001,dot(weight,vec3(1.)));
    vec3 point=finishPoint*93.;
    float edge=clamp(span*60.,.016,.24);
    vec3 slope=vec3(0.);
    if(weight.x>0.)slope.zy+=beadSlope(point.zy,edge,19.)*weight.x;
    if(weight.y>0.)slope.xz+=beadSlope(point.xz,edge,37.)*weight.y;
    if(weight.z>0.)slope.xy+=beadSlope(point.xy,edge,43.)*weight.z;
    float wash=sprayDensity();
    if(wash>.005&&span<.0021){
      vec3 mist=finishPoint*166.;
      vec3 spray=vec3(0.);
      if(weight.x>0.)spray.zy+=beadSlope(mist.zy,edge*1.35,53.)*weight.x;
      if(weight.y>0.)spray.xz+=beadSlope(mist.xz,edge*1.35,59.)*weight.y;
      if(weight.z>0.)spray.xy+=beadSlope(mist.xy,edge*1.35,67.)*weight.z;
      slope+=spray*wash*(1.-smoothstep(.0007,.0021,span));
    }
    if(span<.0028){
      vec3 flow=vec3(finishCrossflow.x,-finishFlow.x,finishFlow.y);
      vec3 velocity=vec3(finishCrossflow.y,finishCrossflow.z,finishFlow.z);
      float moving=1.-smoothstep(.0012,.0028,span);
      point=finishPoint*51.;
      if(weight.x>0.)slope.zy+=slidingSlope(point.zy,flow.zy,velocity.zy,edge*.55,71.)*weight.x*moving;
      if(weight.y>0.)slope.xz+=slidingSlope(point.xz,flow.xz,velocity.xz,edge*.55,94.)*weight.y*moving;
      if(weight.z>0.)slope.xy+=slidingSlope(point.xy,flow.xy,velocity.xy,edge*.55,87.)*weight.z*moving;
    }
    return slope*smoothstep(-.6,.23,localNormal.y)*(1.-smoothstep(.0008,.004,span));
  }
`

const metalBase=`
  float grainCoverage=1.-smoothstep(.00035,.0018,finishSpan);
  if(grainCoverage>0.){
    vec3 sparkle=finishGrain(floor(finishPoint*890.))*grainCoverage;
    normal=finishNormal(normal,sparkle*.045);
    float flake=sparkle.z*.036;
    roughnessFactor=clamp(roughnessFactor-flake,.11,.97);
    metalnessFactor=clamp(metalnessFactor+flake*1.3,0.,1.);
  }
`

const varnish=`
  #ifdef USE_CLEARCOAT
    float peelCoverage=1.-smoothstep(.0012,.0065,finishSpan);
    if(peelCoverage>0.){
      vec3 peel=finishWaves(finishPoint*482.);
      clearcoatNormal=finishNormal(clearcoatNormal,peel*.0047*peelCoverage);
    }
    if(finishWet>0.&&finishSpan<.004)clearcoatNormal=finishNormal(clearcoatNormal,wetSlope(nonPerturbedNormal,finishSpan));
  #endif
`

const laminate=`
  float glassCoverage=1.-smoothstep(.006,.038,finishSpan);
  if(glassCoverage>0.){
    vec3 strain=finishWaves(finishPoint*vec3(29.,63.,36.));
    normal=finishNormal(normal,strain*.0017*glassCoverage);
    roughnessFactor+=strain.z*.006*glassCoverage;
  }
  float mist=0.;
  if(finishWet>0.&&finishSpan<.018){
    float residue=glassWater();
    if(finishSpan<.004)normal=finishNormal(normal,wetSlope(nonPerturbedNormal,finishSpan)*residue);
    float scatter=smoothstep(.0006,.0035,finishSpan)*(1.-smoothstep(.01,.018,finishSpan));
    mist=residue*scatter*(.28*fineMoisture+.72*sprayDensity());
    roughnessFactor+=.071*mist;
  }
  float glassFacing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  float glassTravel=1./sqrt(1.-.433*(1.-glassFacing*glassFacing));
  diffuseColor.rgb*=exp((1.-glassTravel)*vec3(.93,.38,.16));
  diffuseColor.a=1.-(1.-diffuseColor.a)*exp(-.225*mist*glassTravel);
  float edgeReflectance=pow(1.-glassFacing,5.);
  diffuseColor.a=mix(diffuseColor.a,1.,edgeReflectance*.94);
`

function layer(material,coating,wet){
  const compile=material.onBeforeCompile
  const signature=material.customProgramCacheKey()+(coating?'-paint-grain-v1':'-laminated-v3')
  if(!coating)material.defaultAttributeValues={...material.defaultAttributeValues,windshieldUV:[0,0]}
  material.customProgramCacheKey=()=>signature
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.finishWet=wet
    shader.uniforms.finishFlow=wet.flow
    shader.uniforms.finishCrossflow=wet.crossflow
    shader.uniforms.finishSpray=wet.spray
    shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      finishPoint=position;`)
    shader.fragmentShader=surfaceNoise+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float finishSpan=max(length(dFdx(finishPoint)),length(dFdy(finishPoint)));
      ${coating?metalBase:laminate}`)
    if(coating)shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
      ${varnish}`)
    else{
      shader.uniforms.fineMoisture=wet.mist
      shader.uniforms.bladeTrace=wet.trace
      shader.uniforms.bladePivots=wet.pivots
      shader.uniforms.bladeArc=wet.arc
      shader.uniforms.bladeTip=wet.tip
      shader.uniforms.rearHinge=wet.rearHinge
      shader.uniforms.rearArc=wet.rearArc
      shader.vertexShader='attribute vec2 windshieldUV;\nvarying vec2 bladePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        bladePoint=windshieldUV;`)
      shader.fragmentShader=sweptGlass+shader.fragmentShader
    }
  }
}

export function vehicleFinish(paint,glass){
  const wet={value:0,views:0,clock:null,flow:{value:new Float32Array(3)},crossflow:{value:new Float32Array(3)},spray:{value:new Float32Array(2)},distance:0,drift:0,fall:0}
  wetSurfaces.set(paint,wet)
  layer(paint,true,wet)
  if(glass){
    wet.mist={value:0}
    wet.trace={value:new Float32Array(64)}
    wet.arc={value:new Float32Array(4)}
    wet.pivots={value:new Float32Array(4)}
    wet.tip={value:new Float32Array(2)}
    wet.rearArc={value:new Float32Array(4)}
    wet.rearHinge={value:new Float32Array(2)}
    layer(glass,false,wet)
  }
}

export function finishMoisture(material){
  return wetSurfaces.get(material)
}

export function wetFinish(vehicles,active){
  for(const rig of vehicles)for(const surface of rig.finish){
    const wet=wetSurfaces.get(surface)
    if(!wet)continue
    wet.views=Math.max(0,wet.views+(active?1:-1))
    if(active&&wet.views===1){
      wet.value=1
      wet.crossflow.value[2]=-.53/2.8
      if(wet.mist)wet.mist.value=1
      if(wet.trace)prepareWipers(rig,wet)
    }
    if(!wet.views){
      wet.value=0;wet.clock=null;wet.flow.value.fill(0);wet.spray.value.fill(0);wet.trace?.value.fill(0);wet.distance=0
      wet.crossflow.value.fill(0);wet.drift=wet.fall=0
      if(wet.mist)wet.mist.value=0
    }
  }
}

export function updateSurfaceWater(wet,elapsed,cover,wind){
  const target=1-.46*cover
  const decay=Math.exp(-elapsed/(target<wet.value?3.8:1.1))
  wet.value=target+(wet.value-target)*decay
  if(wet.mist){
    const exposure=1-cover
    const lifetime=(exposure<wet.mist.value?2.65:.64)/(1+1.6*Math.abs(wind))
    wet.mist.value=exposure+(wet.mist.value-exposure)*Math.exp(-elapsed/lifetime)
  }
}

export function updateWetFinish(rig,clock,cover,speed=0,wash=null,phase,motion=null){
  for(const surface of rig.finish){
    const wet=wetSurfaces.get(surface)
    if(!wet?.views||wet.clock===clock)continue
    const flow=wet.flow.value
    const spray=wet.spray.value
    const heading=Number.isFinite(motion?.yaw)
    const east=heading?Math.cos(motion.yaw)*(1-cover):0
    const south=heading?Math.sin(motion.yaw)*(1-cover):0
    const headwind=rainfallWind.south*east-rainfallWind.east*south
    const wind=Math.tanh((speed+headwind)/41)
    const gust=rainfallWind.east*east+rainfallWind.south*south
    const crosswind=Math.tanh((gust-(motion?.lat??0))/41)
    gravity.set(0,-.53,0)
    if(rig.root?.quaternion&&rig.body?.quaternion){
      orientation.multiplyQuaternions(rig.root.quaternion,rig.body.quaternion).invert()
      gravity.applyQuaternion(orientation)
    }
    if(motion?.lateral||motion?.accel){
      inertia.set(-(motion.lateral||0),0,motion.accel||0).clampLength(0,28).multiplyScalar(.53/9.81)
      if(rig.body?.quaternion)inertia.applyQuaternion(orientation.copy(rig.body.quaternion).invert())
      gravity.add(inertia)
    }
    const along=wind+gravity.z/2.8,across=crosswind+gravity.x/2.8
    if(wet.clock===null||clock<wet.clock){
      wet.value=1;wet.distance=0;wet.drift=0;wet.fall=-clock*gravity.y;spray.fill(0)
      if(wet.mist)wet.mist.value=1
      if(wet.wipers){wet.trace.value.fill(0);wet.previous=wet.wipers.sweep;wet.phase=phase}
    }
    else{
      const elapsed=clock-wet.clock
      updateSurfaceWater(wet,elapsed,cover,wind)
      const prior=elapsed<=.15?.5:0
      wet.distance+=elapsed*2.8*(along+(flow[2]-along)*prior)
      wet.drift+=elapsed*2.8*(across+(wet.crossflow.value[1]-across)*prior)
      wet.fall-=elapsed*(gravity.y+(wet.crossflow.value[2]*2.8-gravity.y)*prior)
      for(let side=0;side<2;side++){
        const amount=(side?wash?.right:wash?.left)??0
        const retention=Math.exp(-elapsed/(amount>spray[side] ? .16 : 1.65-.85*Math.abs(wind)))
        spray[side]=amount+(spray[side]-amount)*retention
      }
      if(wet.wipers)sweepGlass(wet,elapsed,cover,wind,phase)
    }
    flow[0]=wet.fall;flow[1]=wet.distance;flow[2]=along
    wet.crossflow.value[0]=wet.drift;wet.crossflow.value[1]=across;wet.crossflow.value[2]=gravity.y/2.8
    wet.clock=clock
  }
}
