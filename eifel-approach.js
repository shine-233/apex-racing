// Sight lines on either side of a normal reading distance. Average unit
// vectors to avoid bias toward the far sample or a discontinuity at ±π.
// The driver eye height and reading distances are model estimates in metres.
export function eifelApproach(path,spot,height,lead){
  const index=Math.round(spot.station/path.step)
  let east=0,south=0,rise=0
  for(const factor of [.63,1,1.37]){
    const row=path.get(index-Math.round(lead*factor/path.step))
    const dx=row.x-spot.east,dz=row.z-spot.south
    const inv=1/Math.max(.001,Math.hypot(dx,dz))
    east+=dx*inv;south+=dz*inv;rise+=(spot.up+height-row.y-.97)*inv
  }
  // add() applies the local road yaw itself. Keep both uprights plumb,
  // limiting only the adjustable display hinge to its physical clearance.
  return {angle:spot.row.yaw+Math.atan2(east,south),pitch:Math.max(-.16,Math.min(.16,Math.atan(rise/3)))}
}

export function eifelBoardLOD(mesh,frames,simple){
  // All names and all frames are batched once for the entire 20.832 km lap.
  // A single circuit-wide bounding sphere would never demote their geometry.
  const detailed=mesh.geometry
  return sim=>{
    const range=mesh.geometry===detailed?114:100
    mesh.geometry=frames.some(([{elements:m}])=>
      (sim.x-m[12])**2+(sim.z-m[14])**2<range*range)?detailed:simple
  }
}


