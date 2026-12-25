import {Matrix4,Vector3,Vector4} from 'three'

// Three columns of vertical rays intersect the current paint and glass
// triangles at sixteen longitudinal stations. Reconstruct only the crown
// between the shoulders. The existing analytic sides, arches, tyres, floor
// and wing still control the silhouette. CPU work is per mesh revision.
const rows=16,shoulder=.31
const unit=new Matrix4()
const a=new Vector3(),b=new Vector3(),c=new Vector3()
const samples=new Float64Array(rows*3)
export const crownVectors=()=>Array.from({length:4},()=>new Vector4(0,0,0,0))

export function fitCrown(hull){
  const result=crownVectors()
  const {low,high}=hull
  const height=high.y-low.y,length=high.z-low.z,width=high.x-low.x
  if(!(height>.3 && length>1 && width>.6))return result
  const center=.5*(low.x+high.x),reach=shoulder*width
  const dz=length/rows,first=low.z+.5*dz
  const minHeight=low.y+.12*height
  samples.fill(-Infinity)
  for(const mesh of hull.meshes){
    const {geometry,matrix}=mesh,position=geometry.attributes.position,indices=geometry.index?.array
    const count=indices?.length??position.count
    const flat=position.itemSize===3&&!position.isInterleavedBufferAttribute&&!position.normalized
    const identity=flat&&matrix.equals(unit)
    const array=position.array
    for(let face=0;face+2<count;face+=3){
      const i=indices?indices[face]:face,j=indices?indices[face+1]:face+1,k=indices?indices[face+2]:face+2
      if(identity){
        a.fromArray(array,3*i);b.fromArray(array,3*j);c.fromArray(array,3*k)
      }else{
        a.fromBufferAttribute(position,i).applyMatrix4(matrix)
        b.fromBufferAttribute(position,j).applyMatrix4(matrix)
        c.fromBufferAttribute(position,k).applyMatrix4(matrix)
      }
      if(Math.max(a.y,b.y,c.y)<minHeight)continue
      const from=Math.max(0,Math.ceil((Math.min(a.x,b.x,c.x)-center)/reach+.999999))
      const to=Math.min(2,Math.floor((Math.max(a.x,b.x,c.x)-center)/reach+1.000001))
      if(from>to)continue
      const near=Math.max(0,Math.ceil((Math.min(a.z,b.z,c.z)-first)/dz-.000001))
      const far=Math.min(rows-1,Math.floor((Math.max(a.z,b.z,c.z)-first)/dz+.000001))
      if(near>far)continue
      const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z
      const det=bx*cz-bz*cx
      if(Math.abs(det)<1e-12)continue
      for(let column=from;column<=to;column++){
        const dx=center+(column-1)*reach-a.x
        for(let row=near;row<=far;row++){
          const index=row*3+column
          const z=first+dz*row-a.z
          const u=(dx*cz-z*cx)/det,v=(bx*z-bz*dx)/det
          if(u<-.000001||v<-.000001||u+v>1.000001)continue
          const y=a.y+(b.y-a.y)*u+(c.y-a.y)*v
          if(y>samples[index])samples[index]=y
        }
      }
    }
  }
  // Each 24-bit integer fits exactly in float32. An invalid section is 0,
  // not a zero-height roof over a cockpit or a hole in a damaged panel.
  const encode=y=>1+Math.max(0,Math.min(254,Math.round(254*(y-low.y)/height)))
  for(let row=0;row<rows;row++){
    const i=3*row,left=samples[i],middle=samples[i+1],right=samples[i+2]
    if(Math.min(left,middle,right)<minHeight)continue
    const word=encode(left)+256*encode(middle)+65536*encode(right)
    result[row>>2].setComponent(row&3,word)
  }
  return result
}

// Intersect two facets of a single half-strip. u runs from the centreline
// to a shoulder, v from the lower station to the higher one. Express the
// two planes by their height gradients, then use barycentric containment.
export const crownGLSL=`
    vec3 crownRow(int row,vec4 a,vec4 b,vec4 c,vec4 d,vec2 rangeY){
      vec4 group=row<8?(row<4?a:b):(row<12?c:d);
      float bits=group[row%4];
      if(bits<.5)return vec3(-1.e4);
      vec3 height=mod(floor(bits/vec3(1.,256.,65536.)),256.);
      return rangeY.x+(height-1.)*rangeY.y;
    }
    float crownFaces(vec3 point,vec3 rate,vec3 first,vec3 last,float side,float limit){
      vec2 uv=vec2(point.x*side,point.z),slope=vec2(rate.x*side,rate.z);
      vec2 edge=side>0.?vec2(first.z,last.z):vec2(first.x,last.x);
      vec2 planeA=vec2(edge.x-first.y,last.y-first.y);
      vec2 planeB=vec2(edge.y-last.y,edge.y-edge.x);
      vec2 surface=vec2(first.y+dot(planeA,uv),edge.y+dot(planeB,uv-1.));
      vec2 approach=vec2(dot(planeA,slope),dot(planeB,slope))-rate.y;
      vec2 times=(point.y-surface)/max(approach,vec2(.00001));
      vec2 a=uv+times.x*slope,b=uv+times.y*slope;
      if(approach.x>.00001&&times.x>0.&&min(a.x,a.y)>=-.0001&&a.x+a.y<=1.0001)limit=min(limit,times.x);
      if(approach.y>.00001&&times.y>0.&&max(b.x,b.y)<=1.0001&&b.x+b.y>=.9999)limit=min(limit,times.y);
      return limit;
    }
    float crownEntry(vec3 origin,vec3 velocity,vec2 span,vec3 low,vec3 high,
        vec4 a,vec4 b,vec4 c,vec4 d,float pressure){
      vec3 p=origin+velocity*span.x,extent=high-low;
      if(pressure>=1.5||span.x>=5.8||p.y<=low.y+.25*extent.y||min(extent.x,extent.z)<.1)return span.x;
      vec3 scale=vec3(1./(${shoulder}*extent.x),1.,${rows}./extent.z);
      p=(p-vec3(.5*(low.x+high.x),0.,low.z))*scale-vec3(0.,0.,.5);
      if(abs(p.x)>=1.||p.z<0.||p.z>=${rows-1}.)return span.x;
      vec3 v=velocity*scale;
      int index=int(p.z),stepZ=v.z<0.?-1:1;
      vec2 rangeY=vec2(low.y,extent.y/254.);
      vec3 first=crownRow(index,a,b,c,d,rangeY);
      vec3 last=crownRow(index+1,a,b,c,d,rangeY);
      if(first.y< -999.||last.y< -999.)return span.x;
      vec2 edge=p.x>=0.?vec2(first.z,last.z):vec2(first.x,last.x);
      float x=abs(p.x),z=fract(p.z);
      float surface=x+z<=1.?first.y*(1.-x-z)+edge.x*x+last.y*z:
        edge.y*(x+z-1.)+edge.x*(1.-z)+last.y*(1.-x);
      float gap=p.y-surface;
      if(gap<=.003)return span.x;
      float end=min(1.35,span.y-span.x),hit=end;
      bool crossCenter=p.x*(p.x+end*v.x)<=0.;
      float side=p.x>=0.?1.:-1.;
      for(int cell=0;cell<4;cell++){
        vec3 point=p-vec3(0.,0.,float(index));
        hit=crownFaces(point,v,first,last,side,hit);
        if(crossCenter)hit=crownFaces(point,v,first,last,-side,hit);
        if(hit<end||abs(v.z)<.00001||cell==3)break;
        index+=stepZ;
        if(index<0||index>=${rows-1}||(v.z>0.&&p.z+v.z*end<float(index))||(v.z<0.&&p.z+v.z*end>float(index+1)))break;
        if(stepZ>0){first=last;last=crownRow(index+1,a,b,c,d,rangeY);}
        else{last=first;first=crownRow(index,a,b,c,d,rangeY);}
        if(first.y< -999.||last.y< -999.)break;
      }
      if(hit>=end)return span.x;
      float border=max(abs(p.x),abs(p.x+hit*v.x));
      float confidence=(1.-smoothstep(.72,1.,border))*(1.-smoothstep(3.8,5.8,span.x));
      confidence*=smoothstep(.003,.028,gap)*(1.-smoothstep(.5,1.5,pressure))*(1.-smoothstep(1.,1.35,hit));
      return span.x+hit*confidence;
    }
`

export const crownWGSL=`
fn wetCrownRow(slot:i32,row:i32,rangeY:vec2f)->vec3f{
  let bits=wetPose(slot,21+row/4)[row%4];
  if(bits<.5){return vec3f(-1.e4);}
  let height=floor(bits/vec3f(1.,256.,65536.))%vec3f(256.);
  return rangeY.x+(height-1.)*rangeY.y;
}
fn wetCrownFaces(point:vec3f,rate:vec3f,first:vec3f,last:vec3f,side:f32,limit:f32)->f32{
  let uv=vec2f(point.x*side,point.z);
  let slope=vec2f(rate.x*side,rate.z);
  let edge=select(vec2f(first.x,last.x),vec2f(first.z,last.z),side>0.);
  let planeA=vec2f(edge.x-first.y,last.y-first.y);
  let planeB=vec2f(edge.y-last.y,edge.y-edge.x);
  let surface=vec2f(first.y+dot(planeA,uv),edge.y+dot(planeB,uv-1.));
  let approach=vec2f(dot(planeA,slope),dot(planeB,slope))-rate.y;
  let times=(point.y-surface)/max(approach,vec2f(.00001));
  let a=uv+times.x*slope;
  let b=uv+times.y*slope;
  var hit=limit;
  if(approach.x>.00001 && times.x>0. && min(a.x,a.y)>=-.0001 && a.x+a.y<=1.0001){hit=min(hit,times.x);}
  if(approach.y>.00001 && times.y>0. && max(b.x,b.y)<=1.0001 && b.x+b.y>=.9999){hit=min(hit,times.y);}
  return hit;
}
fn wetCrownEntry(slot:i32,origin:vec3f,velocity:vec3f,span:vec2f,low:vec3f,high:vec3f,pressure:f32)->f32{
  let start=origin+velocity*span.x;
  let extent=high-low;
  if(pressure>=1.5 || span.x>=5.8 || start.y<=low.y+.25*extent.y || min(extent.x,extent.z)<.1){return span.x;}
  let scale=vec3f(1./(${shoulder}*extent.x),1.,${rows}./extent.z);
  let p=(start-vec3f(.5*(low.x+high.x),0.,low.z))*scale-vec3f(0.,0.,.5);
  if(abs(p.x)>=1. || p.z<0. || p.z>=${rows-1}.){return span.x;}
  let v=velocity*scale;
  var index=i32(p.z);
  let stepZ=select(1,-1,v.z<0.);
  let rangeY=vec2f(low.y,extent.y/254.);
  var first=wetCrownRow(slot,index,rangeY);
  var last=wetCrownRow(slot,index+1,rangeY);
  if(first.y< -999. || last.y< -999.){return span.x;}
  let edge=select(vec2f(first.x,last.x),vec2f(first.z,last.z),p.x>=0.);
  let x=abs(p.x);
  let z=fract(p.z);
  let surface=select(edge.y*(x+z-1.)+edge.x*(1.-z)+last.y*(1.-x),
    first.y*(1.-x-z)+edge.x*x+last.y*z,x+z<=1.);
  let gap=p.y-surface;
  if(gap<=.003){return span.x;}
  let end=min(1.35,span.y-span.x);
  var hit=end;
  let crossCenter=p.x*(p.x+end*v.x)<=0.;
  let side=select(-1.,1.,p.x>=0.);
  for(var cell=0;cell<4;cell++){
    let point=p-vec3f(0.,0.,f32(index));
    hit=wetCrownFaces(point,v,first,last,side,hit);
    if(crossCenter){hit=wetCrownFaces(point,v,first,last,-side,hit);}
    if(hit<end || abs(v.z)<.00001 || cell==3){break;}
    index+=stepZ;
    if(index<0 || index>=${rows-1} || (v.z>0. && p.z+v.z*end<f32(index)) || (v.z<0. && p.z+v.z*end>f32(index+1))){break;}
    if(stepZ>0){first=last;last=wetCrownRow(slot,index+1,rangeY);}
    else{last=first;first=wetCrownRow(slot,index,rangeY);}
    if(first.y< -999. || last.y< -999.){break;}
  }
  if(hit>=end){return span.x;}
  let border=max(abs(p.x),abs(p.x+hit*v.x));
  let confidence=(1.-smoothstep(.72,1.,border))*(1.-smoothstep(3.8,5.8,span.x))*
    smoothstep(.003,.028,gap)*(1.-smoothstep(.5,1.5,pressure))*(1.-smoothstep(1.,1.35,hit));
  return span.x+hit*confidence;
}
`
