const halfWidth=.91,railOffset=halfWidth-.087,treadRun=.5,walkGrade=.15
const timber=0x80613f,tread=0xb1a18a,nosing=0xc4b49b,steel=0x6d716e,gravel=0x968771

// The diagonal runs between the mapped trees at 2531 and 2552. Both offsets
// are measured from the spectator rail, on the side away from the road.
export const corkscrewAccess={station:2540,exitStation:2544,near:1.45,far:13.4,width:2*halfWidth}

export function inHillsideAccess(x,z,start,end,margin=.54){
  const dx=end[0]-start[0],dz=end[1]-start[1],square=dx*dx+dz*dz
  const mix=square?Math.max(0,Math.min(1,((x-start[0])*dx+(z-start[1])*dz)/square)):0
  return Math.hypot(x-start[0]-dx*mix,z-start[1]-dz*mix)<halfWidth+margin
}

export function hillsideAccessLayout(start,end,ground){
  const dx=end[0]-start[0],dz=end[1]-start[1],length=Math.hypot(dx,dz)
  if(!Number.isFinite(length)||length<.1)return null
  const count=Math.ceil(length/treadRun),run=length/count,rx=dz/length,rz=-dx/length
  const at=(s,u)=>[start[0]+s*dx+u*rx,start[1]+s*dz+u*rz]
  // Sample inside the panel as well as on its edges. The final surface is
  // the higher of the terrain and the triangulated bank at each point.
  const offsets=[-halfWidth,-railOffset,-.6,-.3,0,.3,.6,railOffset,halfWidth]
  const rows=[]
  for(let i=0;i<=4*count;i++){
    const heights=offsets.map(u=>ground(...at(i/(4*count),u)))
    if(!heights.every(Number.isFinite))return null
    rows.push({high:Math.max(...heights),edge:[heights[0],heights.at(-1)],foot:[heights[1],heights.at(-2)]})
  }
  const panels=[]
  for(let i=0;i<count;i++){
    const samples=rows.slice(4*i,4*i+5),a=samples[0].high,b=samples[4].high
    const steep=Math.abs(a-b)/run>walkGrade||samples.some(({high},j)=>high>a+(b-a)*j/4+.025)
    const deck=Math.max(...samples.map(row=>row.high))+.055
    panels.push({s0:i/count,s1:(i+1)/count,steep,top:steep?[deck,deck]:[a+.055,b+.055],
      bottom:[0,1].map(j=>Math.min(...samples.map(row=>row.edge[j]))-.11)})
  }
  return {at,panels,run,foot:(i,side)=>rows[4*i].foot[side<0?0:1]}
}

export function buildHillsideAccess({beam,face,detail},start,end,ground,near){
  const layout=hillsideAccessLayout(start,end,ground)
  if(!layout)return
  const {at,panels,run,foot}=layout
  const point=(s,u,h)=>{const [x,z]=at(s,u);return [x,h,z]}
  // Use the same index suffix as the spectators' small accessories.
  const trim=(points,color)=>near?near.push([points,color]):face(points,color)
  function strip(s0,s1,y0,y1,half){
    return [point(s0,-half,y0),point(s1,-half,y1),point(s1,half,y1),point(s0,half,y0)]
  }
  let prior
  for(const [i,panel] of panels.entries()){
    const {s0,s1,steep,top:[y0,y1],bottom:[left,right]}=panel
    const upper=strip(s0,s1,y0,y1,halfWidth)
    const lower=strip(s0,s1,0,0,halfWidth)
    lower[0][1]=lower[1][1]=left;lower[2][1]=lower[3][1]=right
    face(upper,steep?tread:gravel)
    for(const j of [0,2]){const k=j+1;face([lower[j],lower[k],upper[k],upper[j]],timber)}
    if(i===0)face([lower[3],lower[0],upper[0],upper[3]],timber)
    if(i===panels.length-1)face([lower[1],lower[2],upper[2],upper[1]],timber)
    if(prior&&Math.abs(prior.top[1]-y0)>1e-6){
      const [a,b]=[prior.top[1],y0]
      // Winding follows the signed rise, so the visible face always looks downhill.
      face([point(s0,-halfWidth,a),point(s0,-halfWidth,b),point(s0,halfWidth,b),point(s0,halfWidth,a)],timber)
    }
    if(detail&&steep){
      const frac=.043/run*(s1-s0)
      const next=panels[i+1]
      if(y0>(prior?.top[1]??-Infinity)+.025)trim(strip(s0,s0+frac,y0+.006,y0+.006,halfWidth-.07),nosing)
      if(y1>(next?.top[0]??-Infinity)+.025)trim(strip(s1-frac,s1,y1+.006,y1+.006,halfWidth-.07),nosing)
    }
    prior=panel
  }
  // Break the rail only at the two open entries. Every span meets its post
  // exactly, and local anchorage extends into the finished hillside.
  const spans=Math.max(1,Math.ceil(panels.length*run/(detail?1.72:2.65)))
  for(const side of [-1,1]){
    const u=side*railOffset
    let last,lastSection
    for(let span=0;span<=spans;span++){
      const i=Math.round(span*panels.length/spans),s=i/panels.length
      const y=Math.max(panels[i]?.top[0]??-Infinity,panels[i-1]?.top[1]??-Infinity)
      const top=point(s,u,y+1.02)
      beam(point(s,u,foot(i,side)-.11),point(s,u,y+1.04),.075,steel)
      if(last)beam(last,top,.066,steel)
      last=top
      if(detail){
        // The ends of each mid-rail sit inside the posts. Leave the caps out.
        const section=[point(s,u-.025,y+.495),point(s,u-.025,y+.545),
          point(s,u+.025,y+.545),point(s,u+.025,y+.495)]
        if(lastSection)for(let k=0;k<4;k++){
          const j=(k+1)%4
          trim([lastSection[k],section[k],section[j],lastSection[j]],steel)
        }
        lastSection=section
      }
    }
  }
}

