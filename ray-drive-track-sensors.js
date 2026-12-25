import {roadQuad} from './ray-drive-batch.js'

// Match the solid roadside equipment in monza-detail.js timing(). The thin
// pavement loops and painted markings remain in the normal scene capture.
// Entries are half-length, inner/outer verge offset, bottom/top and colour.
const housings=[
  [.178,5.422,5.54,.96,1.115,0x4c5150],
  [.063,5.438,5.526,1.115,1.65,0x858885],
  [.141,5.307,5.52,1.35,1.574,0xbdbcaf],
  [.165,5.237,5.52,1.575,1.599,0x747a78],
  [.099,5.374,5.502,1.133,1.278,0x343f44]
]

export function traceTrackSensors(path,progress,detailed,project,batch){
  const {track,step,count}=path
  if(track?.id!=='IT'||!Number.isFinite(progress)||!(track.length>0&&step>0&&count>1))return
  const wall=track.width+5.52
  const row=i=>path.get((i%count+count)%count)
  // The visible strips interpolate two cross sections *after* applying each
  // endpoint's width, lateral direction and bank. Do the same at lap zero.
  function point(at,side,margin,height){
    const t=at/step,i=Math.floor(t),f=t-i,a=row(i),b=row(i+1)
    const u=side*((a.width??track.width)+margin),v=side*((b.width??track.width)+margin)
    const y=(p,d)=>p.y-(p.bank??0)*Math.max(-wall,Math.min(wall,d))
    const mix=(x,z)=>x+(z-x)*f
    return project(mix(a.x+a.rx*u,b.x+b.rx*v),mix(y(a,u),y(b,v))+height,mix(a.z+a.rz*u,b.z+b.rz*v))
  }
  function station(at){
    if(!Number.isFinite(at))return
    const distance=Math.abs(progress-at)%track.length
    if(Math.min(distance,track.length-distance)>19)return
    for(const side of [-1,1]){
      function box(half,inner,outer,low,high,color){
        const list=batch(color)
        function section(d){
          const a=point(d,side,inner,low),b=point(d,side,inner,high)
          if(inner===outer)return [a,b]
          return [a,b,point(d,side,outer,low),point(d,side,outer,high)]
        }
        let previous=section(at-half)
        if(inner!==outer)roadQuad(list,...previous)
        // Split longitudinal faces at every road row, just like the mesh.
        let index=Math.floor((at-half)/step)+1
        for(;;){
          const last=index*step>=at+half-.00001
          const next=section(last?at+half:index++*step)
          roadQuad(list,previous[0],previous[1],next[0],next[1])
          if(inner!==outer){
            roadQuad(list,previous[2],previous[3],next[2],next[3])
            roadQuad(list,previous[2],previous[0],next[2],next[0])
            roadQuad(list,previous[1],previous[3],next[1],next[3])
          }
          previous=next
          if(last)break
        }
        if(inner!==outer)roadQuad(list,...previous)
      }
      for(let i=0;i<(detailed?5:3);i++)box(...housings[i])
      box(.112,5.306,5.306,1.365,1.55,0x27292b)
      box(.054,5.304,5.304,1.415,1.51,side>0?0xee8c24:0x3d5962)
    }
  }
  if(Number.isFinite(track.speedTrap)){station(track.speedTrap-6);station(track.speedTrap)}
  station(track.sectors?.[1]);station(track.sectors?.[2])
}
