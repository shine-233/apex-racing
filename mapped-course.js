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

function smoothCenterline(nodes){
  const stations=[0]
  nodes.forEach((point,index)=>stations.push(stations.at(-1)+point.distanceTo(nodes[(index+1)%nodes.length])))
  const length=stations.at(-1),count=Math.round(length/3),step=length/count
  let segment=0
  const samples=Array.from({length:count},(_,index)=>{
    const distance=index*step
    while(stations[segment+1]<distance)segment++
    const ratio=(distance-stations[segment])/(stations[segment+1]-stations[segment])
    return nodes[segment].clone().lerp(nodes[(segment+1)%nodes.length],ratio)
  })
  const at=index=>samples[(index+count)%count]
  const bends=samples.map((point,index)=>{
    const incoming=point.clone().sub(at(index-4)),outgoing=at(index+4).clone().sub(point)
    return incoming.angleTo(outgoing)/(4*step)
  })
  const points=samples.map((point,index)=>{
    let curvature=0
    for(let offset=-6;offset<=6;offset++)curvature+=bends[(index+offset+count)%count]*(7-Math.abs(offset))/49
    const sigma=Math.min(17,Math.sqrt(2.6/Math.max(curvature,.001)))
    const radius=Math.ceil(6*sigma/step),center=new Vector3()
    let total=0
    for(let offset=-radius;offset<=radius;offset++){
      const broad=Math.exp(-.25*(offset*step/sigma)**2)
      const weight=2*broad*broad-Math.SQRT1_2*broad
      center.addScaledVector(at(index+offset),weight)
      total+=weight
    }
    return center.divideScalar(total)
  })
  const origin=points[0].clone()
  return points.map(point=>point.sub(origin))
}

export function mappedCourse(length,{centerline,elevations,adjustStart,override,turns,widths}){
  const nodes=[]
  for(let index=0;index<centerline.length;index+=2)nodes.push(new Vector3(centerline[index]/10,0,centerline[index+1]/10))
  adjustStart?.(nodes)
  const points=smoothCenterline(nodes)
  const landmarks=turns.map(([turn,name,distance,signed,entry,exit])=>({turn,name,distance,radius:Math.abs(signed),direction:signed>0?'R':'L',entry,exit}))
  const widthAt=profile(widths.map(([station,width])=>[station/length,width]))
  return {points,landmarks,heightAt:terrainProfile(length,elevations,override),widthAt,width:widthAt(0)}
}
