import {roadQuad} from './ray-drive-batch.js'
import {Color,Matrix4} from 'three'

// Keep a station lookup into the original instance buffers. Trackside may
// temporarily bind a subset for culling. Capture the full arrays before
// that happens so a compressed tyre always retains its original slot.
const layouts=new WeakMap()
export function protectionIndex(path){
  const stations=new WeakMap(),rows=new Map(),palette=new Map(),color=new Color()
  function link(mesh,instances,kind){
    const matrices=mesh.instanceMatrix.array
    for(let slot=0;slot<instances.length;slot++){
      const [pose,tint]=instances[slot],station=stations.get(pose)
      if(station===undefined)continue
      const index=((station%path.count)+path.count)%path.count
      let row=rows.get(index)
      if(!row)rows.set(index,row=[])
      // Quantize the small random variations so neighbouring units share
      // one transfer and one material. Retain alternating paint groups.
      const hex=color.copy(tint).getHex()&0xf0f0f0
      const key=hex+(kind==='tyres'?0x1000000:0)
      if(!palette.has(key))palette.set(key,color.setHex(hex|hex>>>4).multiplyScalar(kind==='tyres'?.6:.72).toArray())
      row.push({matrices,offset:16*slot,tint:palette.get(key),kind})
    }
  }
  function publish(rails){
    const entry={rows,rails}
    layouts.set(path,entry)
    return ()=>{if(layouts.get(path)===entry)layouts.delete(path)}
  }
  return {stations,link,publish}
}

// glenDents writes the shared centre of each two-station rail panel
// back to both copies of the vertex. Keep the same diagonal on each face.
export function traceRailPanel(path,index,side,project,list){
  const rails=layouts.get(path)?.rails?.[side]
  const start=index*12
  if(!rails?.length||rails.some(g=>g.attributes.position.array.length<start+12))return false
  for(const rail of rails){
    const p=rail.attributes.position.array
    const a=project(p[start],p[start+1],p[start+2]),b=project(p[start+3],p[start+4],p[start+5])
    const c=project(p[start+6],p[start+7],p[start+8]),d=project(p[start+9],p[start+10],p[start+11])
    roadQuad(list,a,b,c,d)
  }
  return true
}

function shape(){
  const points=[],faces=[]
  function vertex(x,y,z){points.push(x,y,z)}
  function quad(a,b,c,d){faces.push(a,b,c,b,d,c)}
  function box(x0,y0,z0,x1,y1,z1){
    const base=points.length/3
    for(const z of [z0,z1])for(const y of [y0,y1])for(const x of [x0,x1])vertex(x,y,z)
    for(const [i,j,k] of [[0,1,2],[4,1,2],[0,1,4],[2,1,4],[0,2,4],[1,2,4]])quad(base+i,base+i+j,base+i+k,base+i+j+k)
  }
  return {points,faces,vertex,quad,box}
}

// Dimensions follow tireStack, barrier and zandvoortSteelWall in trackside.
// Use one continuous casing for the five stacked tyres. The nearest stacks
// retain an open core and the rolled shoulder of the uppermost sidewall.
function casing(fine){
  const result=shape(),n=fine?8:6
  const rings=fine?[[.337,-.017],[.337,.956],[.281,1.019],[.17,1.017],[.17,-.017]]:[[.337,-.017],[.337,1.019],[.17,1.017]]
  for(let j=0;j<rings.length;j++){
    const [r,y]=rings[j]
    for(let i=0;i<n;i++){
      const angle=Math.PI*2*i/n
      result.vertex(r*Math.sin(angle),y,r*Math.cos(angle))
      if(j){
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n
        result.quad(a,b,a+n,b+n)
      }
    }
  }
  return result
}
const tyre=casing(true),distant=casing(false),pad=shape(),steel=shape()
pad.box(-.684,-.023,-.3115,.684,1.093,.3115)
pad.box(-.6835,1.0685,-.2975,.6835,1.1075,.3295)
steel.box(-.6835,-.022,-.3075,.6835,1.034,.0655)
steel.box(-.687,-.016,.078,.687,1.06,.32)
steel.box(-.687,1.04,-.077,.687,1.08,.333)

export function traceProtection(path,base,half,detailed,inverse,parts,transfers){
  const rows=layouts.get(path)?.rows
  if(!rows)return false
  const batches=new Map(),pose=new Matrix4()
  for(let i=base-half;i<base+half;i++){
    const row=rows.get(((i%path.count)+path.count)%path.count)
    if(!row)continue
    for(const {matrices,offset,tint,kind} of row){
      const m=pose.fromArray(matrices,offset).premultiply(inverse).elements
      const d2=m[12]*m[12]+m[13]*m[13]+m[14]*m[14]
      if(d2>24*24)continue
      const proxy=kind==='tyres'?(detailed&&d2<8*8?tyre:distant):kind==='steel'?steel:pad
      let batch=batches.get(tint)
      if(!batch)batches.set(tint,batch={points:[],faces:[]})
      const start=batch.points.length/3,p=proxy.points
      for(let k=0;k<p.length;k+=3){
        const x=p[k],y=p[k+1],z=p[k+2]
        batch.points.push(m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14])
      }
      for(const index of proxy.faces)batch.faces.push(index+start)
    }
  }
  for(const [tint,batch] of batches){
    const vertices=new Float32Array(batch.points),indices=new Uint16Array(batch.faces)
    transfers.push(vertices.buffer,indices.buffer)
    parts.push({vertices,indices,tint})
  }
  return true
}
