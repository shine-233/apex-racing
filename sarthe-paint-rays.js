// Public-road dashes and merge arrows in the Le Mans scene. The geometry
// already has road banking, width changes and weather-dependent paint wear.
// Keep just the station lookup here, sharing the original position buffer.
// Quantize the original linear paint colour once during scene creation.
// Sixteen levels per channel across each pigment keep the local material
// table small without losing the change in paint reflectance on wet roads.
function paintColor(colors,index){
  const channel=i=>{
    const linear=Math.min(1,Math.max(0,colors[index+i]))
    const srgb=linear<=.0031308?12.92*linear:1.055*linear**(1/2.4)-.055
    return Math.round(15*srgb)
  }
  return (channel(0)<<8)|(channel(1)<<4)|channel(2)
}
const markers=new WeakMap()
export function indexSarthePaint(path,geometry,stations,sections){
  const positions=geometry.attributes.position.array,colors=geometry.attributes.color.array
  const indices=geometry.index.array,buckets=new Map()
  const pigments=new Uint16Array(indices.length/3)
  for(let i=0;i<indices.length;i+=3){
    pigments[i/3]=paintColor(colors,indices[i]*3)
    const station=Math.min(stations[indices[i]],stations[indices[i+1]],stations[indices[i+2]])
    const key=Math.floor(station/path.step)
    if(!buckets.has(key))buckets.set(key,[])
    buckets.get(key).push(i)
  }
  const entry={positions,pigments,indices,buckets,sections}
  markers.set(path,entry)
  geometry.addEventListener('dispose',()=>{if(markers.get(path)===entry)markers.delete(path)})
}

// Each ribbon quad is already split at station boundaries. Include enough
// upstream rows for the longest arrowhead and bucket each triangle only once.
export function traceSarthePaint(path,base,half,project,batch){
  const entry=markers.get(path)
  if(!entry)return
  const {positions,pigments,indices,buckets}=entry
  const vertices=new Map()
  function corner(index){
    let point=vertices.get(index)
    if(!point){
      const start=index*3
      point=project(positions[start],positions[start+1],positions[start+2])
      vertices.set(index,point)
    }
    return point
  }
  const first=base-half-Math.ceil(2/path.step),end=Math.min(base+half,first+path.count)
  for(let i=first;i<end;i++){
    const faces=buckets.get((i%path.count+path.count)%path.count)
    if(!faces)continue
    for(const offset of faces){
      const rgb=pigments[offset/3]
      const list=batch(((rgb>>8)*65536+((rgb>>4)&15)*256+(rgb&15))*17)
      const a=corner(indices[offset]),b=corner(indices[offset+1]),c=corner(indices[offset+2])
      if(list.triangle)list.triangle(a,b,c)
      else list.push(...a,...b,...c)
    }
  }
}

export function sarthePublicRoad(path,index){
  const sections=markers.get(path)?.sections
  const distance=(index+.5)*path.step
  return !!sections?.some(([start,end])=>distance>=start&&distance<end)
}
