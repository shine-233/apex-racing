import * as T from 'three'

// Three samples 201 points to build the arc-length table even on a tiny
// guide. Cache the open centripetal cubic coefficients per control interval,
// preserving the same parameterisation, repeated-point handling and lengths.
function polynomial(values,start,a,b,c,d,u,v,w){
  const left=((b-a)/u-(c-a)/(u+v)+(c-b)/v)*v
  const right=((c-b)/v-(d-b)/(v+w)+(d-c)/w)*v
  values[start]=b
  values[start+1]=left
  values[start+2]=-3*b+3*c-2*left-right
  values[start+3]=2*b-2*c+left+right
}
function primeLength(path){
  if(!path.isCatmullRomCurve3||path.closed||path.curveType!=='centripetal'||path.cacheArcLengths)return
  const points=path.points,segments=points.length-1,n=path.arcLengthDivisions
  if(segments<2||segments>n/2)return
  let interval=-1,x=0,y=0,z=0
  const coeff=new Float64Array(12),lengths=new Float64Array(n+1),end=new T.Vector3()
  for(let i=0;i<=n;i++){
    const at=(i/n)*segments,section=Math.min(segments-1,Math.floor(at))
    if(section!==interval){
      interval=section
      const b=points[section],c=points[section+1]
      const a=points[section-1]??end.subVectors(b,c).add(b)
      const d=points[section+2]??end.subVectors(c,b).add(c)
      let u=a.distanceToSquared(b)**.25,v=b.distanceToSquared(c)**.25,w=c.distanceToSquared(d)**.25
      if(v<1e-4)v=1
      if(u<1e-4)u=v
      if(w<1e-4)w=v
      polynomial(coeff,0,a.x,b.x,c.x,d.x,u,v,w)
      polynomial(coeff,4,a.y,b.y,c.y,d.y,u,v,w)
      polynomial(coeff,8,a.z,b.z,c.z,d.z,u,v,w)
    }
    const t=at-section,s=t*t,q=s*t
    const east=coeff[0]+coeff[1]*t+coeff[2]*s+coeff[3]*q
    const up=coeff[4]+coeff[5]*t+coeff[6]*s+coeff[7]*q
    const south=coeff[8]+coeff[9]*t+coeff[10]*s+coeff[11]*q
    if(i)lengths[i]=lengths[i-1]+Math.sqrt((east-x)**2+(up-y)**2+(south-z)**2)
    x=east;y=up;z=south
  }
  path.cacheArcLengths=lengths
  path.needsUpdate=false
}


// Trim and light guides keep their original radial profile, frame transport,
// ends and path. Skip only rings on nearly straight runs. The span cap keeps
// control points close enough for the localised body damage displacement.
function retainedRings(path,count,radius,normals,binormals){
  const points=new Array(count+1),keep=[0]
  for(let i=0;i<=count;i++)points[i]=path.getPointAt(i/count)
  const p=new T.Vector3(),n=new T.Vector3(),b=new T.Vector3()
  let start=0
  for(let end=2;end<=count;end++){
    const length=end-start
    let split=length>10||points[start].distanceToSquared(points[end])>.042**2||
      normals[start].dot(normals[end])<.994||binormals[start].dot(binormals[end])<.994
    for(let i=start+1;!split&&i<end;i++){
      const t=(i-start)/length
      const center=p.lerpVectors(points[start],points[end],t).distanceTo(points[i])
      // For every ring vertex cos²+sin²=1, so the combined frame error
      // bounds its normal error regardless of the radial segment count.
      const offset=Math.sqrt(n.lerpVectors(normals[start],normals[end],t).distanceToSquared(normals[i])+
        b.lerpVectors(binormals[start],binormals[end],t).distanceToSquared(binormals[i]))
      split=offset>.008||center+radius*offset>.0002
    }
    if(split){start=end-1;keep.push(start)}
  }
  keep.push(count)
  return {points,keep}
}

export function bodyTube(path,count,radius,radialSegments){
  primeLength(path)
  if(count<3||radialSegments===4)return new T.TubeGeometry(path,count,radius,radialSegments)
  const {normals,binormals,tangents}=path.computeFrenetFrames(count,false)
  const {keep,points}=retainedRings(path,count,radius,normals,binormals)
  const segments=keep.length-1,stride=radialSegments+1,size=stride*keep.length
  const position=new Float32Array(size*3),normal=new Float32Array(size*3)
  const uv=new Float32Array(size*2)
  const index=size>65535?new Uint32Array(segments*radialSegments*6):new Uint16Array(segments*radialSegments*6)
  const direction=new T.Vector3(),vertex=new T.Vector3()
  let cursor=0
  for(let column=0;column<=radialSegments;column++){
    const angle=column/radialSegments*Math.PI*2,cos=-Math.cos(angle),sin=Math.sin(angle)
    for(let ring=0;ring<=segments;ring++){
      const row=keep[ring],offset=ring*stride+column
      uv[offset*2]=row/count;uv[offset*2+1]=column/radialSegments
      direction.copy(normals[row]).multiplyScalar(cos).addScaledVector(binormals[row],sin).normalize()
      direction.toArray(normal,offset*3)
      vertex.copy(points[row]).addScaledVector(direction,radius).toArray(position,offset*3)
    }
  }
  for(let ring=0;ring<segments;ring++)for(let col=0;col<radialSegments;col++){
    const a=ring*stride+col,b=a+stride
    index[cursor++]=a;index[cursor++]=b;index[cursor++]=a+1
    index[cursor++]=b;index[cursor++]=b+1;index[cursor++]=a+1
  }
  // Cockpit hood batches require the same UV channel as stock TubeGeometry.
  const geometry=new T.BufferGeometry()
  geometry.type='TubeGeometry'
  geometry.parameters={path,tubularSegments:segments,radius,radialSegments,closed:false}
  // The driver's gloves reuse the tube's end frame to close the fingertips.
  geometry.normals=keep.map(i=>normals[i])
  geometry.binormals=keep.map(i=>binormals[i])
  geometry.tangents=keep.map(i=>tangents[i])
  geometry.setIndex(new T.BufferAttribute(index,1))
  geometry.setAttribute('position',new T.BufferAttribute(position,3))
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3))
  return geometry
}

