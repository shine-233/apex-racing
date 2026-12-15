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

function pitch(axis,angle){
  const cosine=Math.cos(angle),sine=Math.sin(angle),{forward,up}=axis
  axis.forward=forward*cosine-up*sine
  axis.up=up*cosine+forward*sine
}

function roll(axis,angle){
  const cosine=Math.cos(angle),sine=Math.sin(angle),{right,up}=axis
  axis.right=right*cosine-up*sine
  axis.up=up*cosine+right*sine
}

function supportAngles(pose){
  const sine=Math.sin(pose.heading),cosine=Math.cos(pose.heading)
  const along=pose.grade*cosine+pose.bank*sine
  const across=pose.bank*cosine-pose.grade*sine
  return {pitch:Math.atan(along),roll:Math.atan2(across,Math.hypot(1,along))}
}

export function tyreProjection(opposite,hit,along,across){
  const source=opposite.pose,target=hit.pose
  const from=supportAngles(source),to=supportAngles(target)
  const heading=source.heading-target.heading,cosine=Math.cos(heading),sine=Math.sin(heading)
  const origin={
    forward:along+opposite.forward*cosine-opposite.right*sine,
    right:across+opposite.right*cosine+opposite.forward*sine,
    up:2*hit.paintRise-source.heave-source.pitch*opposite.forward-source.roll*opposite.right+target.pitch*hit.forward+target.roll*hit.right
  }
  function toDoor(axis,translate){
    roll(axis,from.roll)
    pitch(axis,from.pitch)
    const {forward,right}=axis
    axis.forward=forward*cosine-right*sine
    axis.right=right*cosine+forward*sine
    pitch(axis,-to.pitch)
    roll(axis,-to.roll)
    if(translate){
      axis.forward+=origin.forward
      axis.right+=origin.right
      axis.up+=origin.up
    }
    pitch(axis,-target.pitch)
    roll(axis,-target.roll)
  }
  const axis={forward:0,right:0,up:0},hub={...axis}
  const result={axis,hub}
  return (wheel,offset,height)=>{
    const lateral=wheel.side*Math.cos(wheel.camber)
    axis.forward=-lateral*Math.sin(wheel.steer)
    axis.right=lateral*Math.cos(wheel.steer)
    axis.up=-Math.sin(wheel.camber)
    hub.forward=offset-opposite.forward
    hub.right=wheel.offset-opposite.right
    hub.up=height
    toDoor(axis,false)
    toDoor(hub,true)
    return result
  }
}
