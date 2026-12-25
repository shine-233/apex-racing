import {circuitAnchor} from './hd-circuit-anchor.ts'
export function landmarkAnchor(trackId:string,path:any):{position:[number,number,number],rotationY:number}|null{
  if(trackId!=='CN')return circuitAnchor(trackId,path)
  const {get,step}=path
  const origin=get(0)
  const bay=Math.max(1,Math.round(12/step))*step
  const station=10.5*bay
  const elevation=(distance:number)=>{
    const sample=distance/step,index=Math.floor(sample),ratio=sample-index
    return get(index).y*(1-ratio)+get(index+1).y*ratio
  }
  const level=(elevation(station-bay)+elevation(station+bay))*.5
  return {
    position:[origin.x+station*origin.rz,level,origin.z-station*origin.rx],
    rotationY:-origin.yaw
  }
}
