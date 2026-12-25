import {routeRegions} from './landscape-routes.js'

// Regional summer moisture, in the same geographic frame as the distant
// slopes. Monza's irrigated park sits below the alpine relief in its skyline.
const dryness={chaparral:.78,riviera:.53,orchard:.48,dunes:.35,savanna:.62,humid:-.62,
  spruce:-.35,sugi:-.43,alps:-.17,basalt:.29,caucasus:.13,pasture:-.08}
export function standClimate(track,wet){
  const region=routeRegions[track.id],heading=region?.[0]??0
  const dry=track.id==='IT'?.09:dryness[region?.[2]]??0
  const east=Math.cos(heading),north=Math.sin(heading)
  // Slowly varying belts of trees and grasses share the same soil. No
  // random draws, so settling a new verge chunk never changes the pattern.
  return (x,z)=>{
    const u=x*east-z*north,v=x*north+z*east
    const belt=Math.sin(.032*u+.014*v)*.38+Math.sin(.075*v-.019*u)*.24
    return (dry+belt)*(wet?.68:1)
  }
}

// The detailed and projected crowns share the same instance colour buffer.
// Bake the nearby stand's sky obstruction once, after the roots have been
// fitted to the banks and before the first probe or LOD swap. No camera state
// enters the bake, so a reflected stand sees the same light as the driver.
export function shadeStand(scene,wet){
  const sun=scene.userData.sunOffset
  if(!sun||sun.y<=0)return
  const inverse=1/Math.hypot(sun.x,sun.y,sun.z)
  const sx=sun.x*inverse,sy=sun.y*inverse,sz=sun.z*inverse
  const trees=[],batches=[],cells=new Map(),stride=6
  const cell=(x,z)=>Math.floor(x/24)*100000+Math.floor(z/24)
  for(const mesh of scene.children){
    if(!mesh.isInstancedMesh||!mesh.instanceColor)continue
    const kind=mesh.geometry.userData.woodlandKind
    if(kind===undefined)continue
    const m=mesh.instanceMatrix.array,radius=kind===2?.205:kind===3?.49:kind>=4?.45:.34
    const start=trees.length
    for(let offset=0;offset<m.length;offset+=16){
      const x=m[offset+12],z=m[offset+14],height=m[offset+5]
      const y=m[offset+13]+height*(kind===3?.37:kind===2?.52:.62)
      const r=Math.min(10,radius*Math.hypot(m[offset],m[offset+2]))
      const key=cell(x,z)
      // Linked lists in a flat array. Only adjacent cells can contribute.
      const last=cells.get(key)??-1
      cells.set(key,trees.length)
      trees.push(x,y,z,r,last,key)
    }
    batches.push({start,end:trees.length,colors:mesh.instanceColor.array})
  }
  const beam=wet?.032:.185,sky=wet?.122:.084
  for(const {start,end,colors} of batches){
    for(let i=start,k=0;i<end;i+=stride,k+=3){
      const x=trees[i],y=trees[i+1],z=trees[i+2],r=trees[i+3],key=trees[i+5]
      let cover=0,blocked=0
      for(let col=-1;col<=1;col++)for(let row=-1;row<=1;row++){
        for(let j=cells.get(key+col*100000+row)??-1;j>=0;j=trees[j+4]){
          if(i===j)continue
          const dx=trees[j]-x,dy=trees[j+1]-y,dz=trees[j+2]-z,b=trees[j+3]
          if(dy< -b)continue
          const d2=dx*dx+dy*dy+dz*dz
          if(d2>=576)continue
          const fade=1-d2/576
          const cone=fade*b*b/(d2+b*b+.25*r*r+.01)
          cover+=cone*Math.min(1,(dy+b)/Math.max(b,.01))
          const along=dx*sx+dy*sy+dz*sz
          if(along<=0)continue
          const width=b+.55*r
          const overlap=1-(d2-along*along)/(width*width+.01)
          if(overlap>0)blocked+=overlap*fade*b/(b+.58*r+.01)
        }
      }
      const light=sky*cover/(cover+.46)+beam*Math.min(1,blocked)
      colors[k]*=1-light*1.16
      colors[k+1]*=1-light
      colors[k+2]*=1-light*.64
    }
  }
}
