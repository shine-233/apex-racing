// Companion to banking() in landmarks.js. The overpass is oblique to the track.
export function monzaAnchor(trackId:string,path:any):{position:[number,number,number],rotationY:number}|null{
  if(trackId!=='IT')return null
  const origin=path.get(Math.round(3027/path.step))
  return { position:[origin.x,origin.y,origin.z], rotationY:0.19-origin.yaw }
}
