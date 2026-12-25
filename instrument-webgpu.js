import {MeshBasicNodeMaterial,Vector2} from 'three/webgpu'
import {wgslFn,output,uv,positionViewDirection,normalView,cameraViewMatrix,positionLocal,uniform,uniformArray,vec4,varying} from 'three/tsl'

const dialNeedleMask=wgslFn(`fn dialNeedleMask(point:vec2f,axis:vec2f,width:f32,tail:f32,shoulder:f32,blur:f32)->f32 {
  let local=vec2f(dot(point,axis),dot(point,vec2f(-axis.y,axis.x)));
  var edge=1.-.71*clamp((local.x-.11)/.80,0.,1.);
  if(local.x<.11){
    edge=mix(1.55,1.,clamp((local.x+tail)/(.11+tail),0.,1.));
    if(shoulder>0.){edge=select(1.,1.55,local.x < -shoulder);}
  }
  let dist=max(abs(local.y)-edge*width,max(-tail-local.x,local.x-.91));
  return 1.-smoothstep(-blur,blur,dist);
}`)
const mechanicalDial=wgslFn(`fn mechanicalDial(base:vec4f,uv:vec2f,axis:vec4f,height:vec2f,shadow:vec4f,tach:vec4f,lamps:f32)->vec4f {
  let tile=uv.x*shadow.w;
  let index=min(floor(tile),shadow.w-1.);
  let point=vec2f(tile-index,uv.y)*2.-1.;
  let offset=shadow.xy/axis.z;
  let projected=point-height.x*offset;
  let blur=.008+.52*max(fwidth(point.y),fwidth(point.x));
  let shape=select(vec2f(.21,0.),tach.xy,index==0.);
  var cover=dialNeedleMask(projected,axis.xy,axis.w,shape.x,shape.y,blur);
  if(index==0. && dot(tach.zw,tach.zw)>.5){
    let peak=point-(1.2/2.3)*offset;
    cover=max(cover,dialNeedleMask(peak,tach.zw,axis.w,shape.x,shape.y,blur));
  }
  cover=max(cover,1.-smoothstep(-blur,blur,length(point-(3.9/2.3)*offset)-.141));
  let lip=smoothstep(.94,1.01,length(point));
  let castLip=smoothstep(.94,1.02,length(point-height.y*offset));
  var color=base.rgb*(1.-.39*lip)*(1.-shadow.z*max(cover,castLip));
  if(lamps>0.){
    let rim=smoothstep(.26,.93,length(point))*(1.-lip);
    let lettering=smoothstep(.02,.19,max(base.r,base.g));
    color+=base.rgb*vec3f(1.,.88,.6)*lamps*lettering*(.21+.46*rim);
  }
  return vec4f(color,base.a);
}`,[dialNeedleMask])
const compoundDial=wgslFn(`fn compoundDial(base:vec4f,uv:vec2f,shadow:vec3f,
    axis0:vec4f,axis1:vec4f,axis2:vec4f,axis3:vec4f,axis4:vec4f,
    origin0:vec2f,origin1:vec2f,origin2:vec2f,origin3:vec2f,origin4:vec2f)->vec4f {
  let axes=array(axis0,axis1,axis2,axis3,axis4);
  let origins=array(origin0,origin1,origin2,origin3,origin4);
  let point=uv*vec2f(1440.,416.);
  let projected=point-shadow.xy;
  let penumbra=1.2+.39*length(fwidth(point));
  var mask=0.;
  for(var i=0;i<5;i++){
    let axis=axes[i];
    let delta=projected-origins[i];
    let along=dot(delta,axis.xy);
    let edge=abs(dot(delta,vec2f(-axis.y,axis.x)))-3.7*(1.-clamp(along*axis.w,0.,1.));
    let blade=max(edge,max(-13.-along,along-axis.z));
    let dist=min(blade,length(delta)-11.5);
    mask=max(mask,1.-smoothstep(-penumbra,penumbra,dist));
  }
  return vec4f(base.rgb*(1.-shadow.z*mask),base.a);
}`)
const dialGlow=wgslFn(`fn dialGlow(base:vec4f,uv:vec2f,bulb:f32)->vec4f {
  let offset=(uv-.5)*2.;
  let radius=dot(offset,offset);
  let intensity=max(max(base.r,base.g),base.b);
  if(intensity<.08 || radius>1.){discard;}
  let gap=max(0.,sqrt(radius)-bulb)/(1.-bulb);
  let alpha=base.a*.65*exp(-4.*gap)*(1.-smoothstep(.72,1.,radius));
  return vec4f(base.rgb,alpha);
}`)
const cabinSheen=wgslFn(`fn cabinSheen(reflected:vec3f,sun:vec4f,sky:vec3f)->vec3f {
  let side=smoothstep(.19,.69,abs(reflected.x));
  let daylight=smoothstep(-.16,.48,reflected.y+.17*side);
  let specular=pow(clamp(dot(sun.xyz,reflected),0.,1.),108.);
  return sky*(.079+.57*daylight+.21*side)+vec3f(1.,.92,.78)*specular*sun.w;
}`)
const displayGlass=wgslFn(`fn displayGlass(base:vec4f,viewDir:vec3f,normal:vec3f,view:mat4x4f,basis:mat3x3f,sun:vec4f,sky:vec3f)->vec4f {
  let reflected=(vec4f(reflect(-viewDir,normal),0.)*view).xyz*basis;
  let grazing=1.-clamp(abs(dot(viewDir,normal)),0.,1.);
  let ink=max(base.r,max(base.g,base.b));
  let lit=smoothstep(.014,.34,ink);
  let color=base.rgb*(1.+.22*lit*(1.-ink)*sky.b);
  let fresnel=(.016+.32*pow(grazing,5.))*(1.-.54*lit);
  return vec4f(mix(color,cabinSheen(reflected,sun,sky),fresnel),base.a);
}`,[cabinSheen])
const dialGlass=wgslFn(`fn dialGlass(base:vec4f,viewDir:vec3f,normal:vec3f,view:mat4x4f,basis:mat3x3f,sun:vec4f,sky:vec3f,
    fromWheel:vec3f,axis:vec2f,shape:vec4f,cover:vec2f,port0:vec4f,port1:vec4f,port2:vec4f,hasPorts:bool)->vec4f {
  let reflected=(vec4f(reflect(-viewDir,normal),0.)*view).xyz*basis;
  let grazing=1.-clamp(abs(dot(viewDir,normal)),0.,1.);
  let height=reflected.y+.13*abs(reflected.x);
  let blur=max(.018,.66*fwidth(height));
  let band=smoothstep(.15-blur,.15+blur,height)*(1.-smoothstep(.46-blur,.46+blur,height));
  let opening=smoothstep(.33,.51,abs(reflected.x))*(1.-smoothstep(.81,.87,abs(reflected.x)));
  let frame=1.-smoothstep(.006,.014+blur,abs(height-.154));
  var sheen=cabinSheen(reflected,sun,sky)+sky*opening*(.41*band+.28*frame);
  let crossing=fromWheel.xy-fromWheel.z*reflected.xy/max(.025,reflected.z);
  let radius=length(crossing);
  let local=vec2f(dot(crossing,axis),dot(crossing,vec2f(-axis.y,axis.x)));
  let rimGap=abs(radius-shape.x)-shape.y;
  var spoke=vec2f(.996881*abs(local.x)+.078918*local.y,.996881*local.y-.078918*abs(local.x));
  let lower=local.y<0. && abs(local.x)<abs(spoke.y);
  if(lower){spoke=vec2f(-local.y,local.x);}
  var spokeGap=abs(spoke.y)-shape.w;
  if(hasPorts){
    let ports=array(port0,port1,port2);
    for(var i=0;i<3;i++){
      let port=ports[i];
      let delta=spoke-vec2f(clamp(spoke.x,port.x,port.y),0.);
      let aperture=select(port.z,port.w,lower);
      if(aperture>0.){spokeGap=max(spokeGap,aperture-length(delta));}
    }
    if(cover.x>0. || (lower && port0.w==0.)){
      spokeGap=min(spokeGap,max(cover.x-spoke.x,abs(spoke.y)-cover.y));
    }
  }
  let gap=min(rimGap,max(radius-shape.x,min(spokeGap,radius-shape.z)));
  let penumbra=max(.003,.7*fwidth(gap));
  let blocked=(1.-smoothstep(-penumbra,penumbra,gap))*smoothstep(.025,.13,reflected.z);
  sheen*=1.-.94*blocked;
  let fresnel=.043+.41*pow(grazing,4.);
  let alpha=base.a*(.62+.38*max(grazing,opening*band));
  return vec4f(mix(base.rgb,sheen,fresnel),alpha);
}`,[cabinSheen])

function instrumentNode(kind,data){
  if(kind==='glow')return dialGlow(output,uv(),uniform(data.radius))
  if(kind==='mechanical'){
    const {axes,heights,shadow,profile,lamps}=data
    // WebGPU packs uniform arrays on 16-byte boundaries. Each pair holds the
    // needle and bezel heights for a single dial in the atlas.
    const slopes=axes.map((_,i)=>new Vector2().fromArray(heights,i*2))
    const shade=uniform(shadow)
    const index=uv().x.mul(shade.w).floor().min(shade.w.sub(1)).toInt()
    return mechanicalDial(output,uv(),uniformArray(axes).element(index),uniformArray(slopes).element(index),shade,uniform(profile),uniform(0).onRenderUpdate(()=>lamps.value))
  }
  if(kind==='compound'){
    const {axes,origins,shadeVector}=data
    return compoundDial(output,uv(),uniform(shadeVector),...axes.map(axis=>uniform(axis)),...origins.map(origin=>uniform(origin)))
  }
  const {source,skyLight,cabinBasis,wheelAxis,reflectionProfile,hasPorts}=data
  const glass=[output,positionViewDirection,normalView,cameraViewMatrix,uniform(cabinBasis.value),uniform(source.value),uniform(skyLight.value)]
  if(kind==='display')return displayGlass(...glass)
  if(kind!=='crystal')throw new Error('Unknown instrument material '+kind)
  const {offset,shape,cover,ports}=reflectionProfile
  const fromWheel=varying(uniform(offset.value).mul(vec4(positionLocal,1)).xyz)
  return dialGlass(...glass,fromWheel,uniform(wheelAxis.value),uniform(shape.value),uniform(cover.value),...ports.value.map(port=>uniform(port)),hasPorts)
}

export function createNativeInstrument({source}){
  if(!source.webgpuInstrument)return null
  const {kind,data}=source.webgpuInstrument
  const {map,side,transparent,depthWrite,depthTest,blending,toneMapped,opacity}=source
  const material=new MeshBasicNodeMaterial({map,side,transparent,depthWrite,depthTest,blending,toneMapped,opacity})
  // The cockpit keeps the original material for daylight adaptation and the
  // LED halo. Share its color vector and read the changing halo alpha per draw.
  material.color=source.color
  if(kind==='glow')material.opacityNode=uniform(opacity).onRenderUpdate(()=>source.opacity)
  material.outputNode=instrumentNode(kind,data)
  return material
}
