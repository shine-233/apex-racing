import {BufferAttribute} from 'three'

// Accumulate face contributions in floating point. Only pack once the final
// normals are unit length, and share the result with any alternate indices.
export function buildCircuitNormals(geometry){
  geometry.computeVertexNormals()
  const source=geometry.attributes.normal.array,packed=new Int16Array(source.length)
  for(let i=0;i<packed.length;i++)packed[i]=Math.round(source[i]*32767)
  geometry.setAttribute('normal',new BufferAttribute(packed,3,true))
}
