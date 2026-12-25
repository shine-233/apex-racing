import {Color,Vector3} from 'three'

// Track station alone misses the other road of the Suzuka figure eight.
// Bin only the two approaches. The visible bridge already has an underside
// and beams in weather-cover. Keep the actual top road and cut banks here.
const crossings=new WeakMap()
const cell=8
const colorTable={asphalt:[.104,.108,.112],wetRoad:[.054,.06,.065],apron:[.12,.126,.129],wetApron:[.057,.064,.068]}
function key(x,z){return 65536*x+z}
function near(station){return Math.abs(station-2610)<92?1:Math.abs(station-4691)<92?2:0}
export function indexSuzukaCrossing(path,road,slopes,verges){
  const cells=new Map()
  function register(points,faces,offset,layer,kind){
    let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity
    for(let k=offset;k<offset+6;k++){
      const i=3*faces[k],x=points[i],z=points[i+2]
      left=Math.min(left,x);right=Math.max(right,x);front=Math.min(front,z);back=Math.max(back,z)
    }
    const item={points,faces,offset,layer,kind,left,right,front,back}
    for(let x=Math.floor(left/cell);x<=Math.floor(right/cell);x++)for(let z=Math.floor(front/cell);z<=Math.floor(back/cell);z++){
      const id=key(x,z)
      let group=cells.get(id)
      if(!group)cells.set(id,group=[])
      group.push(item)
    }
  }
  function record(kind,points,faces,indices){
    for(let i=0;i<faces.length;i+=6){
      const station=((indices?indices[i/6]:i/6)+.5)*path.step,layer=near(station)
      if(layer)register(points,faces,i,layer,kind)
    }
  }
  record('asphalt',road.attributes.position.array,road.index.array)
  for(const {kind,points,faces,indices} of verges)record(kind,points,faces,indices)
  const faces=slopes.index.array,points=slopes.attributes.position.array
  for(let i=0;i<faces.length;i+=6)register(points,faces,i,0,'turf')
  crossings.set(path,cells)
  return ()=>{if(crossings.get(path)===cells)crossings.delete(path)}
}

export function traceSuzukaCrossing(path,progress,wet,detailed,inverse,parts,transfers,colors){
  const distance=((progress%path.track.length)+path.track.length)%path.track.length
  const layer=near(distance),cells=crossings.get(path)
  if(!layer||!cells)return
  // Include bank crests just inside the casting radius when the car is on
  // the shoulder. AABB tests use world coordinates, independent of yaw.
  const m=inverse.elements
  const x=-(m[0]*m[12]+m[1]*m[13]+m[2]*m[14])
  const z=-(m[8]*m[12]+m[9]*m[13]+m[10]*m[14])
  const radius=detailed?20:14
  const seen=new Set(),batches=new Map(),point=new Vector3()
  for(let east=Math.floor((x-radius)/cell);east<=Math.floor((x+radius)/cell);east++){
    for(let south=Math.floor((z-radius)/cell);south<=Math.floor((z+radius)/cell);south++){
      const items=cells.get(key(east,south))
      if(!items)continue
      for(const item of items){
        if(layer===item.layer||seen.has(item))continue
        seen.add(item)
        const dx=Math.max(item.left-x,0,x-item.right),dz=Math.max(item.front-z,0,z-item.back)
        if(dx*dx+dz*dz>radius*radius)continue
        const {kind,points,faces,offset}=item
        let batch=batches.get(kind)
        if(!batch)batches.set(kind,batch={vertices:[],indices:[],sources:new Map()})
        let remap=batch.sources.get(points)
        if(!remap)batch.sources.set(points,remap=new Map())
        for(let j=offset;j<offset+6;j++){
          const source=faces[j]
          let local=remap.get(source)
          if(local===undefined){
            local=batch.vertices.length/3
            remap.set(source,local)
            point.fromArray(points,source*3).applyMatrix4(inverse).toArray(batch.vertices,local*3)
          }
          batch.indices.push(local)
        }
      }
    }
  }
  for(const [kind,batch] of batches){
    const vertices=new Float32Array(batch.vertices),indices=new Uint16Array(batch.indices)
    const tint=kind==='asphalt'?colorTable[wet?'wetRoad':'asphalt']:kind==='apron'?colorTable[wet?'wetApron':'apron']:
      new Color(colors[kind][wet?1:0]).multiplyScalar(.72).toArray()
    transfers.push(vertices.buffer,indices.buffer)
    parts.push({vertices,indices,tint})
  }
}
