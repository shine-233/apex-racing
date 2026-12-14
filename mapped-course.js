import {Vector3} from 'three'
import {gradedProfile,profile} from './monza.js'

function terrainProfile(length,elevations,override){
  const samples=elevations.slice(0,-1)
  const spacing=length/samples.length
  const at=index=>samples[(index+samples.length)%samples.length]
  const smooth=samples.map((value,index)=>(at(index-2)+4*at(index-1)+6*value+4*at(index+1)+at(index+2))/16)
  const keys=smooth.map((height,index)=>{
    const before=smooth.at(index-1),after=smooth[(index+1)%smooth.length]
    return [index*spacing,height-smooth[0],(after-before)/(2*spacing)]
  })
  keys.push([length,0,keys[0][2]])
  return gradedProfile(override?override(keys,smooth[0]):keys)
}

export function mappedCourse(length,{centerline,elevations,adjustStart,override,turns,widths}){
  const nodes=[]
  for(let index=0;index<centerline.length;index+=2)nodes.push(new Vector3(centerline[index]/10,0,centerline[index+1]/10))
  adjustStart?.(nodes)
  const dense=[]
  nodes.forEach((point,index)=>{
    const next=nodes[(index+1)%nodes.length],count=Math.ceil(point.distanceTo(next)/6)
    for(let step=0;step<count;step++)dense.push(point.clone().lerp(next,step/count))
  })
  const points=dense.map((point,index)=>{
    const before=dense.at(index-1),after=dense[(index+1)%dense.length]
    const ratio=point.distanceTo(before)/(point.distanceTo(before)+point.distanceTo(after))
    return point.clone().lerp(before.clone().lerp(after,ratio),.5)
  })
  const landmarks=turns.map(([turn,name,distance,signed,entry,exit])=>({turn,name,distance,radius:Math.abs(signed),direction:signed>0?'R':'L',entry,exit}))
  const widthAt=profile(widths.map(([station,width])=>[station/length,width]))
  return {points,landmarks,heightAt:terrainProfile(length,elevations,override),widthAt,width:widthAt(0)}
}
