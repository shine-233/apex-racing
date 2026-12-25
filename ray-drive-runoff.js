// Retain views into rendered strips. Smooth ribbons can share vertices,
// filtered ribbons can skip stations, and terrain may adjust their vertical
// positions after creation. Resolve the final indexed triangles at sample time.
import {roadQuad} from './ray-drive-batch.js'
import {indexSuzukaCrossing,traceSuzukaCrossing} from './ray-drive-crossing.js'
const registry=new WeakMap()
const colors={
  turf:[0x526e3b,0x3c512c],sand:[0xd3af85,0x9e8261],gravel:[0xb7a387,0x756b5e],
  concrete:[0xa7a59f,0x767674],pavers:[0x92887c,0x625e56],
  green:[0x289578,0x1f6a55],degner:[0x6a877e,0x495f59],walkway:[0xbba48c,0x806d58],
  laguna:[0xac9059,0x796541],grey:[0x686f73,0x525756]
}
export function runoffIndex(path){
  const entries=[]
  function add(kind,geometry,selection){
    const faces=geometry.index.array,points=geometry.attributes.position.array
    const count=faces.length/6
    // The world generator reuses a single list for every selection. Store
    // only selected station ids, never a full inverse table per strip.
    const indices=selection?selection.slice(0,count):null
    entries.push({kind,faces,points,indices,count})
  }
  function publish(road,slopes){
    const release=slopes&&road?indexSuzukaCrossing(path,road,slopes,entries):null
    registry.set(path,entries)
    return ()=>{
      release?.()
      if(registry.get(path)===entries)registry.delete(path)
    }
  }
  return {add,publish}
}

export function traceCrossingBanks(path,progress,wet,detailed,inverse,parts,transfers){
  if(path.track.id==='JP')traceSuzukaCrossing(path,progress,wet,detailed,inverse,parts,transfers,colors)
}

function lowerBound(indices,index){
  let low=0,high=indices.length
  while(low<high){
    const mid=(low+high)>>>1
    if(indices[mid]<index)low=mid+1
    else high=mid
  }
  return low
}

export function traceRunoff(path,base,half,wet,project,batch,apron){
  const entries=registry.get(path)
  if(!entries?.length)return false
  const length=path.count,start=(((base-half)%length)+length)%length
  const stop=start+Math.min(length,half*2)
  for(const {kind,faces,points,indices,count} of entries){
    let list
    function range(from,to){
      for(let row=indices?lowerBound(indices,from):from;row<count;row++){
        const index=indices?indices[row]:row
        if(index>=to)break
        list??=kind==='apron'?apron:batch(colors[kind][wet?1:0])
        const offset=6*row
        function read(slot){
          const k=3*faces[offset+slot]
          return project(points[k],points[k+1],points[k+2])
        }
        // The repeated edge is diagonal 1-2 in all world ribbon strips.
        const a=read(0),b=read(1),c=read(2),d=read(4)
        roadQuad(list,a,b,c,d)
      }
    }
    range(start,Math.min(stop,length))
    if(stop>length)range(0,stop-length)
  }
  return true
}
