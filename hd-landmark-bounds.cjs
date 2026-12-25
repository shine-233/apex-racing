// Offline, on the original Blender GLB. Coordinates below have already been
// converted to glTF metres and Y-up. The live track anchor is applied later.
'use strict'
const {inspectGlb}=require('./hd-contract.cjs')

const identity=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]

// Keep publishing usable without a graphics dependency. glTF stores matrices
// in column-major order and composes local transforms as T * R * S.
function frame(parent,node){
  let local=node.matrix
  if(!local){
    const [x,y,z,w]=node.rotation ?? [0,0,0,1]
    const [sx,sy,sz]=node.scale ?? [1,1,1]
    const [a,b,c]=node.translation ?? [0,0,0]
    local=[
      (1-2*(y*y+z*z))*sx, 2*(x*y+w*z)*sx, 2*(x*z-w*y)*sx, 0,
      2*(x*y-w*z)*sy, (1-2*(x*x+z*z))*sy, 2*(y*z+w*x)*sy, 0,
      2*(x*z+w*y)*sz, 2*(y*z-w*x)*sz, (1-2*(x*x+y*y))*sz, 0,
      a,b,c,1
    ]
  }
  if(local.length!==16 || !local.every(Number.isFinite) || local[3] || local[7] || local[11] || local[15]!==1){
    throw Error('Invalid landmark transform')
  }
  if(parent===identity)return local
  const m=new Array(16)
  for(let c=0;c<16;c+=4)for(let r=0;r<4;r++){
    m[c+r]=parent[r]*local[c]+parent[r+4]*local[c+1]+parent[r+8]*local[c+2]+parent[r+12]*local[c+3]
  }
  return m
}

function landmarkBounds(bytes,json,binaryOffset){
  if(!json){
    let result
    const info={}
    inspectGlb(bytes,'landmark:source',info,(doc,offset)=>{
      if(!info.codecs.length)result=landmarkBounds(bytes,doc,offset)
    })
    return result
  }
  const data=new DataView(bytes.buffer,bytes.byteOffset+binaryOffset,json.buffers[0].byteLength)
  function accessor(index,position){
    const a=json.accessors[index],v=json.bufferViews[a.bufferView]
    const size=position?12:({5121:1,5123:2,5125:4})[a.componentType]
    if(!size || !v || v.buffer!==0 || a.sparse || a.normalized ||
       (position ? a.componentType!==5126 || a.type!=='VEC3' : a.type!=='SCALAR')){
      throw Error('Expected uncompressed Blender landmark geometry')
    }
    const start=a.byteOffset ?? 0,stride=v.byteStride ?? size
    if(!Number.isSafeInteger(a.count) || a.count<1 || !Number.isSafeInteger(start) || start<0 ||
        !Number.isSafeInteger(stride) || stride<size || start+(a.count-1)*stride+size>v.byteLength){
      throw Error('Invalid landmark accessor range')
    }
    return {start:start+(v.byteOffset ?? 0),stride,size,count:a.count}
  }

  // A model may contain several distant structures or share one mesh across
  // several nodes. Skip unused nodes and unreferenced positions, and never
  // depend on the accuracy of POSITION.min/max supplied by an exporter.
  const pieces=[],visited=new Set()
  const stack=json.scenes[0].nodes.map(index=>[index,identity])
  while(stack.length){
    const [index,parent]=stack.pop(),node=json.nodes[index]
    if(!node || visited.has(index))throw Error('Invalid landmark node hierarchy')
    visited.add(index)
    const m=frame(parent,node)
    for(const child of node.children ?? [])stack.push([child,m])
    if(node.mesh===undefined)continue
    if(node.extensions?.EXT_mesh_gpu_instancing)return undefined
    for(const primitive of json.meshes[node.mesh].primitives){
      const pos=accessor(primitive.attributes.POSITION,true)
      let used
      if(primitive.indices!==undefined){
        const indices=accessor(primitive.indices,false)
        used=new Uint8Array(pos.count)
        for(let i=0,t=indices.start;i<indices.count;i++,t+=indices.stride){
          const idx=indices.size===2?data.getUint16(t,true):indices.size===4?data.getUint32(t,true):data.getUint8(t)
          if(idx>=pos.count)throw Error('Invalid landmark index')
          used[idx]=1
        }
      }
      pieces.push({m,pos,used})
    }
  }
  if(!pieces.length)return undefined
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  let center,r2=0
  // Two linear passes and no world-space vertex copy. Compute the horizontal
  // radius from the actual surface, not the unoccupied corners of its box.
  for(let pass=0;pass<2;pass++){
    for(const {m,pos,used} of pieces){
      for(let i=0,t=pos.start;i<pos.count;i++,t+=pos.stride){
        if(used && !used[i])continue
        const x=data.getFloat32(t,true),y=data.getFloat32(t+4,true),z=data.getFloat32(t+8,true)
        const a=m[0]*x+m[4]*y+m[8]*z+m[12],c=m[2]*x+m[6]*y+m[10]*z+m[14]
        if(pass){
          r2=Math.max(r2,(a-center[0])**2+(c-center[2])**2)
        }else{
          const b=m[1]*x+m[5]*y+m[9]*z+m[13]
          x0=Math.min(x0,a);y0=Math.min(y0,b);z0=Math.min(z0,c)
          x1=Math.max(x1,a);y1=Math.max(y1,b);z1=Math.max(z1,c)
        }
      }
    }
    if(!pass)center=[x0+x1,y0+y1,z0+z1].map(sum=>{
      const mm=Math.round(sum*500)
      // JSON represents negative zero as zero. Keep the measured and
      // published centres identical for landmarks symmetric at the origin.
      return mm===0?0:mm/1000
    })
  }
  if(!center.every(Number.isFinite) || !Number.isFinite(r2))throw Error('Invalid landmark coordinates')
  // One millimetre outside the source vertex envelope absorbs the sub-mm
  // position quantization in the accompanying Draco variant.
  return {center,radius:(Math.ceil(Math.sqrt(r2)*1000)+1)/1000}
}

module.exports={landmarkBounds}
