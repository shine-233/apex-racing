import {Sphere,Vector3} from 'three'
import {windsockPose} from './race-windsock.js'

const colors=[0x202627,0xc32b25,0xe9b532],length=2.43,stripe=.455

// Integrate the tangent along the cloth so lifting it preserves length.
// Damp fabric has less flutter. These estimates affect only the visuals.
export function flagStations(stations,pose,time,phase,wet){
  const {x:dx,z:dz,lift}=pose,segments=stations.length-1
  const step=length/segments,wave=wet?.58:1
  // Wind changes the shape and amplitude. Keep travel independent of the
  // instantaneous gust so tiny speed changes after hours of racing cannot
  // skip an entire wave. The folded cloth remains still in calm air.
  const travel=7.4*time+.57*Math.sin(1.72*time+phase)
  let x=dx*.047,z=dz*.047,y=0
  for(let i=0;i<=segments;i++){
    const sample=stations[i],t=i/segments
    if(i){
      const u=(i-.5)/segments
      const pulse=phase+travel-u*8.5
      const pitch=(1-lift)*(wet?1.37:1.28)*(1-Math.exp(-12*u))+.065*u+wave*lift*.105*u*Math.sin(pulse)
      const yaw=wave*(.09*(1-lift)*Math.sin(phase+.67-u*8.5)+.48*lift*Math.sin(pulse+.67))*(1-Math.exp(-7*u))
      const along=step*Math.cos(pitch),a=along*Math.cos(yaw),b=along*Math.sin(yaw)
      x+=dx*a-dz*b;z+=dz*a+dx*b;y-=step*Math.sin(pitch)
    }
    sample.x=x;sample.y=y;sample.z=z
    sample.fold=lift?t*lift*wave*.023*Math.sin(phase+time*9.3-8.5*t):0
  }
  for(let i=0;i<=segments;i++){
    const a=stations[Math.max(0,i-1)],b=stations[Math.min(segments,i+1)]
    const ax=b.x-a.x,az=b.z-a.z,inverse=1/Math.hypot(ax,az)
    stations[i].nx=az*inverse;stations[i].nz=-ax*inverse
  }
}

// Append movable faces last, leaving the terrain-fitted plinth untouched.
export function buildEifelFlag({beam,face,detail},x,y,z,height){
  beam([x,y,z],[x,y+height,z],.073,0xb6bcb6,true)
  const top=y+height-.16,segments=detail?12:6
  for(const h of [top,top-stripe*3])beam([x,h-.025,z],[x,h+.025,z],.115,0x79858a,true)
  const corner=(i,row)=>{
    const u=i*6/segments
    return [x-.047-.405*u,top-row*stripe-.046*u+.072*Math.sin(u*1.34),z+.24*Math.sin(u*1.62)]
  }
  for(let i=0;i<segments;i++)for(let j=0;j<3;j++){
    const quad=[corner(i,j),corner(i+1,j),corner(i+1,j+1),corner(i,j+1)]
    face(quad,colors[j]);face(quad.reverse(),colors[j])
  }
  return {x,z,top,segments}
}

export function bindEifelFlag(mesh,{x,z,top,segments},settings){
  const geometry=mesh.geometry,{position,normal}=geometry.attributes
  const count=segments*3*8,first=position.count-count,offset=first*3
  const original=position.array.slice(offset),normals=normal.array.slice(offset)
  const stations=Array.from({length:segments+1},()=>({})),pose={}
  // windVector memoizes in place. Never replace the latest physics sample
  // with the older time used by the reduced-rate cloth animation.
  const localWind={id:null,base:0,yaw:0,at:NaN,x:0,z:0}
  let active=false,last,source,lastWet,lastRate
  const span=length+.047+stripe*1.5+.03
  const enclosure=new Sphere(new Vector3(x,top-stripe*1.5,z),span)
  const min=enclosure.center.clone().addScalar(-span),max=enclosure.center.clone().addScalar(span)
  function publish(){
    for(const attribute of [position,normal]){
      // Avoid appending duplicate ranges while culled. Let the initial full
      // geometry upload include the plinth if its elevation just changed.
      if(active&&!attribute.updateRanges.some(range=>range.start<=offset&&range.start+range.count>=offset+count*3))attribute.addUpdateRange(offset,count*3)
      attribute.needsUpdate=true
    }
    if(!geometry.boundingSphere)geometry.computeBoundingSphere()
    geometry.boundingSphere.union(enclosure)
    if(geometry.boundingBox)geometry.boundingBox.expandByPoint(min).expandByPoint(max)
  }
  function write(index,row,side){
    const s=stations[index]
    position.setXYZ(vertex,x+s.x,top+s.y-row*stripe+s.fold*row/3,z+s.z)
    normal.setXYZ(vertex++,side*s.nx,0,side*s.nz)
  }
  let vertex
  return sim=>{
    if(!mesh.visible)return
    if(!sim?.settings?.race){
      if(active){position.array.set(original,offset);normal.array.set(normals,offset);publish();active=false}
      return
    }
    const d2=(sim.x-mesh.position.x)**2+(sim.z-mesh.position.z)**2
    const rate=(settings.detailScale??1)<.65||d2>250**2?4:segments>6?18:10
    const time=Number.isFinite(sim.clock)?sim.clock:0,wind=sim.wind
    const frame=wind?.base>0?Math.floor(time*rate)/rate:0
    const changed=wind&&(localWind.id!==wind.id||localWind.base!==wind.base||localWind.yaw!==wind.yaw)
    if(active&&last===frame&&source===wind&&!changed&&lastWet===settings.wet&&(!wind?.base||lastRate===rate))return
    if(changed){
      localWind.id=wind.id;localWind.base=wind.base;localWind.yaw=wind.yaw;localWind.at=NaN
    }
    const direction=windsockPose(pose,wind?localWind:null,frame,mesh.rotation.y)
    if(direction.lift<1e-6){direction.x=-1;direction.z=0}
    flagStations(stations,direction,frame,x,settings.wet)
    vertex=first
    for(let i=0;i<segments;i++)for(let j=0;j<3;j++){
      write(i,j,1);write(i+1,j,1);write(i+1,j+1,1);write(i,j+1,1)
      write(i,j+1,-1);write(i+1,j+1,-1);write(i+1,j,-1);write(i,j,-1)
    }
    publish();active=true;last=frame;source=wind;lastWet=settings.wet;lastRate=rate
  }
}
