// The scene already contains the substrate's diffuse and specular terms.
// Replace a fraction of that response with local reflected radiance. On the
// smoothest pools the air/water interface (IOR 1.333) supplies more of the
// angular response. The remaining exposed stones keep their broader lobe.
export const wetResponseGLSL=`
    float wetCone(float water){
      float roughness=mix(.26,.097,water);
      return roughness*roughness;
    }
    float wetResponse(float incidence,float water){
      float rim=1.-incidence,squared=rim*rim,cubic=squared*rim;
      float asphalt=.15+.85*cubic;
      float film=.02037+.97963*cubic*squared;
      return mix(asphalt,film,.32*water)*(.39+.54*water);
    }
`
export const wetResponseWGSL=`
fn wetCone(water:f32)->f32{
  let roughness=mix(.26,.097,water);
  return roughness*roughness;
}
fn wetResponse(incidence:f32,water:f32)->f32{
  let rim=1.-incidence;
  let squared=rim*rim;
  let cubic=squared*rim;
  let asphalt=.15+.85*cubic;
  let film=.02037+.97963*cubic*squared;
  return mix(asphalt,film,.32*water)*(.39+.54*water);
}
`

// The reduced pass stores signed reflected radiance in RGB and the receiving
// road's depth in alpha. Test each receiver before interpolation. A bridge
// and the road under it can average to a plausible key for a third layer.
// Linear view Z is negative. This mapping reserves zero for invalid samples,
// and retains 26 distinct byte levels below the farthest active depth (86m).
export const roadKeyGLSL=`
    float wetSurfaceKey(float viewZ){return 10./(10.-min(0.,viewZ));}
`

// For a plane perpendicular to camera up, depth varies as 1 / (y - horizon).
// The slope of its key therefore scales as (1 - key)^2 / imageHeight. Use
// this only as a bounded increase in tolerance, with less room for banking
// across the road. The constant term covers half a byte of quantisation.
export const roadResolveGLSL=`
${roadKeyGLSL}
    // A trace stores the value at a source texel centre. At 2:1 the real
    // sample is half a pixel beyond the ideal trace centre. With fractional
    // scaling the spacing alternates. Find the two real taps before testing
    // depth so a light stays attached to its reflection during resizing.
    vec2 wetSampleUV(vec2 uv,vec2 source,vec2 reduced){
      if(all(equal(source,2.*reduced)))return uv-.5/source;
      vec2 p=uv*source-.5;
      vec2 spacing=source/reduced;
      vec2 lo=ceil((floor(p+.001)+.999)/spacing-.5)-1.;
      vec2 a=floor((lo+.5)*spacing+.001);
      vec2 b=floor((lo+1.5)*spacing+.001);
      vec2 t=clamp((p-a)/max(vec2(1.),b-a),0.,1.);
      return (lo+.5+t)/reduced;
    }
    vec3 wetCorrection(sampler2D deltaImage,vec2 uv,float viewZ,float pressure){
      float expected=wetSurfaceKey(viewZ);
      if(pressure>=3.){
        vec4 tap=textureLod(deltaImage,uv,0.);
        #ifdef BYTE_REFLECTION
          tap.rgb=(tap.rgb*255.-128.)/127.;
        #endif
        float tolerance=.003+expected*.045;
        return tap.rgb*(1.-smoothstep(tolerance,3.*tolerance,abs(tap.a-expected)));
      }
      ivec2 size=textureSize(deltaImage,0);
      vec2 position=uv*vec2(size)-.5;
      ivec2 low=ivec2(floor(position));
      ivec2 high=clamp(low+1,ivec2(0),size-1);
      low=clamp(low,ivec2(0),size-1);
      vec4 a=texelFetch(deltaImage,low,0);
      vec4 b=texelFetch(deltaImage,ivec2(high.x,low.y),0);
      vec4 c=texelFetch(deltaImage,ivec2(low.x,high.y),0);
      vec4 d=texelFetch(deltaImage,high,0);
      vec2 t=fract(position);
      vec4 dx=vec4(t.x,1.-t.x,t.x,1.-t.x);
      vec4 dy=vec4(t.y,t.y,1.-t.y,1.-t.y);
      float slope=min(.035,14.*(1.-expected)*(1.-expected)/float(size.y));
      vec4 band=.0024+.02*expected+slope*(dy+dx*.3);
      vec4 key=vec4(a.a,b.a,c.a,d.a);
      vec4 valid=1.-smoothstep(band,band*2.2,abs(key-expected));
      vec4 weights=(1.-dx)*(1.-dy)*valid;
      // Restore the brightness of a partially occluded lamp. Fade a lone
      // sliver below 25% coverage and retain the continuous depth falloff.
      float support=max(.25,dot(weights,vec4(1.)));
      weights*=valid/support;
      vec3 result=a.rgb*weights.x+b.rgb*weights.y+c.rgb*weights.z+d.rgb*weights.w;
      #ifdef BYTE_REFLECTION
        result=(result*255.-128.*dot(weights,vec4(1.)))/127.;
      #endif
      return result;
    }
`

export const roadKeyWGSL=`
fn wetSurfaceKey(viewZ:f32)->f32{
  return 10./(10.-min(0.,viewZ));
}
fn wetSampleUV(uv:vec2f,source:vec2f,reduced:vec2f)->vec2f{
  if(any(source<reduced)){return uv;}
  if(all(source==2.*reduced)){return uv-.5/source;}
  let p=uv*source-.5;
  let spacing=source/reduced;
  let lo=ceil((floor(p+.001)+.999)/spacing-.5)-1.;
  let a=floor((lo+.5)*spacing+.001);
  let b=floor((lo+1.5)*spacing+.001);
  let t=clamp((p-a)/max(vec2f(1.),b-a),vec2f(0.),vec2f(1.));
  return (lo+.5+t)/reduced;
}
`

// All samples are premultiplied by depth and material confidence. Normalize
// only once so an occluded tap cannot dim a moving lamp or bleed sky into it.
// The signed axis points at the texel already fetched for subpixel filtering.
// Reuse it in either lobe when the projected radius straddles one pixel.
export const wetHighlightWGSL=`
fn wetSpan(image:texture_2d<f32>,depth:texture_depth_2d,pixel:vec2i,axis:vec2i,
    width:f32,reference:f32,inverse:mat4x4f,center:vec4f,neighbor:vec4f)->vec4f{
  let lo=i32(floor(width));
  let t=fract(width);
  var inner=center*2.;
  if(lo>0){
    let stepA=axis*lo;
    var positive=neighbor;
    if(lo>1){positive=wetFilter(image,depth,pixel+stepA,reference,inverse);}
    inner=wetFilter(image,depth,pixel-stepA,reference,inverse)+positive;
  }
  if(t<=.001){return inner;}
  let stepB=axis*(lo+1);
  var positive=neighbor;
  if(lo>0){positive=wetFilter(image,depth,pixel+stepB,reference,inverse);}
  let outer=wetFilter(image,depth,pixel-stepB,reference,inverse)+positive;
  return mix(inner,outer,t);
}
fn wetGlint(image:texture_2d<f32>,depth:texture_depth_2d,pixel:vec2i,delta:vec2f,hit:vec3f,
    reference:f32,inverse:mat4x4f,blur:f32,grazing:f32,quick:bool,pressure:f32)->vec3f{
  let center=vec4f(hit,1.);
  var core=center;
  let offset=select(vec2i(-1),vec2i(1),delta>=vec2f(0.));
  let stepX=vec2i(offset.x,0);
  let stepY=vec2i(0,offset.y);
  var horizontal=center;
  var vertical=center;
  if(pressure<3.){
    let blend=min(abs(delta),vec2f(.5));
    vertical=wetFilter(image,depth,pixel+stepY,reference,inverse);
    if(!quick && pressure<2.){
      horizontal=wetFilter(image,depth,pixel+stepX,reference,inverse);
      let diagonal=wetFilter(image,depth,pixel+offset,reference,inverse);
      core=mix(mix(center,horizontal,blend.x),mix(vertical,diagonal,blend.x),blend.y);
    }else{
      core=mix(center,vertical,blend.y);
    }
  }
  if(blur<=.12){return core.rgb/core.w;}
  let width=blur*(1.+grazing);
  var sum=core*2.;
  if(quick || pressure>=3.){
    // At a low budget keep the elongated vertical highlight and smoothly
    // introduce just two extra loads per texture. No horizontal blur pass.
    let span=max(1,i32(round(width)));
    let jump=stepY*span;
    var positive=vertical;
    if(pressure>=3. || span>1){positive=wetFilter(image,depth,pixel+jump,reference,inverse);}
    let pair=wetFilter(image,depth,pixel-jump,reference,inverse)+positive;
    sum+=mix(core*2.,pair,smoothstep(.12,1.,width));
  }else{
    let streak=wetSpan(image,depth,pixel,stepY,width,reference,inverse,core,vertical);
    var sides=core*2.;
    if(pressure<1.){
      let radius=blur*mix(.68,.36,grazing);
      sides=wetSpan(image,depth,pixel,stepX,radius,reference,inverse,core,horizontal);
    }
    sum+=mix(core*4.,streak+sides,smoothstep(.12,.64,blur));
  }
  return sum.rgb/sum.w;
}
`

// On a locally planar stretch the oblique camera already rasterized the
// required ray, including objects hidden in the main view. Reproject twice
// to validate the depth at its own location. Uncertain silhouettes, crests
// and the sky still use the regular screen and mirror search.
export const wetMirrorWGSL=`
fn wetPlanar(depth:texture_depth_2d,coord:vec2f,start:vec4f,rate:vec4f,scale:vec2f,
    ranges:ptr<function,vec2f>)->vec4f{
  let empty=vec4f(0.);
  if(start.w<.1 || start.w>=21. || abs(start.z)>=.14 || wetEdge(coord)<.014){return empty;}
  let first=mirrorRange(depth,coord,start,rate);
  (*ranges).x=first;
  if(first<=.025 || first>=22.){return empty;}
  let offset=mirrorOffset(start,rate,first,scale);
  let uv=coord+offset;
  let drift=length(offset/scale);
  if(drift>=.018 || wetEdge(uv)<.014){return empty;}
  let dims=vec2f(textureDimensions(depth));
  var second=first;
  if(any(vec2i(uv*dims)!=vec2i(coord*dims))){second=mirrorRange(depth,uv,start,rate);}
  (*ranges).y=second;
  if(second<=.025 || second>=22.){return empty;}
  let error=abs(first-second)/(.045+.032*min(first,second));
  if(error>=1.){return empty;}
  let delta=mirrorOffset(start,rate,second,scale);
  let residual=length((offset-delta)*dims);
  let edge=min((coord+delta)/scale,(1.-coord-delta)/scale);
  let confidence=(1.-smoothstep(.35,1.,error))*(1.-smoothstep(.24,.82,residual))*
    (1.-smoothstep(.045,.14,abs(start.z)))*(1.-smoothstep(.007,.018,drift))*
    (1.-smoothstep(14.,22.,max(start.w,second)))*smoothstep(.014,.026,min(edge.x,edge.y));
  return vec4f(coord+delta,second,confidence);
}

fn wetMirrorColor(image:texture_2d<f32>,linearSampler:sampler,uv:vec2f,extent:vec2f,travel:f32,
    clipW:f32,cone:f32,grazing:f32,quick:bool,pressure:f32,maxLod:f32)->vec4f{
  // The microfacet cone starts at the pavement, not at the camera. A tyre
  // contact stays sharp while the same patch stretches more distant lamps.
  // Use the reflected hit's actual homogeneous W, including bank and
  // reprojection. The cap also bounds the allocated mirror mip chain.
  let distanceFactor=select(1.,travel/max(.01,clipW),travel>0.);
  let diameter=min(1.,cone*distanceFactor)*.005*extent.y;
  let lod=clamp(log2(max(1.,diameter)),0.,maxLod);
  if(quick || pressure>=1.5 || diameter<=1.){
    return textureSampleLevel(image,linearSampler,uv,lod);
  }
  let elongation=smoothstep(1.,3.,diameter)*(.36+.64*grazing);
  let level=max(0.,lod-.62*elongation);
  let stepY=vec2f(0.,diameter*(.36+.28*grazing)/f32(textureDimensions(image).y));
  let core=textureSampleLevel(image,linearSampler,uv,level);
  let sides=textureSampleLevel(image,linearSampler,uv-stepY,level)+textureSampleLevel(image,linearSampler,uv+stepY,level);
  return mix(core,sides*.5,.48*elongation);
}
`

export const roadResolveWGSL=`fn resolveWetSurface(coord:vec2f,depth:texture_depth_2d,inverse:mat4x4f,
    delta:texture_2d<f32>,linearSampler:sampler,mask:f32,level:f32)->vec3f{
  if(mask<=.135 || mask>=.54){return vec3f(0.);}
  let size=vec2i(textureDimensions(depth));
  let pixel=clamp(vec2i(coord*vec2f(size)),vec2i(0),size-1);
  let value=textureLoad(depth,pixel,0);
  let z=(inverse[2].z*value+inverse[3].z)/max(.000001,inverse[2].w*value+inverse[3].w);
  let expected=wetSurfaceKey(z);
  let road=smoothstep(.135,.15,mask)*(1.-smoothstep(.24,.54,mask));
  let pressure=select(-level,level-1.,level>0.);
  let dims=vec2i(textureDimensions(delta));
  let sampleCoord=wetSampleUV(coord,vec2f(size),vec2f(dims));
  if(pressure>=3.){
    let correction=textureSampleLevel(delta,linearSampler,sampleCoord,0.);
    let tolerance=.003+expected*.045;
    let agreement=1.-smoothstep(tolerance,3.*tolerance,abs(correction.a-expected));
    return correction.rgb*(road*agreement);
  }
  let pos=sampleCoord*vec2f(dims)-.5;
  let corner=vec2i(floor(pos));
  let low=clamp(corner,vec2i(0),dims-1);
  let high=clamp(corner+1,vec2i(0),dims-1);
  let a=textureLoad(delta,low,0);
  let b=textureLoad(delta,vec2i(high.x,low.y),0);
  let c=textureLoad(delta,vec2i(low.x,high.y),0);
  let d=textureLoad(delta,high,0);
  let t=fract(pos);
  let dx=vec4f(t.x,1.-t.x,t.x,1.-t.x);
  let dy=vec4f(t.y,t.y,1.-t.y,1.-t.y);
  let slope=min(.035,14.*(1.-expected)*(1.-expected)/f32(dims.y));
  let band=.0024+.02*expected+slope*(dy+dx*.3);
  let key=vec4f(a.a,b.a,c.a,d.a);
  let valid=1.-smoothstep(band,band*2.2,abs(key-expected));
  let weighted=(1.-dx)*(1.-dy)*valid;
  let support=max(.25,dot(weighted,vec4f(1.)));
  let weights=weighted*(valid/support);
  return (a.rgb*weights.x+b.rgb*weights.y+c.rgb*weights.z+d.rgb*weights.w)*road;
}`
