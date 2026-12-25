import {ShaderChunk,Vector3,VSMShadowMap} from 'three'
import {cutoutChanged,instanceChanges,raceCascade,farFadeStart,farFadeEnd,nearFadeStart,nearFadeEnd} from './race-cascade.js'

const right=new Vector3(),up=new Vector3(),towardSun=new Vector3()
const previousSun=new Vector3(),previousUp=new Vector3()
const focus=new Vector3(),sunPosition=new Vector3()
const gridOrigin=new WeakMap()

// Integrated quadratic weights keep both the value and its slope continuous
// when the footprint crosses a shadow texel. Cars retain Three's normal bias.
const sunFilter=`
#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF_SOFT)
  vec3 sunWeights(float phase){
    vec2 edges=vec2(.5-phase,.5+phase);
    edges*=.5*edges;
    return vec3(edges.x,1.-edges.x-edges.y,edges.y);
  }
  vec3 sunDepths(sampler2D depths,ivec2 cell){
    return vec3(
      unpackRGBAToDepth(texelFetch(depths,cell+ivec2(-1,0),0)),
      unpackRGBAToDepth(texelFetch(depths,cell,0)),
      unpackRGBAToDepth(texelFetch(depths,cell+ivec2(1,0),0)));
  }
  vec3 sunRow(vec3 blockers,float center,float slope){
    // At grazing angles an adjacent point can be beyond the far plane.
    // A cleared texel (depth 1) must stay unshadowed in that case.
    return min(vec3(center-slope,center,center+slope),vec3(1.))-blockers;
  }
  vec2 sunSlope(vec3 dx,vec3 dy,vec2 size){
    vec3 plane=cross(dx,dy);
    if(abs(plane.z)<=1.e-14)return vec2(0.);
    return clamp(-plane.xy/plane.z,vec2(-16.),vec2(16.))/size;
  }
  float nearSunWeight(float edge,float z){
    return smoothstep(${nearFadeStart},${nearFadeEnd},min(edge,min(z,1.-z)));
  }
`

const panelShadow=sunFilter+`
  float panelVisibility(sampler2D depths,vec2 size,float intensity,float bias,float radius,vec4 coord,
                        vec3 direction,vec3 base,vec3 coat){
    vec3 point=coord.xyz/coord.w;
    vec3 dx=dFdx(point),dy=dFdy(point);
    // Either lobe can see the sun on a wet or textured panel.
    if(max(dot(direction,base),dot(direction,coat))<=0.)return 1.;
    vec2 border=min(point.xy,1.-point.xy);
    float edge=min(border.x,border.y);
    // fitSunBias expresses normal bias as .4 times the texel pitch. Garage
    // shadows are tightly fitted to the car, with no room for a track fade.
    bool race=directionalLightShadows[0].shadowNormalBias*size.x>6.;
    if(race){
      intensity*=nearSunWeight(edge,point.z);
      if(intensity<=0.)return 1.;
    }
    if(edge*min(size.x,size.y)<1.5||point.z<=0.||point.z>=1.)
      return getShadow(depths,size,intensity,bias,radius,coord);
    vec2 pixel=point.xy*size;
    ivec2 cell=ivec2(floor(pixel));
    vec3 first=sunDepths(depths,cell+ivec2(0,-1));
    vec3 middle=sunDepths(depths,cell);
    vec3 last=sunDepths(depths,cell+ivec2(0,1));
    // Bound the receiver-plane extrapolation near silhouettes, where a
    // neighbouring tap can land on an entirely different panel.
    vec2 slope=sunSlope(dx,dy,size);
    slope*=min(1.,6.*abs(bias)/max(1.e-9,abs(slope.x)+abs(slope.y)));
    vec2 phase=fract(pixel)-.5;
    float center=point.z+bias-dot(phase,slope);
    vec3 top=sunRow(first,center-slope.y,slope.x);
    vec3 mid=sunRow(middle,center,slope.x);
    vec3 bottom=sunRow(last,center+slope.y,slope.x);
    vec3 wx=sunWeights(phase.x),wy=sunWeights(phase.y);
    vec3 lit=vec3(dot(wx,step(top,vec3(0.))),dot(wx,step(mid,vec3(0.))),dot(wx,step(bottom,vec3(0.))));
    return mix(1.,dot(wy,lit),intensity);
  }
#else
  #define panelVisibility(depths,size,intensity,bias,radius,coord,direction,base,coat) getShadow(depths,size,intensity,bias,radius,coord)
#endif
`
const panelLighting=ShaderChunk.lights_fragment_begin
  .replace('getShadow( directionalShadowMap','panelVisibility( directionalShadowMap')
  .replace('vDirectionalShadowCoord[ i ] )','vDirectionalShadowCoord[ i ], directLight.direction, geometryNormal, geometryClearcoatNormal )')

export function receivePanelShadow(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',panelShadow)
    .replace('#include <lights_fragment_begin>',panelLighting)
}

// Cutout canopies and grandstands use Lambert's light on both faces. Keep
// the normal offset from Three's vertex stage and leave transmitted light
// available to the leaf shader. Explicit fetches also work inside its LOD
// branch, where neighbouring fragments can take a different lighting path.
const sceneryShadow=sunFilter+`
  float sceneryVisibility(sampler2D depths,vec2 size,float intensity,float bias,float radius,vec4 coord){
    vec3 point=coord.xyz/coord.w;
    vec2 border=min(point.xy,1.-point.xy);
    float edge=min(border.x,border.y);
    float strength=intensity*nearSunWeight(edge,point.z);
    if(strength<=0.||edge*min(size.x,size.y)<1.5)return 1.;
    vec2 pixel=point.xy*size;
    ivec2 cell=ivec2(floor(pixel));
    vec3 first=sunDepths(depths,cell+ivec2(0,-1));
    vec3 middle=sunDepths(depths,cell);
    vec3 last=sunDepths(depths,cell+ivec2(0,1));
    vec3 depth=vec3(point.z+bias);
    if(all(greaterThanEqual(min(first,min(middle,last)),depth)))return 1.;
    if(all(lessThan(max(first,max(middle,last)),depth)))return 1.-strength;
    vec2 phase=fract(pixel)-.5;
    vec3 wx=sunWeights(phase.x),wy=sunWeights(phase.y);
    vec3 lit=vec3(dot(wx,step(depth,first)),dot(wx,step(depth,middle)),dot(wx,step(depth,last)));
    return mix(1.,dot(wy,lit),strength);
  }
#else
  #define sceneryVisibility getShadow
#endif
`
const sceneryLighting=ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap','sceneryVisibility( directionalShadowMap')
const fittedScenery=new WeakSet()
function fitSceneryMaterial(material){
  if(!material?.isMeshLambertMaterial||fittedScenery.has(material))return
  fittedScenery.add(material)
  const key=material.customProgramCacheKey(),compile=material.onBeforeCompile
  if(key.includes('-ground-shadow'))return
  material.customProgramCacheKey=()=>key+'-scenery-shadow'
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    if(!shader.fragmentShader.includes('#include <shadowmap_pars_fragment>'))return
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',sceneryShadow)
      .replace('#include <lights_fragment_begin>',sceneryLighting)
  }
}
function fitScenery(object){
  if(object.receiveShadow){
    if(Array.isArray(object.material))object.material.forEach(fitSceneryMaterial)
    else fitSceneryMaterial(object.material)
  }
  // Driver LOD can initially select an unlit billboard. Its solid tree
  // material is already available to the far shadow at track construction.
  if(object.farShadowMaterial)fitSceneryMaterial(object.farShadowMaterial)
}

// Ground surfaces never cast shadows and need no normal offset.
const groundShadow=sunFilter+`
  uniform float groundDepthSpan;
  float groundShelter=0.;
  #ifdef WET_GROUND
    float wetContact=0.;
  #endif
  float groundContact(vec3 covered,vec3 gap){
    return dot(covered,1.-smoothstep(.055,.36,gap*groundDepthSpan));
  }
  vec4 groundFootprint(sampler2D depths,vec2 pixel,float depth,vec2 slope,out vec4 gap){
    ivec2 cell=ivec2(floor(pixel-.5));
    vec2 phase=fract(pixel-.5);
    float z=depth-dot(phase,slope);
    vec4 blockers=vec4(
      unpackRGBAToDepth(texelFetch(depths,cell,0)),
      unpackRGBAToDepth(texelFetch(depths,cell+ivec2(1,0),0)),
      unpackRGBAToDepth(texelFetch(depths,cell+ivec2(0,1),0)),
      unpackRGBAToDepth(texelFetch(depths,cell+ivec2(1,1),0)));
    vec4 receiver=min(z+vec4(0.,slope,slope.x+slope.y),vec4(1.));
    gap=receiver-blockers;
    vec4 coverage=1.-step(receiver,blockers);
    return coverage*vec4(1.-phase.x,phase.x,1.-phase.x,phase.x)*vec4(1.-phase.y,1.-phase.y,phase.y,phase.y);
  }
  float groundBilinear(sampler2D depths,vec2 pixel,float depth,vec2 slope){
    vec4 gap;
    return dot(groundFootprint(depths,pixel,depth,slope,gap),vec4(1.));
  }
  #ifdef RACE_CASCADE
    uniform sampler2D farSunDepth;
    uniform vec4 farSunTransform,farSunParams;
    uniform float sunDiskScale;
    // Project the footprint onto the coarser level. On a foreshortened
    // straight it may cover metres of asphalt along one axis and only a
    // fraction of a texel across it. Avoid smearing sideways across kerbs.
    float farGroundCoverage(vec2 pixel,float depth,vec2 slope,vec2 dx,vec2 dy){
      float center=groundBilinear(farSunDepth,pixel,depth,slope);
      if(farSunParams.w<1.||farSunParams.z<1536.)return center;
      float xx=dot(dx,dx),yy=dot(dy,dy);
      if(xx+yy<=2.25)return center;
      float xy=dot(dx,dy),delta=length(vec2(xx-yy,2.*xy));
      float span2=.5*(xx+yy+delta);
      if(span2<=2.25||delta<=.1*span2)return center;
      vec2 dir=xx>yy?vec2(span2-yy,xy):vec2(xy,span2-xx);
      vec2 offset=mat2(dx,dy)*normalize(dir)*min(.34,3.*inversesqrt(span2));
      float shift=dot(offset,slope);
      float side=groundBilinear(farSunDepth,pixel-offset,depth-shift,slope)
                +groundBilinear(farSunDepth,pixel+offset,depth+shift,slope);
      return center+(side-2.*center)*(.32*smoothstep(2.25,16.,span2)*smoothstep(.1,.8,delta/span2));
    }
    // Reuse the quadratic, phase-continuous blocker estimate used by ground
    // contact. Four independent nearest-neighbour searches made the emitter
    // radius jump when a branch moved across a texel boundary.
    float racePenumbra(sampler2D depths,vec2 pixel,float depth,vec2 slope,float coverage,float radius,float span2){
      float blend=smoothstep(.56,1.62,radius)*(1.-smoothstep(1.,6.25,span2));
      blend*=smoothstep(0.,.12,min(coverage,1.-coverage));
      if(blend<=0.)return coverage;
      const vec2 dirs[4]=vec2[4](vec2(.924,.383),vec2(-.383,.924),vec2(-.924,-.383),vec2(.383,-.924));
      float disk=2.*coverage;
      for(int k=0;k<4;k++){
        vec2 d=dirs[k]*radius*.79;
        disk+=groundBilinear(depths,pixel+d,depth+dot(d,slope),slope);
      }
      return mix(coverage,disk/6.,blend);
    }
  #endif
  float groundVisibility(sampler2D depths,vec2 size,float intensity,float bias,float radius,vec4 coord){
    vec3 point=coord.xyz/coord.w;
    // Fit depth in light space to the triangle even on banked turns and crests.
    vec3 dx=dFdx(point),dy=dFdy(point);
    vec2 border=min(point.xy,1.-point.xy);
    float edge=min(border.x,border.y);
    float nearWeight=nearSunWeight(edge,point.z);
    float outer=0.;
    #ifdef RACE_CASCADE
      if(farSunParams.w>.5&&nearWeight<1.){
        vec2 uv=point.xy*farSunTransform.x+farSunTransform.yz;
        float z=point.z*farSunParams.x+farSunTransform.w;
        float rim=.5-(.5-edge)*farSunTransform.x;
        if(rim>${farFadeStart}&&z>0.&&z<1.){
          vec2 gradient=sunSlope(dx,dy,size)*(size/farSunParams.z)*(farSunParams.x/farSunTransform.x);
          float pitch=farSunTransform.x*farSunParams.z;
          float farHit=farGroundCoverage(uv*farSunParams.z,z+farSunParams.y,gradient,dx.xy*pitch,dy.xy*pitch);
          float axial=smoothstep(0.,.035,min(z,1.-z));
          outer=intensity*farHit*smoothstep(${farFadeStart},${farFadeEnd},rim)*axial*(1.-nearWeight);
        }
      }
    #endif
    if(nearWeight<=0.||edge<1.5/min(size.x,size.y))return 1.-outer;
    vec2 pixel=point.xy*size;
    bool coarse=size.x<=512.;
    vec3 first=vec3(1.),middle=vec3(1.),last=vec3(1.);
    if(!coarse){
      ivec2 cell=ivec2(floor(pixel));
      first=sunDepths(depths,cell+ivec2(0,-1));
      middle=sunDepths(depths,cell);
      last=sunDepths(depths,cell+ivec2(0,1));
    }
    vec2 spanX=dx.xy*size,spanY=dy.xy*size;
    float xx=dot(spanX,spanX),yy=dot(spanY,spanY);
    // The trace bounds the squared major axis. Most road pixels are clear
    // and too small to reach the side taps, even at 4K on banked corners.
    vec3 closest=min(first,min(middle,last));
    bool clearCenter=!coarse&&all(greaterThanEqual(closest,vec3(1.)));
    if(clearCenter&&xx+yy<=4.)return 1.-outer;
    float xy=dot(spanX,spanY);
    float anisotropy=length(vec2(xx-yy,2.*xy));
    float span2=.5*(xx+yy+anisotropy);
    // A cleared footprint has no contact even when side taps reach a caster.
    bool sampleSides=span2>4.&&anisotropy>.1*span2;
    if(clearCenter&&!sampleSides)return 1.-outer;
    vec2 slope=sunSlope(dx,dy,size);
    // A 256 map spans 47 cm per texel. Ground is receive-only, so bound the
    // bias in metres to keep tyre contact and thin rail shadows attached.
    float depth=point.z+max(.35*bias,-.018/groundDepthSpan);
    float strength=intensity*nearWeight;
    float coverage=0.;
    if(coarse){
      // A second blur across three large texels would wash out a whole tyre.
      // Use four corrected taps while retaining the grazing-angle side taps.
      vec4 gap;
      vec4 hits=groundFootprint(depths,pixel,depth,slope,gap);
      coverage=dot(hits,vec4(1.));
      if(coverage>0.){
        gap*=groundDepthSpan;
        if(span2<16.){
          float openness=smoothstep(.08,1.6,dot(hits,gap)/max(coverage,.00001));
          groundShelter=strength*coverage*(1.-openness)*(1.-smoothstep(2.25,16.,span2));
        }
        float contact=dot(hits,1.-smoothstep(.055,.36,gap));
        #ifdef WET_GROUND
          wetContact=contact*strength*(1.-smoothstep(4.,36.,span2));
        #endif
        coverage+=.25*contact*(1.-smoothstep(.25,2.25,span2))*(1.-coverage)*(2.*coverage-1.);
      }
    }else if(!clearCenter){
      // The furthest tap is at most 1.5 texels away on either axis.
      // Deep tree and structure shadows need neither a penumbra nor a
      // contact fade once every tap is beyond the contact depth.
      if(!sampleSides){
        float reach=1.5*(abs(slope.x)+abs(slope.y))+2.e-7;
        if(all(greaterThanEqual(closest,vec3(depth+reach))))return 1.-outer;
        float shallowest=depth-reach;
        if(span2<16.)shallowest-=1.6/groundDepthSpan;
        #ifdef WET_GROUND
          else if(span2<36.)shallowest-=.36/groundDepthSpan;
        #endif
        if(all(lessThan(max(first,max(middle,last)),vec3(shallowest))))return 1.-outer-strength;
      }
      vec2 phase=fract(pixel)-.5;
      float center=depth-dot(phase,slope);
      vec3 wx=sunWeights(phase.x),wy=sunWeights(phase.y);
      vec3 top=sunRow(first,center-slope.y,slope.x);
      vec3 mid=sunRow(middle,center,slope.x);
      vec3 bottom=sunRow(last,center+slope.y,slope.x);
      vec3 a=wx*(1.-step(top,vec3(0.)));
      vec3 b=wx*(1.-step(mid,vec3(0.)));
      vec3 c=wx*(1.-step(bottom,vec3(0.)));
      coverage=wy.x*dot(a,vec3(1.))+wy.y*dot(b,vec3(1.))+wy.z*dot(c,vec3(1.));
      // Approximate how much of the sky a nearby blocker occupies, using
      // the covered fraction and mean distance along the sun ray. A bridge
      // or canopy high above the road must not get the same occlusion as
      // the foot of a wall. Do not dim light from the wet-road reflection.
      if(coverage>0.&&span2<16.){
        float distanceSum=groundDepthSpan*(wy.x*dot(a,top)+wy.y*dot(b,mid)+wy.z*dot(c,bottom));
        float separation=distanceSum/max(coverage,.00001);
        float openness=smoothstep(.08,1.6,separation);
        groundShelter=strength*coverage*(1.-openness)*(1.-smoothstep(2.25,16.,span2));
        #ifdef RACE_CASCADE
          if(farSunParams.w>=1.&&size.x>=1536.&&coverage<1.&&span2<6.25){
            float radius=min(3.5,separation*sunDiskScale*size.x);
            coverage=racePenumbra(depths,pixel,depth,slope,coverage,radius,span2);
          }
        #endif
      }
      // Skip all nine distance fades once both contact weights reach zero.
      #ifdef WET_GROUND
        const float contactLimit=36.;
      #else
        const float contactLimit=2.25;
      #endif
      if(coverage>0.&&span2<contactLimit){
        #ifndef WET_GROUND
          if(coverage>=1.)return 1.-outer-strength;
        #endif
        float contact=wy.x*groundContact(a,top)+wy.y*groundContact(b,mid)+wy.z*groundContact(c,bottom);
        #ifdef WET_GROUND
          wetContact=contact*strength*(1.-smoothstep(4.,36.,span2));
        #endif
        // Tighten the penumbra at contact while preserving the 50% edge.
        if(span2<2.25){
          float contactWeight=.25*contact*(1.-smoothstep(.25,2.25,span2));
          coverage+=contactWeight*(1.-coverage)*(2.*coverage-1.);
        }
      }
    }
    if(sampleSides){
      // Use the major axis of the projected pixel, continuous through camera roll.
      vec2 direction=xx>yy?vec2(span2-yy,xy):vec2(xy,span2-xx);
      vec2 axis=mat2(spanX,spanY)*normalize(direction);
      vec2 offset=axis*min(.34,3.*inversesqrt(span2));
      offset=clamp(offset,-border*size+1.,border*size-1.);
      // Both bilinear footprints can still fit inside the nine texels
      // already fetched. In a clear footprint all eight extra taps are lit.
      if(clearCenter&&all(lessThanEqual(abs(fract(pixel)-.5)+abs(offset),vec2(1.))))return 1.-outer;
      float shift=dot(offset,slope);
      float sides=groundBilinear(depths,pixel-offset,depth-shift,slope)+groundBilinear(depths,pixel+offset,depth+shift,slope);
      coverage+=(sides-2.*coverage)*(.32*smoothstep(4.,25.,span2)*smoothstep(.1,.8,anisotropy/span2));
    }
    return 1.-outer-strength*coverage;
  }
#else
  #define groundVisibility getShadow
#endif
`
const groundLighting=ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap','groundVisibility( directionalShadowMap')

export function receiveGroundShadow(material,wetShadow,shadow=wetShadow){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  const wet=wetShadow&&material.isMeshStandardMaterial
  const cascade=raceCascade(shadow)
  material.customProgramCacheKey=()=>key+(wet?'-ground-shadow-wet':'-ground-shadow')+(cascade?'-csm':'')
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    const camera=shadow?.camera
    shader.uniforms??={}
    shader.uniforms.groundDepthSpan={value:camera?camera.far-camera.near:219.5}
    if(cascade){
      shader.fragmentShader='#define RACE_CASCADE\n'+shader.fragmentShader
      shader.uniforms.farSunDepth=cascade.map
      shader.uniforms.farSunTransform=cascade.transform
      shader.uniforms.farSunParams=cascade.params
      shader.uniforms.sunDiskScale=cascade.disk
    }
    if(wet)shader.fragmentShader='#define WET_GROUND\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF_SOFT)
        #ifdef WET_GROUND
          reflectedLight.indirectDiffuse*=1.-.23*groundShelter;
          reflectedLight.indirectSpecular*=1.-.52*wetContact;
        #else
          reflectedLight.indirectDiffuse*=1.-.16*groundShelter;
        #endif
      #endif`)
    shader.vertexShader=shader.vertexShader.replace('#include <shadowmap_vertex>',`
      #include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF_SOFT)
        vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*worldPosition;
      #endif`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',groundShadow)
      .replace('#include <lights_fragment_begin>',groundLighting)
  }
}

export function fitSunBias(shadow){
  const {camera,mapSize}=shadow
  const texel=Math.max((camera.right-camera.left)/mapSize.x,(camera.top-camera.bottom)/mapSize.y)/camera.zoom
  shadow.normalBias=texel*.4
  shadow.bias=-texel*.35/(camera.far-camera.near)
}

// The depth shader shares live load, wear, damage and tyre profile uniforms
// with the wheel. Track the linked inputs, excluding paint-only uniforms.
function wheelChanged(states,depth,properties){
  const program=properties?.get(depth)
  if(!program?.uniformsList)return true
  let state=states.get(depth)
  let changed=false
  if(!state||state.list!==program.uniformsList||state.version!==depth.version){
    const inputs=[]
    for(const {id} of program.uniformsList){
      // Some WebGL drivers retain the colour sampler even though packed depth
      // never reads diffuse alpha for an opaque wheel.
      if((id==='map'||id==='mapTransform')&&!depth.alphaTest&&!depth.alphaHash)continue
      const input=program.uniforms[id]
      const value=input.value
      if(typeof value==='number'||typeof value==='boolean')inputs.push({input,previous:value})
      else if(value?.isVector2||value?.isVector3||value?.isVector4)inputs.push({input,previous:value.clone()})
      else if(value!=null)return true
    }
    state={inputs,list:program.uniformsList,version:depth.version}
    states.set(depth,state)
    return true
  }
  for(const entry of state.inputs){
    const {value}=entry.input
    if(entry.previous===value)continue
    if(typeof value==='number'||typeof value==='boolean')entry.previous=value
    else if(entry.previous.equals(value))continue
    else entry.previous.copy(value)
    changed=true
  }
  return changed
}

export function cacheSunShadow(scene,light){
  const {shadow}=light,track=scene.userData.sun===light
  if(track)scene.traverse(fitScenery)
  const before=scene.onBeforeRender,after=scene.onAfterRender
  const casters=[],lightTransform=light.matrixWorld.clone()
  const wheelStates=new WeakMap(),cutoutStates=new WeakMap(),targetTransform=light.target.matrixWorld.clone()
  const pendingWheels=new Set()
  const projection=shadow.camera.projectionMatrix.clone(),cameraUp=shadow.camera.up.clone()
  let count=0,captureId=0,layers,previousRenderer,driving=false,dynamic=false,snapshot=false
  let movingCaster,changed=false,captureAfterDraw=false
  // A showroom can stay alive for a whole race after its car is detached.
  // Drop the attribute references as soon as the model leaves the scene.
  if(!track)scene.addEventListener('childremoved',({child})=>{
    if(!child.isGroup)return
    casters.length=0
    pendingWheels.clear()
    snapshot=false
  })
  const hasDynamicDepth=object=>{
    const {material}=object
    return (object.customDepthMaterial&&!material.userData?.wheelDepth)||object.isSkinnedMesh||
      object.morphTargetInfluences||material.displacementMap||Array.isArray(material)
  }
  const inSun=object=>!object.frustumCulled||shadow.getFrustum().intersectsObject(object)
  function stillMoving(){
    if(!movingCaster?.castShadow||!movingCaster.layers.test(layers)||movingCaster.material.visible===false||
      !hasDynamicDepth(movingCaster)||!inSun(movingCaster))return false
    for(let node=movingCaster;node;node=node.parent){
      if(!node.visible)return false
      if(node===scene)return true
    }
    return false
  }
  const remember=object=>{
    if(dynamic||!object.castShadow||!object.layers.test(layers)||!object.geometry||object.material?.visible===false)return
    const {id,matrixWorld,geometry,material,customDepthMaterial}=object
    if(track&&!inSun(object))return
    if(driving&&hasDynamicDepth(object)){
      movingCaster=object
      dynamic=true
      return
    }
    if(customDepthMaterial&&material.userData?.wheelDepth){
      if(wheelChanged(wheelStates,customDepthMaterial,previousRenderer.properties))changed=true
      if(!wheelStates.has(customDepthMaterial))pendingWheels.add(customDepthMaterial)
    }
    const cutout=material.alphaTest>0||material.alphaHash
    const stockDepth=previousRenderer.isWebGLRenderer&&!customDepthMaterial&&!Array.isArray(material)
    if((cutout||stockDepth)&&cutoutChanged(material,cutoutStates,captureId,stockDepth))changed=true
    const position=geometry.attributes.position,index=geometry.index,instanceMatrix=object.instanceMatrix
    const map=cutout&&material.map,alpha=cutout&&material.alphaMap
    const uv=map?geometry.attributes[map.channel?'uv'+map.channel:'uv']:null
    const mask=alpha?geometry.attributes[alpha.channel?'uv'+alpha.channel:'uv']:null
    const uvVersion=uv?.version??uv?.data?.version,maskVersion=mask?.version??mask?.data?.version
    const version=position?.version??position?.data?.version
    const materialVersion=stockDepth?0:material.version
    const indexVersion=index?.version,{start,count:drawCount}=geometry.drawRange
    const {side,shadowSide}=material
    const previous=casters[count]
    if(!previous){
      const entry=casters[count]={id,transform:matrixWorld.clone(),geometry:geometry.id,position,index,side,shadowSide,
        version,uv,uvVersion,mask,maskVersion,
        indexVersion,start,drawCount,material:material.id,materialVersion,depth:customDepthMaterial?.id}
      instanceChanges(entry,instanceMatrix,object.count)
      changed=true
    }else if(instanceChanges(previous,instanceMatrix,object.count)||previous.id!==id||previous.geometry!==geometry.id||previous.position!==position||previous.index!==index||
      previous.side!==side||previous.shadowSide!==shadowSide||previous.version!==version||previous.uv!==uv||
      previous.uvVersion!==uvVersion||previous.mask!==mask||previous.maskVersion!==maskVersion||
      previous.indexVersion!==indexVersion||previous.start!==start||previous.drawCount!==drawCount||
      previous.material!==material.id||previous.materialVersion!==materialVersion||previous.depth!==customDepthMaterial?.id||
      !previous.transform.equals(matrixWorld)){
      previous.id=id
      previous.transform.copy(matrixWorld)
      previous.geometry=geometry.id
      previous.position=position
      previous.index=index
      previous.side=side
      previous.shadowSide=shadowSide
      previous.version=version
      previous.uv=uv
      previous.uvVersion=uvVersion
      previous.mask=mask
      previous.maskVersion=maskVersion
      previous.indexVersion=indexVersion
      previous.start=start
      previous.drawCount=drawCount
      previous.material=material.id
      previous.materialVersion=materialVersion
      previous.depth=customDepthMaterial?.id
      changed=true
    }
    count++
  }
  function capture(camera){
    layers=camera.layers
    if(driving&&stillMoving()){
      snapshot=false
      return true
    }
    movingCaster=null
    dynamic=false
    changed=!snapshot
    count=0
    captureId++
    scene.traverseVisible(remember)
    snapshot=!dynamic
    if(count!==casters.length){
      changed=true
      casters.length=count
    }
    return dynamic||changed
  }
  scene.onBeforeRender=function(renderer,world,camera,target){
    before.call(this,renderer,world,camera,target)
    // Changing the caster count also invalidates Three's light-program cache
    // when a scene is drawn first without shadows and later at high quality.
    light.castShadow=renderer.shadowMap.enabled
    if(!renderer.shadowMap.autoUpdate)return
    if(!light.castShadow){
      if(shadow.map||shadow.mapPass){
        shadow.dispose()
        shadow.map=shadow.mapPass=null
        shadow.needsUpdate=true
        snapshot=false
        casters.length=0
        movingCaster=null
        pendingWheels.clear()
      }
      return
    }
    // Three retains an existing render target even when mapSize changes.
    // Synchronize its storage and bias with the requested resolution.
    const size=shadow.mapSize
    if(!shadow.map||shadow.map.width!==size.x||shadow.map.height!==size.y){
      size.clampScalar(1,renderer.capabilities.maxTextureSize).floor()
      shadow.map?.setSize(size.x,size.y)
      shadow.mapPass?.setSize(size.x,size.y)
      fitSunBias(shadow)
      shadow.needsUpdate=true
    }
    if(shadow.mapPass&&renderer.shadowMap.type!==VSMShadowMap){
      shadow.mapPass.dispose()
      shadow.mapPass=null
    }
    pendingWheels.clear()
    driving=track&&shadow.camera.zoom===1
    captureAfterDraw=false
    if(driving)shadow.autoUpdate=true
    // Variance shadows also draw receivers, which are absent from the caster list.
    if(renderer.shadowMap.type===VSMShadowMap){
      snapshot=false
      shadow.needsUpdate=true
      return
    }
    const newView=previousRenderer!==renderer||!shadow.map||!projection.equals(shadow.camera.projectionMatrix)||!cameraUp.equals(shadow.camera.up)
    previousRenderer=renderer
    if(newView||!lightTransform.equals(light.matrixWorld)||!targetTransform.equals(light.target.matrixWorld)){
      lightTransform.copy(light.matrixWorld)
      targetTransform.copy(light.target.matrixWorld)
      projection.copy(shadow.camera.projectionMatrix)
      cameraUp.copy(shadow.camera.up)
      shadow.needsUpdate=true
      if(track){
        // Three updates the light frustum during the depth pass. Record just
        // the casters inside that new view, skipping continuous driving motion.
        captureAfterDraw=newView||!driving
        snapshot=false
        return
      }
    }
    if(capture(camera))shadow.needsUpdate=true
    if(driving&&snapshot)shadow.autoUpdate=false
  }
  scene.onAfterRender=function(renderer,world,camera){
    // A newly linked depth program exposes its active inputs only after the
    // first draw. Capture them now so orbiting can reuse that same shadow map.
    if(renderer.shadowMap.enabled&&renderer.shadowMap.autoUpdate&&!shadow.needsUpdate&&shadow.map){
      projection.copy(shadow.camera.projectionMatrix)
      if(captureAfterDraw){
        captureAfterDraw=false
        capture(camera)
      }
      for(const depth of pendingWheels)wheelChanged(wheelStates,depth,renderer.properties)
      pendingWheels.clear()
    }
    after.call(this,renderer,world,camera)
  }
}

export function positionSun(scene,x,y,z,photo=false){
  const {sun,sunOffset}=scene.userData
  if(!sun||!sunOffset)return
  const {shadow,target}=sun
  const {camera,mapSize}=shadow
  const zoom=photo?3:1
  shadow.autoUpdate=!photo
  if(camera.zoom!==zoom){
    shadow.needsUpdate=true
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    fitSunBias(shadow)
  }
  if(!previousSun.equals(sunOffset)||!previousUp.equals(camera.up)){
    previousSun.copy(sunOffset)
    previousUp.copy(camera.up)
    towardSun.copy(sunOffset).normalize()
    right.crossVectors(camera.up,towardSun).normalize()
    up.crossVectors(towardSun,right)
  }
  const width=(camera.right-camera.left)/(mapSize.x*zoom)
  const height=(camera.top-camera.bottom)/(mapSize.y*zoom)
  focus.set(x,y,z)
  // Keep the previous cell until the displacement exceeds half its diagonal.
  // Depth along the light axis has no effect on the projected texel grid.
  let previous=gridOrigin.get(sun)
  if(previous&&previous.width===width&&previous.height===height&&previous.up.equals(camera.up)&&
    previous.offset.equals(sunOffset)&&previous.target.equals(target.position)&&previous.light.equals(sun.position)&&
    focus.distanceToSquared(target.position)<=(width*width+height*height)*.25)return
  const across=Math.round(focus.dot(right)/width)*width
  const vertical=Math.round(focus.dot(up)/height)*height
  const depth=focus.dot(towardSun)
  focus.copy(right).multiplyScalar(across).addScaledVector(up,vertical).addScaledVector(towardSun,depth)
  sunPosition.copy(focus).add(sunOffset)
  if(!previous){
    previous={up:new Vector3(),offset:new Vector3(),target:new Vector3(),light:new Vector3()}
    gridOrigin.set(sun,previous)
  }
  previous.width=width
  previous.height=height
  previous.up.copy(camera.up)
  previous.offset.copy(sunOffset)
  previous.target.copy(focus)
  previous.light.copy(sunPosition)
  target.position.copy(focus)
  sun.position.copy(sunPosition)
  target.updateMatrixWorld()
}
