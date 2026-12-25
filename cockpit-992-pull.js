import {BufferGeometry,Float32BufferAttribute} from 'three'

// Local millimetres. Keep the outer crown and both mounting centres fixed.
// The fabric sags slightly between the clamps. The cast lever rises instead.
function point(t,v,rs,depth=0){
  const bow=Math.sin(t*Math.PI)
  return [112*t-56,v*(rs?9.5:7)+(rs?-7:3)*bow,13+(rs?28:21)*bow-2*v*v+depth]
}

function surface(points,uv,indices){
  const mesh=new BufferGeometry()
  mesh.setAttribute('position',new Float32BufferAttribute(points,3))
  mesh.setAttribute('uv',new Float32BufferAttribute(uv,2))
  mesh.setIndex(indices)
  mesh.scale(.001,.001,.001)
  mesh.computeVertexNormals()
  return mesh
}

export function doorPull992(rs){
  // From the lower edge across the face, around the lip and back underneath.
  // A rolled lip keeps the edge visible at grazing angles with front faces only.
  const profile=[[-.94,0],[-.72,0],[-.43,0],[0,0],[.43,0],[.72,0],[.94,0],
    [1,.17],[1,.76],[.94,1],[.72,1],[.43,1],[0,1],[-.43,1],[-.72,1],[-.94,1],[-1,.76],[-1,.17]]
  const n=profile.length,steps=30,points=[],uv=[],indices=[]
  for(let i=0;i<=steps;i++){
    const t=i/steps,bow=Math.sin(t*Math.PI)
    for(let j=0;j<n;j++){
      const [v,d]=profile[j]
      const thickness=rs?2.4-.6*bow:3.8+3.4*bow*(1-v*v)
      points.push(...point(t,v,rs,-d*thickness))
      uv.push(t*(rs?2:1),(v+1)*(rs?.175:.5))
      if(!i)continue
      const a=n*(i-1)+j,b=n*(i-1)+(j+1)%n
      indices.push(a,a+n,b,b,a+n,b+n)
    }
  }
  // Cap in strips so the triangles follow the concave back of the strap.
  // Separate vertices preserve the hard edge inside the retaining pads.
  for(const end of [0,1]){
    const base=points.length/3
    for(let i=0;i<n;i++){
      const j=(i+n-1)%n,offset=(end*steps*n+j)*3
      points.push(points[offset],points[offset+1],points[offset+2])
      uv.push((profile[j][0]+1)/2,profile[j][1])
    }
    for(let j=0;j<n/2-1;j++){
      const a=base+j,b=base+n-1-j
      if(end)indices.push(a,b,a+1,b,b-1,a+1)
      else indices.push(a,a+1,b,b,a+1,b-1)
    }
  }
  return surface(points,uv,indices)
}

// A short raised ridge per stitch. The lever uses continuous bevel highlights.
export function pullEdges992(rs){
  const points=[],indices=[],uv=[]
  const count=rs?22:30
  for(const side of [-1,1]){
    for(let i=0;i<count;i++){
      const start=points.length/3
      for(const s of (rs?[.09,.87]:[0,1])){
        const t=.044+.912*(i+s)/count
        for(const k of [-1,0,1]){
          const v=side*.809+k*(rs?.044:.064)
          points.push(...point(t,v,rs,k?.015:rs?.54:.32))
          uv.push(t,(k+1)/2)
        }
      }
      for(const a of [start,start+1])indices.push(a,a+3,a+1,a+1,a+3,a+4)
    }
  }
  return surface(points,uv,indices)
}
