// The road and apron keep their original unindexed layout. The other
// material batches can contain both ribbons and independent paint faces.
// Reuse a projected corner only by object identity so coincident corners
// on opposite sides of an intentional seam still remain independent.
export function roadBatch(){
  const vertices=[],indices=[],corners=new WeakMap()
  function vertex(point){
    let i=corners.get(point)
    if(i===undefined){
      i=vertices.length/3
      vertices.push(point[0],point[1],point[2])
      corners.set(point,i)
    }
    return i
  }
  function quad(a,b,c,d){
    const i=vertex(a),j=vertex(b),k=vertex(c),l=vertex(d)
    indices.push(i,j,k,j,l,k)
  }
  function triangle(a,b,c){indices.push(vertex(a),vertex(b),vertex(c))}
  function push(...triangle){
    let index=vertices.length/3
    for(let i=0;i<triangle.length;i+=3)indices.push(index++)
    vertices.push(...triangle)
  }
  function finish(parts,transfers,tint){
    if(!indices.length)return
    const count=vertices.length/3,Type=count<=65536?Uint16Array:Uint32Array
    // A sparse group of independent triangle decals gains nothing from
    // indices. Expand a mixed group only when doing so saves space.
    if(indices.length*12<=vertices.length*4+indices.length*Type.BYTES_PER_ELEMENT){
      let data
      if(count===indices.length)data=new Float32Array(vertices)
      else{
        data=new Float32Array(indices.length*3)
        for(let i=0;i<indices.length;i++){
          const j=indices[i]*3
          data[3*i]=vertices[j];data[3*i+1]=vertices[j+1];data[3*i+2]=vertices[j+2]
        }
      }
      transfers.push(data.buffer)
      parts.push({vertices:data,tint})
    }else{
      const part={vertices:new Float32Array(vertices),indices:new Type(indices),tint}
      transfers.push(part.vertices.buffer,part.indices.buffer)
      parts.push(part)
    }
  }
  return {quad,triangle,push,finish}
}

export function roadQuad(list,a,b,c,d){
  if(list.quad)list.quad(a,b,c,d)
  else list.push(...a,...b,...c,...b,...d,...c)
}
