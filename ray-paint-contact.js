import {Vector4} from 'three'

// The local cubemap omits the player, including the player's ground shade.
// Reproject the existing R8 bake at the road hit. This keeps self occlusion
// attached to the car while both captured environments move past it.
export function paintContact(root){
  const patch=root.children.find(child=>child.name==='underbody-occlusion'&&child.material?.contactLift)
  const shape=patch?.geometry?.parameters,map=patch?.material?.map
  if(!map||!(shape?.width>0&&shape.height>0))return null
  const rotation=new Vector4(),size=new Vector4(1/shape.width,1/shape.height,0,0)
  const uniforms={groundMap:{value:map},groundFrame:{value:rotation},groundSize:{value:size},groundLift:{value:patch.material.contactLift}}
  function update(pressure,photo){
    const {x,y,z,w}=root.quaternion
    rotation.set(-x,-y,-z,w)
    size.z=0
    if(photo||pressure>=2||patch.parent!==root||!patch.visible||!patch.material.visible||patch.material.map!==map)return
    patch.material.updateContactLift?.()
    size.z=patch.material.opacity*.82*Math.min(1,2-pressure)
    // The projected shade sits 9 mm above the road plus 4 mm depth bias.
    size.w=patch.position.y-.013
  }
  return {uniforms,update}
}

export const paintContactGLSL=`
#ifdef PAINT_CONTACT
  uniform sampler2D groundMap;
  uniform vec4 groundFrame,groundSize;
  uniform vec3 groundLift;
  float groundVisibility(vec3 offset,vec3 ray,float roughness,float depth,float coverage){
    if(groundSize.z<=0.||depth<=0.||depth>6.||dot(ray,roadNormal)>-.035)return 1.;
    vec3 hit=turnVector(groundFrame,offset+ray*depth);
    vec2 coord=hit.xz*groundSize.xy*vec2(1.,-1.);
    if(any(greaterThanEqual(abs(coord),vec2(.5))))return 1.;
    float rise=dot(groundLift,vec3(coord,1.))-hit.y+groundSize.w;
    float lod=clamp(roughness*roughness*depth*18.+max(0.,rise-.012)*9.,0.,3.);
    float shade=textureLod(groundMap,coord+.5,lod).r;
    return 1.-groundSize.z*shade*coverage*clamp(1.-rise*2.8,.14,1.13);
  }
#endif
`

export const paintContactWGSL=`
fn groundVisibility(offset:vec3f,ray:vec3f,roughness:f32,depth:f32,coverage:f32,normal:vec3f,
    frame:vec4f,scale:vec4f,lift:vec3f,shadeMap:texture_2d<f32>,linearSampler:sampler)->f32{
  if(scale.z<=0.||depth<=0.||depth>6.||dot(ray,normal)>-.035){return 1.;}
  let p=offset+ray*depth;
  let hit=p+2.*cross(frame.xyz,cross(frame.xyz,p)+frame.w*p);
  let coord=hit.xz*scale.xy*vec2f(1.,-1.);
  if(any(abs(coord)>=vec2f(.5))){return 1.;}
  let rise=dot(lift,vec3f(coord,1.))-hit.y+scale.w;
  let lod=clamp(roughness*roughness*depth*18.+max(0.,rise-.012)*9.,0.,3.);
  let shade=textureSampleLevel(shadeMap,linearSampler,coord+.5,lod).r;
  return 1.-scale.z*shade*coverage*clamp(1.-rise*2.8,.14,1.13);
}
`
