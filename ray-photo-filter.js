// The left tiles hold square-root encoded, premultiplied reflected light
// and receiver guidance. The right tiles hold secondary direction and tint.
// Weight before interpolation so an edge never borrows a sample across a gap.
export const photoFilterGLSL=`
  uniform sampler2D photoField;
  uniform mat4 photoClip;
  uniform vec4 photoFrame;
  vec3 photoRadiance(vec3 base,vec3 direction,vec3 relative,float roughness,samplerCube environment,float resolution){
    if(photoFrame.w<.5||roughness>=.42)return base;
    vec4 clip=photoClip*vec4(relative,1.);
    if(clip.w<=.001)return base;
    vec2 pos=(clip.xy/clip.w*.5+.5)*photoFrame.xy-.5;
    ivec2 cell=ivec2(floor(pos)),size=ivec2(photoFrame.xy);
    vec2 subpixel=fract(pos);
    vec4 radiance=vec4(0.);
    vec4 bounce=vec4(0.),tint=vec4(0.);
    float density=0.;
    for(int j=0;j<4;j++){
      ivec2 shift=ivec2(j&1,j>>1),p=cell+shift;
      if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,size)))continue;
      vec4 guide=texelFetch(photoField,p+ivec2(0,size.y),0);
      if(guide.a==0.)continue;
      vec3 axis=normalize(guide.rgb*2.-1.);
      float angle=smoothstep(.965,.998,dot(direction,axis));
      float gap=abs(clip.w-photoFrame.z-(guide.a-.5)*8.);
      vec2 bilinear=1.-abs(subpixel-vec2(shift));
      float weight=angle*(1.-smoothstep(.022,.092,gap))*bilinear.x*bilinear.y;
      if(weight<=0.)continue;
      vec4 light=texelFetch(photoField,p,0);
      vec3 compressed=light.rgb*light.rgb;
      radiance+=vec4(compressed/max(vec3(.004),1.-compressed),light.a)*weight;
      vec4 throughput=texelFetch(photoField,p+size,0);
      if(throughput.a>0.){
        vec4 ray=texelFetch(photoField,p+ivec2(size.x,0),0);
        bounce+=vec4(2.*ray.rgb-1.,ray.a)*throughput.a*weight;
        tint+=throughput*weight;
      }
      density+=weight;
    }
    float norm=length(bounce.xyz);
    if(tint.a>.0001){
      float coherence=min(1.,norm/max(.0001,tint.a));
      float variance=roughness*roughness+bounce.a/max(.0001,tint.a)+1.-coherence;
      float lod=log2(1.+resolution*variance);
      vec3 ray=norm>.0001?bounce.xyz/norm:direction;
      radiance.rgb+=tint.rgb*textureLod(environment,ray,lod).rgb;
    }
    float trust=(1.-smoothstep(.2,.42,roughness))/max(.65,density);
    return base*(1.-radiance.a*trust)+radiance.rgb*trust;
  }
`

export const photoFilterWGSL=`
fn photoRadiance(base:vec3f,direction:vec3f,relative:vec3f,roughness:f32,field:texture_2d<f32>,
    projection:mat4x4f,frame:vec4f,environment:texture_cube<f32>,probeSampler:sampler,resolution:f32)->vec3f{
  if(frame.w<.5 || roughness>=.42){return base;}
  let clip=projection*vec4f(relative,1.);
  if(clip.w<=.001){return base;}
  let pos=(clip.xy/clip.w*.5+.5)*frame.xy-.5;
  let cell=vec2i(floor(pos));
  let size=vec2i(frame.xy);
  let subpixel=fract(pos);
  var radiance=vec4f(0.);
  var bounce=vec4f(0.);
  var tint=vec4f(0.);
  var density=0.;
  for(var j=0;j<4;j++){
    let shift=vec2i(j&1,j>>1u);
    let p=cell+shift;
    if(any(p<vec2i(0)) || any(p>=size)){continue;}
    let guide=textureLoad(field,p+vec2i(0,size.y),0);
    if(guide.a==0.){continue;}
    let axis=normalize(guide.rgb*2.-1.);
    let angle=smoothstep(.965,.998,dot(direction,axis));
    let gap=abs(clip.w-frame.z-(guide.a-.5)*8.);
    let bilinear=1.-abs(subpixel-vec2f(shift));
    let weight=angle*(1.-smoothstep(.022,.092,gap))*bilinear.x*bilinear.y;
    if(weight<=0.){continue;}
    let light=textureLoad(field,p,0);
    let compressed=light.rgb*light.rgb;
    radiance+=vec4f(compressed/max(vec3f(.004),1.-compressed),light.a)*weight;
    let throughput=textureLoad(field,p+size,0);
    if(throughput.a>0.){
      let ray=textureLoad(field,p+vec2i(size.x,0),0);
      bounce+=vec4f(2.*ray.rgb-1.,ray.a)*throughput.a*weight;
      tint+=throughput*weight;
    }
    density+=weight;
  }
  let norm=length(bounce.xyz);
  if(tint.a>.0001){
    let coherence=min(1.,norm/max(.0001,tint.a));
    let variance=roughness*roughness+bounce.a/max(.0001,tint.a)+1.-coherence;
    let lod=log2(1.+resolution*variance);
    // Match CubeTextureNode's WebGPU handedness for a rendered cubemap.
    let axis=select(direction,bounce.xyz/max(.0001,norm),norm>.0001);
    let ray=vec3f(-axis.x,axis.yz);
    let secondary=textureSampleLevel(environment,probeSampler,ray,lod).rgb;
    radiance=vec4f(radiance.rgb+tint.rgb*secondary,radiance.a);
  }
  let trust=(1.-smoothstep(.2,.42,roughness))/max(.65,density);
  return base*(1.-radiance.a*trust)+radiance.rgb*trust;
}
`
