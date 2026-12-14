export function exposedTyre(car,body,reach,lateral){
  if(car.type!=='F'||!lateral)return null
  const wheel=body.wheels?.[(reach>=0?0:2)+(lateral>0?1:0)]
  if(!wheel)return null
  const along=reach-(wheel.front?1:-1)*car.base*.5,across=lateral-wheel.offset
  const sine=Math.sin(wheel.steer),cosine=Math.cos(wheel.steer)
  return Math.abs(along*cosine+across*sine)<=wheel.radius&&Math.abs(across*cosine-along*sine)<=wheel.tyreWidth*.5+.025?wheel:null
}

export function parallelTyre(car,body,reach,lateral,front){
  if(car.type!=='F'||Math.abs(reach)>.025||Math.abs(lateral)<car.width*.49)return null
  const wheel=body.wheels?.[(front?0:2)+(lateral>0?1:0)]
  if(!wheel)return null
  const extent=Math.abs(wheel.offset)+Math.abs(Math.cos(wheel.steer))*wheel.tyreWidth*.5+Math.abs(Math.sin(wheel.steer))*wheel.radius
  return extent>=Math.abs(lateral)-.035?wheel:null
}

export function wallTyre(car,body,reach,lateral){
  return parallelTyre(car,body,reach,lateral,true)||parallelTyre(car,body,reach,lateral,false)||exposedTyre(car,body,reach,lateral)
}
