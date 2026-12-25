import {Color} from 'three'
import {concreteWall,glenCrown,glenPost,hasCatchFence,railInset,roadHeight,speedwayWall} from './surface.js'
import {montereyCableProfile} from './monterey-barrier-profile.js'

const speedwayCables=[1.65,2.34,3.02,3.72].map(y=>[0,y,y+.026]).concat([montereyCableProfile[1]])
const glenCables=[glenCrown[0],glenCrown.at(-1)]
const wireTint=new Color(0x383c42).multiplyScalar(.72).toArray()
const mastTint=new Color(0x3d454a).multiplyScalar(.72).toArray()
const glenTint=new Color(0x515e6c).multiplyScalar(.72).toArray()

// The scenery places Laguna masts at quarter-panel intervals, measured
// along each wall independently. Retain the panel coordinates, not a
// second copy of the complete scenery or an approximate six metre grid.
const panels=new WeakMap()
export function indexFencePanels(path,walls){
  panels.set(path,{'-1':Float64Array.from(walls[-1],r=>r.panel),'1':Float64Array.from(walls[1],r=>r.panel)})
}

// A ring consists of four vertices around the section of an upright.
// Adjacent sections share their ring including at the bend in the crown.
function geometry(project){
  const points=[],faces=[]
  function vertex(x,y,z){
    const index=points.length/3
    points.push(...project(x,y,z))
    return index
  }
  function quad(a,b,c,d){faces.push(a,b,c,b,d,c)}
  function post(east,up,south,x,z,width,depth,profile){
    let previous
    for(const [inset,height] of profile){
      const start=points.length/3
      for(const along of [-width/2,width/2])for(const across of [inset-depth/2,inset+depth/2]){
        vertex(east+across*x-along*z,up+height,south+across*z+along*x)
      }
      if(previous===undefined)quad(start,start+1,start+2,start+3)
      else for(let k=0;k<2;k++){
        const a=previous+2*k,b=previous+k
        quad(a,a+1,a+4,a+5);quad(b,b+2,b+4,b+6)
      }
      previous=start
    }
    quad(previous,previous+1,previous+2,previous+3)
  }
  function finish(parts,transfers,tint){
    if(!faces.length)return
    const vertices=new Float32Array(points),indices=new Uint16Array(faces)
    transfers.push(vertices.buffer,indices.buffer)
    parts.push({vertices,indices,tint})
  }
  return {vertex,quad,post,finish}
}

export function traceFence(path,base,half,detailed,project,parts,transfers){
  const {track,step,count}=path,{id}=track
  const speedway=speedwayWall(id),glen=id==='US5',laguna=id==='US9',concrete=concreteWall(id)
  const cables=speedway?speedwayCables:montereyCableProfile
  const stride=Math.max(1,Math.round(6/step)),wall=track.width+5.52
  const rope=geometry(project),mast=geometry(project)
  for(const side of [-1,1]){
    if(speedway&&side<0)continue
    let prior,previous
    const coordinates=laguna&&panels.get(path)?.[side]
    for(let i=base-half;i<=base+half;i++){
      const index=((i%count)+count)%count,row=path.get(index)
      const before=hasCatchFence(id,((index+count-1)%count+.5)*step,side)
      const after=hasCatchFence(id,(index+.5)*step,side)
      if(!before&&!after){prior=undefined;continue}
      const current=[]
      function line(x,y,z,low,high){
        const corner=rope.vertex(x,y+low,z)
        rope.vertex(x,y+high,z)
        const start=prior?.[current.length]
        if(before&&start!==undefined)rope.quad(start,start+1,corner,corner+1)
        current.push(corner)
      }
      if(glen){
        const post=glenPost(path,index,side)
        if(!post){prior=undefined;continue}
        const {east,south,up,heading}=post,x=Math.sin(heading),z=Math.cos(heading)
        for(const {inset,height} of glenCables)line(east+x*inset,up+height,south+z*inset,-.023,.023)
        if(detailed&&(!before||!after||index%stride===0)){
          const anchor=!before||!after
          const profile=[[anchor?-.067:-.06,anchor?-.266:-.18],[anchor?-.067:-.06,3.75]]
          for(let k=1;k<glenCrown.length;k++)profile.push([glenCrown[k].inset-(anchor?0:.041),glenCrown[k].height])
          mast.post(east,up,south,x,z,anchor?.201:.105,anchor?.165:.12,profile)
        }
      }else{
        const width=row.width??track.width
        // Only the concrete ribbon generator applies rail offsets here.
        const setback=concrete?railInset(row,side):0
        const rail=margin=>side*(width+Math.max(.04,5.52+margin-setback))
        for(const [margin,low,high] of cables){
          const offset=rail(margin)
          line(row.x+row.rx*offset,roadHeight(row,offset,wall),row.z+row.rz*offset,low,high)
        }
        if(detailed){
          const offset=rail(0),tip=rail(-.41),up=roadHeight(row,offset,wall)
          const east=row.x+row.rx*offset,south=row.z+row.rz*offset,top=roadHeight(row,tip,wall)+4.52
          if(coordinates){
            if(previous){
              const end=coordinates[index||count],start=coordinates[(index+count-1)%count]
              for(let k=Math.ceil((start-.125)*4);.125+k/4<end;k++){
                const t=(.125+k/4-start)/(end-start),mix=(a,b)=>a+(b-a)*t
                const rx=mix(previous.rx,row.rx),rz=mix(previous.rz,row.rz),norm=Math.hypot(rx,rz)
                if(norm<1e-6)continue
                const foot=mix(previous.up,up),rise=mix(previous.top,top)-foot
                mast.post(mix(previous.east,east),foot,mix(previous.south,south),side*rx/norm,side*rz/norm,.116,.12,
                  [[.06,.985],[.06,3.75],[.06-.41*norm,rise]])
              }
            }
            previous={rx:row.rx,rz:row.rz,up,top,east,south}
          }else if(!laguna&&index%stride===0&&hasCatchFence(id,index*step,side)){
            mast.post(east,up,south,row.rx*side,row.rz*side,.087,.12,
              [[.06,-.15],[.06,3.75],[.046-Math.abs(offset-tip),top-up]])
          }
        }
      }
      prior=current
    }
  }
  rope.finish(parts,transfers,wireTint)
  mast.finish(parts,transfers,glen?glenTint:mastTint)
}
