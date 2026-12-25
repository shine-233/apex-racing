import {roadQuad} from './ray-drive-batch.js'

// Two independent track edges share the same station numbering. Use the
// finished positions so the ray mesh inherits chord trims and seam vertices.
const edges=new WeakMap()
export function indexCurvePaint(path,side,geometry,divisions){
  const offsets=new Uint32Array(divisions.length+1)
  for(let i=0;i<divisions.length;i++)offsets[i+1]=offsets[i]+divisions[i]*6
  let pair=edges.get(path)
  if(!pair){pair={};edges.set(path,pair)}
  const entry={offsets,positions:geometry.attributes.position.array}
  pair[side]=entry
  geometry.addEventListener('dispose',()=>{
    if(pair[side]===entry)delete pair[side]
  })
}

export function traceCurvePaint(path,side,index,project,list){
  const entry=edges.get(path)?.[side]
  if(!entry)return false
  const {positions:p,offsets}=entry
  const start=offsets[index],stop=offsets[index+1]
  if(!(stop>start)||stop+5>=p.length)return false
  let a=project(p[start],p[start+1],p[start+2]),b=project(p[start+3],p[start+4],p[start+5])
  for(let i=start+6;i<=stop;i+=6){
    const c=project(p[i],p[i+1],p[i+2]),d=project(p[i+3],p[i+4],p[i+5])
    roadQuad(list,a,b,c,d)
    a=c;b=d
  }
  return true
}
