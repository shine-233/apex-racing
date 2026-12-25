// Local occupancy for roadside generation. Use metres throughout, store
// only a center and a clearance radius, and visit intersecting cells only.
const span=32
export class VenueSpace{
  constructor(points,includeRoadWidth=false){
    this.cells=new Map()
    this.max=0
    if(points)for(const p of points)this.add(p.x,p.z,includeRoadWidth?p.width:0)
  }
  add(x,z,radius){
    if(!Number.isFinite(radius))return
    const key=Math.floor(x/span)*65536+Math.floor(z/span)
    let group=this.cells.get(key)
    if(!group)this.cells.set(key,group=[])
    group.push(x,z,radius)
    if(this.max<radius)this.max=radius
  }
  clear(x,z,radius,cutoff=Infinity,gap=0){
    const window=radius+Math.min(this.max,cutoff)+gap+.00001
    const xMax=Math.floor((x+window)/span),zMax=Math.floor((z+window)/span)
    for(let u=Math.floor((x-window)/span);u<=xMax;u++){
      for(let v=Math.floor((z-window)/span);v<=zMax;v++){
        const group=this.cells.get(u*65536+v)
        if(!group)continue
        for(let i=0;i<group.length;i+=3){
          const size=group[i+2]
          if(size<cutoff&&(group[i]-x)**2+(group[i+1]-z)**2<(size+radius+gap)**2)return false
        }
      }
    }
    return true
  }
}

// Placement exclusion zones never wrap over the line. Preserve open ends
// and merge only overlapping intervals on the same side of the road.
export function venueZones(sites){
  const sides=[[],[]]
  for(const [station,side,extent=0] of sites){
    if(!Number.isFinite(station+extent))continue
    for(let i=0;i<2;i++)if(!side||side===2*i-1)sides[i].push([station-extent,station+extent])
  }
  for(const list of sides){
    list.sort((a,b)=>a[0]-b[0])
    let count=0
    for(const range of list){
      const last=list[count-1]
      if(count&&last[1]>range[0])last[1]=Math.max(last[1],range[1])
      else list[count++]=range
    }
    list.length=count
  }
  return (station,side,reach)=>{
    const list=sides[side===1?1:0]
    let lo=0,hi=list.length
    while(lo<hi){
      const mid=(lo+hi)>>>1
      if(list[mid][1]<=station-reach)lo=mid+1
      else hi=mid
    }
    return lo<list.length&&list[lo][0]<station+reach
  }
}
