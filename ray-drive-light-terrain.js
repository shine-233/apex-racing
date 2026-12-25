// Reuse small private staging arrays. Adjacent tiles usually share their
// attributes, so a border vertex is decoded and transferred just once.
const limit=2400,reach=55
let scratch
function staging(){
  return scratch??={vertices:new Float32Array(9*limit),colors:new Float32Array(9*limit),
    indices:new Uint16Array(3*limit),mapping:new Map()}
}

// Terrain tiles share full-circuit attributes. Restrict the transfer to
// indices of nearby triangles, independent of camera frustum/LOD visibility.
// The inner road, concrete shoulders and kerbs already have their own tree.
export function appendDriveTerrain(tiles,center,parts,transfers){
  if(!tiles?.length)return 0
  const nearby=[]
  const {x,y,z}=center
  for(const geometry of tiles){
    const box=geometry.boundingBox
    if(!box||box.max.y<y-4||!geometry.index)continue
    const dx=Math.max(0,box.min.x-x,x-box.max.x),dz=Math.max(0,box.min.z-z,z-box.max.z)
    const dy=Math.max(0,box.min.y-y,y-box.max.y),distance=dx*dx+dy*dy+dz*dz
    if(distance<reach*reach)nearby.push({geometry,distance})
  }
  if(!nearby.length)return 0
  nearby.sort((a,b)=>a.distance-b.distance)
  const {vertices,indices,colors,mapping}=staging()
  let total=0,used=0,p,color
  function copy(i,at){
    let index=mapping.get(i)
    if(index===undefined){
      index=used/3;mapping.set(i,index)
      vertices[used]=p.getX(i)-x;vertices[used+1]=p.getY(i)-y;vertices[used+2]=p.getZ(i)-z
      colors[used]=color.getX(i);colors[used+1]=color.getY(i);colors[used+2]=color.getZ(i)
      used+=3
    }
    indices[at]=index
  }
  for(const {geometry} of nearby){
    const {attributes,index}=geometry,faces=index.array
    if(attributes.position!==p||attributes.color!==color){
      p=attributes.position;color=attributes.color;mapping.clear()
    }
    if(p?.itemSize!==3||color?.itemSize!==3||p.count!==color.count)continue
    for(let j=0;j+2<faces.length&&total<limit;j+=3){
      const a=faces[j],b=faces[j+1],c=faces[j+2]
      const ax=p.getX(a)-x,bx=p.getX(b)-x,cx=p.getX(c)-x
      if(Math.min(ax,bx,cx)>reach||Math.max(ax,bx,cx)<-reach)continue
      const az=p.getZ(a)-z,bz=p.getZ(b)-z,cz=p.getZ(c)-z
      if(Math.min(az,bz,cz)>reach||Math.max(az,bz,cz)<-reach)continue
      if(Math.max(p.getY(a),p.getY(b),p.getY(c))<y-4)continue
      copy(a,total*3);copy(b,total*3+1);copy(c,total*3+2);total++
    }
    if(total===limit)break
  }
  if(total){
    const part={vertices:vertices.slice(0,used),indices:indices.slice(0,total*3),vertexColors:colors.slice(0,used),tint:[1,1,1]}
    transfers.push(part.vertices.buffer,part.indices.buffer,part.vertexColors.buffer)
    parts.push(part)
  }
  return total
}
