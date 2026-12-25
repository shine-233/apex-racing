import {DataTexture,EquirectangularReflectionMapping,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace,Vector4} from 'three'
import {shelter} from './weather-cover.js'
import {environmentSource,skyHemispheres as skies} from './sky-sources.js'

// Only the upper hemisphere is useful to a wet receiver. Share its filtered
// pixels across render targets, without duplicating a full panorama on the
// GPU or reading any scene colour back from a framebuffer.
// 1.4 degrees per texel at the horizon. A mirror-like puddle retains cloud
// banks while rough asphalt filters back to the previous angular footprint.
const width=256,height=64
function hemisphere(source){
  const image=source.image
  if(!image?.width||!image.height)return null
  const prior=skies.get(source)
  if(prior?.version===source.version&&prior.image===image)return prior.pixels
  // Generated rain skies arrive with their linear box-filtered hemisphere.
  // Only an imported or manually repainted source needs canvas readback.
  let pixels=null
  try{
    const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(width,height):document.createElement('canvas')
    canvas.width=width;canvas.height=height
    const context=canvas.getContext('2d',{willReadFrequently:true})
    context.imageSmoothingQuality='high'
    context.drawImage(image,0,0,image.width,image.height/2,0,0,width,height)
    pixels=context.getImageData(0,0,width,height).data
  }catch{
    // Tainted or non-canvas backgrounds leave the usual SSR path intact.
  }
  skies.set(source,{image,version:source.version,pixels})
  return pixels
}

export function roadSky(){
  const image=new DataTexture(new Uint8Array(width*height*4),width,height)
  image.name='Wet road upper hemisphere'
  image.colorSpace=SRGBColorSpace;image.wrapS=RepeatWrapping
  image.minFilter=LinearMipmapLinearFilter;image.magFilter=LinearFilter
  image.generateMipmaps=true;image.needsUpdate=true
  const frame=new Vector4(0,0,0,0)
  let previous=null
  function update(world,path,progress,side){
    // WebGL precomputation replaces the sky by its filtered CubeUV target.
    // Resolve the retained source without filtering a second environment.
    const source=environmentSource(world.background)
    frame.z=0
    if(!source?.isTexture||source.mapping!==EquirectangularReflectionMapping||world.backgroundIntensity<=0)return
    const pixels=hemisphere(source)
    if(!pixels)return
    if(previous!==pixels){
      image.image.data.set(pixels);image.needsUpdate=true;previous=pixels
    }
    const exposure=path?.track&&Number.isFinite(progress)?1-shelter(path.track,progress,side):1
    frame.set((world.backgroundRotation?.y??0)/(Math.PI*2),world.backgroundIntensity??1,exposure,world.backgroundBlurriness??0)
  }
  return {image,frame,update,dispose(){previous=null;image.dispose()}}
}

// A true screen/vehicle/bridge hit takes priority. Fill only the missing
// part of the sky response and leave brake lights above sky radiance alone.
// GLSL and WGSL use the same inverse background yaw as Three's sky dome.
export const roadSkyGLSL=`
vec3 skyResidual(sampler2D dome,vec4 sky,vec3 ray,vec3 base,float water,float available){
  float gain=available*sky.z*smoothstep(.012,.095,ray.y);
  gain*=1.-smoothstep(.45,.95,max(base.r,max(base.g,base.b)));
  if(gain<=.001)return vec3(0.);
  float angle=dot(ray.xz,ray.xz)<1.e-9?0.:atan(ray.z,ray.x);
  vec2 uv=vec2(.5+sky.x+.1591549431*angle,1.-.6366197724*asin(clamp(ray.y,0.,1.)));
  float blur=sky.w*5.+2.6*(1.-water)*(1.-water);
  float lod=min(5.,blur+smoothstep(0.,1.,blur));
  vec3 radiance=textureLod(dome,uv,lod).rgb*sky.y;
  return max(radiance-base,vec3(0.))*(.48*gain);
}
`

export const roadSkyWGSL=`
fn skyResidual(dome:texture_2d<f32>,domeSampler:sampler,sky:vec4f,ray:vec3f,base:vec3f,water:f32,available:f32)->vec3f{
  let gain=available*sky.z*smoothstep(.012,.095,ray.y)*(1.-smoothstep(.45,.95,max(base.r,max(base.g,base.b))));
  if(gain<=.001){return vec3f(0.);}
  var angle=0.;
  if(dot(ray.xz,ray.xz)>=1.e-9){angle=atan2(ray.z,ray.x);}
  let uv=vec2f(.5+sky.x+.1591549431*angle,1.-.6366197724*asin(clamp(ray.y,0.,1.)));
  let blur=sky.w*5.+2.6*(1.-water)*(1.-water);
  let lod=min(5.,blur+smoothstep(0.,1.,blur));
  let radiance=textureSampleLevel(dome,domeSampler,uv,lod).rgb*sky.y;
  return max(radiance-base,vec3f(0.))*(.48*gain);
}
`
