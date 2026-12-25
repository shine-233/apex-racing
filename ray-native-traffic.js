// Body-frame analytic primitives for parallax-corrected paint reflections.
// Inputs share reflection-hulls.js packing. Positive x of an axle is implicit
// if the first component stores a fixed wheel opening. A negative wheel radius
// retains the opening for an invisible/detached wheel.
export const nativeTrafficRays=`
fn wetShell(p:vec3f,v:vec3f,low:vec4f,high:vec4f,sumLow:vec4f,sumHigh:vec4f,diffLow:vec4f,diffHigh:vec4f)->vec2f{
  var span=wetSlabs(p,v,low.xyz,high.xyz,vec2f(0.,18.));
  if(span.x>=span.y){return span;}
  span=wetSlabs(p.yzx+p.zxy,v.yzx+v.zxy,sumLow.xyz,sumHigh.xyz,span);
  span=wetSlabs(p.yzx-p.zxy,v.yzx-v.zxy,diffLow.xyz,diffHigh.xyz,span);
  if(span.x>=span.y){return span;}
  let ceiling=vec4f(diffHigh.w,sumHigh.w,diffLow.w,sumLow.w);
  let slope=vec4f(-.26,.17,-.3,.3);
  let room=ceiling-(p.y+slope*p.zzxx);
  let rate=v.y+slope*v.zzxx;
  let leaving=rate>=vec4f(0.);
  let travel=room/select(min(rate,vec4f(-.000001)),max(rate,vec4f(.000001)),leaving);
  let entry=select(travel,vec4f(0.),leaving);
  let exitTime=select(vec4f(18.),travel,leaving);
  span.x=max(span.x,max(max(entry.x,entry.y),max(entry.z,entry.w)));
  span.y=min(span.y,min(min(exitTime.x,exitTime.y),min(exitTime.z,exitTime.w)));
  return span;
}
fn wetPlate(p:vec3f,v:vec3f,wing:vec4f)->vec2f{
  let angle=(wing.w%4096.-2048.)*.001;
  let chord=floor(wing.w/4096.)%1024.*.001;
  let thickness=.006+.019*floor(wing.w/4194304.);
  let c=cos(angle);
  let s=sin(angle);
  let tilt=mat2x2f(c,s,-s,c);
  let local=vec3f(p.x,tilt*(p.yz-wing.xy));
  let velocity=vec3f(v.x,tilt*v.yz);
  let box=vec3f(wing.z%4096./2048.,thickness,chord);
  return wetSlabs(local,velocity,-box,box,vec2f(0.,8.));
}
fn wetRearGap(p:vec3f,v:vec3f,wing:vec4f,high:vec4f,span:vec2f)->f32{
  if(wing.x<=high.y*.8){return span.x;}
  let deck=floor(wing.z/4096.)/2048.;
  let width=wing.z%4096./2048.-.022;
  let low=vec3f(-width,select(deck,high.y*.73,deck<high.y*.45),wing.y-.37);
  let upper=vec3f(width,high.y+.01,high.z+.01);
  let point=p+v*span.x;
  if(any(point<low) || any(point>upper)){return span.x;}
  return wetSlabs(p,v,low,upper,span).y;
}
fn wetCylinder(p:vec3f,v:vec3f,axis:vec3f,width:f32,radius:f32,span:vec2f)->vec2f{
  let depth=dot(p,axis);
  let rate=dot(v,axis);
  var cut=span;
  if(abs(rate)<.00001){
    if(abs(depth)>width){return vec2f(0.);}
  }else{
    let caps=(vec2f(-width,width)-depth)/rate;
    cut.x=max(cut.x,min(caps.x,caps.y));
    cut.y=min(cut.y,max(caps.x,caps.y));
    if(cut.x>=cut.y){return vec2f(0.);}
  }
  let start=p-depth*axis;
  let stepV=v-rate*axis;
  let speed=dot(stepV,stepV);
  let slope=dot(start,stepV);
  let radial=dot(start,start)-radius*radius;
  if(speed<.000001){return select(vec2f(0.),cut,radial<=0.);}
  let disc=slope*slope-speed*radial;
  if(disc<=0.){return vec2f(0.);}
  let root=sqrt(disc);
  return vec2f(max(cut.x,(-slope-root)/speed),min(cut.y,(-slope+root)/speed));
}
fn wetWheelOpening(p:vec3f,v:vec3f,hub:vec3f,radius:f32,axis:vec3f,width:f32,code:f32,span:vec2f)->f32{
  let point=p+v*span.x;
  if(code<=1.){
    let local=point-hub;
    let depth=dot(local,axis);
    let radial=local-axis*depth;
    let r=radius+.027;
    if(abs(depth)>width+.078 || dot(radial,radial)>r*r){return span.x;}
    return max(span.x,wetCylinder(p-hub,v,axis,width+.078,r,span).y);
  }
  let reach=point.x*sign(hub.x)-(.32+floor(code/262144.)*.005);
  if(reach<=0.){return span.x;}
  let opening=radius+floor(code/4096.)%64.*.001;
  let local=point.yz-vec2f(radius,sign(hub.z)*(code%4096.)*.0005);
  let lower=vec2f(max(0.,local.x),local.y);
  if(dot(lower,lower)>=opening*opening){return span.x;}
  let back=reach/max(.00001,-v.x*sign(hub.x));
  let end=(opening-local.y*sign(v.z))/max(.00001,abs(v.z));
  var through=min(span.y-span.x,min(back,end));
  if(local.x+through*v.y>0.){
    let speed=dot(v.yz,v.yz);
    let slope=dot(local,v.yz);
    let disc=slope*slope+speed*(opening*opening-dot(local,local));
    if(speed>.000001){through=min(through,(-slope+sqrt(max(0.,disc)))/speed);}
  }
  return span.x+through;
}
fn wetFootprint(p:vec3f,v:vec3f,carrier:f32,radius:f32,drop:f32,axis:vec3f,nominal:f32,rim:f32,span:vec2f)->vec2f{
  let code=abs(carrier);
  let tilt=(vec2f(code%4096.,floor(code/4096.))-2048.)/2047.;
  let up=vec3f(tilt.x,sign(carrier)*sqrt(max(0.,1.-dot(tilt,tilt))),tilt.y);
  var tread=span;
  // The cylinder bounds the largest bulge. Restore the nominal sidewall
  // above the road and close to the rim, then clip the loaded shoulder.
  let expansion=floor(drop/64.)*.0005;
  if(expansion>0.){
    let point=p+v*span.x;
    let radial=point-axis*dot(point,axis);
    let vertical=up-axis*dot(axis,up);
    let reach=length(radial);
    let gap=reach+dot(radial,vertical)*inverseSqrt(max(.000001,dot(vertical,vertical)));
    let belt=(reach-rim)/max(.01,radius-rim);
    let bulge=smoothstep(.12,.48,belt)*(1.-smoothstep(.56,.93,belt))*(1.-smoothstep(.003,.071,gap));
    let width=nominal+expansion*bulge;
    let axial=dot(p,axis);
    let velocity=dot(v,axis);
    if(abs(velocity)<.00001){
      if(abs(axial)>width){return vec2f(0.);}
    }else{
      let caps=(vec2f(-width,width)-axial)/velocity;
      tread.x=max(tread.x,min(caps.x,caps.y));
      tread.y=min(tread.y,max(caps.x,caps.y));
      if(tread.x>=tread.y){return vec2f(0.);}
    }
  }
  let climb=dot(v,up);
  let clearance=dot(p,up)+radius-(drop%64.)*.0005;
  if(climb>.0001){return vec2f(max(tread.x,-clearance/climb),tread.y);}
  if(climb<-.0001){return vec2f(tread.x,min(tread.y,-clearance/climb));}
  return select(vec2f(0.),tread,clearance>=0.);
}
`
