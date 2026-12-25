import {Vector4} from 'three'
import {coveredSection,shelter} from './weather-cover.js'

// Update the portal planes only when the nearby span changes. A stationary
// camera can see both sides of a portal, even if the player is fully inside.
export function rainCover(bridgeFrame){
  const start=new Vector4(0,0,0,0),end=new Vector4(0,0,0,0),roof=new Vector4(0,0,0,0)
  let current=null
  function update(path,progress,side){
    if(!path?.track||!Number.isFinite(progress)){
      current=null;start.set(0,0,0,0)
      return 1
    }
    if(!path.get||!(path.step>0)||!bridgeFrame){
      current=null;start.set(0,0,0,0)
      return 1-shelter(path.track,progress,side)
    }
    const span=coveredSection(path.track,progress)
    if(current!==span){
      current=span
      bridgeFrame(path,span,start,end,roof)
      const id=path.track.id
      roof.x=id==='MC'?1:id==='JP'&&span?.[1]===24?2:id==='FR'?3:0
      roof.y=id==='SG'?.605:id==='US2'?.88:0
    }
    return 1
  }
  return {start,end,roof,update}
}

export const rainCoverWGSL=`
fn wetExposure(point:vec3f,wind:vec3f,start:vec4f,end:vec4f,roof:vec4f)->f32{
  if(dot(start.zw,start.zw)<.5){return 1.;}
  let slope=wind.xz/wind.y;
  let across=vec2f(-start.w,start.z);
  var rise=roof.z-point.y;
  if(roof.x==1.){
    rise=7.74;
  }else if(roof.w<=0.){
    let entry=dot(point.xz-start.xy,start.zw);
    let remaining=dot(end.xy-point.xz,end.zw);
    return 1.-smoothstep(-.85,.85,min(entry,remaining));
  }else if(roof.x==2.){
    let grade=end.z;
    let upper=roof.z+grade*dot(point.xz-end.xy,across);
    rise=(upper-point.y)/max(.1,1.-grade*dot(slope,across));
  }else if(roof.x==3.){
    // Intersect the slanted rain trajectory with the cylindrical arch.
    let base=vec2f(dot(point.xz-start.xy,across),point.y-roof.z);
    let ray=vec2f(dot(slope,across),1.);
    let speed=dot(ray,ray);
    let along=dot(base,ray);
    let disc=along*along-speed*(dot(base,base)-roof.w*roof.w);
    if(disc<=0.){return 1.;}
    rise=(sqrt(disc)-along)/speed;
  }
  if(rise<=0.){return 1.;}
  let impact=point.xz+slope*rise;
  let entry=dot(impact-start.xy,start.zw);
  let remaining=select(dot(end.xy-impact,end.zw),2.*end.w-entry,roof.x==2.);
  var margin=min(entry,remaining);
  if(roof.x==1.){return 1.-smoothstep(-1.,4.,margin);}
  let span=select(roof.w,roof.w*${Math.sin(Math.PI*12/35)},roof.x==3.);
  margin=min(margin,span-abs(dot(impact-start.xy,across)));
  if(roof.y>0.){margin=min(margin,.5*abs(entry-remaining)-roof.y);}
  return 1.-smoothstep(-.85,.85,margin);
}
`
