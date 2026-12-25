import {MathUtils,Vector4} from 'three'

// This is the water bank already sampled by the sky, not a second shadow
// map. The CPU, WebGL and WebGPU use the same projection and optical depth.
export const cloudPeriod=1920
const fields=new WeakMap()

export function bindCloudField(scene,texture,waterAt){
  const uv=new Vector4(),optics=new Vector4(0,0,0,0),eye=new Vector4()
  const uniforms={cloudBankMap:{value:texture},cloudUV:{value:uv},cloudOptics:{value:optics},cloudEye:{value:eye}}
  const field={texture,uv,optics,eye,uniforms,waterAt,height:0}
  fields.set(scene,field)
  return {update(deck,sun,drift,x,y,z,transmission){
    const sy=Math.max(.032,sun.y),sx=sun.x/sy,sz=sun.z/sy
    uv.set((deck.x*sx-drift.x)/cloudPeriod,(deck.x*sz-drift.y)/cloudPeriod,-sx/cloudPeriod,-sz/cloudPeriod)
    optics.set(deck.y,deck.w,deck.z*(.96-.35*deck.w)/(.62+Math.max(0,sun.y)),
      (.54-.31*deck.w)*MathUtils.smoothstep(sun.y,.032,.18))
    eye.set(x,z,transmission,deck.x)
    field.height=y
  },dispose(){
    optics.z=0
    if(fields.get(scene)===field)fields.delete(scene)
  }}
}

// An absolute, instantaneous transmittance for particles with their own light
// response. World Y defaults to the player's elevation, including hill tracks.
export function sampleCloudLight(scene,x,z,y){
  const field=fields.get(scene)
  if(!field||!Number.isFinite(x)||!Number.isFinite(z))return 1
  const {uv,optics,eye,waterAt}=field
  if(!Number.isFinite(y))y=field.height
  if(optics.z<=0||y>=eye.w)return 1
  const mass=waterAt(x+cloudPeriod*(uv.x+uv.z*y),z+cloudPeriod*(uv.y+uv.w*y),optics.y)
  const depth=MathUtils.smoothstep(mass,optics.x-.06,optics.x+.17)*optics.z
  return 1-optics.w*(1-Math.exp(-depth))
}

// Direct light has already been shaded at the car. Apply only the relative
// change to distant surfaces, fading towards unity near the car and above
// the cloud base. r170 only declares filtering samplers in the fragment
// stage. In the WebGPU vertex stage use four loads with the same half-texel
// origin and repeat addressing as the CPU and WebGL linear filter.
function shadeSource(native){
  const f=native?'let':'float',v2=native?'let':'vec2'
  const signature=native
    ?'fn cloudShade(p:vec3f,cloudBankMap:texture_2d<f32>,cloudUV:vec4f,cloudOptics:vec4f,cloudEye:vec4f)->f32'
    :'uniform sampler2D cloudBankMap; uniform vec4 cloudUV,cloudOptics,cloudEye; float cloudShade(vec3 p)'
  const tap=native?`
    let size=vec2i(textureDimensions(cloudBankMap,0));
    let pixel=fract(uv)*vec2f(size)-.5;
    let origin=vec2i(floor(pixel));
    let lo=(origin+size)%size;
    let hi=(origin+vec2i(1))%size;
    let phase=fract(pixel);
    let a=textureLoad(cloudBankMap,lo,0).rg;
    let b=textureLoad(cloudBankMap,vec2i(hi.x,lo.y),0).rg;
    let c=textureLoad(cloudBankMap,vec2i(lo.x,hi.y),0).rg;
    let d=textureLoad(cloudBankMap,hi,0).rg;
    let wetness=mix(mix(a,b,phase.x),mix(c,d,phase.x),phase.y);`
    :'vec2 wetness=textureLod(cloudBankMap,uv,0.).rg;'
  return `${signature}{
    if(cloudOptics.z<=0. || p.y>=cloudEye.w){return 1.;}
    ${v2} relative=p.xz-cloudEye.xy;
    ${f} fade=smoothstep(100.,2704.,dot(relative,relative))*(1.-smoothstep(cloudEye.w-18.,cloudEye.w,p.y));
    if(fade<=.0001){return 1.;}
    ${v2} uv=p.xz/${cloudPeriod}.+cloudUV.xy+cloudUV.zw*p.y;
    ${tap}
    ${f} mass=mix(wetness.r,wetness.g,cloudOptics.y);
    ${f} depth=smoothstep(cloudOptics.x-.06,cloudOptics.x+.17,mass)*cloudOptics.z;
    ${f} solar=1.-cloudOptics.w*(1.-exp(-depth));
    return 1.+fade*clamp(solar/max(.5,cloudEye.z)-1.,-.20,.22);
  }`
}
export const cloudShadeGLSL=shadeSource(false)
const cloudShadeWGSL=shadeSource(true)
const empty={cloudBankMap:{value:null},cloudUV:{value:new Vector4()},cloudOptics:{value:new Vector4(0,0,0,0)},cloudEye:{value:new Vector4()}}
export function cloudShadeUniforms(scene){return fields.get(scene)?.uniforms??empty}

// Accept TSL from the native material factory. CPU-only scene tools and the
// WebGL renderer never load WebGPU just to sample a cloud.
export function cloudShadeNode(scene,tsl,worldPos){
  const field=fields.get(scene)
  if(!field)return tsl.float(1)
  if(!field.nodes){
    const map=tsl.texture(field.texture)
    field.nodes={sample:tsl.wgslFn(cloudShadeWGSL),args:[map,
      tsl.uniform(field.uv),tsl.uniform(field.optics),tsl.uniform(field.eye)]}
  }
  return field.nodes.sample(worldPos,...field.nodes.args)
}
