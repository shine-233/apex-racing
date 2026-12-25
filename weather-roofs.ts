import {Vector4} from 'three'
import {coveredSection,drivingDeckPanels} from './weather-cover.js'

// Each cached frame is in world metres. Sloped undersides, diagonal spans
// and the open slots in split bridges must follow the rain geometry. Keep
// the narrow girders out of this coarse field, their slabs already shelter it.
type Roof={frame:number[],east:number,south:number}
export const maxRoofs=24

export function weatherRoofs(path:any){
  const cache=new WeakMap<object,Roof[]>()
  const entrance=new Vector4(),exit=new Vector4()
  function collect(span:any){
    const roofs:Roof[]=[]
    function add(x:number,z:number,y:number,grade:number,rx:number,rz:number,w:number,d:number){
      const east=Math.abs(rx)*w+Math.abs(rz)*d,south=Math.abs(rz)*w+Math.abs(rx)*d
      roofs.push({frame:[x,z,y,grade,rx,rz,w,d],east,south})
    }
    function walk(node:any){
      if(!node)return
      if(node.panels){for(const part of node.panels)walk(part);return}
      if(node.arch){
        // The water field resolves the shadow footprint of the arch. Its
        // detailed curved silhouette is already visible in the rain pass.
        const {x,y,z,rx,rz,radius}=node.arch
        add(x,z,y+radius-3.5,0,rx,rz,(radius+1.56)*Math.sin(Math.PI*12/35),3.22)
      }else if(node.crossing&&!node.wall&&node.halfDepth>.55){
        const {x,z,rx,rz,grade=0}=node.crossing,shift=node.shift??0
        add(x+rz*shift,z-rx*shift,node.height+grade*shift,grade,rx,rz,node.halfWidth,node.halfDepth)
      }
    }
    if(path.track.id==='MC'){
      // The tunnel has no single slab. Use its six-metre station intervals,
      // interpolating at their centres so the roof follows both bends.
      for(let s=3;s<span[1];s+=6){
        const station=(span[0]-span[1]*.5+s)/path.step,index=Math.floor(station),weight=station-index
        const a=path.get(index),b=path.get(index+1)
        const rx=a.rx+(b.rx-a.rx)*weight,rz=a.rz+(b.rz-a.rz)*weight
        const unit=1/Math.max(.001,Math.hypot(rx,rz))
        const y=a.y+(b.y-a.y)*weight,grade=(b.y-a.y)/path.step
        add(a.x+(b.x-a.x)*weight,a.z+(b.z-a.z)*weight,y+7.74,grade,
          rx*unit,rz*unit,(a.width??path.track.width)+5.76,3.225)
      }
    }else walk(drivingDeckPanels(path,span,entrance,exit))
    cache.set(span,roofs)
    return roofs
  }
  return (data:Float32Array,offset:number,station:number,rain:number)=>{
    data[offset]=0
    if(!(path.track?.length>0&&path.step>0&&Number.isFinite(station)))return
    const span=coveredSection(path.track,station)
    if(!span)return
    const roofs=cache.get(span)??collect(span)
    const radius=data[7]*.5+1
    let count=0
    for(const {frame,east,south} of roofs){
      if(Math.abs(frame[0]-data[4])>radius+east||Math.abs(frame[1]-data[6])>radius+south)continue
      data.set(frame,offset+4+count*8)
      if(++count===maxRoofs)break
    }
    data[offset]=count
    data[offset+1]=rain
  }
}
