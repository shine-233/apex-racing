import {attribute,diffuseColor,sampler,texture,uniform,uv,vec2,wgslFn} from 'three/tsl'

// Explicit LOD is safe inside the divergent range test. The same sample
// supplies ambient occlusion and the diffuse return after the water film.
const samplePavement=wgslFn(`fn driveGround(point:vec2f,frame:vec4f,inset:vec2f,field:texture_2d<f32>,fieldSampler:sampler)->vec4f{
  let delta=point.y-frame.y;
  let gap=(delta-frame.x*floor(delta/frame.x+.5))*frame.z;
  if(frame.w<=0. || abs(gap)>=.5){return vec4f(0.);}
  let xy=vec2f(.5)+vec2f(point.x-.5,gap)*inset;
  return textureSampleLevel(field,fieldSampler,xy,0.)*(frame.w*(1.-smoothstep(.27,.5,abs(gap))));
}`)

export function applyDriveIrradiance(material,{texture:field,frame,columns,rows,wet},station){
  const map=texture(field),inset=vec2(1-1/columns,1-1/rows)
  let light=samplePavement(vec2(uv().x,station),uniform(frame),inset,map,sampler(map))
  // Wet pavement already integrates the analytic roof solid angle.
  if(wet)light=light.mul(attribute('pavementGradient','vec4').w.mul(.84).oneMinus())
  const gain=light.a.oneMinus(),returned=diffuseColor.rgb.mul(light.rgb)
  material.aoNode=material.aoNode?material.aoNode.mul(gain):gain
  material.emissiveNode=material.emissiveNode?material.emissiveNode.add(returned):returned
}
