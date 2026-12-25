// Turn 2 exit. Work in the stand's frame so the end markers and banners
// move with the concrete plinth when terrain fitting raises the back row.
const navy=0x183d5f,ivory=0xf8f7f0,disc=0xbc002d,steel=0x697780

export function addCStandEnd({box,beam,face,detail,near},side,edge,back,top){
  // Raise the sign above the intervening Turn 2 crowd and the oak canopy.
  // The two braced frames share a corner upright on the rear landing.
  const y=top+5.99,z=back+1.335
  const corner=[side*(edge-.25),back+.057]
  const rear=[side*(edge-2.26),corner[1]],outer=[corner[0],back+2.22]
  for(const [x,t] of [corner,rear,outer]){
    box(x,top+3.48,t,.14,6.96,.14,steel)
    box(x,top+.065,t,.31,.13,.25,steel)
  }
  for(const tip of [rear,outer]){
    const at=(p,h)=>[p[0],top+h,p[1]]
    for(const h of [2.4,4.8]){
      beam(at(corner,h),at(tip,h),.13,steel)
      beam(at(corner,h-2.3),at(tip,h-.07),.085,steel)
      if(detail)beam(at(tip,h-2.3),at(corner,h-.07),.085,steel)
    }
  }
  box(side*(edge-1.28),y,back+.18,2.66,2.33,.12,navy)
  // Horizontal coordinates increase towards the viewer's right on either
  // end. The same strip winding then works for drivers and their mirrors.
  const end=(u,v,d)=>[side*(edge+d),v,z-side*u]
  box(side*(edge+.105),y,z,.11,2.33,2.43,navy)
  for(const v of [y-.84,y+.84]){
    box(corner[0],v,z,.112,.112,2.56,steel)
    for(const t of [back+.47,back+2.22])box(side*(edge-.09),v,t,.34,.102,.104,steel)
  }
  // Cut the two open C shapes directly into the batch, with the opening
  // always on the right. No font atlas or second material pass is needed.
  const steps=detail?18:10
  const point=(i,r)=>{
    const angle=(.21+1.58*i/steps)*Math.PI
    return [r*Math.cos(angle),y+r*Math.sin(angle)]
  }
  for(let i=0;i<steps;i++){
    const segment=[point(i,.87),point(i+1,.87),point(i+1,.55),point(i,.55)]
    face(segment.map(([u,v])=>end(u,v,.178)),ivory)
    face(segment.map(([u,v])=>[side*(edge-1.28)+u,v,back+.258]),ivory)
  }

  // A tensioned home flag below the handrail. The red and white pieces
  // share the same folded boundary, including the tips of the disc. A
  // separate flat decal would either disappear into the cloth or float.
  const height=2.4,half=height*.75,r=height*.3,cy=2.46,cz=back+2.1
  for(const sign of [-1,1]){
    const v=cy+sign*height/2
    box(side*(edge+.098),v,cz,.064,.065,2*half+.1,steel)
    for(const u of [-1.68,1.68])box(side*(edge+.038),v,cz+u,.135,.114,.103,steel)
  }
  const fabric=(u,v)=>{
    const billow=(1-(u/half)**2)*(.084+.048*Math.sin(8*u+.6))
    return [side*(edge+.135+billow*(1-Math.abs(v)/(height/2))),cy+v,cz-side*u]
  }
  const segments=detail?14:8
  let last
  const column=(u,h)=>{
    const low=fabric(u,-h),high=h?fabric(u,h):low
    const bottom=fabric(u,-height/2),ceiling=fabric(u,height/2)
    if(last){
      face([last.bottom,bottom,low,last.low],ivory)
      face([last.high,high,ceiling,last.ceiling],ivory)
      if(h||last.h){
        const points=[last.low,low]
        if(h)points.push(high)
        if(last.h)points.push(last.high)
        face(points,disc)
      }
    }
    last={low,high,bottom,ceiling,h}
  }
  column(-half,0)
  column(-1.25,0)
  for(let i=0;i<=segments;i++){
    const a=i*Math.PI/segments
    column(-r*Math.cos(a),i===0||i===segments?0:r*Math.sin(a))
  }
  column(1.25,0)
  column(half,0)

  // Fastener plates and folded edge tape are part of the same distance
  // suffix as the spectators' sleeves. Keep the full silhouette at range.
  if(!near)return
  for(const sign of [-1,1]){
    for(const u of [-.89,.89]){
      const v=y+sign*.82
      const plate=[[-.058,-.041],[.058,-.041],[.058,.041],[-.058,.041]]
      near.push([plate.map(([a,b])=>end(u+a,v+b,.173)),steel])
    }
    const v=sign*height/2
    for(const u of [-1.68,0,1.68]){
      const tie=(a,b)=>[side*(edge+.152),cy+v+b,cz-side*(u+a)]
      near.push([[tie(-.035,-.078),tie(.035,-.078),tie(.035,.078),tie(-.035,.078)],0xd1d1c8])
    }
  }
}
