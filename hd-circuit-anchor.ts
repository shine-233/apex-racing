// Use the same nearest samples and local frames as site() in landmarks.js.
export function circuitAnchor(trackId:string,path:any):{position:[number,number,number],rotationY:number}|null{
  function site(station:number, offset:number, turn=0, addWidth=false):{position:[number,number,number],rotationY:number}|null {
    if (!Number.isFinite(station)) return null
    const p=path.get(Math.round(station/path.step))
    const edge=offset+(addWidth?(p.width??path.track.width):0)
    return {position:[p.x+edge*p.rx,p.y,p.z+edge*p.rz],rotationY:turn-p.yaw}
  }
  switch (trackId) {
    // Static longitudinal grades and the changing direction of the Daytona
    // suites are baked relative to the grid by venues-blender.py.
    case 'A01': case 'A02': case 'A03': case 'A04':
    case 'AR': case 'AT': case 'AU': case 'BR2': case 'ES2': case 'FR2': case 'FR3':
    case 'HU': case 'IT3': case 'NL': case 'PT2': case 'QA': case 'RU': case 'TR':
    case 'US7': case 'US8': case 'ZA': return site(0,0)
    case 'BR': return site(867,0)
    case 'CA': return site(1740,0)
    case 'DE': return site(path.track.landmarks?.[0]?.entry,0)
    case 'DE2': return site(path.track.landmarks?.find((mark:any)=>mark.name==='Antoniusbuche')?.distance-380,295,.48)
    case 'DE3': return site(path.track.landmarks?.[16]?.distance,-path.track.width-5.52-24.15,Math.PI)
    case 'ES': return site(path.track.landmarks?.[8]?.exit+181,0)
    case 'IT2': return site(-38,5.52+33.7,0,true)
    case 'MX': return site(3415,0)
    case 'PT': return site(path.track.landmarks?.[4]?.entry-68,path.track.width+5.52+20.46)
    // Al Rahmah sits 91 m off the Jeddah shoreline, between the -1370
    // and -1150 survey points of cornicheEdge() in waterfront.js.
    case 'SA': return {position:[-1089+90*60/220-91,0,-1310],rotationY:0}
    case 'US3': return {position:[-1024,path.get(Math.round(2110/path.step)).y,-773],rotationY:0}
    case 'US5': return site(path.track.glenBridge,1.85)
    case 'US9': {
      // The pedestrian bridge uses the actual fraction between path samples.
      const distance=1412.1/path.step, index=Math.floor(distance), t=distance-index
      const a=path.get(index), b=path.get(index+1)
      const mix=(u:number,v:number)=>u+(v-u)*t
      return {position:[mix(a.x,b.x),mix(a.y,b.y),mix(a.z,b.z)],rotationY:.007-Math.atan2(mix(a.rz,b.rz),mix(a.rx,b.rx))}
    }
    case 'MC': return site(path.track.landmarks?.[0]?.distance,-29,1.19)
    case 'US': return site(4470,49)
    case 'BH': return site(path.track.landmarks?.[0]?.entry-63,54)
    case 'AZ': return site(2478,11.65,0,true)
    case 'FR': return site(759,0)
    case 'SG': return site(2835,0)
    case 'AE': return site(4340,0)
    // Unlike the bridge and grandstand, Miami's field uses a fixed world frame.
    case 'US2': return {position:[-183,0,25],rotationY:0}
    case 'MY': {
      const radius=path.track.landmarks?.[14]?.radius
      return Number.isFinite(radius)?site(0,-radius):null
    }
    // scenery.pagoda() uses a level foundation on opposite sides of the two grids.
    case 'US4': return site(0,5.52+26.2,0,true)
    case 'US6': return site(0,-(path.get(0).width??path.track.width)-5.52-26.2,Math.PI)
  }
  if(trackId==='GB'){
    const p=path.get(0),front=(p.width??path.track.width)+5.52+8.41
    return {position:[p.x+front*p.rx,p.y,p.z+front*p.rz],rotationY:-p.yaw}
  }
  if(trackId!=='JP'&&trackId!=='BE')return null
  const wheel=trackId==='JP'
  const p=path.get(Math.round((wheel?298:864)/path.step))
  const lateral=wheel?-85:-(p.width??path.track.width)-5.52-6.21
  return {
    position:[p.x+lateral*p.rx,p.y-(wheel?2.43:0),p.z+lateral*p.rz],
    rotationY:(wheel?.63:0)-p.yaw
  }
}
