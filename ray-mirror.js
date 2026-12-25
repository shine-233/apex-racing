// A tilted virtual camera uses an oblique near plane, so depth is not a
// function of view Z alone. Project P + t R into the actual mirror clip
// volume, then solve (Pz + t Rz) / (Pw + t Rw) = depth for each candidate.
// This also works with a cropped viewport or a re-used previous frame.
export const mirrorTraceWGSL=`
fn mirrorRange(depth:texture_depth_2d,coord:vec2f,start:vec4f,rate:vec4f)->f32{
  let size=vec2i(textureDimensions(depth));
  let pixel=clamp(vec2i(coord*vec2f(size)),vec2i(0),size-1);
  let value=textureLoad(depth,pixel,0);
  if(value>=.999999){return 72.;}
  let divisor=rate.z-value*rate.w;
  let gap=value*start.w-start.z;
  if(divisor<=.000001 || gap<=0.){return 0.;}
  return min(72.,gap/divisor);
}
fn mirrorOffset(start:vec4f,rate:vec4f,travel:f32,scale:vec2f)->vec2f{
  // Difference of projected points without subtracting two large, nearly
  // equal coordinates. Clamp the extrapolation on very steep local banks.
  let w=start.w+travel*rate.w;
  if(w<=.001 || start.w<=.001){return vec2f(0.);}
  let gradient=(rate.xy*start.w-start.xy*rate.w)*vec2f(.5,-.5);
  let delta=gradient*(travel/(w*start.w))/scale;
  let width=dot(delta,delta);
  return delta*inverseSqrt(1.+width*320.)*scale;
}
// A reused virtual eye has real translation in addition to the ripple.
// Project into that eye without the ripple clamp. At a disocclusion the
// second depth may describe a different object. Fade back to the live
// scene when the two reprojections no longer cover the same footprint.
fn mirrorReproject(depth:texture_depth_2d,coord:vec2f,start:vec4f,rate:vec4f,scale:vec2f,
    prior:f32)->vec4f{
  let empty=vec4f(0.);
  if(start.w<=.1 || any(coord<=vec2f(0.)) || any(coord>=vec2f(1.))){return empty;}
  var first=prior;
  if(first<0.){first=mirrorRange(depth,coord,start,rate);}
  let w=start.w+first*rate.w;
  if(first<=.025 || w<=.1){return empty;}
  let gradient=(rate.xy-start.xy*(rate.w/start.w))*vec2f(.5,-.5);
  let offset=gradient*(first/w);
  let uv=coord+offset;
  if(any(uv<=vec2f(0.)) || any(uv>=vec2f(1.))){return empty;}
  let dims=vec2f(textureDimensions(depth));
  if(all(vec2i(uv*dims)==vec2i(coord*dims))){return vec4f(uv,first,1.);}
  let second=mirrorRange(depth,uv,start,rate);
  let correctedW=start.w+second*rate.w;
  if(second<=.025 || correctedW<=.1){return empty;}
  let corrected=gradient*(second/correctedW);
  let residual=length((corrected-offset)*dims);
  let confidence=(1.-smoothstep(.65,2.25,residual))*(1.-smoothstep(.07,.16,length(corrected/scale)));
  return vec4f(coord+corrected,second,confidence);
}
// When the fixed-point iteration straddles a silhouette, picking the
// shorter distance can sample the sky at the depth of a car. Test the
// second candidate at its own projection. Only a real sign change between
// the two projections needs the bounded search below.
fn mirrorSilhouette(depth:texture_depth_2d,coord:vec2f,start:vec4f,rate:vec4f,scale:vec2f,
    first:f32,projected:vec2f,second:f32)->vec3f{
  let candidate=coord+mirrorOffset(start,rate,second,scale);
  if(any(candidate<=vec2f(0.)) || any(candidate>=vec2f(1.))){return vec3f(candidate,second);}
  let check=mirrorRange(depth,candidate,start,rate);
  if(check<=0.){return vec3f(projected,first);}
  if(abs(check-second)<.06+.025*second){return vec3f(candidate,second);}
  if(check<second && first>second){return vec3f(candidate,check);}
  if(check>second && first<second){return vec3f(candidate,second);}
  var lo=min(first,second);
  var hi=max(first,second);
  var covered=select(candidate,projected,first>second);
  let dimensions=vec2f(textureDimensions(depth));
  var clear=select(projected,candidate,first>second);
  for(var index=0;index<3;index++){
    let distancePixels=dimensions*(covered-clear);
    if(dot(distancePixels,distancePixels)<.36){break;}
    // Inverse W interpolation places the next test halfway across the
    // projection even for a nearby bumper in front of a distant grandstand.
    let w=max(vec2f(.001),start.w+rate.w*vec2f(lo,hi));
    let t=(lo*w.y+hi*w.x)/(w.x+w.y);
    let uv=coord+mirrorOffset(start,rate,t,scale);
    let hit=mirrorRange(depth,uv,start,rate);
    if(hit>0. && hit<=t){hi=t;covered=uv;}
    else{lo=t;clear=uv;}
  }
  return vec3f(covered,hi);
}
// Keep both depth queries from the planar acceptance test. A miss may be
// a silhouette or a steep bank, so reuse the distances even when its colour
// cannot be used. Negative entries mean that the test stopped early.
fn mirrorRefine(depth:texture_depth_2d,coord:vec2f,start:vec4f,rate:vec4f,scale:vec2f,
    pressure:f32,quick:bool,ranges:vec2f)->vec3f{
  if(start.w<=.001 || any(coord<=vec2f(0.)) || any(coord>=vec2f(1.))){return vec3f(coord,0.);}
  var first=ranges.x;
  if(first<0.){first=mirrorRange(depth,coord,start,rate);}
  let offset=mirrorOffset(start,rate,first,scale);
  let projected=coord+offset;
  if(quick || pressure>=2. || any(projected<=vec2f(0.)) || any(projected>=vec2f(1.))){return vec3f(projected,first);}
  let pixels=offset*vec2f(textureDimensions(depth));
  if(dot(pixels,pixels)<.36){return vec3f(projected,first);}
  // One correction step is enough over the continuous road-normal field.
  var second=ranges.y;
  if(second<0.){second=mirrorRange(depth,projected,start,rate);}
  if(second<=0.){return vec3f(projected,first);}
  let distanceGap=abs(second-first);
  let span=.12+.14*min(first,second);
  if(pressure<1. && distanceGap>=span*2.){
    return mirrorSilhouette(depth,coord,start,rate,scale,first,projected,second);
  }
  let distinct=smoothstep(span,span*2.,distanceGap);
  let travel=mix(second,min(first,second),distinct);
  return vec3f(coord+mirrorOffset(start,rate,travel,scale),travel);
}
fn mirrorTrace(depth:texture_depth_2d,coord:vec2f,start:vec4f,rate:vec4f,scale:vec2f,
    pressure:f32,quick:bool)->vec3f{
  return mirrorRefine(depth,coord,start,rate,scale,pressure,quick,vec2f(-1.));
}
`
