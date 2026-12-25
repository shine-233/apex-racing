import {Int16BufferAttribute,Quaternion,Uint8BufferAttribute,Vector3} from 'three'
import {rainfallWind} from './weather-cover.js'
import {receivePanelShadow} from './sun-shadow.js'
import {createPaintDeposits} from './paint-weathering.js'
import {paintGLSL} from './paint-surface.js'
import {varnishUniforms,varnishLayers,flakeSpread,lightVarnish,beadVariance,wetF0} from './paint-optics.js'
import {glassF0,glassGLSL,glassIOR} from './paint-glass.js'
export {updateRaceFinish} from './paint-weathering.js'

const wetSurfaces=new WeakMap()
const wetGlass=new WeakMap()
const bladeCoordinates=new WeakMap()
const orientation=new Quaternion(),gravity=new Vector3(),inertia=new Vector3()
const strokePhases=Float64Array.from({length:64},(_,index)=>Math.asin(Math.sqrt(index/63))/Math.PI)

export function windshieldProjector(wipers,ordered=false){
  const {sample}=wipers
  const bottom=sample(new Vector3(),0,0),top=sample(new Vector3(),0,1)
  const near=Math.min(bottom.z,top.z)-.26,far=Math.max(bottom.z,top.z)+.26
  const halfWidth=sample(new Vector3(),1,.5).x
  const current=new Vector3(),side=new Vector3(),up=new Vector3(),error=new Vector3()
  function solve(point,result,east,height){
    for(let iteration=0;iteration<=6;iteration++){
      error.subVectors(point,sample(current,east,height))
      if(iteration===6||error.lengthSq()<1e-8)break
      const step=east>.5?-.001:.001,rise=height>.5?-.001:.001
      sample(side,east+step,height).sub(current).divideScalar(step)
      sample(up,east,height+rise).sub(current).divideScalar(rise)
      const width=side.lengthSq(),depth=up.lengthSq(),cross=side.dot(up)
      const determinant=width*depth-cross*cross
      if(determinant<1e-8)break
      const lateral=side.dot(error),vertical=up.dot(error)
      const nextEast=Math.max(-1,Math.min(1,east+(depth*lateral-cross*vertical)/determinant))
      const nextHeight=Math.max(0,Math.min(1,height+(width*vertical-cross*lateral)/determinant))
      if(nextEast===east&&nextHeight===height)break
      east=nextEast; height=nextHeight
    }
    if(!(error.lengthSq()<.000016))return false
    result.across=east;result.height=height
    return true
  }
  // Consecutive unique corners of a panel normally lie on one grid row.
  // Predict the next coordinates by a secant, then solve on the exact roof
  // surface. Fall back to the geometric seed at seams, turns and other panes.
  // Damage projections are unordered and always start from the geometric seed.
  const previous=ordered&&new Vector3(),forecast=ordered&&new Vector3()
  let samples=0,lastU,lastV,nextU,nextV
  return (point,result)=>{
    if(point.z<near||point.z>far||point.y<bottom.y-.26)return false
    const predicted=samples>=2&&nextU>=-1&&nextU<=1&&nextV>=0&&nextV<=1&&
      forecast.distanceToSquared(point)<.000004&&solve(point,result,nextU,nextV)
    if(!predicted){
      const east=Math.min(1,Math.max(-1,point.x/halfWidth))
      const height=Math.min(1,Math.max(0,(point.z-bottom.z)/(top.z-bottom.z)))
      if(!solve(point,result,east,height)){
        samples=0
        return false
      }
    }
    if(ordered){
      if(samples){
        forecast.copy(point).multiplyScalar(2).sub(previous)
        nextU=2*result.across-lastU
        nextV=2*result.height-lastV
      }
      samples++
      previous.copy(point)
      lastU=result.across;lastV=result.height
    }
    return true
  }
}

function windshieldCoordinates(position,wipers,rearWiper,edge){
  const front=windshieldProjector(wipers,true),rear=rearWiper&&windshieldProjector(rearWiper,true)
  const point=new Vector3(),result={}
  const map=new Int16BufferAttribute(position.count*2,2,true)
  const apron=edge?Math.abs(wipers.sample(point,0,1).z-wipers.sample(point,0,0).z)*.21:0
  const IndexArray=position.count<65536?Uint16Array:Uint32Array
  // Leave room for linear probing even when the pane is fully indexed.
  const slots=new IndexArray(Math.ceil(position.count*1.5))
  for(let index=0;index<position.count;index++){
    point.fromBufferAttribute(position,index)
    const east=Math.round(point.x*4096),up=Math.round(point.y*4096),south=Math.round(point.z*4096)
    const hash=Math.imul(east,73856093)^Math.imul(up,19349663)^Math.imul(south,83492791)
    let bucket=(hash>>>0)%slots.length
    while(slots[bucket]){
      const cached=slots[bucket]-1
      if(Math.round(position.getX(cached)*4096)===east&&
        Math.round(position.getY(cached)*4096)===up&&
        Math.round(position.getZ(cached)*4096)===south)break
      bucket=(bucket+1)%slots.length
    }
    if(slots[bucket]){
      map.copyAt(index,map,slots[bucket]-1)
      if(edge)edge.copyAt(index,edge,slots[bucket]-1)
      continue
    }
    slots[bucket]=index+1
    const back=rear&&rear(point,result)
    if(!back&&!front(point,result))continue
    const {across,height}=result
    map.setXY(index,across,back?-height:height)
    if(edge){
      const bottom=back?.034:Math.max(.06,apron-.04*across*across)
      const clearance=Math.min(1-Math.abs(across),1-height,height-bottom+.029)
      edge.setX(index,Math.min(1,Math.max(1/255,1-clearance*11)))
    }
  }
  return map
}

export function glassEdge(body){
  const {wipers,rearWiper,glazing}=body.userData
  if(!wipers?.sample||!glazing?.transparent)return
  for(const {geometry,material} of body.children){
    if(material!==glazing||!geometry)continue
    const position=geometry.attributes.position
    const edge=new Uint8BufferAttribute(position.count,1,true)
    // The dry ceramic border and wet blade share one inverse surface projection.
    // Keep the UVs on the CPU until a wet session actually binds the attribute.
    const coordinates=windshieldCoordinates(position,wipers,rearWiper,edge)
    bladeCoordinates.set(edge,coordinates)
    bladeCoordinates.set(geometry,coordinates)
    geometry.setAttribute('glassBorder',edge)
  }
}

// Inward half-plane normals of each blade's angular sweep. A point outside
// either boundary by half a feather cannot contribute to the angular fade.
function bladeBounds(output,{startAngle,angleSpan}){
  const end=startAngle+angleSpan
  output.set([-Math.sin(startAngle),Math.cos(startAngle),Math.sin(end),-Math.cos(end)])
}

function prepareWipers(rig,wet){
  const wipers=rig.body?.userData?.wipers
  if(!wipers?.sample||wet.wipers===wipers)return
  const {rearWiper,glazing}=rig.body.userData
  for(const {geometry,material} of rig.body.children){
    if(material!==glazing||!geometry||geometry.hasAttribute('windshieldUV'))continue
    const position=geometry.attributes.panelRest??geometry.attributes.position
    const cached=glassCoordinates(geometry)
    const map=cached?.count===position.count?cached:windshieldCoordinates(position,wipers,rearWiper)
    geometry.setAttribute('windshieldUV',map)
    wet.windshieldMaps??=new Map()
    wet.windshieldMaps.set(geometry,map)
  }
  wet.wipers=wipers
  const {pivots,scale,pivotHeight,startAngle,angleSpan,minRadius,maxRadius}=wipers
  wet.pivots.value.set([pivots[0],1/scale[0],pivots[1]??0,pivots.length>1?1/scale[1]:0])
  wet.arc.value.set([pivotHeight,startAngle,angleSpan,minRadius])
  bladeBounds(wet.bounds.value,wipers)
  wet.tip.value.set([maxRadius,rearWiper?.maxRadius??0])
  if(rearWiper){
    bladeBounds(wet.rearBounds.value,rearWiper)
    wet.rearHinge.value.set([rearWiper.pivots[0],1/rearWiper.scale[0]])
    wet.rearArc.value.set([rearWiper.pivotHeight,rearWiper.startAngle,rearWiper.angleSpan,rearWiper.minRadius])
  }
}

function releaseWipers(wet){
  if(wet.windshieldMaps){
    for(const [geometry,map] of wet.windshieldMaps){
      if(geometry.getAttribute('windshieldUV')!==map)continue
      geometry.dispose()
      geometry.deleteAttribute('windshieldUV')
    }
    wet.windshieldMaps=null
  }
  wet.wipers=null
  wet.tip.value.fill(0)
  wet.trace.value.fill(0)
}

function sweepGlass(wet,elapsed,cover,wind,phase){
  const sweep=wet.wipers.sweep,previous=wet.previous
  const trace=wet.trace.value
  const rate=.13+(1-cover)*(.74+Math.abs(wind)*.73)+Math.max(wet.spray.value[0],wet.spray.value[1])*1.46
  const fade=Math.exp(-elapsed*rate)
  const timed=Number.isFinite(phase)&&Number.isFinite(wet.phase)
  const fresh=timed&&elapsed>.68
  const end=timed&&phase<wet.phase?1+phase:phase
  if(fresh)trace.fill(0)
  else if(timed&&end>wet.phase){
    const cycle=Math.floor(end),phaseInCycle=end-cycle
    for(let index=0;index<trace.length;index++){
      const outbound=strokePhases[index]
      const inbound=1-outbound
      const passed=cycle+(phaseInCycle>=inbound?inbound:phaseInCycle>=outbound?outbound:inbound-1)
      const crossing=(passed-wet.phase)/(end-wet.phase)
      trace[index]=crossing>=0&&crossing<=1?Math.exp((crossing-1)*elapsed*rate):trace[index]*fade
    }
  }else if(previous!==sweep){
    for(let index=0;index<trace.length;index++){
      const crossing=(index/(trace.length-1)-previous)/(sweep-previous)
      trace[index]=crossing>=0&&crossing<=1?Math.exp((crossing-1)*elapsed*rate):trace[index]*fade
    }
  }else{
    for(let index=0;index<trace.length;index++)trace[index]*=fade
  }
  wet.previous=sweep
  wet.phase=phase
}

const sweptGlass=`
  #ifndef OPAQUE
    ${glassGLSL}
  #endif
  varying vec2 bladePoint;
  varying float fritBand;
  uniform float fineMoisture;
  uniform vec4 bladePivots;
  uniform vec4 bladeArc,bladeBounds;
  uniform vec2 bladeTip,rearHinge;
  uniform vec4 rearArc,rearBounds;
  uniform vec4 bladeTrace[16];
  vec2 bladePath(vec2 hinge,vec4 arc,vec4 bounds,float tip,float feather){
    vec2 offset=vec2((hinge.x-bladePoint.x)*hinge.y,abs(bladePoint.y)-arc.x);
    float squared=dot(offset,offset);
    float margin=min(dot(bounds.xy,offset),dot(bounds.zw,offset));
    if(squared<arc.w*arc.w||squared>tip*tip||margin<=-.5*feather)return vec2(0.);
    float radius=sqrt(squared);
    float angle=(atan(offset.y,offset.x)-arc.y)/arc.z;
    float strokeEdge=min(angle,1.-angle)*arc.z*radius;
    if(strokeEdge<=-.5*feather)return vec2(0.);
    float sector=clamp(angle,0.,1.)*63.;
    int lower=min(int(sector),62),upper=lower+1;
    float recent=mix(bladeTrace[lower/4][lower%4],bladeTrace[upper/4][upper%4],sector-float(lower));
    float radialEdge=min(radius-arc.w,tip-radius);
    float cleared=recent*smoothstep(0.,max(.014,feather),radialEdge)*smoothstep(-.5*feather,.5*feather,strokeEdge);
    return vec2(cleared,radius);
  }
  vec2 glassWater(float feather){
    vec2 wiped=vec2(0.);
    bool rear=bladePoint.y<0.&&bladeTip.y>0.;
    bool front=bladePoint.y>bladeArc.x&&bladeTip.x>0.;
    int blades=rear?1:front?(bladePivots.w!=0.?2:1):0;
    for(int blade=0;blade<blades;blade++){
      vec2 hinge=rear?rearHinge:(blade==0?bladePivots.xy:bladePivots.zw);
      vec2 path=bladePath(hinge,rear?rearArc:bladeArc,rear?rearBounds:bladeBounds,rear?bladeTip.y:bladeTip.x,feather);
      if(blade==0||path.x>wiped.x)wiped=path;
    }
    float streak=0.;
    if(wiped.x>0.&&feather<.014){
      float phase=wiped.y*242.+1.5*sin(wiped.y*83.);
      float line=smoothstep(.54,.98,sin(phase));
      streak=wiped.x*wiped.x*line*(1.-smoothstep(.004,.014,feather));
    }
    return vec2(1.-.96*wiped.x,streak);
  }
`

const surfaceNoise=`
  varying vec3 finishPoint;
  uniform float finishWet;
  uniform vec3 finishFlow;
  uniform vec3 finishCrossflow;
  uniform mat3 finishSlide;
  uniform vec2 finishSpray;
  #ifndef USE_NORMALMAP_OBJECTSPACE
    uniform mat3 normalMatrix;
  #endif
  // Largest singular value of the projected pixel. Comparing the two screen
  // axes alone underestimates the footprint at oblique camera roll angles.
  float finishFootprint(vec3 across,vec3 down){
    float xx=dot(across,across),yy=dot(down,down),xy=dot(across,down);
    return sqrt(.5*(xx+yy+length(vec2(xx-yy,2.*xy))));
  }
  vec3 finishGrain(vec3 point){
    vec3 cell=fract(point*vec3(.1031,.1030,.0973));
    cell+=dot(cell,cell.yxz+33.33);
    return fract((cell.xxy+cell.yxx)*cell.zyx)-.5;
  }
  vec3 finishWaves(vec3 point,float span,float amplitude,out float variance){
    vec3 phase=point.xyz+point.yzx*.57-point.zxy*.31;
    float broad=.62*(1.-smoothstep(1.,3.1,span));
    float detail=.38*(1.-smoothstep(.84,1.57,span));
    // Each sinusoid contributes half its squared amplitude to the slope
    // variance. Accumulate the energy lost to filtering in the specular lobe.
    variance=.5*amplitude*amplitude*max(0.,.62*.62+.38*.38-broad*broad-detail*detail);
    vec3 waves=sin(phase+sin(phase.yzx*.47))*broad;
    if(detail>0.)waves+=sin(phase.zxy*1.71+phase*.25)*detail;
    return waves;
  }
  vec3 finishNormal(vec3 axis,vec3 slope){
    vec3 offset=normalMatrix*slope;
    return normalize(axis+offset-axis*dot(offset,axis));
  }
  float dropBoundary(vec2 center,float edge){
    float distanceToEdge=.5-max(abs(center.x),abs(center.y));
    return smoothstep(0.,edge,distanceToEdge);
  }
  vec2 beadSlope(vec2 plane,float edge,float salt){
    vec3 seed=finishGrain(vec3(floor(plane),salt));
    vec2 center=fract(plane)-.5;
    vec2 delta=center-seed.xy*.43;
    float radius=.17+seed.z*.17;
    float squared=dot(delta,delta);
    if(squared>=(radius+edge)*(radius+edge))return vec2(0.);
    float coverage=1.-smoothstep(radius-edge,radius+edge,sqrt(squared));
    if(finishWet<1.){
      float retention=fract(dot(seed,vec3(3.1,5.6,2.3)))*.86;
      coverage*=smoothstep(retention,retention+.14,finishWet);
    }
    coverage*=dropBoundary(center,edge);
    return delta*(coverage*.21/radius);
  }
  vec2 slidingSlope(vec2 plane,vec2 motion,vec3 slide,float edge,float salt){
    if(slide.z==0.)return vec2(0.);
    vec2 cell=plane-motion;
    vec3 seed=finishGrain(vec3(floor(cell),salt));
    vec2 center=fract(cell)-.5;
    vec2 delta=center-seed.xy*.36;
    float along=dot(delta,slide.xy);
    if(abs(along)>=.31||seed.x<=-.04)return vec2(0.);
    float tail=1.-smoothstep(-.21,.03,along);
    vec2 ellipse=delta-slide.xy*along*slide.z;
    float radius=(.083+seed.z*.045)*(1.-tail*.39);
    float coverage=1.-smoothstep(radius-edge,radius+edge,length(ellipse));
    coverage*=(1.-smoothstep(.22,.31,abs(along)))*dropBoundary(center,edge);
    return ellipse*(coverage*.14/radius)*smoothstep(-.04,.19,seed.x)*finishWet;
  }
  float sprayDensity(){
    float wash=mix(finishSpray.x,finishSpray.y,smoothstep(-.54,.54,finishPoint.x));
    return wash*(1.-smoothstep(-.22,.72,finishPoint.z));
  }
  vec3 wetSlope(vec3 localNormal,float span,float wash){
    vec3 weight=smoothstep(vec3(.38),vec3(.92),abs(localNormal));
    weight/=max(.001,dot(weight,vec3(1.)));
    float edge=clamp(span*60.,.016,.24);
    // Project every nonzero axis with the same order and grain seeds. Use
    // one kernel per water family, shared by the glass and paint programs.
    const vec3 beadSalt=vec3(19.,37.,43.),mistSalt=vec3(53.,59.,67.),flowSalt=vec3(71.,94.,87.);
    int planes=weight.z>0.?3:weight.y>0.?2:1;
    int layers=wash>.005&&span<.0021?2:1;
    vec3 slope=vec3(0.);
    for(int layer=0;layer<layers;layer++){
      vec3 point=finishPoint*(layer==0?93.:166.);
      vec3 salt=layer==0?beadSalt:mistSalt;
      vec3 drops=vec3(0.);
      for(int axis=0;axis<planes;axis++){
        if(weight[axis]<=0.)continue;
        vec2 uv=axis==0?point.zy:axis==1?point.xz:point.xy;
        vec2 drop=beadSlope(uv,layer==0?edge:edge*1.35,salt[axis])*weight[axis];
        if(axis==0)drops.zy+=drop;
        else if(axis==1)drops.xz+=drop;
        else drops.xy+=drop;
      }
      if(layer==0)slope=drops;
      else slope+=drops*wash*(1.-smoothstep(.0007,.0021,span));
    }
    if(span<.0028){
      vec3 flow=vec3(finishCrossflow.x,-finishFlow.x,finishFlow.y);
      float moving=1.-smoothstep(.0012,.0028,span);
      vec3 point=finishPoint*51.;
      for(int axis=0;axis<planes;axis++){
        if(weight[axis]<=0.)continue;
        vec2 uv=axis==0?point.zy:axis==1?point.xz:point.xy;
        vec2 wind=axis==0?flow.zy:axis==1?flow.xz:flow.xy;
        vec2 drop=slidingSlope(uv,wind,finishSlide[axis],edge*.55,flowSalt[axis])*weight[axis]*moving;
        if(axis==0)slope.zy+=drop;
        else if(axis==1)slope.xz+=drop;
        else slope.xy+=drop;
      }
    }
    return slope;
  }
  vec3 finishWater(vec3 localNormal,float span,float wash,float residue,out float variance){
    float film=residue*smoothstep(-.6,.23,localNormal.y);
    variance=0.;
    if(film<=0.)return vec3(0.);
    float detail=1.-smoothstep(.0008,.004,span);
    vec3 slope=vec3(0.);
    if(detail>0.){
      slope=wetSlope(localNormal,span,wash)*(film*detail);
      float footprint=min(span*520.,1.);
      variance=min(.0016,dot(slope,slope)*.077)*footprint*footprint;
    }
    // Transfer unresolved normal variance to the specular lobe. A bead
    // occupies about 9% of its cell with a peak slope of .21 and a mean
    // squared radius of .5. The finer spray layer fades out sooner.
    float unresolved=1.-detail*detail;
    float spray=wash*wash*smoothstep(.0007,.0021,span);
    variance+=${beadVariance}*finishWet*film*film*(unresolved+spray);
    return slope;
  }
  float filteredFinish(float roughness,float variance){
    float alpha=roughness*roughness;
    return min(1.,sqrt(sqrt(alpha*alpha+variance)));
  }
`

const paintNoise=`
  uniform float studioPaint;
  vec3 flakeLayer(vec3 point,float salt){
    vec3 offset=fract(point)-.5;
    float mask=1.-smoothstep(.04,.25,dot(offset,offset));
    return finishGrain(floor(point)+salt)*mask;
  }
`

const metalBase=`
  // Metallic platelets show a darker, more saturated base at grazing angles.
  // Keep the colour change below the clear coat so its highlights stay neutral.
  float paintCoverage=1.-smoothstep(.0012,.0065,finishSpan);
  float paintFacing=isOrthographic?normal.z:dot(normal,normalize(vViewPosition));
  float paintGrazing=1.-clamp(paintFacing,0.,1.);
  float paintFlop=mix(1.,paintCoverage,studioPaint)*metalnessFactor*paintGrazing;
  diffuseColor.rgb*=1.-paintFlop*(.40-.16*diffuseColor.rgb);
  if(studioPaint>0.){
    float pearl=smoothstep(.34,.86,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)));
    roughnessFactor+=.057+.065*pearl;
    diffuseColor.rgb*=1.-.156*pearl;
  }else roughnessFactor=min(1.,roughnessFactor+${flakeSpread}*paintFlop*paintGrazing);
  float grainCoverage=1.-smoothstep(.00024,.00105,finishSpan);
  if(grainCoverage>0.){
    vec3 lattice=finishPoint*720.;
    const vec3 grainAxis=vec3(2.,3.,4.);
    lattice-=grainAxis*(2./29.)*dot(lattice,grainAxis);
    vec3 sparkle=(flakeLayer(lattice,0.)+flakeLayer(lattice+.5,137.))*grainCoverage;
    normal=finishNormal(normal,sparkle*.068);
    float flake=sparkle.z*.045;
    float flakeAlpha=roughnessFactor*roughnessFactor;
    float resolvedVariance=.00018*grainCoverage*grainCoverage;
    float filteredRoughness=sqrt(sqrt(max(flakeAlpha*flakeAlpha-resolvedVariance,0.)));
    roughnessFactor=clamp(filteredRoughness-flake,.11,.97);
    metalnessFactor=clamp(metalnessFactor+flake*1.3,0.,1.);
  }
`

const varnish=`
  #ifdef USE_CLEARCOAT
    float coatVariance=0.;
    vec3 panelAxis=vec3(0.);
    float panelWash=0.;
    if(finishWet>0.){
      panelAxis=normalize(nonPerturbedNormal*normalMatrix);
      panelWash=sprayDensity();
    }
    vec3 coatSlope=vec3(0.);
    if(paintCoverage>0.){
      vec3 phase=finishPoint*482.;
      float amplitude=.0047*paintCoverage;
      if(studioPaint>0.){
        phase+=1.33*sin(phase.yzx*.51+phase.zxy*.29)+.67*sin(phase.zxy*.83-phase*.43);
        amplitude*=.79-.53*smoothstep(.0009,.0032,finishSpan);
      }
      coatSlope=finishWaves(phase,finishSpan*482.,amplitude,coatVariance)*amplitude;
    }
    // Beads remain present when all individual normals fall below one pixel.
    if(finishWet>0.){
      float waterVariance;
      coatSlope+=finishWater(panelAxis,finishSpan,panelWash,1.,waterVariance);
      coatVariance+=waterVariance;
    }
    if(paintCoverage>0.)clearcoatNormal=finishNormal(clearcoatNormal,coatSlope);
  #endif
`

const laminate=`
  float glassCoverage=1.-smoothstep(.006,.038,finishSpan);
  vec3 windowAxis=normalize(nonPerturbedNormal*normalMatrix);
  float mist=0.,paneVariance=0.,paneWet=0.;
  vec3 paneSlope=vec3(0.);
  if(glassCoverage>0.){
    float amplitude=.0017*glassCoverage;
    vec3 strain=finishWaves(finishPoint*vec3(29.,63.,36.),finishSpan*63.,amplitude,paneVariance);
    paneSlope=strain*amplitude;
    roughnessFactor+=strain.z*.006*glassCoverage;
  }
  if(finishWet>0.){
    // Keep the integrated droplet coverage as the blade trace fades. Only
    // nearby windows need the radial sweep and individual trailing streaks.
    vec2 film=vec2(1.,0.);
    if(finishSpan<.018){
      vec2 blade=glassWater(clamp(finishSpan*1.6,.004,.025));
      film=mix(blade,film,smoothstep(.006,.018,finishSpan));
    }
    float wash=sprayDensity(),waterVariance;
    paneSlope+=finishWater(windowAxis,finishSpan,wash,film.x,waterVariance);
    paneVariance+=waterVariance;
    mist=film.x*smoothstep(.0006,.0035,finishSpan)*(.28*fineMoisture+.72*wash)+.26*film.y;
    paneWet=film.x*finishWet*(.11+.23*abs(windowAxis.y)+.18*fineMoisture+.31*wash);
    diffuseColor.rgb+=vec3(.003,.004,.005)*film.y;
    roughnessFactor+=.071*mist;
  }
  if(paneVariance>0.)roughnessFactor=filteredFinish(roughnessFactor,paneVariance);
  if(glassCoverage>0.)normal=finishNormal(normal,paneSlope);
  float glassFacing=clamp(isOrthographic?normal.z:dot(normal,normalize(vViewPosition)),0.,1.);
  #ifdef OPAQUE
    float glassTravel=inversesqrt(1.-(1.-glassFacing*glassFacing)*${1/(glassIOR*glassIOR)});
    diffuseColor.rgb*=exp((1.-glassTravel)*vec3(.93,.38,.16));
  #else
    float paneOpacity=diffuseColor.a;
    #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
      // Smoked side windows bake their edge density into vertex colours.
      // Attenuate the transmitted cabin as well as the scattering tint.
      paneOpacity=1.-(1.-paneOpacity)*mix(.17,1.,smoothstep(.11,.92,vColor.g));
    #endif
    vec4 paneOptics=carLaminate(glassFacing,paneOpacity,mist,paneWet,windowAxis,finishPoint);
    diffuseColor.a=paneOptics.x;
    diffuseColor.rgb*=exp((1.-paneOptics.w)*vec3(.93,.38,.16))*(.22+.48*mist)*paneOptics.z;
    metalnessFactor=0.;
    float bandAA=clamp(fwidth(fritBand)*.54,.012,.24);
    if(fritBand>.43){
      float fired=smoothstep(.67-bandAA,.69+bandAA,fritBand);
      float fade=smoothstep(.43,.68,fritBand);
      float dots=.39*fade;
      if(fade>0.&&fired<1.&&finishSpan<.0038){
        const vec2 dotScale=vec2(152.,182.);
        vec2 cell=finishPoint.xz*dotScale;
        cell.x+=.5*mod(floor(cell.y),2.);
        vec2 pixelX=finishAcross.xz*dotScale,pixelY=finishDown.xz*dotScale;
        float radius=.354*sqrt(fade),pixel=max(.001,.5*finishFootprint(vec3(pixelX,0.),vec3(pixelY,0.)));
        float ink=1.-smoothstep(radius-pixel,radius+pixel,length(fract(cell)-.5));
        dots=mix(ink*smoothstep(0.,.18,fade),dots,smoothstep(.0011,.0038,finishSpan));
      }
      float frit=mix(dots,1.,fired);
      float bevel=1.-smoothstep(.012,.035+bandAA,abs(fritBand-.62));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0025,.0038,.0046),frit);
      diffuseColor.a=mix(diffuseColor.a,.994,frit);
      roughnessFactor+=.038*frit-.009*bevel;
    }
  #endif
`

// Material clones share the same shader source, but keep separate values for
// damage, moisture, pigments and wipers. Retain only one exact source pair per
// family so a changed upstream hook can never inherit stale shader text.
const lacquerSource={},windowSource={},gridSource={}
function reuseSource(shader,cache){
  if(cache.output&&cache.vertex===shader.vertexShader&&cache.fragment===shader.fragmentShader){
    shader.vertexShader=cache.output.vertex
    shader.fragmentShader=cache.output.fragment
    return true
  }
  cache.vertex=shader.vertexShader
  cache.fragment=shader.fragmentShader
  cache.output=null
  return false
}
function rememberSource(shader,cache){
  cache.output={vertex:shader.vertexShader,fragment:shader.fragmentShader}
}

function layer(material,coating,wet){
  material.vehicleFinish={coating,wet}
  const compile=material.onBeforeCompile
  const signature=material.customProgramCacheKey()+(coating?'-paint-layers-v13':'-laminated-v14')
  if(coating){
    wet.studio={value:0}
    const before=material.onBeforeRender
    material.onBeforeRender=function(renderer,scene,camera,geometry,object,group){
      before.call(this,renderer,scene,camera,geometry,object,group)
      wet.studio.value=scene.userData?.mirror?.isReflector?1:0
    }
  }else material.defaultAttributeValues={...material.defaultAttributeValues,windshieldUV:[0,0],glassBorder:[0]}
  material.customProgramCacheKey=()=>signature
  const source=coating?lacquerSource:windowSource
  const inputs={finishWet:wet,finishFlow:wet.flow,finishCrossflow:wet.crossflow,finishSlide:wet.slide,finishSpray:wet.spray}
  if(coating){
    const {size,earth,dust,rubber}=wet.deposits
    Object.assign(inputs,{studioPaint:wet.studio,paintSize:{value:size},paintEarth:{value:earth},paintDust:{value:dust},paintRubber:{value:rubber}})
  }else{
    Object.assign(inputs,{fineMoisture:wet.mist,bladeTrace:wet.trace,bladePivots:wet.pivots,bladeArc:wet.arc,
      bladeBounds:wet.bounds,bladeTip:wet.tip,rearHinge:wet.rearHinge,rearArc:wet.rearArc,rearBounds:wet.rearBounds})
  }
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    Object.assign(shader.uniforms,inputs)
    if(reuseSource(shader,source))return
    receivePanelShadow(shader)
    if(coating)lightVarnish(shader)
    shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      finishPoint=position;`)
    shader.fragmentShader=surfaceNoise+(coating?paintNoise+paintGLSL+varnishUniforms:sweptGlass)+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 finishAcross=dFdx(finishPoint),finishDown=dFdy(finishPoint);
      float finishSpan=finishFootprint(finishAcross,finishDown);
      ${coating?metalBase:laminate}`)
    if(coating)shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
      ${varnish}`).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoatRoughness+=.059*studioPaint*(1.-material.clearcoatRoughness);
        if(coatVariance>0.)material.clearcoatRoughness=filteredFinish(material.clearcoatRoughness,coatVariance);
        ${varnishLayers}
      #endif`).replace('#include <opaque_fragment>',`
      if(studioPaint>0.){
        float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        if(peak>1.2){
          float excess=peak-1.2;
          outgoingLight*=(1.2+excess/(1.+.26*excess))/peak;
        }
      }
      #include <opaque_fragment>`)
    else{
      // Normal blending applies alpha uniformly. Unweight only the reflection
      // here so tint and transmission do not dim the air/glass interface.
      // Ceramic ink and fractures block the return from the second interface.
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        #ifndef OPAQUE
          material.specularColor=vec3(${glassF0});
        #endif`).replace('#include <aomap_fragment>',`#include <aomap_fragment>
        #ifndef OPAQUE
          float paneOpen=clamp((1.-diffuseColor.a)/max(.0001,1.-paneOptics.x),0.,1.);
          float paneGain=mix(1.,paneOptics.y,paneOpen)*paneOptics.z/max(.08,diffuseColor.a);
          reflectedLight.directSpecular*=paneGain;
          reflectedLight.indirectSpecular*=paneGain;
        #endif`)
      shader.vertexShader='attribute vec2 windshieldUV;\nattribute float glassBorder;\nvarying float fritBand;\nvarying vec2 bladePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        fritBand=glassBorder;
        bladePoint=windshieldUV;`)
    }
    rememberSource(shader,source)
  }
}

// Opponents use the same large-scale angular response as the player's car.
// No spray buffers or texture reads. The one scalar for moisture also drives
// damaged paint, so a repaired car stays in sync with the local rain shelter.
const rivalBase=`#include <normal_fragment_maps>
  float paintFacing=isOrthographic?normal.z:dot(normal,normalize(vViewPosition));
  float paintGrazing=1.-clamp(paintFacing,0.,1.);
  float paintFlop=metalnessFactor*paintGrazing;
  diffuseColor.rgb*=1.-paintFlop*(.40-.16*diffuseColor.rgb);
  roughnessFactor=min(1.,roughnessFactor+${flakeSpread}*paintFlop*paintGrazing);`
const rivalRain=`#include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    if(rivalFilm>0.){
      float up=dot(nonPerturbedNormal,viewMatrix[1].xyz);
      float exposed=smoothstep(-.6,.23,up);
      float wet=rivalFilm*exposed;
      float g2=paintGrazing*paintGrazing;
      float grazing=g2*g2*paintGrazing;
      float dry=.04+.96*grazing;
      float ratio=1.-wet*${.04-wetF0}*(1.-grazing)/dry;
      material.clearcoat*=ratio;
      wetVarnishEntry(wet,ratio);
      float clean=max(.0525,material.clearcoatRoughness-geometryRoughness);
      float alpha=clean*clean;
      material.clearcoatRoughness=min(1.,sqrt(sqrt(alpha*alpha+${beadVariance}*wet*exposed))+geometryRoughness);
    }
  #endif`
const dryRival={value:0}
function rivalPaint(shader){
  shader.uniforms.rivalFilm=this.rivalVarnish??dryRival
  if(reuseSource(shader,gridSource))return
  lightVarnish(shader)
  shader.fragmentShader='uniform float rivalFilm;\n'+shader.fragmentShader
    .replace('#include <normal_fragment_maps>',rivalBase)
    .replace('#include <lights_physical_fragment>',rivalRain)
  rememberSource(shader,gridSource)
}
const rivalProgram=()=> 'rival-varnish-v1'
export function rivalFinish(paint,glass){
  paint.rivalVarnish={value:0,mist:{value:0},clock:null,views:0}
  paint.onBeforeCompile=rivalPaint
  paint.customProgramCacheKey=rivalProgram
  // Distant cabins are opaque. Keep their existing diffuse return while
  // removing the blue metal tint from the outside glass-air reflection.
  if(glass&&!glass.transparent){
    glass.color.multiplyScalar(1-glass.metalness)
    glass.metalness=0
  }
}

export function vehicleFinish(paint,glass){
  const wet={value:0,views:0,clock:null,flow:{value:new Float32Array(3)},crossflow:{value:new Float32Array(3)},spray:{value:new Float32Array(2)},distance:0,drift:0,fall:0}
  wet.slide={value:new Float32Array(9)}
  wet.deposits=createPaintDeposits()
  wetSurfaces.set(paint,wet)
  layer(paint,true,wet)
  if(glass){
    wetGlass.set(glass,wet)
    wet.mist={value:0}
    wet.trace={value:new Float32Array(64)}
    wet.arc={value:new Float32Array(4)}
    wet.bounds={value:new Float32Array(4)}
    wet.pivots={value:new Float32Array(4)}
    wet.tip={value:new Float32Array(2)}
    wet.rearArc={value:new Float32Array(4)}
    wet.rearBounds={value:new Float32Array(4)}
    wet.rearHinge={value:new Float32Array(2)}
    layer(glass,false,wet)
  }
}

export function finishMoisture(material){
  return wetSurfaces.get(material)
}

export function glassMoisture(material){
  return wetGlass.get(material)
}

export function glassCoordinates(geometry){
  return geometry.attributes.windshieldUV??bladeCoordinates.get(geometry.attributes.glassBorder)??bladeCoordinates.get(geometry)
}

function slidePlane(output,offset,horizontal,vertical){
  const speed=Math.sqrt(horizontal*horizontal+vertical*vertical)
  if(speed<.002){
    output.fill(0,offset,offset+3)
    return
  }
  const stretch=Math.max(0,Math.min(1,(speed-.08)/.86))
  output[offset]=horizontal/speed
  output[offset+1]=vertical/speed
  output[offset+2]=.25+.52*stretch*stretch*(3-2*stretch)
}

function updateSlide(wet){
  const direction=wet.slide.value,along=wet.flow.value[2]
  const across=wet.crossflow.value[1],rise=wet.crossflow.value[2]
  slidePlane(direction,0,along,rise)
  slidePlane(direction,3,across,along)
  slidePlane(direction,6,across,rise)
}

export function wetFinish(vehicles,active){
  for(const rig of vehicles)for(const surface of rig.finish){
    const film=surface.rivalVarnish
    if(film){
      // The wing shares this object with the shell. Process it once per rig.
      if(surface===rig.finish[1]){
        film.views=Math.max(0,film.views+(active?1:-1))
        if(!film.views||active&&film.views===1){
          film.clock=null
          film.value=film.mist.value=film.views?1:0
        }
      }
      continue
    }
    const wet=wetSurfaces.get(surface)
    if(!wet)continue
    wet.views=Math.max(0,wet.views+(active?1:-1))
    if(active&&wet.views===1){
      wet.value=1
      wet.crossflow.value[2]=-.53/2.8
      updateSlide(wet)
      if(wet.mist)wet.mist.value=1
      if(wet.trace)prepareWipers(rig,wet)
    }
    if(!wet.views){
      wet.value=0;wet.clock=null;wet.flow.value.fill(0);wet.spray.value.fill(0);wet.distance=0
      wet.crossflow.value.fill(0);wet.drift=wet.fall=0
      wet.slide.value.fill(0)
      if(wet.trace)releaseWipers(wet)
      if(wet.mist)wet.mist.value=0
    }
  }
}

export function updateSurfaceWater(wet,elapsed,cover,wind){
  const target=1-.46*cover
  if(wet.value!==target){
    const decay=Math.exp(-elapsed/(target<wet.value?3.8:1.1))
    wet.value=target+(wet.value-target)*decay
  }
  const exposure=1-cover
  if(wet.mist&&wet.mist.value!==exposure){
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
        if(amount===spray[side])continue
        const retention=Math.exp(-elapsed/(amount>spray[side] ? .16 : 1.65-.85*Math.abs(wind)))
        spray[side]=amount+(spray[side]-amount)*retention
      }
      if(wet.wipers)sweepGlass(wet,elapsed,cover,wind,phase)
    }
    flow[0]=wet.fall;flow[1]=wet.distance;flow[2]=along
    wet.crossflow.value[0]=wet.drift;wet.crossflow.value[1]=across;wet.crossflow.value[2]=gravity.y/2.8
    updateSlide(wet)
    wet.clock=clock
  }
}
