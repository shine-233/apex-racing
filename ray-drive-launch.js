import {Matrix4,Vector3} from 'three'
import {roadQuad} from './ray-drive-batch.js'

// Grid markings are placed at signed distances around the timing line.
// Keep a single station bucket for each painted quad, including wraparound.
const layouts=new WeakMap()
const white=0xe2e1dc
const wrap=(value,length)=>((value%length)+length)%length
export function launchLayout(path){
  const buckets=new Map(),line=[]
  function grid(geometry,stations){
    const positions=geometry.attributes.position.array,indices=geometry.index.array
    for(let i=0;i<stations.length;i++){
      const station=wrap(Math.floor(stations[i]/path.step),path.count)
      if(!buckets.has(station))buckets.set(station,[])
      buckets.get(station).push({positions,indices,offset:i*6})
    }
  }
  // PlaneGeometry is transformed in the world after creation. Capture its
  // final orientation, including grade and crossfall, once per scene.
  function plane(mesh,paint=white){
    const m=new Matrix4().compose(mesh.position,mesh.quaternion,mesh.scale)
    const p=mesh.geometry.attributes.position
    const points=[]
    for(let i=0;i<4;i++)points.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(m))
    line.push({points,paint})
  }
  // The 1024 by 128 timing texture has 32 columns and four rows.
  // Snapshot the transformed Daytona plane, including its bank, once.
  function chequered(mesh){
    const m=new Matrix4().compose(mesh.position,mesh.quaternion,mesh.scale)
    const p=mesh.geometry.attributes.position
    const a=new Vector3().fromBufferAttribute(p,0).applyMatrix4(m)
    const dx=new Vector3().fromBufferAttribute(p,1).applyMatrix4(m).sub(a).multiplyScalar(1/32)
    const dy=new Vector3().fromBufferAttribute(p,2).applyMatrix4(m).sub(a).multiplyScalar(1/4)
    const corners=Array.from({length:5},(_,j)=>Array.from({length:33},(_,i)=>a.clone().addScaledVector(dx,i).addScaledVector(dy,j)))
    for(let row=0;row<4;row++)for(let col=0;col<32;col++){
      const paint=(row+col)%2?0xdadad4:0x37383a
      line.push({points:[corners[row][col],corners[row][col+1],corners[row+1][col],corners[row+1][col+1]],paint})
    }
  }
  // The shader samples the central two rows of the texture. The UV seam
  // at zero is also the seam between the last and first road quads.
  // Clip every pigment rectangle against the original road diagonal so a
  // change in banking cannot push the paint through the asphalt.
  function timing(road,width){
    const p=road.attributes.position.array,faces=road.index.array
    const stripe=width/16
    const edges=[-stripe-.055,-stripe,0,stripe,stripe+.055]
    for(let row=0;row<4;row++){
      const low=edges[row],high=edges[row+1]
      for(let station=Math.floor(low/path.step);station<Math.ceil(high/path.step);station++){
        const offset=6*wrap(station,path.count)
        const a=new Vector3().fromArray(p,3*faces[offset]),b=new Vector3().fromArray(p,3*faces[offset+1])
        const c=new Vector3().fromArray(p,3*faces[offset+2]),d=new Vector3().fromArray(p,3*faces[offset+4])
        const start=Math.max(0,low/path.step-station),end=Math.min(1,high/path.step-station)
        const cache=new Map()
        function vertex(u,v){
          const key=u+','+v
          if(cache.has(key))return cache.get(key)
          const point=u+v<=1?a.clone().multiplyScalar(1-u-v).addScaledVector(b,u).addScaledVector(c,v):
            d.clone().multiplyScalar(u+v-1).addScaledVector(c,1-u).addScaledVector(b,1-v)
          // A small ray bias breaks ties with the shared pavement surface.
          point.y+=.0004
          cache.set(key,point)
          return point
        }
        const columns=row===0||row===3?1:32
        for(let col=0;col<columns;col++){
          const u=col/columns,w=(col+1)/columns
          const paint=columns===1?0xdddcd7:(col+(row===1?2:1))%2?0xdadad4:0x37383a
          const rect=[[u,start],[w,start],[w,end],[u,end]]
          for(const sign of [-1,1]){
            const polygon=[]
            for(let i=0;i<4;i++){
              const [x,y]=rect[i],[s,t]=rect[(i+1)%4]
              const f=x+y-1,g=s+t-1
              if(sign*f>=0)polygon.push(vertex(x,y))
              if(f*g<0)polygon.push(vertex(x+(s-x)*f/(f-g),y+(t-y)*f/(f-g)))
            }
            for(let i=1;i+1<polygon.length;i++)line.push({paint,points:[polygon[0],polygon[i],polygon[i+1]]})
          }
        }
      }
    }
  }
  function publish(){
    const entry={buckets,line}
    layouts.set(path,entry)
    return ()=>{if(layouts.get(path)===entry)layouts.delete(path)}
  }
  return {grid,plane,chequered,timing,publish}
}
export function traceLaunchLayout(path,base,half,project,batch){
  const layout=layouts.get(path)
  if(!layout)return
  const {count,step}=path
  const reach=half+Math.ceil(.6/step)+1
  for(let i=base-reach;i<Math.min(base+reach,base-reach+count);i++){
    const bucket=layout.buckets.get(wrap(i,count))
    if(!bucket)continue
    for(const {positions,indices,offset} of bucket){
      function point(k){
        const j=3*indices[offset+k]
        return project(positions[j],positions[j+1],positions[j+2])
      }
      roadQuad(batch(white),point(0),point(1),point(2),point(4))
    }
  }
  const distance=wrap(base,count)
  if(Math.min(distance,count-distance)>reach)return
  if(!layout.line.length)return
  const cache=new Map()
  function projected(p){
    let result=cache.get(p)
    if(!result)cache.set(p,result=project(p.x,p.y,p.z))
    return result
  }
  for(const {points,paint} of layout.line){
    const [a,b,c,d]=points.map(projected)
    // PlaneGeometry's two faces are AC-B and CB-D.
    const group=batch(paint)
    if(d)roadQuad(group,a,c,b,d)
    else if(group.triangle)group.triangle(a,b,c)
    else group.push(...a,...b,...c)
  }
}
