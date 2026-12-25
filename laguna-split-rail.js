// Timber rails on the existing hillside footprint. Local distances in metres
// are estimated. Geometry is baked into the site's existing draw call.
export function splitRail({beam,face,detail},stations,side,ground){
  const boards=[0x97744d,0x8a6845,0x9d7954,0x876645,0x97704a]
  const steel=0x625f57,grain=0xb59266
  const posts=stations.map(([x,y,z],i)=>{
    const start=stations[Math.max(0,i-1)],end=stations[Math.min(i+1,stations.length-1)]
    const dx=end[0]-start[0],dz=end[2]-start[2],length=Math.hypot(dx,dz)
    const tx=length?dx/length:0,tz=length?dz/length:-1
    const point=(along,h,inward)=>[x+along*tx+inward*tz*side,y+h,z+along*tz-inward*tx*side]
    const terminal=i===0||i===stations.length-1
    const half=terminal?.094:.071,cap=terminal?1.268:1.218
    function ring(h,w){
      const points=[point(-w,h,w),point(w,h,w),point(w,h,-w),point(-w,h,-w)]
      return side>0?points.reverse():points
    }
    const base=ring(-.16,half),head=ring(cap-.024,half)
    const top=detail?ring(cap,half-.024):head
    for(const p of base)p[1]=Math.min(p[1],ground(p[0],p[2])-.085)
    for(let k=0;k<4;k++){
      const j=(k+1)%4
      face([base[k],base[j],head[j],head[k]],boards[(i+k%2)%boards.length])
      if(detail)face([head[k],head[j],top[j],top[k]],grain)
    }
    face(top,grain)
    return {point,half}
  })
  for(let i=1;i<posts.length;i++){
    const a=posts[i-1],b=posts[i],offset=i%2?1:-1
    for(const h of [.43,1.04]){
      beam(a.point(-.044,h,offset*(a.half+.046)),b.point(.044,h,offset*(b.half+.046)),.113,boards[(i+(h>1?2:0))%boards.length])
      if(detail)for(const [post,along] of [[a,.023],[b,-.023]]){
        const outer=post.half+.104
        beam(post.point(along,h,offset*(outer-.018)),post.point(along,h,offset*(outer+.016)),.039,steel,true)
      }
    }
  }
  if(!detail||posts.length<2)return
  for(const i of [0,posts.length-1]){
    const a=posts[i],b=posts[i?i-1:1]
    beam(a.point(0,1.11,-.233),b.point(0,.21,-.233),.086,0x755338)
    for(const [post,h] of [[a,1.11],[b,.21]])beam(post.point(0,h,-.276),post.point(0,h,-post.half+.01),.071,steel)
    if(posts.length===2)break
  }
}
