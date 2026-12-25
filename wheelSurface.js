import * as T from 'three'
import {cars} from './catalog.js'
import {brakeSystem} from './brakes.js'

const finishes={
  carbon:[0x504e4b,0.13,0.68,0.24,0.95],
  ceramic:[0x787875,0.31,0.58,0.53,0.73],
  ironRace:[0x817c73,0.63,0.5,0.92,0.19],
  vintage:[0x746b62,0.56,0.56,1.12,0.28],
  iron:[0x7f7d76,0.61,0.5,1,0.16],
  compact:[0x786f67,0.57,0.52,0.91,0.21]
}

function shadowProfile(material){
  let depth
  material.userData.wheelDepth=()=>{
    if(depth)return depth
    depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:material.side})
    depth.nativeWheelDepth=material.nativeWheel
    depth.customProgramCacheKey=()=>material.customProgramCacheKey()+'-depth'
    depth.onBeforeCompile=shader=>{
      const original=shader.fragmentShader
      shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>','').replace('#include <begin_vertex>','#include <beginnormal_vertex>\n#include <begin_vertex>')
      material.onBeforeCompile(shader)
      shader.fragmentShader=original
    }
    material.addEventListener('dispose',()=>depth.dispose())
    return depth
  }
}

const groundShade=`varying float tyreOcclusion;\n`
const occludeRubber=`#include <lights_fragment_end>
  reflectedLight.indirectDiffuse*=1.-0.66*tyreOcclusion;
  reflectedLight.indirectSpecular*=1.-0.81*tyreOcclusion;`

const wheelRunout=`vec3 lateralRunout(vec2 radial,vec2 direction,float impact){
    float radius=max(0.001,length(radial));
    float phase=clamp((radius-0.087)/0.067,0.,1.);
    float envelope=phase*phase*(3.-2.*phase);
    float derivative=6.*phase*(1.-phase)/0.067;
    vec2 unitRadius=radial/radius;
    float alignment=dot(direction,unitRadius);
    float offset=-0.00135*smoothstep(0.48,1.,impact);
    vec2 gradient=unitRadius*alignment*derivative+(direction-alignment*unitRadius)*envelope/radius;
    return offset*vec3(alignment*envelope,gradient);
  }\n`

const beadFlex=groundShade+wheelRunout+`uniform float rimDamage;
  uniform vec4 tyreSeat;
  float contactShade(float clearance,float load){
    return (1.-smoothstep(0.,0.06,clearance))*smoothstep(0.,0.61,load);
  }
  // Both halves of a split tyre carry the same shear at the shoulder.
  // Return the transfer and its derivative with respect to radial lift.
  vec2 shoulderTransfer(float lift){
    float t=clamp((lift-0.003)/0.033,0.,1.);
    return 0.62*vec2(1.-t*t*(3.-2.*t),-6.*t*(1.-t)/0.033);
  }
  void shearWall(inout vec3 point,inout vec3 normal,vec3 shear,float transfer,vec3 slope){
    point+=shear*transfer;
    // Inverse transpose of the rank-one shear, including longitudinal slip.
    normal=normalize(normal-slope*dot(normal,shear)/max(0.1,1.+dot(slope,shear)));
  }
  void seatWall(inout vec3 point,inout vec3 normal,vec3 ground,float height){
    float clearance=height+dot(ground,point);
    point-=ground*min(0.,clearance);
    if(clearance<0.0015)normal=normalize(mix(-ground,normal,smoothstep(-0.0002,0.0015,clearance)));
  }
  vec3 moveBead(vec3 point,vec2 radial,float lateral,vec3 pull){
    if(rimDamage<=0.24||lateral<=0.)return point;
    float distanceFromLip=length(radial)-tyreSeat.z;
    float fade=1.-smoothstep(0.003,0.032,distanceFromLip);
    float reach=dot(radial,tyreSeat.xy)-length(radial);
    float dent=smoothstep(-0.019,-0.003,reach)*smoothstep(0.24,1.,rimDamage);
    return point-pull*fade*dent;
  }
  vec2 compressionFold(float lift,float collapse){
    float phase=clamp((lift-0.018)/0.042,-1.,1.);
    float envelope=1.-phase*phase;
    float wave=phase*6.2831853;
    float ripple=cos(wave);
    float slope=-4.*phase*ripple-6.2831853*envelope*sin(wave);
    return -collapse*collapse*envelope*vec2(envelope*ripple,slope/0.042);
  }\n`

const depositColors=`vec3 soilColor(float moisture){
    return mix(vec3(0.172,0.117,0.068),vec3(0.064,0.039,0.021),moisture);
  }
  vec3 dustColor(float moisture){
    return mix(vec3(0.027,0.023,0.02),vec3(0.013,0.011,0.01),moisture);
  }\n`

const splatter=depositColors+`uniform float mudLoad;
  uniform vec3 rubberCondition;
  vec3 dirtSeed(vec2 point){
    vec3 seed=fract(floor(point.xyx)*vec3(0.1031,0.103,0.0973));
    seed+=dot(seed,seed.yzx+33.33);
    return fract((seed.xxy+seed.yzz)*seed.zyx);
  }
  float thrownSoil(vec2 sheet,float radius,float sweep){
    vec2 thrown=sheet*86.+24.*sheet/max(0.025,radius);
    float travel=sweep*length(thrown);
    float detail=1.-smoothstep(0.55,1.75,max(length(fwidth(thrown)),travel));
    float streak=0.87+0.13*sin(108.*radius+2.9*sin(dot(sheet,vec2(28.,42.)))*(1.-smoothstep(0.4,4.,travel)));
    if(detail<=0.)return 0.34*streak;
    vec3 seed=dirtSeed(thrown);
    vec2 clod=fract(thrown)-0.28-0.44*seed.yz;
    float spot=1.-smoothstep(0.086,0.16+0.2*seed.x,length(clod));
    float fine=dirtSeed(thrown*2.35).x;
    float dust=mix(0.27,0.14+0.26*fine,detail);
    return streak*mix(0.34,dust+0.62*spot*smoothstep(0.26,0.75,seed.x),detail);
  }\n`

const sidewallSoil=splatter+`varying vec3 sidewallCoords;
  uniform float wallEdge;
  uniform float rimDamage;
  uniform vec3 scuffAxis;
  float rubberScuff(float sweep){
    float radius=length(sidewallCoords.xy);
    vec2 radial=sidewallCoords.xy/max(radius,0.001);
    float facing=dot(radial,scuffAxis.xy);
    float along=dot(radial,vec2(-scuffAxis.y,scuffAxis.x));
    float arc=along*radius;
    float score=radius+0.003*sin(11.*along)*(1.-smoothstep(0.08,0.56,sweep))+0.0013*cos(47.*along)*(1.-smoothstep(0.019,0.14,sweep));
    float focus=1.-smoothstep(0.00042,0.0026,max(fwidth(score),0.064*sweep));
    vec3 flecks=dirtSeed(vec2(67.*arc,410.*score));
    float grooves=0.36*sin(3210.*score+7.*along)+0.23*sin(5790.*score-3.*along);
    float gouge=mix(0.72,0.48+grooves+0.52*flecks.x,focus);
    float breadth=smoothstep(0.96-0.78*rimDamage,1.-0.35*rimDamage,facing+0.037*sin(271.*score));
    float reach=mix(scuffAxis.z+0.005,wallEdge,rimDamage);
    float zone=1.-smoothstep(reach-0.011,reach+0.013,score+0.009*along*along);
    float exposed=step(0.,sidewallCoords.z)*smoothstep(scuffAxis.z-0.004,scuffAxis.z+0.006,radius);
    return clamp(gouge,0.,1.)*zone*exposed*breadth*smoothstep(0.04,0.51,rimDamage);
  }
  float wallResidue(float sweep){
    float radius=length(sidewallCoords.xy);
    float reach=smoothstep(wallEdge-0.065,wallEdge+0.014,radius);
    return mudLoad*thrownSoil(sidewallCoords.xy,radius,sweep)*(0.36+0.53*reach);
  }
  vec2 sidewallBand(float exposed){
    float radius=length(sidewallCoords.xy);
    float span=max(0.018,wallEdge-scuffAxis.z);
    float reach=radius-scuffAxis.z;
    float width=max(0.00012,fwidth(radius));
    float fade=exposed*(1.-smoothstep(0.002,0.009,width));
    float flange=1.-smoothstep(0.002,0.016,reach);
    float ridge=1.-smoothstep(0.0006,0.002+width,abs(reach-span*0.72));
    float shoulder=smoothstep(0.54,0.88,reach/span)*(1.-smoothstep(0.89,1.12,reach/span));
    return vec2(0.12*shoulder+0.094*ridge-0.31*flange,0.052*flange-0.074*shoulder-0.073*ridge)*fade;
  }
  vec2 mouldedWall(float sweep,float exposed){
    vec2 span=fwidth(sidewallCoords.xy);
    float footprint=max(span.x,span.y);
    if(footprint>=.00145||sweep>=.012||exposed<=0.)return vec2(0.);
    float radius=length(sidewallCoords.xy);
    float band=smoothstep(scuffAxis.z+.002,scuffAxis.z+.008,radius)*(1.-smoothstep(wallEdge-.008,wallEdge,radius));
    float focus=band*exposed*(1.-smoothstep(.00032,.00145,footprint))*(1.-smoothstep(.001,.012,sweep));
    if(focus<=0.)return vec2(0.);
    vec2 cell=sidewallCoords.xy*530.;
    vec2 offset=fract(cell)-.5;
    float granule=(dirtSeed(cell).z-.5)*(1.-smoothstep(.03,.25,dot(offset,offset)));
    float rib=sin(atan(sidewallCoords.y,sidewallCoords.x)*544.+radius*267.);
    float ridges=rib*(1.-smoothstep(.00035,.0011,footprint));
    return vec2(.000021*ridges+.000036*granule,.023*ridges+.083*granule)*focus;
  }\n`

const witnessPaint=`uniform vec3 valveWitness;
  float mountingPaint(float across,float reach,float sweep){
    float blur=clamp(0.52*fwidth(across),0.00006,0.004);
    float bend=0.00032*sin(310.*reach)+0.00012*cos(1260.*reach);
    float brush=abs(across+bend)-0.00225;
    float ends=max(-0.012-reach,reach-0.025);
    float stroke=1.-smoothstep(-blur,blur,max(brush,ends));
    return stroke*(1.-smoothstep(0.0008,0.0036,blur))*(1.-smoothstep(0.,0.042,sweep));
  }
  const vec3 witnessTint=vec3(0.85,0.57,0.125);
`

const pitMarks=witnessPaint+`uniform float raceSlot;
  float paintedLine(vec2 point,vec2 first,vec2 last){
    vec2 segment=last-first;
    vec2 delta=point-first;
    return length(delta-segment*clamp(dot(delta,segment)/dot(segment,segment),0.,1.));
  }
  float chalkLetter(vec2 point,bool right,bool left){
    point.x-=0.11*(point.y-0.5);
    float mark=paintedLine(point,vec2(0.,0.),vec2(0.,1.));
    if(left)return min(mark,paintedLine(point,vec2(0.),vec2(0.64,0.)));
    mark=min(mark,paintedLine(point,vec2(0.,1.),vec2(0.61,1.)));
    mark=min(mark,paintedLine(point,vec2(0.,0.52),vec2(0.52,0.52)));
    if(right){
      mark=min(mark,paintedLine(point,vec2(0.61,1.),vec2(0.52,0.52)));
      mark=min(mark,paintedLine(point,vec2(0.23,0.52),vec2(0.66,0.)));
    }
    return mark;
  }
  void inspectionMark(inout vec3 ink,vec2 uv,float exposure){
    vec2 cell=vec2((fract(uv.x*2.)*1024.-433.)/21.,(uv.y*512.-36.)/20.);
    vec2 span=fwidth(cell);
    float sweep=exposure*(2048./21.);
    if(cell.x<-.3||cell.x>8.3+0.5*sweep||cell.y<-.38||cell.y>1.38)return;
    float edge=min(0.34,max(span.x,span.y)*0.48);
    float footprint=max(span.x,sweep);
    float fade=1.-smoothstep(0.25,0.63,span.x);
    if(cell.x<2.6&&sweep<1.5){
      float first=chalkLetter(cell,raceSlot>=2.,false);
      bool left=mod(raceSlot,2.)<0.5;
      float second=chalkLetter(cell-vec2(1.07,0.),!left,left);
      float feather=max(edge,min(0.32,0.5*sweep));
      float chalk=1.-smoothstep(0.072-feather,0.091+feather,min(first,second));
      float dust=mix(dirtSeed(floor(cell*17.)).x,0.5,smoothstep(0.04,0.14,footprint));
      ink=mix(ink,vec3(0.63,0.59,0.46)*(0.53+0.47*dust),chalk*fade*(1.-smoothstep(0.13,1.5,sweep)));
    }
    vec2 label=abs(cell-vec2(5.42,0.5))-vec2(2.17,0.48);
    float horizontal=max(edge,sweep*0.5);
    float backing=(1.-smoothstep(-horizontal,horizontal+0.01,label.x))*(1.-smoothstep(-edge,edge+0.01,label.y));
    float stripes=dirtSeed(vec2(10.*cell.x,raceSlot+1.)).y;
    float bar=mix(0.51,step(0.47,stripes),1.-smoothstep(0.04,0.16,footprint));
    float sealed=max(smoothstep(-0.16,-0.08,label.y),smoothstep(-0.16,-0.08,label.x)*(1.-smoothstep(0.05,0.34,footprint)));
    ink=mix(ink,vec3(0.53,0.51,0.42)*mix(0.04+0.96*bar,1.,sealed),backing*fade);
  }\n`

export function sidewallFlex(material,damage,flange,edge,side,front,compound){
  shadowProfile(material)
  material.nativeWheel={kind:'wall',state:compound.userData,damage,edge,seat:new T.Vector4(front?0.8:-0.8,0.6*side,flange,side)}
  const {deformation,deflection,roadNormal,dirt,condition,footprint,spokeSweep,lettering,drainage}=compound.userData
  const rubberWall=material.name==='wheel-sidewall'
  material.customProgramCacheKey=()=>rubberWall?'wheel-sidewall-v14':'wheel-sidewall-v13'
  material.userData.beadDamage=damage
  material.userData.wallLoad=deformation
  material.userData.dirt=dirt
  material.userData.spokeSweep=spokeSweep
  material.onBeforeCompile=shader=>{
    shader.uniforms.labelStrip={value:lettering.map}
    shader.uniforms.labelInk={value:lettering.color}
    shader.uniforms.wallColor={value:lettering.rubber}
    shader.uniforms.labelLayout={value:lettering.layout}
    shader.uniforms.drainage=drainage
    shader.uniforms.spokeSweep=spokeSweep
    shader.uniforms.rimDamage=damage
    shader.uniforms.tyreSeat={value:new T.Vector4(front?0.8:-0.8,0.6*side,flange,side)}
    const direction=(front?1:-1)*side
    shader.uniforms.scuffAxis={value:new T.Vector3(0.8*direction,0.6*direction,flange)}
    shader.uniforms.roadNormal=roadNormal
    shader.uniforms.tyreLoad=deformation
    shader.uniforms.tyreShift=deflection
    shader.uniforms.treadShear=compound.userData.shear
    shader.uniforms.wallEdge={value:edge}
    shader.uniforms.footprint=footprint
    shader.uniforms.rubberCondition=condition
    shader.uniforms.mudLoad=dirt
    shader.vertexShader=beadFlex+`uniform float tyreLoad;
      uniform vec4 footprint;
      varying vec3 sidewallCoords;
      uniform vec2 tyreShift;
      uniform float treadShear;
      uniform vec3 roadNormal;
      uniform float wallEdge;\n`+shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      vec3 wallPoint=moveBead(position,position.yz,position.x*tyreSeat.w,vec3(tyreSeat.w*0.002,tyreSeat.xy*0.003));
      if(rimDamage>0.48){
        vec3 drift=tyreSeat.w*lateralRunout(position.yz,tyreSeat.xy,rimDamage);
        wallPoint.x+=drift.x;
        objectNormal.yz-=drift.yz*objectNormal.x;
        objectNormal=normalize(objectNormal);
      }
      vec3 ground=normalize(vec3(dot(modelMatrix[0].xyz,roadNormal),dot(modelMatrix[1].xyz,roadNormal),dot(modelMatrix[2].xyz,roadNormal)));
      vec2 vertical=normalize(ground.yz);
      float radius=length(position.yz);
      vec2 radial=position.yz/radius;
      float angle=dot(radial,vertical);
      if(tyreLoad>0.&&angle<-.64&&radius>tyreSeat.z+0.003){
        float rolloff=0.018+footprint.z*(0.34*(wallEdge-tyreSeat.z)-0.018);
        vec3 phase=clamp(vec3((radius-tyreSeat.z-0.003)/rolloff,(wallEdge-radius)/rolloff,(-angle-0.64)/0.36),0.,1.);
        vec3 shape=phase*phase*(3.-2.*phase);
        vec3 rate=6.*phase*(1.-phase)*shape.yzx*shape.zxy;
        float outward=sign(position.x)*min(0.006,0.05*(wallEdge-tyreSeat.z))*tyreLoad*footprint.y;
        float collapse=min(0.021,0.23*(wallEdge-tyreSeat.z))*footprint.z;
        vec2 fold=vec2(0.);
        if(collapse>0.)fold=compressionFold(radius*(1.+angle),footprint.z)*min(0.004,0.044*(wallEdge-tyreSeat.z));
        float shift=outward+sign(position.x)*(collapse+fold.x);
        float envelope=shape.x*shape.y*shape.z;
        wallPoint.x+=shift*envelope;
        vec2 gradient=radial*((rate.x-rate.y)/rolloff)-rate.z*(vertical-angle*radial)/(0.36*radius);
        objectNormal.yz-=objectNormal.x*(shift*gradient+sign(position.x)*envelope*fold.y*(vertical+radial));
        vec2 shoulder=shoulderTransfer(radius*(1.+angle));
        float transfer=0.62*envelope+shoulder.x*(1.-shape.y);
        vec2 transferSlope=0.62*gradient+shoulder.y*(1.-shape.y)*(vertical+radial);
        transferSlope+=shoulder.x*radial*6.*phase.y*(1.-phase.y)/rolloff;
        vec3 shear=tyreSeat.w*vec3(tyreShift.x,vec2(vertical.y,-vertical.x)*treadShear);
        shearWall(wallPoint,objectNormal,shear,transfer,vec3(0.,transferSlope));
      }
      if(tyreLoad>0.&&angle<-.64){
        float wheelHeight=wallEdge+0.029-footprint.w;
        seatWall(wallPoint,objectNormal,ground,wheelHeight);
      }`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        sidewallCoords=vec3(position.yz*vec2(tyreSeat.w,sign(tyreSeat.x)),position.x*tyreSeat.w);
        transformed=wallPoint;
        tyreOcclusion=contactShade(wallEdge+0.029-footprint.w+dot(ground,wallPoint),tyreLoad);`)
    shader.fragmentShader=groundShade+sidewallSoil+`uniform sampler2D labelStrip;
      uniform vec3 labelInk;
      uniform vec3 wallColor;
      uniform vec4 labelLayout;
      uniform vec3 drainage;
      uniform float spokeSweep;
      vec3 rotatingLettering(vec3 color){
        if(spokeSweep<=0.026||sidewallCoords.z<0.)return color;
        float height=(length(sidewallCoords.xy)-labelLayout.x)/labelLayout.y;
        if(abs(height)>0.515)return color;
        vec2 axis=sidewallCoords.xy*labelLayout.zw;
        bool lower=axis.x<0.;
        if(lower)axis=-axis;
        float scale=labelLayout.x/labelLayout.y;
        float along=atan(-labelLayout.z*axis.y,axis.x)*scale;
        float span=spokeSweep*scale;
        float coverage=0.;
        if(abs(along)<6.+span*0.5){
          float line=lower?(drainage.x>0.?2.:1.):0.;
          float row=(line*26.+13.+24.*height)/78.;
          float last=textureLod(labelStrip,vec2(0.5+(along+span*0.5)/12.,row),0.).r;
          float first=textureLod(labelStrip,vec2(0.5+(along-span*0.5)/12.,row),0.).r;
          coverage=clamp((last-first)/span,0.,1.);
        }
        return mix(color,mix(wallColor,labelInk,coverage),smoothstep(0.026,0.106,spokeSweep));
      }\n`+shader.fragmentShader.replace('#include <lights_fragment_end>',occludeRubber).replace('#include <map_fragment>',`#include <map_fragment>
        diffuseColor.rgb=rotatingLettering(diffuseColor.rgb);
        float wallMud=mudLoad>0.?wallResidue(spokeSweep):0.;
        float wetWall=rubberCondition.x;
        float scuff=rimDamage>0.04?rubberScuff(spokeSweep):0.;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.057,0.054,0.049),scuff);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-0.17*wetWall),soilColor(wetWall),wallMud);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+wallMud*0.19-0.26*wetWall+0.17*scuff,0.16,0.94);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor*=1.-wallMud;`)
    if(rubberWall)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(spokeSweep<.012){
        float bareWall=(1.-wallMud)*(1.-scuff)*(1.-.44*wetWall);
        vec2 mould=mouldedWall(spokeSweep,bareWall);
        vec2 gradient=vec2(dFdx(mould.x),dFdy(mould.x));
        vec3 across=-dFdx(vViewPosition),up=-dFdy(vViewPosition);
        if(dot(gradient,gradient)>0.){
          vec3 tangent=cross(up,normal),bitangent=cross(normal,across);
          float area=dot(across,tangent);
          vec3 slope=(gradient.x*tangent+gradient.y*bitangent)*sign(area)/max(abs(area),1.e-10);
          normal=normalize(normal-slope);
        }
        roughnessFactor+=mould.y;
      }`)
  }
}

export function markFitting(geometry,kind=0){
  const values=new Uint8Array(geometry.attributes.position.count)
  if(kind)values.fill(kind)
  geometry.setAttribute('fitting',new T.BufferAttribute(values,1))
  return geometry
}

export function lockFinish(material,side,face,tread){
  const {brakeDust,spokeSweep}=tread.userData
  material.nativeWheel={kind:'lock',state:tread.userData,seat:new T.Vector2(side,face)}
  material.name='wheel-race-lock'
  material.userData.brakeDust=brakeDust
  material.userData.spokeSweep=spokeSweep
  material.customProgramCacheKey=()=> 'wheel-race-lock-v1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.lockLayout={value:material.nativeWheel.seat}
    shader.uniforms.lockDust=brakeDust
    shader.uniforms.lockSweep=spokeSweep
    shader.vertexShader=`uniform vec2 lockLayout;
      varying vec3 lockPoint;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        lockPoint=vec3(position.yz,position.x*lockLayout.x-lockLayout.y);`)
    shader.fragmentShader=`varying vec3 lockPoint;
      uniform float lockDust;
      uniform float lockSweep;\n`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float lockRadius=length(lockPoint.xy);
        float lockPixel=max(fwidth(lockRadius),0.00003);
        float lockFace=smoothstep(0.0016,0.00255,lockPoint.z);
        float lockGroove=lockFace*(1.-smoothstep(0.00257,0.00297,lockPoint.z))*(1.-smoothstep(0.0004,0.00095,abs(lockRadius-0.029225)));
        float lockFine=lockFace*(1.-smoothstep(0.00018,0.00082,lockPixel));
        float lockTool=lockFine*(0.053*sin(lockRadius*7610.)+0.042*sin(lockRadius*4180.));
        float lockMark=length(lockPoint.xy-vec2(0.0261,0.));
        float lockEdge=clamp(lockPixel*0.5,0.00003,0.0008);
        float stamp=lockFace*(1.-smoothstep(0.00118-lockEdge,0.00118+lockEdge,lockMark));
        stamp*=(1.-smoothstep(0.0008,0.002,lockPixel))*(1.-smoothstep(0.006,0.082,lockSweep));
        float oxide=lockDust*(0.072+0.42*lockGroove+0.23*(1.-lockFace));
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.+lockTool),vec3(0.96,0.74,0.24),stamp);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.021,0.018,0.016),oxide)*(1.-0.55*lockGroove);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor+=0.23*oxide+0.115*lockGroove-0.43*lockTool+0.17*stamp;`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor*=(1.-stamp)*(1.-oxide);`)
  }
}

// Measure shutter travel in spoke pitches. Repeated arms overlap in the
// exposure once a complete pitch has passed the camera.
const spokeFilter=`uniform float spokeSweep;
  uniform float spokeFrequency;
  float spokeContrast(float radius,float pixel){
    float swept=spokeSweep*spokeFrequency;
    float projected=pixel*spokeFrequency/max(radius,0.001);
    return 1.-smoothstep(0.025,0.94,max(swept,1.7*projected));
  }\n`

const distantDamage=`uniform float rimDamage;
  uniform vec2 strikeAxis;
  vec3 damagedRim(vec3 point,float radius,float face){
    float sector=dot(point.yz,strikeAxis);
    float dent=face*smoothstep(radius-0.019,radius-0.003,sector)*smoothstep(0.24,1.,rimDamage);
    if(rimDamage>0.48)point.x+=lateralRunout(point.yz,strikeAxis,rimDamage).x;
    return point-dent*vec3(0.002,0.003*strikeAxis);
  }\n`

export function distantAlloy(finish,fit,tread,mirrored=false){
  const material=finish.clone()
  const {spokeSweep,dirt,brakeDust,condition,rimDamage,strikeAxis}=tread.userData
  const axis=mirrored?{value:new T.Vector2(strikeAxis.value.x,-strikeAxis.value.y)}:strikeAxis
  material.nativeWheel={kind:'alloy',state:tread.userData,damage:rimDamage,axis,face:fit.lip,rim:fit.rim,side:1,
    polished:false,remote:true,frequency:fit.spokes/(2*Math.PI)}
  shadowProfile(material)
  material.customProgramCacheKey=()=> 'distant-alloy-v3'
  material.onBeforeCompile=shader=>{
    shader.uniforms.strikeAxis=axis
    shader.uniforms.rimDamage=rimDamage
    shader.uniforms.rimLip={value:fit.lip}
    shader.uniforms.spokeSweep=spokeSweep
    shader.uniforms.mudLoad=dirt
    shader.uniforms.brakeDust=brakeDust
    shader.uniforms.rubberCondition=condition
    shader.uniforms.spokeFrequency={value:material.nativeWheel.frequency}
    shader.uniforms.rimRadius={value:fit.rim}
    shader.vertexShader=wheelRunout+distantDamage+`uniform float rimRadius;
      uniform float rimLip;
      varying vec3 rimPoint;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      rimPoint=vec3(position.yz,position.x-rimLip);
      if(rimDamage>0.24)transformed=damagedRim(position,rimRadius,smoothstep(-0.028,-0.012,rimPoint.z));`)
    shader.fragmentShader=spokeFilter+depositColors+`uniform float rimRadius;
      uniform vec2 strikeAxis;
      uniform float rimDamage;
      uniform float mudLoad;
      uniform float brakeDust;
      uniform vec3 rubberCondition;
      varying vec3 rimPoint;\n`+shader.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        float radius=length(rimPoint.xy);
        float wet=rubberCondition.x;
        float reach=radius/rimRadius;
        float scrape=0.;
        if(rimDamage>0.){
          float sector=dot(rimPoint.xy,strikeAxis)/max(radius,0.001);
          float arc=smoothstep(0.96-1.22*rimDamage,1.-0.69*rimDamage,sector);
          float face=smoothstep(rimRadius-0.009-0.033*rimDamage,rimRadius-0.004,radius);
          float lip=smoothstep(-0.014-0.022*rimDamage,-0.006,rimPoint.z);
          scrape=0.79*arc*face*lip*smoothstep(0.,0.25,rimDamage);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.55,0.52,0.47),scrape);
        }
        float mud=mudLoad*0.29*smoothstep(0.32,0.94,reach);
        float soot=brakeDust*(0.065+0.29*smoothstep(0.031,0.085,radius)*(1.-0.55*smoothstep(0.88,0.96,reach)));
        diffuseColor.rgb=mix(diffuseColor.rgb,dustColor(wet),soot);
        diffuseColor.rgb=mix(diffuseColor.rgb,soilColor(wet),mud);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor*=(1.-soot)*(1.-mud);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float mask=smoothstep(0.048,0.082,radius)*(1.-smoothstep(rimRadius-0.037,rimRadius-0.014,radius));
        float unresolved=mask*(1.-spokeContrast(radius,length(fwidth(rimPoint.xy))));
        float finish=mix(roughnessFactor,0.54,unresolved);
        roughnessFactor=clamp(finish+0.23*scrape+0.44*mud+0.36*soot*(1.-mud)-0.045*wet,0.14,0.79);`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        reflectedLight.directSpecular*=1.-0.68*unresolved;
        reflectedLight.indirectSpecular*=1.-0.31*unresolved;`)
  }
  return material
}

export function alloyFinish(material,rim,side,polished,front,face,tread,disc,damage={value:0}){
  shadowProfile(material)
  const axis={value:new T.Vector2(front?0.8:-0.8,0.6*side)}
  material.nativeWheel={kind:'alloy',state:tread.userData,damage,axis,face,rim,side,polished,disc,remote:false}
  const {dirt,condition,spokeSweep,brakeDust}=tread.userData
  material.userData.rimDamage=damage
  material.userData.dirt=dirt
  material.userData.brakeDust=brakeDust
  const fittings=material.userData.fittings,witness=tread.userData.witness
  const carbonCover=material.name==='wheel-cover'
  const carbonWheel=material.userData.carbonWheel
  if(witness)material.userData.witness=witness
  material.customProgramCacheKey=()=>carbonCover?'wheel-carbon-cover-v2':carbonWheel?'wheel-carbon-spokes-v2':witness?'wheel-witness-v5':fittings?'wheel-fittings-v10':'wheel-finish-v15'
  material.onBeforeRender=(renderer,scene,camera,geometry,mesh)=>{
    if(disc.userData.caliperShade)disc.onBeforeRender(renderer,scene,camera,geometry,mesh)
  }
  material.onBeforeCompile=shader=>{
    shader.uniforms.wheelFinish={value:new T.Vector4(rim,side,polished?1:0,front?1:-1)}
    shader.uniforms.spokeSweep=spokeSweep
    shader.uniforms.spokeFrequency={value:material.name==='wheel-alloy'?tread.userData.spokeFrequency:0}
    if(witness)shader.uniforms.valveWitness=witness
    shader.uniforms.lugLayout=material.userData.lugLayout??{value:new T.Vector4(0,0,0,0)}
    shader.uniforms.brakeDust=brakeDust
    shader.uniforms.rimDamage=damage
    shader.uniforms.mudLoad=dirt
    shader.uniforms.rubberCondition=condition
    shader.uniforms.outerFace={value:face}
    shader.uniforms.rotorGlow={value:disc.userData.rotorSpan?disc.emissive:new T.Color(0)}
    shader.uniforms.rotorSpan=disc.userData.rotorSpan??{value:new T.Vector3()}
    shader.uniforms.caliperShade=disc.userData.caliperShade??{value:new T.Vector3()}
    shader.vertexShader=wheelRunout+`varying vec4 alloySample;
      ${fittings?'attribute float fitting; varying float fittingType;':''}
      uniform float outerFace;
      uniform float rimDamage;
      uniform vec4 wheelFinish;\n`+shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        ${fittings?'fittingType=fitting;':''}
        vec3 bentLip=position;
        float lipDepth=position.x*wheelFinish.y-outerFace;
        vec2 impactDirection=vec2(0.8*wheelFinish.w,0.6*wheelFinish.y);
        if(rimDamage>0.48){
          vec3 drift=wheelFinish.y*lateralRunout(position.yz,impactDirection,rimDamage);
          bentLip.x+=drift.x;
          objectNormal.yz-=drift.yz*objectNormal.x;
          objectNormal=normalize(objectNormal);
        }
        if(rimDamage>0.24&&lipDepth>-.028){
          float reach=dot(position.yz,impactDirection)-wheelFinish.x;
          vec2 edge=clamp((vec2(lipDepth,reach)+vec2(0.028,0.019))/0.016,0.,1.);
          vec2 shape=edge*edge*(3.-2.*edge);
          vec2 slope=6.*edge*(1.-edge)*shape.yx/0.016;
          vec3 dentGradient=vec3(slope.x*wheelFinish.y,slope.y*impactDirection);
          vec3 dent=vec3(0.002*wheelFinish.y,impactDirection*0.003)*smoothstep(0.24,1.,rimDamage);
          bentLip-=dent*shape.x*shape.y;
          objectNormal=normalize(objectNormal+dentGradient*dot(objectNormal,dent)/(1.-dot(dentGradient,dent)));
        }`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed=bentLip;
        alloySample=vec4(position.yz,objectNormal.x*wheelFinish.y,lipDepth);`)
    shader.fragmentShader=spokeFilter+splatter+(witness?witnessPaint:'')+`varying vec4 alloySample;
      ${fittings?'varying float fittingType;':''}
      uniform mat3 normalMatrix;
      uniform vec4 lugLayout;
      uniform float brakeDust;
      uniform float outerFace;
      uniform vec3 rotorGlow;
      uniform vec3 rotorSpan;
      uniform vec3 caliperShade;
      uniform float rimDamage;
      uniform vec4 wheelFinish;\n`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float alloyRadius=length(alloySample.xy);
        ${carbonCover?`float fiberBlur=smoothstep(0.0007,0.0063,alloyRadius*spokeSweep);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.021,0.023,0.027),fiberBlur);`:''}
        float lipFinish=smoothstep(wheelFinish.x-0.024,wheelFinish.x-0.009,alloyRadius);
        float exposed=smoothstep(0.62,0.98,abs(alloySample.z));
        float cut=exposed*mix(wheelFinish.z*0.8,1.,lipFinish);
        ${fittings?`float weave=0.;
        if(fittingType>8.5){
          cut=0.;
          if(fittingType>13.5)diffuseColor.rgb=vec3(0.31,0.333,0.352);
          else if(fittingType>12.5)diffuseColor.rgb=vec3(0.0,0.464,0.603);
          else if(fittingType>10.5)diffuseColor.rgb=fittingType>11.5?vec3(0.89,0.9,0.92):vec3(0.009,0.16,0.52);
          else diffuseColor.rgb=fittingType>9.5?vec3(0.77,0.012,0.018):vec3(0.982,0.203,0.005);
        }else if(fittingType>6.5&&fittingType<7.5){
          cut=0.;
          diffuseColor.rgb=vec3(0.946,0.583,0.009);
        }else if(fittingType>4.5){
          cut=0.;
          ${carbonWheel?`float azimuth=atan(alloySample.y,alloySample.x+0.0000001);
          float sector=floor(azimuth*0.795775+0.5)*1.256637;
          float branch=sign(sin(azimuth-sector))*smoothstep(0.073,0.136,alloyRadius);
          float bearing=sector+branch*0.29;
          vec2 axis=vec2(cos(bearing),sin(bearing));
          vec2 sheet=vec2(dot(alloySample.xy,axis),dot(alloySample.xy,vec2(-axis.y,axis.x)));
          vec2 fabric=vec2(sheet.x+sheet.y,sheet.x-sheet.y)*475.;
          fabric+=alloySample.w*vec2(223.,-179.);`:'vec2 fabric=vec2(alloySample.x+alloySample.y,alloySample.x-alloySample.y)*1060.;'}
          float detail=1.-smoothstep(0.0002,0.00115,length(fwidth(alloySample.xy)));
          vec2 yarn=cos(fabric*3.141593);
          weave=detail*(1.-smoothstep(0.,0.026,spokeSweep))*yarn.x*yarn.y;
          diffuseColor.rgb=${carbonWheel?'vec3(0.031,0.034,0.041)*(1.+0.62*weave)':'(fittingType>7.5?vec3(0.047,0.052,0.057):vec3(0.016,0.019,0.023))*(1.+0.34*weave)'};
        }else if(fittingType>0.5){
          cut=0.;
          diffuseColor.rgb=fittingType<1.5?vec3(0.005,0.006,0.008):fittingType<2.5?vec3(0.429,0.491,0.552):fittingType<3.5?vec3(0.256,0.275,0.295):vec3(0.371,0.337,0.275);
        }`:''}
        float fine=1.-smoothstep(0.00021,0.00115,fwidth(alloyRadius));
        float tooling=fine*(0.051*sin(3825.*alloyRadius)+0.034*sin(5910.*alloyRadius));
        float drumWall=(1.-exposed)*(1.-smoothstep(0.0007,0.0032,abs(alloyRadius-wheelFinish.x+0.017)));
        drumWall*=1.-smoothstep(-0.043,-0.021,alloySample.w);
        float well=(1.-smoothstep(-0.135,-0.016,alloySample.w))*drumWall;
        float crown=smoothstep(0.044,0.092,alloyRadius)*(1.-lipFinish)*smoothstep(-0.035,-0.009,alloySample.w);
        ${fittings?'crown*=1.-step(0.5,fittingType);':''}
        float turning=drumWall*(1.-smoothstep(0.00031,0.0015,fwidth(alloySample.w)));
        float barrelRidges=0.;
        if(turning>0.)barrelRidges=turning*(0.047*cos(2970.*alloySample.w)+0.023*cos(5040.*alloySample.w));
        float recess=(1.-exposed)*(1.-lipFinish);
        float lugShadow=0.;
        if(lugLayout.x>0.&&abs(alloyRadius-lugLayout.y)<0.021){
          float pitch=6.2831853/lugLayout.x;
          float angle=(floor(atan(alloySample.y,alloySample.x)/pitch)+0.5)*pitch;
          float distanceFromSeat=length(alloySample.xy-lugLayout.y*vec2(cos(angle),sin(angle)));
          float inset=lugLayout.w-outerFace-alloySample.w;
          float proximity=1.-smoothstep(lugLayout.z-0.001,lugLayout.z+0.003,distanceFromSeat);
          lugShadow=proximity*smoothstep(0.0132,0.019,inset);
        }
        float sheltered=0.;
        if(rotorSpan.x>0.){
          vec2 local=alloySample.xy/rotorSpan.x;
          float radial=dot(local,caliperShade.xy);
          float lateral=abs(dot(local,vec2(-caliperShade.y,caliperShade.x)));
          float caliperEdge=1.-smoothstep(caliperShade.z-0.13,caliperShade.z+0.16,lateral);
          float cap=smoothstep(0.55,0.76,radial)*(1.-smoothstep(1.06,1.31,radial));
          float underRim=1.-smoothstep(-0.056,-0.011,alloySample.w);
          sheltered=caliperEdge*cap*underRim*(0.27+0.73*recess);
        }
        float facet=crown*(1.-exposed);
        diffuseColor.rgb*=(1.-0.22*recess+cut*(0.11+tooling)-0.12*facet)*(1.-0.44*well);
        ${witness?`float offsetFromValve=dot(alloySample.xy,vec2(-valveWitness.y,valveWitness.x));
        float ink=mountingPaint(offsetFromValve,dot(alloySample.xy,valveWitness.xy)-wheelFinish.x,spokeSweep);
        ink*=smoothstep(-0.016,-0.009,alloySample.w);
        diffuseColor.rgb=mix(diffuseColor.rgb,witnessTint,ink);`:''}
        float scrape=0.;
        if(rimDamage>0.){
          vec2 radial=alloySample.xy/max(0.0001,alloyRadius);
          float sector=dot(radial,vec2(0.8*wheelFinish.w,0.6*wheelFinish.y));
          float crossMark=dot(radial,vec2(-0.6*wheelFinish.y,0.8*wheelFinish.w));
          float stroke=sin(83.*crossMark)*(1.-smoothstep(0.013,0.082,spokeSweep));
          stroke+=0.49*sin(134.*sector+25.*crossMark)*(1.-smoothstep(0.008,0.048,spokeSweep));
          float scrapeArc=smoothstep(0.96-1.22*rimDamage,1.-0.69*rimDamage,sector+0.045*stroke);
          float scrapeFace=smoothstep(wheelFinish.x-0.009-0.033*rimDamage,wheelFinish.x-0.004,alloyRadius+0.002*stroke);
          float abrasion=0.79+0.14*stroke+fine*0.17*sin(alloyRadius*3812.+crossMark*2.3);
          float outerLip=smoothstep(-0.014-0.022*rimDamage,-0.006,alloySample.w);
          scrape=clamp(abrasion*scrapeArc*scrapeFace*outerLip*smoothstep(0.,0.25,rimDamage),0.,1.);
          ${fittings?'if(fittingType>0.5&&fittingType<1.5)scrape=0.;':''}
          vec3 substrate=vec3(0.55,0.52,0.47);
          ${fittings?'if((fittingType>4.5&&fittingType<6.5)||(fittingType>7.5&&fittingType<8.5))substrate=vec3(0.082,0.087,0.094)*(1.-0.43*weave);':''}
          diffuseColor.rgb=mix(diffuseColor.rgb,substrate,scrape);
        }
        float rimMud=0.;
        float rimWet=rubberCondition.x;
        float droplets=0.;
        vec2 beadSlope=vec2(0.);
        if(rimWet>0.&&spokeSweep<0.48){
          vec2 radial=alloySample.xy/max(alloyRadius,0.00001);
          vec2 polar=vec2(atan(radial.y,radial.x+0.00001)*19.098593,alloyRadius*94.);
          vec3 seed=dirtSeed(vec2(mod(floor(polar.x),120.),polar.y));
          vec2 delta=fract(polar)-0.27-0.46*seed.xy;
          float speed=smoothstep(0.01,0.24,spokeSweep);
          delta*=vec2(max(0.031,alloyRadius)*0.05235988,0.0106383);
          delta.y*=1.-0.69*speed;
          float size=(0.00046+0.00094*seed.z)*(1.-0.33*speed);
          float footprint=length(fwidth(alloySample.xy));
          float edge=0.25*footprint+0.000033;
          float focus=1.-smoothstep(size,2.35*size,footprint);
          float stay=1.-smoothstep(0.19,0.48,spokeSweep);
          stay*=1.-smoothstep(8.*size,53.*size,spokeSweep*alloyRadius);
          float film=focus*stay*exposed*smoothstep(0.018,0.075,alloyRadius);
          droplets=film*rimWet*(1.-smoothstep(size*0.63-edge,size+edge,length(delta)));
          beadSlope=droplets*(delta.x*vec2(-radial.y,radial.x)+delta.y*radial)/size;
        }
        float soot=0.;
        if(brakeDust>0.){
          float behind=1.-smoothstep(-0.052,-0.006,alloySample.w);
          float band=smoothstep(0.031,0.085,alloyRadius)*(1.-0.55*lipFinish);
          float pockets=0.62*recess+0.38*behind;
          float retention=0.065+0.29*band+0.49*pockets+0.13*behind;
          vec2 samplePoint=alloySample.xy+vec2(0.38,0.75)*alloySample.w;
          float grain=(dirtSeed(samplePoint*479.).x-0.5)*(1.-smoothstep(0.00065,0.002,max(length(fwidth(samplePoint)),alloyRadius*spokeSweep)));
          soot=brakeDust*clamp(retention*(1.+0.41*grain),0.,0.94)*(1.-scrape);
          diffuseColor.rgb=mix(diffuseColor.rgb,dustColor(rimWet),soot);
        }
        if(mudLoad>0.){
          vec2 sheet=alloySample.xy*vec2(wheelFinish.y,wheelFinish.w);
          float amount=thrownSoil(sheet,alloyRadius,spokeSweep);
          float reach=smoothstep(0.32,0.94,alloyRadius/wheelFinish.x);
          rimMud=mudLoad*reach*amount*(0.63+0.31*lipFinish+0.18*recess)*(1.-0.47*scrape);
          diffuseColor.rgb=mix(diffuseColor.rgb,soilColor(rimWet),rimMud);
        }`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        ${fittings?'if(fittingType>0.5)metalnessFactor=fittingType<1.5||(fittingType>4.5&&fittingType<13.5)?0.:0.76;':''}
        ${witness?'metalnessFactor*=1.-ink*(1.-scrape);':''}
        metalnessFactor*=(1.-rimMud)*(1.-soot)*(1.-0.76*droplets);`)
      .replace('#include <normal_fragment_maps>',`${carbonCover?'vec3 coverNormal=normal;':''}
        #include <normal_fragment_maps>
        ${carbonCover?'normal=normalize(mix(normal,coverNormal,fiberBlur));':''}
        float machining=cut*fine*(1.-scrape)*(1.-soot)*(1.-rimMud)*(1.-droplets);
        float cutterSlope=0.;
        if(machining>0.)cutterSlope=machining*(0.031*cos(3825.*alloyRadius)+0.022*cos(5910.*alloyRadius));
        if(droplets>0.||machining>0.||turning>0.){
          vec2 gradient=0.68*beadSlope-cutterSlope*alloySample.xy/max(0.001,alloyRadius);
          float axialSlope=wheelFinish.y*barrelRidges*(1.-scrape)*(1.-soot)*(1.-rimMud);
          vec3 slope=normalMatrix*vec3(axialSlope,gradient);
          normal=normalize(normal+slope-normal*dot(slope,normal));
        }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        ${fittings?'if(fittingType>0.5)roughnessFactor=fittingType<1.5?0.72:fittingType<2.5?0.23:fittingType<3.5||fittingType>13.5?0.44:fittingType<4.5?0.275:0.32+0.064*weave;':''}
        roughnessFactor=clamp(roughnessFactor+0.067*recess-cut*(0.059+tooling*0.48)-(0.038*drumWall+0.32*barrelRidges)*(1.-soot)*(1.-rimMud)+0.23*scrape+0.44*rimMud+0.36*soot*(1.-rimMud)-0.045*rimWet,0.14,0.79);
        float lacquer=crown*(1.-scrape)*(1.-soot)*(1.-rimMud);
        roughnessFactor=mix(roughnessFactor,max(0.155,roughnessFactor-0.043),lacquer*exposed);
        roughnessFactor+=0.048*well;
        roughnessFactor=mix(roughnessFactor,0.107,droplets);
        float spokeCoverage=1.;
        float contrast=spokeContrast(alloyRadius,length(fwidth(alloySample.xy)));
        if(spokeSweep>0.||contrast<1.){
          float spokes=smoothstep(0.039,0.082,alloyRadius)*(1.-lipFinish)*(1.-drumWall);
          float tilt=max(0.,1.-alloySample.z*alloySample.z);
          float alpha=roughnessFactor*roughnessFactor;
          float sweptLength=alloyRadius*spokeSweep;
          float coverage=max(0.024/max(0.024,sweptLength),min(0.85,0.024*spokeFrequency/max(0.001,alloyRadius)));
          float sweep=smoothstep(0.002,0.043,sweptLength);
          spokeCoverage=mix(1.,coverage*(0.64+0.36*contrast),spokes*mix(0.46,1.,smoothstep(0.,0.25,tilt)));
          float variance=tilt*spokeSweep*spokeSweep/12.+0.019*sweep*exposed+0.032*(1.-contrast);
          float facets=smoothstep(0.06,0.65,fwidth(alloySample.z));
          float sparkle=smoothstep(0.0005,0.0045,length(fwidth(alloySample.xy)))*smoothstep(0.001,0.022,sweptLength);
          roughnessFactor=sqrt(sqrt(alpha*alpha+spokes*variance+sparkle*(0.012+0.036*facets)*(1.-drumWall)));
        }`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        reflectedLight.directSpecular*=spokeCoverage;
        reflectedLight.indirectDiffuse*=(1.-0.59*sheltered-0.71*lugShadow)*(1.-0.37*well);
        reflectedLight.indirectSpecular*=(1.-0.47*sheltered-0.81*lugShadow)*(1.-0.63*well)*mix(0.63,1.,spokeCoverage);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(rotorGlow.r>0.){
          float axial=alloySample.w+outerFace-rotorSpan.y*wheelFinish.y;
          float gap=max(abs(axial)-rotorSpan.z,0.);
          float barrel=alloyRadius-rotorSpan.x;
          float distanceToBrake=length(vec2(gap,max(barrel,0.)));
          float reach=1.-smoothstep(0.012,0.137,distanceToBrake);
          float wall=smoothstep(-0.006,0.009,barrel)*(1.-exposed);
          float inside=1.-smoothstep(-0.046,-0.014,alloySample.w);
          float shadow=dot(alloySample.xy,caliperShade.xy)/max(0.001,alloyRadius);
          float shield=1.-0.84*smoothstep(0.76,0.96,shadow);
          float bounce=wall*inside*reach*shield*(1.-0.71*rimMud)*(1.-0.61*soot);
          totalEmissiveRadiance+=rotorGlow*bounce*(0.085+0.16*diffuseColor.rgb);
        }`)
  }
  return damage
}

const noForkShade={value:new T.Vector4(0,0,0,0)}
const spokeOcclusion=`uniform vec4 forkShade;
  // Integral of the periodic, feathered shadow of one spoke. Each full
  // revolution contributes the same average shade at any wheel phase.
  float shadowIntegral(float offset,float pitch){
    float repeats=floor(offset/pitch+0.5);
    float local=offset-repeats*pitch;
    float t=clamp((abs(local)-0.003)/0.018,0.,1.);
    float area=min(abs(local),0.003)+0.018*t*(1.-t*t*(1.-0.5*t));
    return repeats*0.024+sign(local)*area;
  }
  float armShadow(float offset,float pitch,float blur){
    if(blur<0.0001)return 1.-smoothstep(0.003,0.021,abs(offset-pitch*round(offset/pitch)));
    float edge=0.5*blur;
    return (shadowIntegral(offset+edge,pitch)-shadowIntegral(offset-edge,pitch))/blur;
  }
  float forkShadow(vec2 point,float radius,float angle,float sweep){
    if(forkShade.x<=0.||radius<0.06)return 0.;
    float sector=atan(point.y,point.x)-angle;
    float phase=mod(sector+0.5*forkShade.x,forkShade.x)-0.5*forkShade.x;
    float pitch=radius*forkShade.x;
    float offset=phase*radius;
    float spread=radius*asin(max(0.,forkShade.y-forkShade.z/radius));
    float blur=radius*sweep;
    float left=armShadow(offset-spread,pitch,blur);
    if(spread<=0.)return left;
    float right=armShadow(offset+spread,pitch,blur);
    float split=max(left,right)+min(left,right)*smoothstep(0.,0.019,spread);
    if(radius<0.126){
      float root=armShadow(offset,pitch,blur)*(1.-smoothstep(0.117,0.126,radius));
      split=max(split,root);
    }
    return min(1.,split);
  }\n`

const rotorSurface=`
  float discSeed(vec2 point){
    vec3 seed=fract(point.xyx*vec3(0.1031,0.103,0.0973));
    seed+=dot(seed,seed.yzx+33.33);
    return fract((seed.x+seed.y)*seed.z)-0.5;
  }
  float discNoise(vec2 point){
    vec2 origin=floor(point);
    vec2 blend=fract(point);
    blend=blend*blend*(3.-2.*blend);
    float top=mix(discSeed(origin),discSeed(origin+vec2(1.,0.)),blend.x);
    float bottom=mix(discSeed(origin+vec2(0.,1.)),discSeed(origin+vec2(1.,1.)),blend.x);
    return mix(top,bottom,blend.y);
  }
`

export function discFinish(material,id){
  const {material:finish}=brakeSystem(cars[id])
  const [color,metalness,roughness]=finishes[finish]
  material.userData.discFinish=finish
  material.color.setHex(color)
  material.metalness=metalness
  material.roughness=roughness
  return finishes[finish]
}

function rotorHeat(material){
  const cold=material.color.clone()
  const finish=material.userData.discFinish
  const iron=finish!=='carbon'&&finish!=='ceramic'
  let lastTemperature,lastEfficiency
  return state=>{
    const temperature=state?.brakeTemp??0,efficiency=state?.brakeEfficiency??1
    if(temperature===lastTemperature&&efficiency===lastEfficiency)return
    lastTemperature=temperature
    lastEfficiency=efficiency
    const oxidation=iron?T.MathUtils.smoothstep(temperature,270,540)*(1-T.MathUtils.smoothstep(temperature,545,815)):0
    material.color.setRGB(cold.r*(1-0.2*oxidation),cold.g*(1-0.32*oxidation),cold.b*(1+0.16*oxidation))
    brakeGlow(material.emissive,temperature,efficiency)
  }
}

export function distantDisc(material,fit,id){
  const [,,roughness,grooves]=discFinish(material,id)
  const heat=rotorHeat(material)
  if(fit.spokes){
    material.nativeWheel={kind:'track',layout:new T.Vector2(fit.rotor,grooves)}
    material.customProgramCacheKey=()=> 'distant-disc-v1'
    material.onBeforeCompile=shader=>{
      shader.uniforms.trackLayout={value:new T.Vector2(fit.rotor,grooves)}
      shader.vertexShader='varying vec2 trackPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        trackPoint=position.yz;`)
      shader.fragmentShader='uniform vec2 trackLayout;\nvarying vec2 trackPoint;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`#include <map_fragment>
          float radius=length(trackPoint);
          float footprint=max(0.0002,fwidth(radius));
          float edge=max(0.005,footprint);
          float track=smoothstep(0.47*trackLayout.x-edge,0.47*trackLayout.x+edge,radius);
          track*=1.-smoothstep(trackLayout.x-edge,trackLayout.x+edge,radius);
          float rings=sin(260.*radius)*(1.-smoothstep(0.004,0.016,footprint))*trackLayout.y;
          diffuseColor.rgb*=mix(0.47,0.89+0.096*rings,track);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor-track*(0.106+0.047*rings),0.13,0.82);`)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          totalEmissiveRadiance*=track*(0.92+0.073*rings);`)
    }
  }
  return state=>{
    heat(state)
    const film=T.MathUtils.clamp(state?.rotorFilm??0,0,1)
    material.roughness=T.MathUtils.lerp(roughness,0.24,film)
  }
}

export function frictionTrack(material,radius,inner,id,front,vents){
  const [,,,grooves,grain]=discFinish(material,id)
  material.nativeWheel={kind:'disc',state:material.userData,band:new T.Vector4(inner,radius,grooves,grain),vents}
  const direction=front?1:-1
  const occlusion=material.userData.caliperShade={value:new T.Vector3(0,direction,0.56)}
  const heating=material.userData.heating={value:new T.Vector2(),area:Math.PI*(radius*radius-inner*inner)}
  const film=material.userData.rotorFilm={value:0}
  let lastSpin
  material.onBeforeRender=(renderer,scene,camera,geometry,mesh)=>{
    const spin=mesh.parent.rotation.x
    if(spin===lastSpin)return
    lastSpin=spin
    occlusion.value.set(direction*Math.sin(spin),direction*Math.cos(spin),occlusion.value.z)
  }
  material.customProgramCacheKey=()=>vents?'rotor-vented-v7':material.userData.drillLayout?'rotor-drilled-v1':material.userData.cavity?'rotor-cavity-v8':'rotor-wear-v8'
  material.onBeforeCompile=shader=>{
    shader.uniforms.brakeBand={value:new T.Vector4(inner,radius,grooves,grain)}
    shader.uniforms.caliperShade=occlusion
    shader.uniforms.rotorHeating=heating
    shader.uniforms.rotorFilm=film
    shader.uniforms.forkShade=material.userData.forkShade??noForkShade
    shader.uniforms.spokeSweep=material.userData.spokeSweep
    const cavity=material.userData.cavity
    const drills=material.userData.drillLayout
    if(drills){
      shader.uniforms.drillLayout=drills
      shader.fragmentShader='uniform vec4 drillLayout;\n'+shader.fragmentShader
    }
    if(cavity){
      shader.uniforms.cutProfile=cavity
      shader.vertexShader='varying float cutDepth;\nuniform vec4 cutProfile;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float offset=cutProfile.y-position.x*cutProfile.x;
        if(cutProfile.w<0.)offset=min(offset,-cutProfile.w-offset);
        float depthRatio=offset/cutProfile.z;
        if(cutProfile.w>0.)cutDepth=clamp(min(offset,cutProfile.w-offset)/cutProfile.z,0.,1.);
        else cutDepth=depthRatio>1.01?0.:clamp(depthRatio,0.,1.);`)
      shader.fragmentShader='varying float cutDepth;\n'+shader.fragmentShader
    }
    if(vents){
      shader.uniforms.ventLayout={value:new T.Vector4(vents.columns,vents.rows,vents.spacing,vents.opening)}
      shader.uniforms.ventCenter={value:vents.center}
      shader.vertexShader='varying float rotorAxis;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        rotorAxis=position.x;`)
      shader.fragmentShader='varying float rotorAxis;\nuniform vec4 ventLayout;\nuniform float ventCenter;\n'+shader.fragmentShader
    }
    shader.vertexShader='varying vec2 rotorCoords;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      rotorCoords=position.yz;`)
    shader.fragmentShader=spokeOcclusion+rotorSurface+'uniform mat3 normalMatrix;\nuniform float spokeSweep;\nuniform vec4 brakeBand;\nuniform vec3 caliperShade;\nuniform vec2 rotorHeating;\nuniform float rotorFilm;\nvarying vec2 rotorCoords;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float ringDistance=length(rotorCoords);
      float friction=smoothstep(brakeBand.x,brakeBand.x+0.013,ringDistance)*(1.-smoothstep(brakeBand.y-0.004,brakeBand.y,ringDistance));
      float footprint=max(fwidth(ringDistance),0.00001);
      float rings=0.093*sin(ringDistance*610.)+0.065*sin(ringDistance*960.)*(1.-smoothstep(0.0021,0.0053,footprint));
      float coarse=1.-smoothstep(0.00063,0.0023,footprint);
      float fineTracks=1.-smoothstep(0.00029,0.00124,footprint);
      float scratches=0.18*sin(ringDistance*2060.)*coarse+0.074*cos(ringDistance*3870.)*fineTracks;
      float trackPhase=ringDistance*1420.+0.83*sin(ringDistance*273.);
      float contact=1.-smoothstep(0.0008,0.004,footprint);
      float scoring=sin(trackPhase)*contact;
      float broad=sin(ringDistance*388.+0.65*cos(ringDistance*177.))*(1.-smoothstep(0.003,0.009,footprint));
      float polishing=((rings+scratches)*(1.-smoothstep(0.0025,0.006,footprint))+0.075*scoring+0.082*broad)*brakeBand.z;
      float coverage=max(length(fwidth(rotorCoords)),spokeSweep*ringDistance);
      float grain=0.;
      if(coverage<0.0032){
        vec2 chips=mat2(0.8,-0.6,0.6,0.8)*rotorCoords;
        grain=0.63*discNoise(chips*vec2(730.,416.))*(1.-smoothstep(0.00044,0.0032,coverage));
        if(coverage<0.0014)grain+=0.68*discNoise(rotorCoords*1630.)*(1.-smoothstep(0.00023,0.0014,coverage));
        grain*=brakeBand.w;
      }
      float eccentricity=0.;
      if(spokeSweep<0.52) eccentricity=0.08*sin(30.*rotorCoords.x)*(1.-smoothstep(0.08,0.52,spokeSweep));
      float wearBand=sin(260.*ringDistance+eccentricity);
      diffuseColor.rgb*=mix(0.42,0.89+0.086*wearBand+polishing+0.62*grain,friction);
      vec2 normalizedDisc=rotorCoords/brakeBand.y;
      float projected=dot(normalizedDisc,caliperShade.xy);
      float across=abs(dot(normalizedDisc,vec2(-caliperShade.y,caliperShade.x)));
      float edgeFade=1.-smoothstep(caliperShade.z-0.08,caliperShade.z+0.13,across);
      float caliperMask=edgeFade*smoothstep(0.48,0.73,projected+0.27*across);
      float spokeShade=forkShadow(rotorCoords,ringDistance,0.,spokeSweep);
      diffuseColor.rgb*=(1.-0.71*caliperMask)*(1.-0.27*spokeShade);
      float trackWater=0.;
      float filmRipple=0.;
      if(rotorFilm>0.){
        float swept=friction*(1.-caliperMask);
        if(coverage<0.014){
          vec2 radial=rotorCoords/max(0.001,ringDistance);
          float arc=atan(radial.y,radial.x)*48.064792;
          vec2 tile=vec2(arc,ringDistance*103.);
          float seed=discSeed(vec2(mod(floor(arc),302.),floor(tile.y)));
          vec2 local=fract(tile)-0.5;
          local.x-=0.36*seed;
          local.y-=0.41*seed;
          float drop=1.-smoothstep(0.06,0.24+0.12*seed,length(local*vec2(1.,1.8)));
          float streak=1.-smoothstep(0.035,0.19,abs(local.x+0.21*local.y));
          float sweep=smoothstep(0.0003,0.008,coverage);
          filmRipple=(mix(drop,streak,sweep)-0.13)*(1.-smoothstep(0.0008,0.014,coverage));
        }
        float retained=clamp(0.89+0.15*wearBand-0.23*polishing+0.32*filmRipple,0.,1.);
        trackWater=rotorFilm*swept*retained;
        diffuseColor.rgb*=1.-trackWater*(0.16+0.18*brakeBand.w);
      }
      ${cavity?`float cutSweep=coverage;
      float cutBlur=smoothstep(0.0028,0.032,cutSweep);
      float cavity=smoothstep(0.,0.96,cutDepth)*friction*(1.-0.91*cutBlur);
      ${drills?`if(cutBlur>0.){
        // Integrate a circular bore across one pitch, retaining the darker
        // radial tracks when the individual holes pass faster than the shutter.
        float holeRow=clamp(round((drillLayout.x-ringDistance)/drillLayout.y),0.,3.);
        float rowRadius=drillLayout.x-holeRow*drillLayout.y;
        float width=max(drillLayout.z,0.58*footprint);
        float y=(ringDistance-rowRadius)/width;
        float chord=2.*drillLayout.z*sqrt(max(0.,1.-y*y));
        float fraction=chord*drillLayout.w/rowRadius*(drillLayout.z/width);
        cavity+=cutBlur*friction*fraction*0.77;
      }`:''}
      trackWater*=1.-cavity;
      diffuseColor.rgb*=mix(vec3(1.),vec3(0.11,0.094,0.081),cavity);`:''}
      ${vents?`float lateral=rotorAxis-ventCenter;
      float span=0.5*ventLayout.z*(ventLayout.y-1.);
      vec2 delta=vec2(length(fwidth(rotorCoords)),fwidth(lateral));
      if(ringDistance>brakeBand.y-0.00025&&abs(lateral)<span+0.5*ventLayout.z){
        float pitch=6.28318530718/ventLayout.x;
        float row=clamp(floor(lateral/ventLayout.z+0.5),-span/ventLayout.z,span/ventLayout.z);
        float phase=atan(rotorCoords.y,rotorCoords.x)/pitch+row*0.5;
        vec2 cell=vec2((fract(phase)-0.5)*pitch*brakeBand.y,lateral-row*ventLayout.z);
        float bore=length(cell)/ventLayout.w;
        float detail=1.-smoothstep(0.43,1.41,max(length(delta),spokeSweep*ringDistance)/ventLayout.w);
        float cavity=0.12+0.88*smoothstep(0.66,1.05,bore);
        float bevel=0.49*(1.-smoothstep(0.,0.17,abs(bore-1.08)));
        diffuseColor.rgb*=mix(0.76,cavity+bevel,detail);
      }`:''}`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+0.19*caliperMask-friction*(0.156+0.054*broad+0.072*wearBand+polishing*0.26+grain*0.24)${cavity?'+0.32*cavity':''},0.19,0.82);
        roughnessFactor=mix(roughnessFactor,0.125-0.054*filmRipple,trackWater);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        ${cavity?`if(cutBlur>0.){
          vec3 axleDirection=normalize(normalMatrix[0]);
          float facing=isOrthographic?axleDirection.z:dot(axleDirection,vViewPosition);
          vec3 trackNormal=facing>0.?axleDirection:-axleDirection;
          bool bevel=cutDepth>0.0001&&cutDepth<0.9999;
          float blend=bevel||abs(dot(axleDirection,normal))>0.001?cutBlur*friction:0.;
          normal=normalize(mix(normal,trackNormal,blend));
          nonPerturbedNormal=normal;
        }`:''}
        if(friction>0.&&contact>0.){
          vec3 direction=normalMatrix*vec3(0.,rotorCoords/max(0.001,ringDistance));
          float slope=(0.046*cos(trackPhase)+0.022*coarse*cos(ringDistance*2060.))*brakeBand.z*(1.-0.6*trackWater);
          normal=normalize(normal+friction*contact*slope*(direction-dot(direction,normal)*normal));
        }`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(totalEmissiveRadiance.r>0.){
          float contactWidth=(ringDistance-brakeBand.x)/(brakeBand.y-brakeBand.x);
          float hotspot=smoothstep(0.04,0.66,contactWidth)*(1.-smoothstep(0.76,1.,contactWidth));
          float sector=0.;
          if(rotorHeating.y<1.&&hotspot>0.){
            float theta=atan(rotorCoords.y,rotorCoords.x);
            float spread=1.-rotorHeating.y;
            float fine=0.;
            if(spokeSweep<0.36)fine=0.56*sin(theta*11.-contactWidth*2.1)*(1.-smoothstep(0.04,0.36,spokeSweep));
            sector=(sin(theta*7.+contactWidth*1.6)+fine)*spread*(0.094+0.156*rotorHeating.x);
          }
          float streak=sin(24.*contactWidth+0.34*wearBand);
          float focus=0.26+0.79*hotspot+0.086*wearBand+0.08*grain+0.071*streak;
          float local=clamp(focus+hotspot*(sector+rotorHeating.x*(0.19+0.26*caliperMask)),0.,1.62);
          totalEmissiveRadiance*=friction*vec3(local,local*local,local*local*local)${cavity?'*(1.-0.74*cavity)':''};
        }`)
  }
}

export function ventFinish(material,disc,radius,center,edge,depth){
  material.userData.ventGlow=disc.emissive
  material.customProgramCacheKey=()=> 'carbon-vent-v1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.ventGlow={value:disc.emissive}
    shader.uniforms.channel={value:new T.Vector4(radius,center,edge,depth)}
    shader.vertexShader=`varying vec3 passagePoint;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      passagePoint=position;`)
    shader.fragmentShader=`varying vec3 passagePoint;
      uniform vec3 ventGlow;
      uniform vec4 channel;\n`+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(ventGlow.r>0.){
          float fromCenter=abs(passagePoint.x-channel.y);
          float distanceToMouth=channel.x-length(passagePoint.yz);
          float passage=smoothstep(-0.0007,0.,distanceToMouth)*(1.-smoothstep(channel.z,channel.z+0.001,fromCenter));
          float bounce=1.-smoothstep(0.,channel.w,distanceToMouth);
          totalEmissiveRadiance+=ventGlow*passage*bounce*(0.059+0.14*bounce);
        }`)
  }
}

export function bellFinish(material,disc,hat,boltCircle,side,plane,base,pitch){
  material.nativeWheel={kind:'bell',disc,pitch,seat:new T.Vector4(hat,boltCircle,side,plane+base)}
  material.userData.rotorGlow=disc.emissive
  material.customProgramCacheKey=()=> 'rotor-bell-v3'
  material.onBeforeCompile=shader=>{
    shader.uniforms.rotorGlow={value:disc.emissive}
    shader.uniforms.bellLayout={value:material.nativeWheel.seat}
    shader.uniforms.bellPitch={value:pitch}
    shader.uniforms.bellSweep=disc.userData.spokeSweep
    shader.vertexShader=`varying vec3 bellPoint;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      bellPoint=position;`)
    shader.fragmentShader=`varying vec3 bellPoint;
      uniform vec4 bellLayout;
      uniform float bellPitch;
      uniform float bellSweep;
      uniform vec3 rotorGlow;\n`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float radial=length(bellPoint.yz);
        float height=bellPoint.x*bellLayout.z-bellLayout.w;
        float distanceToLip=bellLayout.x-radial;
        float span=length(fwidth(bellPoint.yz));
        float sweep=max(span,bellSweep*radial);
        float hardware=1.-smoothstep(0.0047,0.009,abs(radial-bellLayout.y));
        float shadow=0.;
        if(hardware>0.){
          float angle=round(atan(bellPoint.z,bellPoint.y)/bellPitch)*bellPitch;
          float offset=length(bellPoint.yz-bellLayout.y*vec2(cos(angle),sin(angle)));
          float pin=1.-smoothstep(0.0048,0.0082,offset);
          float track=2.*sqrt(max(0.,0.0065*0.0065-(radial-bellLayout.y)*(radial-bellLayout.y)))/(bellLayout.y*bellPitch);
          shadow=mix(pin,track,smoothstep(0.004,0.73*bellLayout.y*bellPitch,sweep))*(1.-smoothstep(0.0004,0.0015,height));
        }
        float edge=1.-smoothstep(0.012,0.023,distanceToLip);
        float detail=1.-smoothstep(0.00022,0.0012,fwidth(radial));
        float toolMarks=detail*edge*sin(4510.*radial)*(1.-smoothstep(0.0004,0.001,height));
        diffuseColor.rgb*=(1.+0.104*toolMarks)*(1.-0.62*shadow);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor+=0.26*shadow-0.073*edge+0.035*toolMarks+0.16*hardware*smoothstep(0.002,0.017,sweep);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float reach=1.-smoothstep(0.,0.024,length(vec2(max(0.,distanceToLip),max(0.,height))));
        totalEmissiveRadiance+=rotorGlow*reach*(0.015+0.19*diffuseColor.rgb)*(1.-0.72*shadow);`)
  }
}

export function caliperFinish(material,disc,radius,center,thickness,layout=new T.Vector4(0,0,0,0)){
  material.userData.rotorGlow=disc.emissive
  const span=disc.userData.rotorSpan={value:new T.Vector3(radius,center,thickness*0.5)}
  material.nativeWheel={kind:'caliper',disc,layout,span:span.value}
  material.userData.brakeDust=disc.userData.brakeDust
  material.customProgramCacheKey=()=> 'caliper-metal-v2'
  material.onBeforeCompile=shader=>{
    shader.uniforms.rotorGlow={value:disc.emissive}
    shader.uniforms.rotorSpan=span
    shader.uniforms.castingLayout={value:layout}
    shader.uniforms.forkShade=material.userData.forkShade??noForkShade
    shader.uniforms.spokeSweep=disc.userData.spokeSweep
    shader.uniforms.brakeDust=disc.userData.brakeDust
    shader.uniforms.rubberCondition=disc.userData.rubberCondition
    shader.vertexShader=`varying vec3 castingPoint;
      varying vec3 castingNormal;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        castingPoint=position;
        castingNormal=normal;`)
    shader.fragmentShader=spokeOcclusion+`uniform mat3 normalMatrix;
      uniform float spokeSweep;
      varying vec3 castingPoint;
      varying vec3 castingNormal;
      uniform vec4 castingLayout;
      uniform float brakeDust;
      uniform vec3 rubberCondition;
      uniform vec3 rotorGlow;
      uniform vec3 rotorSpan;\n`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float reach=length(castingPoint.yz);
        float axial=castingPoint.x-rotorSpan.y;
        float shoulder=abs(axial)-rotorSpan.z;
        float distanceToDisc=length(max(vec2(0.),vec2(reach-rotorSpan.x,shoulder)));
        float proximity=1.-smoothstep(0.002,0.042,distanceToDisc);
        vec3 towardDisc=normalize(vec3(-axial,castingPoint.yz*(min(1.,rotorSpan.x*0.84/reach)-1.)));
        float facing=max(0.,dot(castingNormal,towardDisc));
        float occlusion=proximity*(0.17+0.57*facing);
        vec3 cell=fract(floor(castingPoint*890.)*vec3(0.1031,0.103,0.0973));
        cell+=dot(cell,cell.yzx+33.33);
        float granularity=(fract((cell.x+cell.y)*cell.z)-0.5)*(1.-smoothstep(0.00045,0.0026,length(fwidth(castingPoint))));
        vec2 housing=abs(castingPoint.yz)*(0.205/rotorSpan.x);
        float shellFace=smoothstep(0.012,0.032,shoulder)*smoothstep(0.28,0.93,abs(castingNormal.x));
        float ridge=length(housing);
        float cove=1.-smoothstep(0.001,0.008,abs(ridge-0.151));
        float edgeShade=smoothstep(0.18,0.215,ridge);
        float enamel=shellFace*(1.-smoothstep(0.088,0.12,housing.x));
        float crevice=0.;
        float detail=1.-smoothstep(0.0014,0.006,length(fwidth(castingPoint)));
        if(castingLayout.w>0.&&shoulder>0.028){
          vec2 seat=abs(castingPoint.yz)*(0.205/rotorSpan.x);
          float bolt=length(seat-vec2(castingLayout.w,0.163));
          crevice=1.-smoothstep(0.0056,0.0102,bolt);
          if(castingLayout.x>0.){
            float count=castingLayout.x-1.;
            float pitch=2.*castingLayout.y/max(1.,count);
            float level=pitch*(floor(seat.x/pitch+0.5*count+0.5)-0.5*count);
            level=clamp(level,0.,0.5*count*pitch);
            float gap=length(seat-vec2(level,0.179-2.3*level*level))/castingLayout.z;
            float seal=1.-smoothstep(0.014,0.129,abs(gap-0.83));
            float root=1.-smoothstep(0.,0.19,abs(gap-0.96));
            crevice=max(crevice,0.75*seal+0.43*root);
          }
          crevice*=smoothstep(0.028,0.033,shoulder)*(1.-smoothstep(0.035,0.0375,shoulder));
        }
        crevice*=0.27+0.73*detail;
        float wet=rubberCondition.x*(1.-smoothstep(0.,0.46,rotorGlow.r));
        float soot=brakeDust*clamp((0.18+0.25*proximity+0.46*crevice+0.24*facing)*(1.+0.32*granularity),0.,0.88);
        float bridge=castingLayout.w>0.&&castingLayout.x==0.?shellFace:0.;
        float ledge=smoothstep(0.147,0.16,ridge)*(1.-smoothstep(0.19,0.201,ridge));
        float fillet=1.-smoothstep(0.003,0.014,abs(housing.x-0.078));
        float socket=1.-smoothstep(0.005,0.018,length(housing-vec2(castingLayout.w,0.163)));
        float web=bridge*(1.-smoothstep(0.034,0.04,shoulder))*(0.2*ledge+0.21*fillet+0.23*socket);
        float castShade=forkShadow(castingPoint.yz,reach,forkShade.w,spokeSweep);
        float recess=0.18*edgeShade+0.24*cove*enamel+0.16*(1.-shellFace)+web;
        diffuseColor.rgb*=1.-0.38*castShade*shellFace;
        diffuseColor.rgb*=(1.-occlusion)*(1.-0.54*crevice)*(1.-recess)*(1.+0.14*granularity);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(0.026,0.022,0.018),vec3(0.012,0.011,0.01),wet),soot);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,0.36,0.72*shellFace)*(1.-soot);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+0.105*granularity+0.25*occlusion+0.24*crevice+0.41*soot-0.11*wet+0.08*recess-0.037*enamel,0.16,0.92);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 camber=vec3(0.,0.15*castingPoint.y/rotorSpan.x,sign(castingPoint.z)*(ridge-0.176)*4.6);
        vec3 relief=normalMatrix*(enamel*camber+0.041*granularity*(fract(cell)-0.5));
        normal=normalize(normal+relief-normal*dot(normal,relief));`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=rotorGlow*proximity*(0.018+0.29*facing)*(0.34+0.66*diffuseColor.rgb);`)
  }
}

export function brakeGlow(emission,temperature,efficiency=1){
  const fade=T.MathUtils.clamp((1-efficiency)*2.5,0,1)
  const heat=T.MathUtils.smoothstep(temperature,510,1160)
  emission.setRGB(heat*(1.85+0.38*fade),heat**3*0.36,heat**5*0.026)
}

export const compoundColors=[0,0xff343f,0xffcd30,0xe3e4dc,0x258cf5]

export function formulaCompound(id){
  return id===1?2:id===2?1:id===4?3:0
}

function patchDepth(radius,contactLength){
  const chord=T.MathUtils.clamp(contactLength??0,0,radius*0.66)
  return chord?radius-Math.sqrt(radius*radius-chord*chord*0.25):0
}

// Mirrors and full-detail draws use the same contact chord, including the
// parked preview and the unloaded case. The hub already includes rolling sag.
function contactLoad(state,staticLoad){
  if(state?.contactLength===0||state?.contactArea===0)return 0
  return T.MathUtils.clamp((state?.load??staticLoad)/staticLoad,0,2.1)
}

const shoulderGradient=`uniform vec4 tyreShoulders;
  vec2 shoulderState(float width){
    return mix(tyreShoulders.xz,tyreShoulders.yw,smoothstep(-0.85,0.85,width));
  }
  float remainingGroove(float depth,float wear){
    return depth-max(0.,depth-0.0016)*clamp(wear,0.,1.);
  }\n`

function tyreState(condition,shoulders,state,moisture,wear){
  const temperature=state?.temperature??0
  condition.set(moisture,wear,T.MathUtils.smoothstep(temperature,85,139))
  shoulders.set(state?.innerWear??wear,state?.outerWear??wear,
    T.MathUtils.smoothstep(state?.innerTemp??temperature,85,139),
    T.MathUtils.smoothstep(state?.outerTemp??temperature,85,139))
}

function wheelRate(state,radius){
  if(state?.rimSpeed==null)return Math.abs(state?.rotationRate??0)
  return Math.abs(state?.rimSpeed??0)/(state?.rollingRadius>0?state.rollingRadius:radius)
}

function waterDisplacement(state,spinRate,moisture,film){
  if(!moisture){
    film.set(0,0)
    return
  }
  const roadContact=1-T.MathUtils.clamp(state?.hydro??0,0,1)
  film.set(T.MathUtils.smoothstep(spinRate,6,65)*roadContact,roadContact)
}

function updateSweep(spinRate,spokeSweep,exposure){
  const blur=T.MathUtils.smoothstep(spinRate,8,42)
  if(exposure){
    const value=Math.min(0.026,spinRate/(360*2*Math.PI))*blur
    if(exposure.value!==value)exposure.value=value
  }
  const sweep=Math.min(1,spinRate/360)*blur
  if(spokeSweep.value!==sweep)spokeSweep.value=sweep
  return blur
}

export const distantTyreSegments=32
const sectionStep=2*Math.PI/distantTyreSegments
const sectionLimit=index=>Math.cos(sectionStep*index).toFixed(8)

export function distantTyre(material,radius,rim,half,channels,id,side=1,drum=false,front=true){
  shadowProfile(material)
  const ground=new T.Vector3(0,1,0)
  const profile=new T.Vector3(radius,rim,half)
  const patch=new T.Vector3()
  const shift=new T.Vector2()
  const {userData}=material
  userData.channels=channels
  const rimDamage=userData.rimDamage={value:0}
  const strikeAxis=userData.strikeAxis={value:new T.Vector2(front?0.8:-0.8,0.6)}
  const brakeDust=userData.brakeDust={value:0}
  const condition=userData.condition={value:new T.Vector3()}
  const film=new T.Vector2()
  const flatScar=userData.flatScar={value:new T.Vector3()}
  const shoulders=userData.shoulders={value:new T.Vector4(0,0,0,0)}
  const dirt=userData.dirt={value:0}
  const drainage=userData.drainage={value:new T.Vector3()}
  const footprint=userData.footprint={value:new T.Vector4()}
  const deformation=userData.deformation={value:0}
  const spokeSweep=userData.spokeSweep={value:0}
  const dry=formulaCompound(id),compound=userData.compound={value:dry}
  const ink=new T.Color(compoundColors[dry])
  const grooves=new T.Vector4(2,2,2,2)
  channels?.centers.slice(0,4).forEach((position,index)=>grooves.setComponent(index,position))
  const spans=new T.Vector4().setScalar(channels?.halfGap??0)
  channels?.halfGaps?.slice(0,4).forEach((span,index)=>spans.setComponent(index,span))
  const layout=new T.Vector4(channels?.depth??0,channels?.crown?1:0,channels?.centers[4]??2,channels?.halfGaps?.[4]??0)
  const band=dry?(id===4?0.055:0.043)*0.56:0
  material.nativeWheel={kind:'distant',state:userData,ground,profile,patch,shift,film,grooves,spans,layout,ink,band,sectionStep}
  material.customProgramCacheKey=()=> 'distant-tyre-v12'
  material.onBeforeCompile=shader=>{
    shader.uniforms.rimDamage=rimDamage
    shader.uniforms.strikeAxis=strikeAxis
    shader.uniforms.patchGround={value:ground}
    shader.uniforms.patchProfile={value:profile}
    shader.uniforms.patchShape={value:patch}
    shader.uniforms.patchShift={value:shift}
    shader.uniforms.tyreDirt=dirt
    shader.uniforms.tyreCondition=condition
    shader.uniforms.treadWater={value:film}
    shader.uniforms.flatScar=flatScar
    shader.uniforms.tyreShoulders=shoulders
    shader.uniforms.tyreRain=drainage
    shader.uniforms.tyreGrooves={value:grooves}
    shader.uniforms.tyreSpans={value:spans}
    shader.uniforms.tyreLayout={value:layout}
    shader.uniforms.tyreInk={value:ink}
    shader.uniforms.tyreBand={value:band}
    shader.vertexShader=wheelRunout+distantDamage+`uniform vec3 patchGround;
      uniform vec3 patchProfile;
      varying vec4 tyrePoint;
      varying vec2 casingAngle;
      uniform vec2 patchShift;
      uniform vec3 patchShape;\n`+shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      vec3 up=normalize(vec3(dot(patchGround,modelMatrix[0].xyz),dot(patchGround,modelMatrix[1].xyz),dot(patchGround,modelMatrix[2].xyz)));
      float radial=length(position.yz);
      vec2 vertical=up.yz/max(0.0001,length(up.yz));
      // A continuous circumferential tread has no angular markings. Keep
      // its sections aligned with the road so a spinning polygon cannot
      // lift the contact patch between two successive samples.
      mat2 roadFrame=mat2(vertical,vec2(-vertical.y,vertical.x));
      vec2 section=position.yz/radial;
      vec3 contactPoint=position;
      float towardRoad=-section.x;
      if(patchShape.x>0.&&towardRoad>${sectionLimit(2.5)}&&towardRoad<${sectionLimit(0.5)}){
        // Place the two neighbours of the lowest point at the chord ends.
        float cosine=1.-patchShape.x/patchProfile.x;
        vec2 edge=vec2(-cosine,sign(section.y)*sqrt(max(0.,1.-cosine*cosine)));
        if(towardRoad<${sectionLimit(1.5)}){
          vec2 third=vec2(-${sectionLimit(3)},sign(section.y)*${Math.sin(sectionStep*3).toFixed(8)});
          edge=normalize(edge+third);
        }
        float turn=section.x*edge.y-section.y*edge.x;
        float align=dot(section,edge);
        objectNormal.yz=mat2(align,turn,-turn,align)*objectNormal.yz;
        section=edge;
      }
      contactPoint.yz=roadFrame*(section*radial);
      casingAngle=contactPoint.yz/max(0.00001,radial);
      objectNormal.yz=roadFrame*objectNormal.yz;
      float gap=max(0.,radial*(1.+section.x));
      float blend=patchShape.x>0.?1.-smoothstep(patchShape.x,patchShape.x+0.046,gap):0.;
      float height=(radial-patchProfile.y)/(patchProfile.x-patchProfile.y);
      float sector=0.;
      if(rimDamage>0.){
        // The casing is road-aligned. Recover the rotating damage direction
        // from its local coordinates after reorienting the sections.
        sector=dot(contactPoint.yz,strikeAxis)/radial;
        if(rimDamage>0.24){
          float seat=position.x>0.?1.-smoothstep(patchProfile.y+0.003,patchProfile.y+0.032,radial):0.;
          contactPoint=damagedRim(contactPoint,radial,seat);
        }
      }
      tyrePoint=vec4(position.x/patchProfile.z,height,blend,sector);
      float rubber=smoothstep(0.,0.95,height);
      if(patchShape.x>0.){
        float shoulder=smoothstep(0.,0.37,height)*(1.-smoothstep(0.59,1.,height));
        contactPoint.x+=blend*(sign(position.x)*patchShape.z*shoulder+patchShift.x*rubber);
        contactPoint.yz+=vec2(vertical.y,-vertical.x)*patchShift.y*blend*rubber;
        // Align the loaded tread with the road before flattening the chord.
        // Hub sag and camber must not add to the contact length.
        float tilt=dot(contactPoint,up)-dot(contactPoint.yz,vertical);
        contactPoint+=up*(patchShape.y-tilt)*blend*rubber;
        float floorGap=dot(contactPoint,up)+patchProfile.x-patchShape.y;
        float crown=clamp(patchProfile.x-radial,0.,0.00102);
        float flatten=min(floorGap,blend*(patchShape.x+min(crown,patchShape.x)));
        contactPoint-=up*mix(min(floorGap,0.),flatten,rubber);
        float tread=smoothstep(0.85,0.99,height);
        float footprint=1.-smoothstep(0.75*patchShape.x,1.35*patchShape.x,gap);
        objectNormal=normalize(mix(objectNormal,-up,tread*footprint));
      }`).replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed=contactPoint;`)
    shader.fragmentShader=shoulderGradient+`uniform float tyreDirt;
      uniform float rimDamage;
      uniform vec2 treadWater;
      uniform vec3 tyreCondition;
      uniform vec3 tyreRain;
      uniform vec4 tyreGrooves;
      uniform vec4 tyreSpans;
      uniform vec4 tyreLayout;
      uniform vec3 tyreInk;
      uniform vec3 patchProfile;
      uniform vec3 flatScar;
      uniform float tyreBand;
      varying vec2 casingAngle;
      varying vec4 tyrePoint;\n`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float tread=smoothstep(0.71,0.94,tyrePoint.y);
      float wet=tyreCondition.x;
      vec2 shoulder=shoulderState(tyrePoint.x);
      float wear=mix(tyreCondition.y,shoulder.x,tread);
      float heatTint=shoulder.y*wear*tread;
      float dirt=tyreDirt*(1.-0.7*tread)*(1.-wet*0.68);
      float pocket=0.;
      float across=abs(tyrePoint.x);
      float footprint=max(fwidth(tyrePoint.x),0.001);
      if(rimDamage>0.04&&tyrePoint.x>0.){
        float sector=smoothstep(0.96-0.78*rimDamage,1.-0.35*rimDamage,tyrePoint.w);
        float wall=smoothstep(0.,0.13,tyrePoint.y)*(1.-smoothstep(0.61,0.86,tyrePoint.y));
        float scuff=sector*wall*smoothstep(0.04,0.51,rimDamage);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.057,0.054,0.049),0.61*scuff);
      }
      if(tyreBand>0.){
        float radial=(tyrePoint.y-0.5)*(patchProfile.x-patchProfile.y)+0.003;
        float width=max(0.0001,fwidth(radial));
        vec2 edge=abs(radial+vec2(tyreBand,-tyreBand));
        vec2 cover=clamp((0.0017+width*0.5-edge)/width,0.,min(1.,0.0034/width));
        diffuseColor.rgb=mix(diffuseColor.rgb,tyreInk,(cover.x+cover.y)*smoothstep(0.85,0.96,tyrePoint.x));
      }
      if(tyreLayout.x>0.&&(tyreLayout.y<0.5||tyreRain.x>0.)){
        vec4 gap=abs(vec4(mix(tyrePoint.x,across,tyreLayout.y))-tyreGrooves);
        vec4 cover=clamp((tyreSpans+footprint*0.5-gap)/footprint,vec4(0.),min(vec4(1.),2.*tyreSpans/footprint));
        float lastGap=abs(tyrePoint.x-tyreLayout.z);
        float lastCover=clamp((tyreLayout.w+footprint*0.5-lastGap)/footprint,0.,min(1.,2.*tyreLayout.w/footprint));
        float depth=remainingGroove(tyreLayout.x,wear);
        float coverage=min(1.,dot(cover,vec4(1.))+lastCover)*tread;
        pocket=coverage*depth/tyreLayout.x;
        diffuseColor.rgb*=1.-coverage*(0.19+0.54*smoothstep(0.001,0.006,depth));
        dirt*=1.+0.79*pocket;
        wet*=1.+0.18*pocket;
      }
      float displaced=dot(treadWater,vec2(0.23,0.49*tyrePoint.z));
      wet*=1.-tread*(1.-pocket)*displaced;
      float scarFacing=dot(casingAngle,flatScar.xy);
      float scarPixel=clamp(fwidth(scarFacing),0.001,0.04);
      float flatMark=flatScar.z*tread*(1.-0.88*pocket)*smoothstep(0.983-scarPixel,0.998,scarFacing);
      diffuseColor.rgb*=1.-wet*0.2+wear*0.23;
      diffuseColor.rgb*=1.+0.27*flatMark;
      diffuseColor.rgb*=mix(vec3(1.),vec3(0.78,0.84,1.1),heatTint);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.118,0.076,0.04),dirt)*(1.-0.56*tyrePoint.z);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-wet*(0.23+tread*0.22)+dirt*0.11+heatTint*0.095-wear*tread*0.11+0.14*flatMark,0.25,0.95);`)
  }
  return (state,root)=>{
    ground.set(0,1,0)
    if(root)ground.applyQuaternion(root.quaternion)
    const spinRate=wheelRate(state,radius)
    updateSweep(spinRate,spokeSweep)
    // Low-detail meshes mirror the left casing around the up axis.
    const severity=T.MathUtils.clamp(state?.flatSpot??0,0,1)
    if(severity){
      const angle=state.flatAngle??0
      flatScar.value.set(-Math.cos(angle),side*Math.sin(angle),severity*(1-T.MathUtils.smoothstep(spinRate,10,46)))
    }else flatScar.value.setScalar(0)
    rimDamage.value=T.MathUtils.clamp(state?.rimDamage??0,0,1)
    const staticLoad=Math.max(1,state?.staticLoad??1)
    const load=contactLoad(state,staticLoad)
    const loss=T.MathUtils.clamp(state?.pressureLoss??0,0,1)
    const sag=state?.rollingRadius>0?Math.max(0,radius-state.rollingRadius):0
    const flatten=load>0?patchDepth(radius,state?.contactLength)||Math.min(0.014,(radius-rim)*0.136)*load:0
    const support=Math.min(1,load)
    const flex=state?.runFlatHeight?0.58:1
    patch.set(flatten,sag,Math.min(0.018,half*0.12)*(0.3+0.7*loss)*support*flex)
    if(load>0&&(state?.forceLong||state?.forceLat)){
      const steer=state.steer??0,cosine=Math.cos(steer),sine=Math.sin(steer)
      const lateral=(state.forceLat??0)*cosine-(state.forceLong??0)*sine
      const longitudinal=(state.forceLong??0)*cosine+(state.forceLat??0)*sine
      shift.set(0.009*Math.tanh(lateral/staticLoad),0.006*Math.tanh(longitudinal/staticLoad)).multiplyScalar(side*support)
    }else shift.set(0,0)
    tyreState(condition.value,shoulders.value,state,T.MathUtils.clamp((state?.water??0)*1.4,0,1),state?.wear??0)
    waterDisplacement(state,spinRate,condition.value.x,film)
    dirt.value=T.MathUtils.clamp(state?.dirt??0,0,1)
    brakeDust.value=drum?0:T.MathUtils.clamp(state?.brakeDust??0,0,1)
    if(channels?.crown&&state?.wetTyre)drainage.value.set(channels.depth,channels.crown,channels.reach)
    else drainage.value.setScalar(0)
    if(dry){
      const band=state?.wetTyre?4:dry
      if(band!==compound.value)ink.setHex(compoundColors[band])
      compound.value=band
    }
    deformation.value=load
    footprint.value.set(patch.x,1,T.MathUtils.smoothstep(loss,0.1,0.84)*Math.min(1,load),sag)
  }
}

const contactFlex=beadFlex+`uniform float tyreLoad;
  uniform vec4 footprint;
  uniform float wallFlex;
  uniform vec2 tyreShift;
  uniform float treadShear;
  uniform vec3 roadNormal;
  uniform vec4 tyreProfile;
  vec3 flattenTyre(vec3 point,vec3 vertical,vec3 ground,float flex,float press){
    float radial=length(point.xz);
    float gap=max(0.,radial+dot(vertical,point));
    float rubber=smoothstep(tyreProfile.w,tyreProfile.x-0.005,radial);
    // Keep the complete contact chord on the road. Round only its exit,
    // matching the slope of the free carcass at the end of the blend.
    float rounding=clamp(flex*0.38,0.000001,0.004);
    float beyond=max(0.,gap-flex);
    float transition=max(0.,1.-beyond/rounding);
    float flatten=min(flex,gap)+beyond*transition*transition;
    float contactBlend=1.-smoothstep(flex,flex+0.036,gap);
    float transfer=contactBlend*rubber;
    if(tyreProfile.w>tyreProfile.y)transfer+=shoulderTransfer(gap).x*(1.-rubber);
    point.xz+=vec2(-vertical.z,vertical.x)*treadShear*transfer;
    float shoulder=smoothstep(0.58,0.98,abs(point.y)/tyreProfile.z);
    float spread=min(0.014,(tyreProfile.x-tyreProfile.y)*0.136)*tyreLoad*footprint.y;
    point.y+=transfer*tyreShift.x+contactBlend*rubber*spread*0.56*shoulder*point.y/tyreProfile.z*mix(wallFlex,1.,rubber);
    if(footprint.z>0.&&tyreProfile.w==tyreProfile.y){
      float height=tyreProfile.x-tyreProfile.y;
      float rise=(radial-tyreProfile.y)/height;
      float belt=smoothstep(0.12,0.48,rise)*(1.-smoothstep(0.56,0.93,rise));
      float bulge=min(0.021,0.18*height)*footprint.z*(1.-smoothstep(0.003,0.071,gap));
      float fold=compressionFold(gap,footprint.z).x*min(0.004,0.036*height);
      point.y+=sign(point.y)*(bulge+fold*wallFlex)*belt*wallFlex;
    }
    float tilt=dot(ground-vertical,point)*smoothstep(0.,0.45,tyreLoad);
    point-=ground*(flatten+press+tilt-footprint.w)*contactBlend*rubber;
    float clearance=tyreProfile.x-footprint.w+dot(ground,point);
    point-=ground*min(0.,clearance);
    return point;
  }
  vec3 beadPoint(vec3 position,inout vec3 objectNormal){
    vec3 treadPoint=moveBead(position,position.xz,position.y,vec3(0.003*tyreSeat.x,0.002,0.003*tyreSeat.y));
    if(rimDamage>0.48){
      vec3 drift=lateralRunout(position.xz,tyreSeat.xy,rimDamage);
      treadPoint.y+=drift.x;
      objectNormal.xz-=drift.yz*objectNormal.y;
      objectNormal=normalize(objectNormal);
    }
    return treadPoint;
  }
  void deformContact(vec3 position,float radial,vec3 ground,vec3 vertical,float crown,inout vec3 treadPoint,inout vec3 objectNormal){
    float flex=footprint.x>=0.?footprint.x:min(0.014,(tyreProfile.x-tyreProfile.y)*0.136)*tyreLoad;
    float range=max(footprint.z>0.?0.071:flex+0.037,footprint.w+abs(ground.y)*tyreProfile.z+0.004);
    if(flex>0.&&tyreProfile.w>tyreProfile.y&&abs(radial-tyreProfile.w)<0.0001){
      // At the shared ring the tread's radial blend and its slope are zero.
      // The sidewall derivative also handles a collapsed shoulder on the road.
      vec2 shoulder=shoulderTransfer(radial+dot(vertical,position));
      vec3 shear=vec3(-vertical.z*treadShear,tyreShift.x,vertical.x*treadShear);
      vec3 slope=shoulder.y*(vertical+vec3(position.x,0.,position.z)/radial);
      shearWall(treadPoint,objectNormal,shear,shoulder.x,slope);
      seatWall(treadPoint,objectNormal,ground,tyreProfile.x-footprint.w);
    }else if(flex>0.&&radial>=tyreProfile.w-0.0001&&radial+dot(vertical,position)<range){
      vec3 around=vec3(-position.z,0.,position.x)*(0.0003/radial);
      vec3 across=cross(objectNormal,around);
      // Seat the belt across the tread width, leaving the recessed rubber
      // at the original depth. Shorten the chord near the rounded shoulder.
      float width=abs(position.y)/tyreProfile.z;
      float edge=tyreProfile.w>tyreProfile.y?0.74:0.84;
      float shoulder=smoothstep(edge-0.19,edge+0.08,width);
      float chord=flex*(1.-0.28*shoulder);
      float press=min(crown,chord)*(1.-smoothstep(edge,edge+0.1,width));
      vec3 contact=flattenTyre(treadPoint,vertical,ground,chord,press);
      vec3 alongPatch=flattenTyre(treadPoint+around,vertical,ground,chord,press)-contact;
      vec3 acrossPatch=flattenTyre(treadPoint+across,vertical,ground,chord,press)-contact;
      vec3 patchNormal=cross(alongPatch,acrossPatch)*1.e7;
      float area=dot(patchNormal,patchNormal);
      objectNormal=area>0.000001?patchNormal*inversesqrt(area):objectNormal;
      treadPoint=contact;
    }
  }\n`

function setContactUniforms(shader,state){
  shader.uniforms.tyreLoad=state.deformation
  shader.uniforms.footprint=state.footprint
  shader.uniforms.wallFlex=state.wallFlex
  shader.uniforms.roadNormal=state.roadNormal
  shader.uniforms.tyreShift=state.deflection
  shader.uniforms.treadShear=state.shear
  shader.uniforms.rimDamage=state.beadDamage
  shader.uniforms.tyreSeat=state.seat
  shader.uniforms.tyreProfile=state.profile
  shader.uniforms.mudLoad=state.dirt
  shader.uniforms.spokeSweep=state.spokeSweep
  shader.uniforms.rubberCondition=state.condition
  shader.uniforms.wallEdge={value:state.profile.value.x-0.029}
  const direction=(state.front?1:-1)*state.deflection.side
  shader.uniforms.scuffAxis={value:new T.Vector3(0.8*direction,0.6*direction,state.profile.value.y)}
}

// The raised rubber rib shares a draw with the black hub hardware. Its
// position is in axle space after batching, unlike the lathed tyre shell.
export function beadFinish(black,tread){
  const material=black.clone(),state=tread.userData
  shadowProfile(material)
  material.nativeWheel={kind:'bead',state}
  material.customProgramCacheKey=()=> 'wheel-bead-v2'
  material.onBeforeCompile=shader=>{
    setContactUniforms(shader,state)
    shader.vertexShader=contactFlex+'varying vec3 sidewallCoords;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      float side=tyreSeat.w;
      vec3 local=vec3(-side*position.y,side*position.x,position.z);
      float radial=length(local.xz);
      vec3 moved=position;
      sidewallCoords=vec3(0.);
      tyreOcclusion=0.;
      if(radial>tyreProfile.y+0.004&&local.y>0.){
        vec3 localNormal=vec3(-side*objectNormal.y,side*objectNormal.x,objectNormal.z);
        vec3 point=beadPoint(local,localNormal);
        vec3 up=normalize(vec3(dot(modelMatrix[0].xyz,roadNormal),dot(modelMatrix[1].xyz,roadNormal),dot(modelMatrix[2].xyz,roadNormal)));
        vec3 ground=vec3(-side*up.y,side*up.x,up.z);
        vec3 vertical=normalize(vec3(ground.x,0.,ground.z));
        deformContact(local,radial,ground,vertical,0.,point,localNormal);
        moved=vec3(side*point.y,-side*point.x,point.z);
        objectNormal=vec3(side*localNormal.y,-side*localNormal.x,localNormal.z);
        sidewallCoords=vec3(-local.xz*vec2(1.,sign(tyreSeat.x)*side),local.y);
        tyreOcclusion=contactShade(tyreProfile.x-footprint.w+dot(ground,point),tyreLoad);
      }`).replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed=moved;`)
    shader.fragmentShader=groundShade+sidewallSoil+'uniform float spokeSweep;\n'+shader.fragmentShader
      .replace('#include <lights_fragment_end>',occludeRubber)
      .replace('#include <map_fragment>',`#include <map_fragment>
        bool rib=sidewallCoords.z>0.;
        float soil=0.;
        float scuff=0.;
        if(rib){
          if(mudLoad>0.)soil=wallResidue(spokeSweep);
          if(rimDamage>0.04)scuff=rubberScuff(spokeSweep);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.057,0.054,0.049),scuff);
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-0.17*rubberCondition.x),soilColor(rubberCondition.x),soil);
        }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(rib)roughnessFactor=clamp(0.76+soil*0.19-0.26*rubberCondition.x+0.17*scuff,0.16,0.94);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        if(rib)metalnessFactor=0.;`)
  }
  return material
}

export function contactPatch(compound,radius,rim,face,side,edge=rim,grooveDepth=0,sidewallFlexibility=1){
  shadowProfile(compound)
  compound.userData.profile={value:new T.Vector4(radius,rim,face,edge)}
  compound.userData.deformation={value:1}
  compound.userData.footprint={value:new T.Vector4(-1,1,0,0)}
  compound.userData.wallFlex={value:sidewallFlexibility}
  compound.userData.deflection={value:new T.Vector2(),side,grooved:grooveDepth>0,grooveDepth,radius}
  compound.userData.shear={value:0}
  compound.userData.roadNormal={value:new T.Vector3(0,1,0)}
  compound.userData.condition={value:new T.Vector3()}
  const shoulders=compound.userData.shoulders={value:new T.Vector4(0,0,0,0)}
  const lockWear=compound.userData.lockWear={value:new T.Vector3()}
  const exposure=compound.userData.exposure={value:0}
  const film=compound.userData.film={value:new T.Vector2()}
  compound.userData.spokeSweep={value:0}
  compound.userData.brakeDust={value:0}
  compound.userData.dirt={value:0}
  const drainage=compound.userData.drainage={value:new T.Vector3()}
  const singleChannel=compound.map?.format===T.RedFormat
  compound.nativeWheel={kind:'tread',state:compound.userData,grooveDepth,singleChannel}
  compound.customProgramCacheKey=()=>singleChannel?'contact-patch-r8-v6':compound.userData.raceSlot?'contact-patch-tag-v14':compound.userData.periodInk?'contact-patch-period-v5':compound.userData.wearPits?'contact-patch-slick-v9':compound.userData.shoulderSlopes?'contact-patch-taper-v3':compound.userData.shoulderCuts?'contact-patch-shoulder-v3':'contact-patch-v30'
  compound.onBeforeCompile=shader=>{
    const {raceSlot:slot,periodInk,shoulderCuts,shoulderSlopes}=compound.userData
    if(shoulderSlopes)shader.uniforms.shoulderSlopes={value:shoulderSlopes}
    if(periodInk)shader.uniforms.periodInk=periodInk
    if(slot){
      shader.uniforms.raceSlot=slot
      shader.uniforms.valveWitness=compound.userData.witness
    }
    setContactUniforms(shader,compound.userData)
    shader.uniforms.tyreShoulders=shoulders
    shader.uniforms.lockWear=lockWear
    shader.uniforms.treadExposure=exposure
    shader.uniforms.treadWater=film
    shader.uniforms.grooveDepth={value:grooveDepth}
    shader.uniforms.rainChannels=drainage
    const cuts=shoulderSlopes?'attribute float shoulderCode; uniform vec2 shoulderSlopes;\n':shoulderCuts?'attribute vec2 shoulderCut;\n':''
    const patch=shoulderGradient+cuts+`uniform float treadExposure;
      varying vec3 sidewallCoords;
      uniform vec3 lockWear;
      varying float skidWear;
      uniform float grooveDepth;
      uniform vec3 rainChannels;
      varying vec3 treadProfile;\n`
    shader.vertexShader=contactFlex+patch+shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      vec3 ground=normalize(vec3(dot(modelMatrix[0].xyz,roadNormal),dot(modelMatrix[1].xyz,roadNormal),dot(modelMatrix[2].xyz,roadNormal)));
      vec3 vertical=normalize(vec3(ground.x,0.,ground.z));
      float radial=length(position.xz);
      float depth=tyreProfile.x-radial;
      float grooveError=min(abs(depth-grooveDepth),abs(depth-grooveDepth+0.0016));
      float groove=step(0.001,grooveDepth)*(1.-smoothstep(0.0001,0.0005,grooveError))*(1.-smoothstep(0.63,0.75,abs(position.y)/tyreProfile.z));
      if(rainChannels.x>0.&&abs(position.y)<tyreProfile.z*0.8){
        float lateral=position.y/rainChannels.z;
        float channelDepth=depth-rainChannels.y*lateral*lateral;
        groove=clamp(channelDepth/rainChannels.x,0.,1.);
      }
      ${shoulderSlopes?`vec2 shoulderCut=shoulderCode>0.?vec2(shoulderCode-1.,uv.y<0.2?shoulderSlopes.y:shoulderSlopes.x):vec2(0.);`:''}
      ${shoulderCuts?`if(shoulderCut.y>0.)groove=0.;`:''}
      treadProfile=vec3(position.y/tyreProfile.z,depth,groove);
      sidewallCoords=vec3(-position.xz*vec2(1.,sign(tyreSeat.x)*tyreSeat.w),position.y);
      vec3 treadPoint=beadPoint(position,objectNormal);
      float channelHeight=max(grooveDepth,rainChannels.x);
      float wearDepth=channelHeight-remainingGroove(channelHeight,shoulderState(treadProfile.x).x);
      float grooveLift=groove*wearDepth;
      ${shoulderCuts?`if(shoulderCut.y>0.&&(wearDepth>0.||treadExposure>0.)){
        float originalCut=shoulderCut.x*0.000025;
        grooveLift=min(originalCut,wearDepth);
        float slope=(shoulderCut.y-1.)/254.;
        vec2 direction=position.xz/radial*sqrt(max(0.,1.-slope*slope));
        vec3 shoulderNormal=vec3(direction.x,slope,direction.y);
        float worn=clamp(wearDepth/max(originalCut,grooveDepth*0.5),0.,1.);
        float swept=smoothstep(0.001,0.015,treadExposure);
        objectNormal=normalize(mix(objectNormal,shoulderNormal,max(worn,swept)));
      }else `:''}if(wearDepth>0.&&abs(treadProfile.x)<(rainChannels.x>0.?0.79:0.67)&&depth<channelHeight+0.002){
        float slope=0.;
        if(rainChannels.x>0.){
          slope=2.*rainChannels.y*position.y/(rainChannels.z*rainChannels.z);
        }else{
          float station=abs(fract(8.*uv.x)-0.5)*tyreProfile.x*0.78539816;
          if(station<0.0048)channelHeight-=0.0016;
        }
        float radialNormal=dot(position.xz,objectNormal.xz)/radial;
        objectNormal.y=mix(objectNormal.y,radialNormal*slope,clamp(wearDepth/channelHeight,0.,1.));
        objectNormal=normalize(objectNormal);
      }
      float skidFacing=dot(position.xz,lockWear.xy)/radial;
      float flatCut=max(0.,0.0036*lockWear.z-(1.-skidFacing)*tyreProfile.x);
      float flatBlend=1.-smoothstep(0.72,0.94,abs(treadProfile.x));
      skidWear=lockWear.z*flatBlend*smoothstep(0.963,0.998,skidFacing);
      float cutDepth=max(0.,flatCut*flatBlend-depth+grooveLift);
      treadPoint.xz*=1.+(grooveLift-cutDepth)/radial;
      if(cutDepth>0.000001)objectNormal=normalize(mix(objectNormal,vec3(lockWear.x,0.,lockWear.y),flatBlend));
      float uncut=depth-groove*max(grooveDepth,rainChannels.x);
      ${shoulderCuts?'if(shoulderCut.y>0.)uncut=depth-shoulderCut.x*0.000025;':''}
      deformContact(position,radial,ground,vertical,clamp(uncut,0.,0.002),treadPoint,objectNormal);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed=treadPoint;
        tyreOcclusion=contactShade(tyreProfile.x-footprint.w+dot(ground,treadPoint),tyreLoad);`)
    shader.fragmentShader=groundShade+sidewallSoil+shoulderGradient+(slot?pitMarks:'')+`
      ${periodInk?'uniform sampler2D periodInk;':''}
      uniform vec4 tyreProfile;
      uniform float treadExposure;
      uniform vec2 treadWater;
      uniform float spokeSweep;
      uniform float grooveDepth;
      uniform vec3 rainChannels;
      varying float skidWear;
      varying vec3 treadProfile;
      vec2 pickupRubber(vec2 uv){
        vec2 tile=uv*vec2(153.,87.);
        tile.x+=0.51*sin(24.*uv.y)+0.38*cos(51.*uv.y);
        tile.y+=0.36*sin(37.6991*uv.x)+0.49*cos(81.6814*uv.x);
        vec2 footprint=fwidth(tile);
        float detail=(1.-smoothstep(0.41,1.18,length(footprint)))*(1.-smoothstep(0.,0.013,treadExposure));
        vec3 seed=dirtSeed(tile);
        vec2 center=fract(tile)-0.3-0.4*seed.xy;
        center.y+=center.x*(seed.y-0.5)*0.64;
        center.y+=0.022*sin(28.*center.x+seed.y*8.);
        float textureNoise=dirtSeed(tile*vec2(19.,41.)).z-0.5;
        float size=0.65+0.35*fract(seed.x*17.1);
        float distanceFromCore=length(center*vec2(3.46+seed.z,4.65+seed.y*4.75))/size+0.31*textureNoise;
        float grain=1.-smoothstep(0.04,1.1,distanceFromCore);
        float rim=smoothstep(0.34,0.68,distanceFromCore)*(1.-smoothstep(0.74,1.07,distanceFromCore));
        float edge=clamp(0.38+5.9*center.y-1.78*center.x+0.61*textureNoise,0.,1.);
        float coverage=detail*smoothstep(0.26,0.74,seed.z);
        return vec2(grain,edge*rim)*coverage;
      }\n`+shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          vec2 dxUV=dFdx(vMapUv),dyUV=dFdy(vMapUv);
          float span=max(length(vec2(dxUV.x,dyUV.x)),1./2048.);
          float wallArc=min(0.1,spokeSweep*0.15915494);
          float exposure=mix(treadExposure,max(treadExposure,wallArc),smoothstep(0.016,0.031,treadProfile.y));
          float visibleSweep=smoothstep(span,2.*span,exposure);
          ${periodInk?`float arcPixels=spokeSweep*325.94932;
          float stripRow=512.*(1.-vMapUv.y)-441.;
          float blendStart=max(12.,span*2048.);
          float stripBlend=smoothstep(blendStart,2.*blendStart,arcPixels)*(1.-smoothstep(1.,4.,length(vec2(dxUV.y,dyUV.y))*512.));
          bool inkBand=stripRow>1.&&stripRow<47.&&stripBlend>0.;
          if(inkBand&&stripBlend>=1.)visibleSweep=0.;`:''}
          vec4 sampledDiffuseColor=vec4(1.);
          if(visibleSweep<1.${periodInk?'&&(!inkBand||stripBlend<1.)':''})sampledDiffuseColor=textureGrad(map,vMapUv,dxUV,dyUV);
          if(visibleSweep>0.){
            vec2 stepUV=vec2(exposure*0.25,0.);
            vec2 along=vec2(max(span,stepUV.x),0.);
            vec2 across=vec2(0.,length(vec2(dxUV.y,dyUV.y)));
            vec4 blurred=textureGrad(map,vMapUv-stepUV*1.5,along,across)+textureGrad(map,vMapUv-stepUV*0.5,along,across);
            blurred+=textureGrad(map,vMapUv+stepUV*0.5,along,across)+textureGrad(map,vMapUv+stepUV*1.5,along,across);
            sampledDiffuseColor=mix(sampledDiffuseColor,0.25*blurred,visibleSweep);
          }
          ${periodInk?`if(inkBand){
            float along=fract(vMapUv.x*2.)*1024.;
            float halfTurn=step(0.5,fract(vMapUv.x));
            float band=(stripRow+48.*halfTurn)/96.;
            vec2 limits=(vec2(along)+vec2(-0.5,0.5)*arcPixels+1.)/1026.;
            float first=textureLod(periodInk,vec2(limits.x,band),0.).r;
            float last=textureLod(periodInk,vec2(limits.y,band),0.).r;
            // The integral strip stores each half-turn on its own row.
            // Accumulate the adjacent row when the shutter straddles a seam.
            float adjacent=band+0.5-halfTurn;
            if(along<0.5*arcPixels){
              float start=textureLod(periodInk,vec2(limits.x+1024./1026.,adjacent),0.).r;
              first=start-textureLod(periodInk,vec2(1.,adjacent),0.).r;
            }else if(along+0.5*arcPixels>1024.){
              last+=textureLod(periodInk,vec2(limits.y-1024./1026.,adjacent),0.).r;
            }
            float ink=clamp((last-first)/arcPixels,0.,1.);
            vec3 rolled=mix(vec3(0.01033,0.01033,0.01161),vec3(0.70838,0.68669,0.521),ink);
            sampledDiffuseColor.rgb=mix(sampledDiffuseColor.rgb,rolled,stripBlend);
          }`:''}
          ${singleChannel?'sampledDiffuseColor=vec4(sampledDiffuseColor.r*vec3(0.1,0.1,0.109),1.);':''}
          diffuseColor*=sampledDiffuseColor;
        #endif
        float shoulderWear=smoothstep(0.46,0.9,abs(treadProfile.x));
        float tyreFace=1.-smoothstep(0.009,0.03,treadProfile.y);
        float grain=0.5;
        #ifdef USE_MAP
          grain=smoothstep(0.008,0.03,sampledDiffuseColor.r);
        #endif
        vec2 localState=shoulderState(treadProfile.x);
        float channelDepth=max(grooveDepth,rainChannels.x);
        float pocket=treadProfile.z*remainingGroove(channelDepth,localState.x)/max(0.001,channelDepth);
        float retention=mix(1.-grain*0.28,1.,pocket);
        float waterFilm=rubberCondition.x*tyreFace*retention;
        float squeeze=treadWater.y*smoothstep(0.77,1.,tyreOcclusion)*(1.-pocket);
        float shed=waterFilm*treadWater.x*(1.-pocket)*(0.16+0.15*shoulderWear+0.09*grain);
        waterFilm-=shed;
        waterFilm*=1.-0.49*squeeze;
        float abraded=localState.x*tyreFace*(1.-treadProfile.z);
        float heatStain=abraded*localState.y*(0.35+0.65*shoulderWear);
        float polish=abraded*(1.-0.7*shoulderWear);
        float flatMark=skidWear*tyreFace*(1.-0.88*treadProfile.z);
        float mudMask=0.;
        float deposits=0.;
        float treadRelief=0.;
        float treadBeads=0.;
        float shallowWear=0.;
        #ifdef USE_MAP
          if(rubberCondition.x>0.&&treadExposure<0.013){
            float pitch=tyreProfile.x*0.01745329;
            vec2 tile=vec2(vMapUv.x*360.,treadProfile.x*tyreProfile.z*177.);
            vec3 seed=dirtSeed(vec2(mod(floor(tile.x),360.),tile.y));
            vec2 delta=(fract(tile)-0.24-0.52*seed.xy)*vec2(pitch,0.00565);
            float size=0.00027+0.00098*seed.z*seed.z;
            float footprint=length(fwidth(tile)*vec2(pitch,0.00565));
            float edge=0.35*footprint+0.00001;
            float focus=1.-smoothstep(0.54*size,1.62*size,footprint);
            float hold=1.-smoothstep(0.001,0.013,treadExposure);
            float distanceFromCenter=length(delta);
            float fill=1.-smoothstep(0.67*size-edge,size+edge,distanceFromCenter);
            float intensity=focus*hold*waterFilm*(1.-treadProfile.z)*(0.41+0.59*shoulderWear);
            treadBeads=intensity*fill;
            float crown=max(0.,1.-dot(delta,delta)/(size*size));
            treadRelief+=0.47*size*crown*treadBeads;
          }
          if(max(grooveDepth,rainChannels.x)>0.){
            float compoundWear=smoothstep(0.37,0.98,localState.x+0.31*flatMark);
            float surface=tyreFace*(1.-smoothstep(0.04,0.55,treadProfile.z));
            float fade=rainChannels.x>0.?0.59:0.87;
            shallowWear=compoundWear*surface*fade;
            if(treadExposure<0.013){
              float darkCut=1.-smoothstep(0.004,0.0095,sampledDiffuseColor.r);
              float brightLip=smoothstep(0.026,0.043,sampledDiffuseColor.r);
              float focus=1.-smoothstep(0.001,0.003,length(fwidth(vMapUv)*vec2(tyreProfile.x*6.2831853,tyreProfile.z*2.)));
              float visibility=focus*surface*(1.-shallowWear)*(1.-smoothstep(0.001,0.013,treadExposure));
              float cutHeight=0.00012*brightLip-0.00083*darkCut;
              treadRelief+=visibility*cutHeight;
            }
            vec3 rubberColor=vec3(0.0176,0.0176,0.0194)*diffuse;
            diffuseColor.rgb=mix(diffuseColor.rgb,rubberColor,shallowWear);
            grain=mix(grain,0.5,shallowWear);
          }
          ${compound.userData.wearPits?`if(rainChannels.x==0.&&treadExposure<0.005){
            float arc=(fract(vMapUv.x*12.+0.5)-0.5)*tyreProfile.x*0.52359878;
            float width=(abs(treadProfile.x)-0.68)*tyreProfile.z;
            float distanceToMark=length(vec2(arc,width));
            float edge=clamp(0.56*fwidth(distanceToMark),0.00008,0.004);
            float remaining=1.-smoothstep(0.44,0.99,localState.x+0.55*flatMark);
            float reach=0.0014+0.00175*remaining;
            float visibility=remaining*(1.-smoothstep(0.0012,0.004,edge))*(1.-smoothstep(0.,0.005,treadExposure));
            float bore=1.-smoothstep(reach-edge-0.00046,reach+edge,distanceToMark);
            float bevel=1.-smoothstep(0.00012,0.00061+edge,abs(distanceToMark-reach));
            diffuseColor.rgb*=1.+visibility*(0.35*bevel-0.87*bore);
            treadRelief+=visibility*(0.000083*bevel-0.00046*bore);
          }`:''}
          if(treadExposure<0.013&&max(tyreShoulders.x*tyreShoulders.z,tyreShoulders.y*tyreShoulders.w)>0.){
            vec2 rubber=pickupRubber(vMapUv);
            float transfer=heatStain*(0.37+0.63*shoulderWear)*(1.-waterFilm*0.57);
            deposits=transfer*(rubber.x+rubber.y);
            treadRelief+=transfer*(0.00041*rubber.x+0.00009*rubber.y);
            diffuseColor.rgb*=1.+transfer*(rubber.y*1.63-rubber.x*0.79);
          }
        #endif
        ${slot?`inspectionMark(diffuseColor.rgb,vMapUv,treadExposure);
        float radialDistance=tyreProfile.x-treadProfile.y;
        float sideSign=mod(raceSlot,2.)*2.-1.;
        float turn=fract(vMapUv.x-valveWitness.z+0.5)-0.5;
        float paint=mountingPaint(-sideSign*turn*6.2831853*radialDistance,radialDistance-tyreProfile.y,6.2831853*treadExposure);
        diffuseColor.rgb=mix(diffuseColor.rgb,witnessTint,paint*step(0.,treadProfile.x));`:''}
        float scuff=rimDamage>0.04?rubberScuff(spokeSweep):0.;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.057,0.054,0.049),scuff);
        diffuseColor.rgb*=1.+abraded*(grain-0.5)*0.68-waterFilm*(0.08+0.25*pocket);
        diffuseColor.rgb*=1.+flatMark*(0.24+0.59*grain);
        diffuseColor.rgb*=mix(vec3(1.),vec3(0.78,0.84,1.1),heatStain);
        #ifdef USE_MAP
          if(mudLoad>0.){
            vec2 mudCoords=vMapUv*vec2(281.,73.);
            float detail=1.-smoothstep(0.5,2.,max(length(fwidth(mudCoords)),281.*treadExposure));
            vec3 mudSeed=fract(floor(mudCoords.xyx)*vec3(0.1031,0.103,0.0973));
            mudSeed+=dot(mudSeed,mudSeed.yzx+33.33);
            float clumps=fract((mudSeed.x+mudSeed.y)*mudSeed.z);
            float pickup=mix(0.69,clamp(1.23*clumps+0.21*(1.-grain),0.,1.),detail);
            float lodged=mix(0.53,0.95,pocket)*(1.-0.36*waterFilm*(1.-pocket));
            mudMask=mix(wallResidue(spokeSweep),mudLoad*lodged*pickup,tyreFace);
            diffuseColor.rgb=mix(diffuseColor.rgb,soilColor(mix(rubberCondition.x,waterFilm,tyreFace)),mudMask);
          }
        #endif
        ${singleChannel?'':`vec2 mould=vec2(0.);
          float visibleWall=(1.-tyreFace)*(1.-scuff)*(1.-mudMask)*(1.-grain);
          vec2 wallBand=sidewallBand(visibleWall);
          diffuseColor.rgb*=1.+wallBand.x;
          #ifdef USE_MAP
            float reliefFocus=1.-smoothstep(0.0006,0.0028,length(fwidth(sidewallCoords.xy)));
            float mouldInk=clamp((sampledDiffuseColor.r-0.011)*29.,0.,1.)*(1.-smoothstep(0.055,0.17,sampledDiffuseColor.r));
            float raised=mouldInk*reliefFocus*(1.-tyreFace)*(1.-scuff)*(1.-smoothstep(0.00025,0.002,treadExposure));
            treadRelief+=raised*0.00014;
            wallBand.y-=raised*0.072;
          #endif
        if(treadExposure<.00191){
          float bareWall=(1.-tyreFace)*(1.-scuff)*(1.-.44*rubberCondition.x)*(1.-grain);
          mould=mouldedWall(treadExposure*6.2831853,bareWall);
          treadRelief+=mould.x;
        }`}`)
      .replace('#include <lights_fragment_end>',occludeRubber)
      .replace('#include <normal_fragment_maps>',`vec3 mouldNormal=normal;
        vec3 reliefSlope=vec3(0.);
        if(treadExposure<0.013){
          #if defined(USE_MAP) && defined(USE_BUMPMAP)
            float bumpFade=smoothstep(0.0005,0.013,exposure);
            float filteredHeight=sampledDiffuseColor.r*${singleChannel?'10.':'1.'};
            treadRelief+=filteredHeight*bumpScale*(1.-max(shallowWear,bumpFade));
          #endif
          vec3 along=dFdx(-vViewPosition),across=dFdy(-vViewPosition);
          vec3 crossAlong=cross(across,mouldNormal),crossAcross=cross(mouldNormal,along);
          float determinant=dot(along,crossAlong);
          float relief=treadRelief*(1.-mudMask)*(1.-0.42*waterFilm);
          vec3 slope=crossAlong*dFdx(relief)+crossAcross*dFdy(relief);
          reliefSlope=slope*sign(determinant)/max(abs(determinant),1.e-10);
          normal=normalize(normal-reliefSlope/max(1.,length(reliefSlope)*1.3));
        }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float graining=heatStain*grain*0.19;
        ${singleChannel?'':'graining+=wallBand.y+mould.y*(1.-mudMask);'}
        roughnessFactor=clamp(roughnessFactor+graining+0.27*shed+deposits*0.27-0.145*polish-waterFilm*(0.075+0.096*pocket)+mudMask*0.16+flatMark*0.14+0.17*scuff,0.14,0.91);
        roughnessFactor=mix(roughnessFactor,0.082,treadBeads*(1.-mudMask));`)
  }
}

export function wheelSurface(pivot,tread,rotor,damage){
  tread.userData.front=pivot.position.z<0
  const side=tread.userData.deflection.side
  tread.userData.seat={value:new T.Vector4(side*(tread.userData.front?-0.8:0.8),0.6*side,tread.userData.profile.value.y,side)}
  tread.userData.spokeFrequency=(pivot.userData.brakeFit?.spokes??0)/(2*Math.PI)
  tread.userData.beadDamage=damage
  const roughness=tread.roughness,relief=tread.bumpScale
  const heat=rotor&&!pivot.userData.brakeFit?.drum?rotorHeat(rotor):null
  const patch=pivot.userData.getContactShadow?.()
  let lastMoisture,lastWear,lastBlur,lastWet
  const {deformation,deflection,roadNormal,condition,shoulders,shear,dirt,lockWear,exposure,spokeSweep,footprint}=tread.userData
  if(rotor){
    rotor.userData.brakeDust=tread.userData.brakeDust
    rotor.userData.rubberCondition=condition
    rotor.userData.spokeSweep=spokeSweep
  }
  pivot.userData.updateWheel=state=>{
    const camber=-deflection.side*(state?.camber??0)
    if(pivot.rotation.z!==camber)pivot.rotation.z=camber
    const wet=!!state?.wetTyre
    if(wet!==lastWet){
      tread.userData.setRain?.(wet)
      lastWet=wet
    }
    damage.value=T.MathUtils.clamp(state?.rimDamage??0,0,1)
    tread.userData.brakeDust.value=rotor?.userData.discFinish?T.MathUtils.clamp(state?.brakeDust??0,0,1):0
    const moisture=T.MathUtils.clamp((state?.water??0)*1.4,0,1),wear=state?.wear??0
    const spinRate=wheelRate(state,deflection.radius)
    const blur=updateSweep(spinRate,spokeSweep,exposure)
    waterDisplacement(state,spinRate,moisture,tread.userData.film.value)
    const flat=state?.flatSpot??0,angle=state?.flatAngle??0
    if(flat>0)lockWear.value.set(deflection.side*Math.cos(angle),Math.sin(angle),flat)
    else lockWear.value.setScalar(0)
    if(deformation){
      roadNormal.value.set(0,1,0).applyQuaternion(pivot.parent.quaternion)
      tyreState(condition.value,shoulders.value,state,moisture,wear)
      dirt.value=T.MathUtils.clamp(state?.dirt??0,0,1)
      const staticLoad=Math.max(state?.staticLoad??1,1)
      deformation.value=contactLoad(state,staticLoad)
      const radius=deflection.radius
      const chord=Math.min(radius*0.66,Math.max(0,state?.contactLength??0))
      const sag=state?.rollingRadius>0?Math.max(0,radius-state.rollingRadius):0
      const depth=patchDepth(radius,chord)
      const compliance=state?.pressureKPa>0&&state.hotPressureKPa>0?T.MathUtils.clamp(state.hotPressureKPa/state.pressureKPa,0.75,1.35):1
      const collapse=T.MathUtils.smoothstep(state?.pressureLoss??0,0.1,0.84)*Math.min(1,deformation.value)
      footprint.value.set(deformation.value===0?0:chord>0?depth:-1,compliance,collapse,sag)
      const steer=state?.steer??0,cosine=Math.cos(steer),sine=Math.sin(steer)
      const lateral=(state?.forceLat??0)*cosine-(state?.forceLong??0)*sine
      const longitudinal=(state?.forceLong??0)*cosine+(state?.forceLat??0)*sine
      const response=deflection.side*Math.min(1,deformation.value)
      shear.value=0.006*Math.tanh(longitudinal/staticLoad)*response
      const shift=0.009*Math.tanh(lateral/staticLoad)*response
      deflection.value.set(shift,deflection.grooved?(deflection.grooveDepth-0.0016)*wear:0)
      if(patch){
        const across=(radius-sag)*Math.sin(pivot.rotation.z)+deflection.side*shift
        const along=-deflection.side*shear.value
        const width=tread.userData.profile.value.z*2
        const belt=state?.treadWidth>0?T.MathUtils.clamp(state.treadWidth/width,0.74,1):1
        patch.position.x=pivot.position.x+cosine*across-sine*along
        patch.position.z=pivot.position.z+sine*across+cosine*along
        if(patch.rotation.z!==-steer)patch.rotation.z=-steer
        patch.scale.x=belt*(1+0.084*collapse+0.042*(compliance-1))
        patch.scale.y=chord>0?T.MathUtils.clamp(0.58+3.15*chord,0.61,1.44):1
        patch.visible=deformation.value>0
        patch.material.opacity=T.MathUtils.smoothstep(deformation.value,0,0.71)
      }
    }
    if(moisture!==lastMoisture||wear!==lastWear||blur!==lastBlur){
      tread.roughness=roughness-0.36*moisture+0.064*wear
      tread.bumpScale=relief*(1-0.23*moisture+0.31*wear)*(1-0.75*blur)
      tread.color.setScalar(1-0.19*moisture+0.25*wear)
      lastMoisture=moisture
      lastWear=wear
      lastBlur=blur
    }
    if(!heat)return
    if(rotor.userData.rotorFilm)rotor.userData.rotorFilm.value=T.MathUtils.clamp(state?.rotorFilm??0,0,1)
    const heating=rotor.userData.heating
    if(heating){
      const flux=(state?.brakeHeat??0)*0.75/(2*heating.area)
      heating.value.set(T.MathUtils.smoothstep(flux,0,1200000),T.MathUtils.smoothstep(spinRate,45,185))
    }
    heat(state)
  }
}
