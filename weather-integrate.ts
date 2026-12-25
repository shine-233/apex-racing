import * as T from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {
  attribute,cameraFar,cameraPosition,cameraProjectionMatrix,cameraProjectionMatrixInverse,
  cameraWorldMatrix,positionGeometry,sampler,texture,texture3D,uniform,varying,vec4,wgslFn
} from 'three/tsl'
import {bankShader,type cloudBank} from './weather-cells.ts'

const bankCode=bankShader(true)

// Clip each slice before rasterization. Every world axis along a perspective
// ray is affine in NDC at a fixed view depth. Enclose both horizontal extremes
// for banked cameras, asymmetric lenses and individual cube faces. Mirrored
// rays must also cross the tilted road before reaching the end of the slice.
const weatherBounds=wgslFn(`
fn weatherBounds(xy:vec2f,span:vec2f,world:mat4x4f,inverse:mat4x4f,box:vec4f,height:f32,mirror:vec4f)->vec2f{
  let center=inverse*vec4f(0.,0.,1.,1.);
  if(center.z>=-.00001 || abs(inverse[0].z)+abs(inverse[1].z)>.00001){return xy;}
  let axes=mat3x3f(world[0].xyz,world[1].xyz,world[2].xyz)*(-1./center.z);
  let ray=axes*center.xyz;
  let dx=axes*inverse[0].xyz;
  let dy=axes*inverse[1].xyz;
  var low=vec4f(-1e6,.032,-1e6,-1e6);
  var high=vec4f(1e6);
  if(span.x>=0.){
    let size=vec3f(box.w,height,box.w);
    let bottom=box.xyz-world[3].xyz-size*vec3f(.5,.25,.5);
    let top=bottom+size;
    let lo=bottom/select(vec3f(span.y),vec3f(span.x),bottom<vec3f(0.));
    let hi=top/select(vec3f(span.y),vec3f(span.x),top>vec3f(0.));
    low=vec4f(lo,select(-1e6,mirror.w/span.y,mirror.w>0.));
    high=vec4f(hi,1e6);
  }
  let base=vec4f(ray,dot(ray,mirror.xyz));
  let margin=abs(vec4f(dx,dot(dx,mirror.xyz)))+.0001;
  let slope=vec4f(dy,dot(dy,mirror.xyz));
  if(any(low>base+margin+abs(slope))||any(high<base-margin-abs(slope))){return vec2f(0.);}
  let activeAxis=abs(slope)>vec4f(.00001);
  let div=select(vec4f(1.),slope,activeAxis);
  let a=(low-margin-base)/div;
  let b=(high+margin-base)/div;
  let lo=select(vec4f(-1.),min(a,b),activeAxis);
  let hi=select(vec4f(1.),max(a,b),activeAxis);
  let ymin=max(max(lo.x,lo.y),max(lo.z,lo.w));
  let ymax=min(min(hi.x,hi.y),min(hi.z,hi.w));
  if(ymin>=ymax){return vec2f(0.);}
  return vec2f(xy.x,clamp(xy.y,ymin,ymax));
}
`)

// Each near interval is depth-tested at its midpoint, far to near. In contrast
// to sampling a copied depth buffer this also works on MSAA mirrors and probes.
const integrate=wgslFn(`
fn integrateWeather(cloud:texture_3d<f32>,cloudFilter:sampler,mist:texture_3d<f32>,mistFilter:sampler,
  waterMap:texture_2d<f32>,waterSampler:sampler,deck:vec4f,
  eye:vec3f,sight:vec3f,span:vec2f,cloudScale:vec3f,mistScale:vec3f,localBox:vec4f,
  cloudBox:vec4f,weather:vec4f,sun:vec3f,sky:vec3f,drift:vec2f,warm:vec3f,cool:vec3f,mirror:vec4f,blend:f32)->vec4f{
  let probe=mirror.w<0.;
  let ray=normalize(sight);
  var transmission=1.0;
  var radiance=vec3f(0.0);
  if(span.x<0.0){
    if(ray.y<=.032 || deck.z<=.0001){return vec4f(0.0);}
    let facing=clamp(dot(ray,sun),0.0,1.0);
    let detail=(cloudBox.z-5.0)/13.0;
    let iceBase=cloudBox.x+cloudBox.y+44.0;
    ${bankCode.low}
    let first=max(0.0,(cloudBox.x-eye.y)/ray.y);
    let last=min(2450.0,(cloudBox.x+cloudBox.y-eye.y)/ray.y);
    if(ray.y>.069 && last>first && transmission>.025){
      let steps=max(5,i32(round(cloudBox.z*select(1.,.64,probe))));
      let stride=(last-first)/f32(steps);
      let forward=glow*(.54+.46*glow);
      let skylight=cool*1.45+warm*.11;
      let highlight=warm*.94;
      let horizon=smoothstep(.069,.26,ray.y)*(1.0-.34*smoothstep(.96,1.0,facing));
      let path=stride*deck.z*horizon;
      let halfTexel=.5/vec3f(textureDimensions(cloud,0));
      // The volume and its precomputed solar depth advect together. A shear
      // proportional to height and total race time stretches after long laps.
      let start=eye+ray*(first+.5*stride);
      let origin=vec3f((start.x-1.14*drift.x)/1130.0,(start.y-cloudBox.x)/cloudBox.y,
        (start.z-1.14*drift.y)/1130.0);
      let increment=ray*stride/vec3f(1130.0,cloudBox.y,1130.0);
      let fogAtBase=smoothstep(225.0,2200.0,first);
      let fogSlope=(smoothstep(225.0,2200.0,last)-fogAtBase)/f32(steps);
      for(var i=0;i<steps;i++){
        let uv=origin+increment*f32(i);
        let coord=vec3f(fract(uv.x),clamp(uv.y,0.0,1.0),fract(uv.z))*cloudScale+halfTexel;
        let sampleCloud=textureSampleLevel(cloud,cloudFilter,coord,0.0);
        let matter=mix(sampleCloud.rb,sampleCloud.ga,blend);
        if(matter.x<.0006){continue;}
        let absorb=1.0-exp(-.017*matter.x*path);
        let sunlight=min(1.,matter.y/matter.x);
        // Solar transmittance supplies the self-shadow. Diffuse light from
        // above penetrates the thin folds, leaving the wet base cooler.
        let rim=(1.0-matter.x)*sunlight*glow*(1.0-weather.x);
        let ambient=skylight*(.31+.34*uv.y+.12*sunlight);
        // A broad, weaker lobe accounts for light scattered back out of a
        // dense fold. Single scatter dominates on the thin sunward rim.
        let multiple=(1.-sunlight)*(.16+.11*uv.y);
        let light=ambient+highlight*(sunlight*(.46+.48*forward)+.93*rim+multiple);
        let haze=(fogAtBase+(f32(i)+.5)*fogSlope)*(.55+.26*weather.x);
        radiance+=transmission*absorb*mix(light,sky,haze);
        transmission*=1.0-absorb;
        if(transmission<.025){break;}
      }
    }
    ${bankCode.ice}
  }else{
    // Only the portion above the reflecting road belongs to this half of
    // the optical path. The race camera already integrates the other half.
    var begin=span.x;
    if(mirror.w>0.){
      let rate=dot(sight,mirror.xyz);
      if(rate*span.y<=mirror.w){return vec4f(0.);}
      begin=max(begin,mirror.w/rate);
    }
    let inverseSize=vec3f(1./localBox.w,1./weather.w,1./localBox.w);
    let offset=(eye-localBox.xyz)*inverseSize+vec3f(.5,.25,.5);
    let velocity=sight*inverseSize;
    let localBegin=offset+velocity*begin;
    let localEnd=offset+velocity*span.y;
    if(any(max(localBegin,localEnd)<=vec3f(0.))||any(min(localBegin,localEnd)>=vec3f(1.))){return vec4f(0.);}
    // A reflection starts at the road, sometimes just metres before the
    // slice ends. Keep the normal view's samples per metre on this shorter
    // segment. Its full interval still uses exactly the same step count.
    let fraction=(span.y-begin)/(span.y-span.x);
    let steps=max(1,i32(ceil(fraction*weather.z))-select(0,1,probe));
    let stride=(span.y-begin)/f32(steps);
    let halfTexel=.5/vec3f(textureDimensions(mist,0));
    let segmentLength=stride*length(sight);
    // Distant extinction is already represented by the track's exponential
    // fog. Resolve just the extra near-ground water and warm headlight beams.
    let forward=1.0/(1.0+8.0*(1.0-clamp(dot(ray,sun),0.0,1.0)));
    let sunlight=cloudBox.w*(1.0-.67*weather.x)*forward;
    let airLight=sky*(.91+.09*cloudBox.w)+warm*vec3f(.28,.25,.20)*sunlight;
    let localStep=velocity*stride;
    let vaporBase=(eye.xz+sight.xz*begin-drift*.63)/104.;
    let vaporStep=sight.xz*(stride/104.);
    // Sum optical depth across unlit air. The complete run has exactly
    // one exponential, even as the water content varies between samples.
    // Lamps and changing roof coverage retain per-sample transmittance.
    var depth=0.;
    var pending=false;
    for(var i=0;i<steps;i++){
      let local=localBegin+localStep*(f32(i)+.5);
      if(any(local<=vec3f(0.0))||any(local>=vec3f(1.0))){continue;}
      let coord=clamp(local*mistScale,halfTexel,mistScale-halfTexel);
      let aerosol=textureSampleLevel(mist,mistFilter,coord,0.0);
      if(aerosol.b>.49){break;}
      if(aerosol.r<.001){continue;}
      let fade=1.0-smoothstep(.35,.5,max(abs(local.x-.5),abs(local.z-.5)));
      let streak=vaporBase+vaporStep*(f32(i)+.5);
      let vapor=textureSampleLevel(waterMap,waterSampler,streak,0.0).a;
      let extinction=aerosol.r*fade*(.00081+.00208*vapor);
      let delta=extinction*segmentLength;
      let lamps=aerosol.g*weather.y;
      if(lamps==0. && aerosol.a>=.99999){
        depth+=delta;
        pending=true;
        continue;
      }
      if(pending){transmission=exp(-depth);pending=false;}
      depth+=delta;
      let after=exp(-depth);
      let correction=airLight*(aerosol.a-1.)+vec3f(1.0,.90,.72)*lamps*29.0;
      radiance+=(transmission-after)*correction;
      transmission=after;
    }
    if(pending){transmission=exp(-depth);}
    radiance+=airLight*(1.-transmission);
  }
  let opacity=1.0-transmission;
  return vec4f(radiance/max(.0001,opacity),opacity);
}
`)

export function weatherDraw(fields:any,scene:T.Scene,bank:ReturnType<typeof cloudBank>){
  const {cloudSize,mistSize}=fields
  // In clear daylight only the negative span (sky) is emitted. Reuse the
  // cloud binding for the unused sampler instead of allocating a dummy volume.
  const cloud=texture3D(fields.cloud),mist=fields.mist?texture3D(fields.mist):cloud
  const cloudScale=uniform(new T.Vector3()),mistScale=uniform(new T.Vector3())
  const localBox=uniform(new T.Vector4()),cloudBox=uniform(new T.Vector4())
  const weather=uniform(new T.Vector4()),drift=uniform(bank.drift),blend=uniform(0)
  const water=texture(bank.texture),deck=uniform(bank.deck)
  const direction=uniform(bank.direction),sky=uniform(bank.horizon)
  const warm=uniform(bank.sunlight),cool=uniform(bank.ambient),mirror=uniform(new T.Vector4(0,1,0,0))
  const geometry=new T.BufferGeometry(),xyz:number[]=[],ranges:number[]=[],indices:number[]=[]
  for(const [a,b] of [[-1,0],[26,53],[11,26],[4,11],[.52,4]]){
    if(a>=0&&!fields.mist)break
    const offset=xyz.length/3
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      xyz.push(x,y,(a+b)*.5);ranges.push(a,b)
    }
    indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('weatherRange',new T.Float32BufferAttribute(ranges,2))
  geometry.setIndex(indices)
  const material=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,depthTest:true})
  material.fog=false
  const extent=attribute('weatherRange','vec2')
  const screen=weatherBounds(positionGeometry.xy,extent,cameraWorldMatrix,cameraProjectionMatrixInverse,localBox,weather.w,mirror)
  const viewRay=cameraProjectionMatrixInverse.mul(vec4(screen,1,1))
  const axis=viewRay.xyz.div(viewRay.z.negate())
  const distant=positionGeometry.z.lessThan(0)
  const plane=distant.select(cameraFar,positionGeometry.z)
  const projection=cameraProjectionMatrix.mul(vec4(axis.mul(plane),1))
  // The oblique mirror can put a slice midpoint underground while its far
  // half is above the road. Keep those rays through near-plane clipping.
  // The fragment integration starts at their exact road intersection.
  const depth=projection.z.div(projection.w)
  material.vertexNode=vec4(screen,distant.select(1,mirror.w.greaterThan(0).select(depth.max(0),depth)),1)
  const sight=varying(cameraWorldMatrix.mul(vec4(axis,0)).xyz)
  const span=varying(extent)
  material.fragmentNode=integrate(cloud,sampler(cloud),mist,sampler(mist),water,sampler(water),deck,cameraPosition,sight,span,
    cloudScale,mistScale,localBox,cloudBox,weather,direction,sky,drift,warm,cool,mirror,blend)
  const mesh=new T.Mesh(geometry,material)
  mesh.name='WebGPU volumetric weather'
  mesh.userData.volumetricWeather=true
  mesh.frustumCulled=false;mesh.renderOrder=-30
  let prepare:(()=>void)|undefined
  mesh.onBeforeRender=(renderer,_,camera)=>{
    if(prepare&&!(renderer as any)._compilationPromises){prepare();prepare=undefined}
    const info=camera.userData
    if(info.wetMirror){
      const n=info.wetMirrorNormal
      mirror.value.set(n?.x??0,n?.y??1,n?.z??0,info.wetMirrorHeight??0)
    }else mirror.value.set(0,1,0,renderer.getRenderTarget()?.texture?.isCubeTexture?-1:0)
  }
  scene.add(mesh)
  return {cloudBox,weather,blend,prepare(callback:()=>void){prepare=callback},update(data:Float32Array){
    cloudScale.value.set((data[0]-1)/cloudSize[0],(data[1]-1)/cloudSize[1],(data[2]-1)/cloudSize[2])
    mistScale.value.set(data[3]/mistSize[0],data[14]/mistSize[1],data[3]/mistSize[2])
    localBox.value.fromArray(data,4)
  },dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}}
}

