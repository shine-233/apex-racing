import {windVector} from './race-wind.js'
import {visualWind} from './visual-race-wind.js'

// A sleeve rotates around the spindle. Preserve arc length while it droops
// and keep the mouth vertical even when the open tail hangs in calm air.
// The nominal full-extension speed and flutter amplitude are estimates.
export function windsockPose(out,wind,clock,yaw=0){
  const vector=windVector(wind,clock)
  const x=vector?.x??0,z=vector?.z??0,speed=Math.hypot(x,z)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  out.x=speed>1e-6?(c*x-s*z)/speed:1
  out.z=speed>1e-6?(s*x+c*z)/speed:0
  out.lift=Math.min(1,speed/7.8)
  return out
}

// Existing meshes have coloured inner/outer surfaces, rings and hangers.
// Store only the movable vertices. Group equal axial stations so trigonometry
// and the centreline integration run once per ring, not per duplicate vertex.
export function bindWindsock(mesh,{first=0,stop=mesh.geometry.attributes.position.count,clothStart=first,clothEnd=stop,hemStart=stop,mouth=0,height=0,length,yaw=0,droop=()=>0,sway=()=>0,rate=20,phase=0,restorePractice=true}){
  const geometry=mesh.geometry,{position,normal}=geometry.attributes
  const from=3*first,to=3*stop,points=position.array.slice(from,to),normals=normal.array.slice(from,to)
  const rings=new Map(),sections=[]
  for(let i=0;i<points.length;i+=3){
    // Clamp the entire bridle to the swivel and the reinforced hem to the
    // last ring. Their thickness must never become a separate cloth station.
    const index=first+i/3,u=points[i]-mouth
    const t=index>=hemStart?1:index<clothStart||index>=clothEnd?0:Math.max(0,Math.min(1,u/length))
    const key=Math.round(t*100000)
    let ring=rings.get(key)
    if(!ring){
      ring={t,vertices:[],oy:height-droop(t),oz:sway(t)}
      rings.set(key,ring);sections.push(ring)
    }
    ring.vertices.push(i)
  }
  sections.sort((a,b)=>a.t-b.t)
  // Sampling historical gusts must never rewind the wind object used by the
  // physics loop. Reuse a private sample for the entire cloth and all frames.
  const pose={},sample={}
  let last,source,active=false
  function publish(){
    for(const attr of [position,normal]){
      attr.clearUpdateRanges();attr.addUpdateRange(from,to-from);attr.needsUpdate=true
    }
    geometry.computeBoundingSphere()
    if(geometry.boundingBox)geometry.computeBoundingBox()
  }
  return function update(sim,distanceSquared=0){
    if(!mesh.visible)return
    if(restorePractice&&!sim?.settings?.race){
      if(active){position.array.set(points,from);normal.array.set(normals,from);publish();active=false}
      return
    }
    const wind=sim?.settings?.race?sim.wind:null
    const time=Number.isFinite(sim?.clock)?sim.clock:0
    const stride=distanceSquared>260*260?4:distanceSquared>130*130?2:1
    const frame=wind?Math.floor(time*rate):0
    if(active&&source===wind&&(!wind||sample.id===wind.id&&sample.yaw===wind.yaw&&sample.base===wind.base)&&frame>=last&&frame-last<stride)return
    active=true;last=frame;source=wind
    const clock=frame/rate
    if(wind)visualWind(sample,wind,clock)
    const delay=wind?.id==='gust'?length/Math.max(3,wind.base):0
    if(!delay)windsockPose(pose,wind?sample:null,clock,yaw)
    let cx=0,cz=0,y=height,previous=0
    for(const ring of sections){
      const {t,oy,oz,vertices}=ring
      // Integrate the independently delayed tangent of each section. This
      // keeps the fabric attached to the inlet during changes in direction.
      if(delay)windsockPose(pose,sample,Math.max(0,clock-t*delay),yaw)
      const {x:dx,z:dz,lift}=pose
      if(t===0){cx=dx*mouth;cz=dz*mouth}
      const a=(1-lift)*1.51*(1-Math.exp(-t*14))+.08*lift*t+.06*lift*t*Math.sin(8.3*clock-7*t+phase)
      const b=.122*lift*t*Math.sin(9.2*clock-6.3*t+phase)
      const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
      const ds=(t-previous)*length
      const fx=dx*cb-dz*sb,fz=dz*cb+dx*sb
      cx+=ds*ca*fx;cz+=ds*ca*fz;y-=ds*sa;previous=t
      for(const i of vertices){
        const k=from+i,u=points[i]-mouth-length*t,v=points[i+1]-oy,w=points[i+2]-oz
        const axis=u*ca+v*sa
        position.array[k]=cx+fx*axis-fz*w
        position.array[k+1]=y+v*ca-u*sa
        position.array[k+2]=cz+fz*axis+fx*w
        const nx=normals[i],ny=normals[i+1],nz=normals[i+2],na=nx*ca+ny*sa
        normal.array[k]=fx*na-fz*nz
        normal.array[k+1]=ny*ca-nx*sa
        normal.array[k+2]=fz*na+fx*nz
      }
    }
    publish()
  }
}

// A light, open-ended five-band sleeve for the two elevated Laguna sites.
// Draw both faces explicitly in the same material as the original platform.
export function buildLagunaSleeve({beam,face,detail,vertexCount}){
  const slices=detail?12:8,n=detail?15:5
  const ring=(t,j)=>{
    const angle=j*2*Math.PI/slices,r=.245-.143*t
    return [.33+2.04*t,Math.cos(angle)*r,Math.sin(angle)*r]
  }
  for(let j=0;j<slices;j++){
    if(j%(slices/4)===0)beam([0,0,0],ring(0,j),.019,0x72777a)
    beam(ring(0,j),ring(0,j+1),.021,0x394146)
  }
  const clothStart=vertexCount()
  for(let j=0;j<slices;j++){
    for(let i=0;i<n;i++){
      const a=i/n,b=(i+1)/n,white=Math.floor(i*5/n)%2===1
      const quad=[ring(a,j),ring(a,j+1),ring(b,j+1),ring(b,j)]
      face(quad,white?0xf5f1e7:0xea5322)
      face([...quad].reverse(),white?0xccc6b7:0xbe4224)
    }
  }
  return clothStart
}
