// One leaf is 16 quads, in the original draw order. Strips on the same side
// of the road normally have identical station ranges. They can share a tree
// even when a filter changes the correspondence, since every leaf contributes
// its own measured bounds. No vertex or index reordering is needed.
export const ribbonBlock=16*6
const fanout=8
const stripBounds=new WeakMap()

// A meshlet contains two measured leaves. Share the existing CPU survey
// without retaining a track after disposal or trusting a modified strip.
export function ribbonBounds(geometry){
  const saved=stripBounds.get(geometry)
  if(saved&&saved.position===geometry.attributes.position&&saved.index===geometry.index&&
    saved.position.version===saved.pVersion&&saved.index.version===saved.iVersion)return saved.bounds
}

function leafBounds(mesh,padding){
  const {index,attributes}=mesh.geometry,indices=index.array,xyz=attributes.position.array
  const lift=mesh.isInstancedMesh?mesh.instanceMatrix.array[(mesh.count-1)*16+13]:0
  const bounds=new Float64Array(Math.ceil(index.count/ribbonBlock)*6)
  for(let start=0,slot=0;start<index.count;start+=ribbonBlock,slot+=6){
    const stop=Math.min(start+ribbonBlock,index.count)
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
    // Both regular and curved strips use ABC, BDC. Visit each corner once.
    for(let i=start;i<stop;i+=6){
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3,d=indices[i+4]*3
      x0=Math.min(x0,xyz[a],xyz[b],xyz[c],xyz[d]);x1=Math.max(x1,xyz[a],xyz[b],xyz[c],xyz[d])
      y0=Math.min(y0,xyz[a+1],xyz[b+1],xyz[c+1],xyz[d+1]);y1=Math.max(y1,xyz[a+1],xyz[b+1],xyz[c+1],xyz[d+1])
      z0=Math.min(z0,xyz[a+2],xyz[b+2],xyz[c+2],xyz[d+2]);z1=Math.max(z1,xyz[a+2],xyz[b+2],xyz[c+2],xyz[d+2])
    }
    bounds[slot]=x0-padding;bounds[slot+1]=y0-padding;bounds[slot+2]=z0-padding
    bounds[slot+3]=x1+padding;bounds[slot+4]=y1+lift+padding;bounds[slot+5]=z1+padding
  }
  return bounds
}

// At each node store both the outer bounds and the opposite extrema of
// the children's corners. For any plane, the latter give a lower bound on
// every child's positive support, even if the boxes don't overlap.
function include(target,to,source,from,inner,first){
  for(let axis=0;axis<3;axis++){
    const i=to+axis,j=from+axis,k=inner+axis
    target[i]=first?source[j]:Math.min(target[i],source[j])
    target[i+3]=first?source[j+3]:Math.max(target[i+3],source[j+3])
    target[i+6]=first?source[k]:Math.max(target[i+6],source[k])
    target[i+9]=first?source[k+3]:Math.min(target[i+9],source[k+3])
  }
}

function support(plane,bounds,base){
  const {x,y,z}=plane.normal
  return x*bounds[base+(x<0?0:3)]+y*bounds[base+(y<0?1:4)]+z*bounds[base+(z<0?2:5)]+plane.constant
}

export class RibbonIndex{
  constructor(count){
    this.length=Math.ceil(count/ribbonBlock)
    this.levels=[new Float64Array(this.length*12)]
    this.strips=0
    this.view=-1
    this.runs=new Uint32Array(this.length*3)
  }
  add(mesh,padding){
    const bounds=leafBounds(mesh,padding),leaves=this.levels[0]
    if(!mesh.isInstancedMesh){
      const {index,attributes:{position}}=mesh.geometry
      stripBounds.set(mesh.geometry,{bounds,position,index,pVersion:position.version,iVersion:index.version})
    }
    for(let i=0;i<bounds.length;i+=6)include(leaves,i*2,bounds,i,i,this.strips===0)
    this.strips++
    return bounds
  }
  build(){
    let level=this.levels[0]
    while(level.length>12*fanout){
      const next=new Float64Array(Math.ceil(level.length/(12*fanout))*12)
      for(let i=0;i<level.length;i+=12){
        const cell=Math.floor(i/(12*fanout))*12
        include(next,cell,level,i,i+6,i%(12*fanout)===0)
      }
      this.levels.push(next)
      level=next
    }
  }
  visit(planes,level,start,stop,span,mask){
    const boxes=this.levels[level],runs=this.runs
    nextBox:for(let i=start;i<stop;i++){
      let partial=0
      for(let bits=mask;bits;bits&=bits-1){
        const bit=bits&-bits,plane=planes[31-Math.clz32(bit)]
        if(support(plane,boxes,i*12)<0)continue nextBox
        if(support(plane,boxes,i*12+6)<0)partial|=bit
      }
      if(partial&&level){
        const child=i*fanout
        this.visit(planes,level-1,child,Math.min(child+fanout,this.levels[level-1].length/12),span/fanout,partial)
        continue
      }
      const first=i*span,last=Math.min(first+span,this.length),slot=this.used
      if(!partial&&slot&&runs[slot-1]===0&&runs[slot-2]===first)runs[slot-2]=last
      else{
        runs[slot]=first;runs[slot+1]=last;runs[slot+2]=partial
        this.used+=3
      }
    }
  }
  // The camera, mirrors and shadow lights use different views. Reuse the
  // run list only until the projection or view matrix changes. Only mixed
  // leaves require individual strip tests, with the original clipping planes.
  select(planes,view,bounds,result){
    if(this.view!==view){
      const level=this.levels.length-1
      this.used=0
      this.visit(planes,level,0,this.levels[level].length/12,fanout**level,63)
      this.view=view
    }
    const runs=this.runs
    let first=-1,end=0,gap=0,gapEnd=0,hidden=0
    nextRun:for(let i=0;i<this.used;i+=3){
      const from=runs[i]
      for(let bits=runs[i+2];bits;bits&=bits-1){
        if(support(planes[31-Math.clz32(bits&-bits)],bounds,from*6)<0)continue nextRun
      }
      if(first<0)first=from
      else if(from>end){
        hidden+=from-end
        if(from-end>gap){gap=from-end;gapEnd=from}
      }
      end=runs[i+1]
    }
    result.start=Math.max(0,first)*ribbonBlock
    result.end=end*ribbonBlock
    result.gap=gap
    result.gapEnd=gapEnd
    result.hidden=hidden
  }
}
