import {BufferAttribute,BufferGeometry,Color} from 'three'
import {racingLine} from './racing-line.js'

// Use the same reference speeds that drive the braking colours. Blend the
// rivals' target with the existing swept path, then smooth in metres around
// the lap. Narrow roads still leave a car's half width and a 38 cm margin.
function guideEdges(path,wear,{speeds,wet,carWidth=2.25}){
  const {count,get,step,track}=path
  const aim=new Float32Array(count),room=new Float32Array(count)
  const edges=new Float32Array((count+1)*2)
  for(let i=0;i<count;i++){
    const span=get(i).width??track.width
    const ahead=get(i+5).width??span
    const line=-.5*(wear[i*8]+wear[i*8+2])
    room[i]=Math.max(0,Math.min(span,ahead)-.5*carWidth-.38)
    // A static track preview may lack a car's speed profile.
    const target=speeds?racingLine(path,i,speeds[i],i,line)*room[i]:line
    aim[i]=(.68*target+.32*line)*(wet?.78:1)
  }
  for(let i=0;i<count;i++){
    const reach=Math.min(count-1,Math.max(2,Math.round((7+.19*(speeds?.[i]??0))/step)))
    let sum=0
    for(let j=-reach;j<=reach;j++){
      const row=(i+j+count)%count
      sum+=aim[row]*(reach+1-Math.abs(j))
    }
    const center=Math.max(-room[i],Math.min(room[i],sum/((reach+1)*(reach+1))))
    const span=get(i).width??track.width
    edges[2*i]=.5+.5*(center-.14)/span
    edges[2*i+1]=.5+.5*(center+.14)/span
  }
  edges.set(edges.subarray(0,2),count*2)
  return edges
}

export function brakingGuide(road,path,wear,settings){
  const {count,step,get}=path,{speeds}=settings
  const source=road.attributes.position.array,faces=road.index.array
  const edges=guideEdges(path,wear,settings)
  const dashes=Math.round(count/2),look=Math.round(12/step)
  const xyz=new Float32Array(dashes*18),rgb=new Float32Array(xyz.length)
  const indices=dashes*6>65535?new Uint32Array(dashes*12):new Uint16Array(dashes*12)
  const brake=new Color(0xff361e),bend=new Color(0xffc126),clear=new Color(0x34e7c0)
  let cursor=0
  function pair(first,second,at){
    const a=3*first,b=3*second,base=3*cursor++
    xyz[base]=source[a]+at*(source[b]-source[a])
    xyz[base+1]=source[a+1]+at*(source[b+1]-source[a+1])+.026
    xyz[base+2]=source[a+2]+at*(source[b+2]-source[a+2])
  }
  for(let mark=0;mark<dashes;mark++){
    // Whole road segments keep a stable dash cadence on tracks whose
    // sample spacing is just above or below three metres.
    const row=Math.floor(mark*count/dashes),k=row*6,base=cursor
    const a=faces[k],b=faces[k+1],c=faces[k+2],d=faces[k+4]
    const left=edges[2*row],right=edges[2*row+1]
    const nextLeft=edges[2*row+2],nextRight=edges[2*row+3]
    pair(a,b,left);pair(a,b,right)
    // Intersect each side with the actual B–C road diagonal (u+v=1).
    // Both halves then stay on the road at a crest or a bank transition.
    pair(b,c,(1-left)/(1+nextLeft-left))
    pair(b,c,(1-right)/(1+nextRight-right))
    pair(c,d,nextLeft);pair(c,d,nextRight)
    const drop=speeds?speeds[row]-speeds[(row+look)%count]:0
    const tint=drop>.85?brake:Math.abs(get(row).curve)>.008?bend:clear
    for(let i=base;i<cursor;i++)tint.toArray(rgb,3*i)
    for(let half=0;half<2;half++){
      const start=base+half*2,at=mark*12+half*6
      indices[at]=start;indices[at+1]=start+1;indices[at+2]=start+2
      indices[at+3]=start+1;indices[at+4]=start+3;indices[at+5]=start+2
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(xyz,3))
  geometry.setAttribute('color',new BufferAttribute(rgb,3))
  geometry.setIndex(new BufferAttribute(indices,1))
  return geometry
}
