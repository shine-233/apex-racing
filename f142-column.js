// Existing 458 packs have a round steering column lip above the bottom of
// the gear window. New Blender exports already include this tapered profile.
export function fitF142Column(model){
  const mesh=model.getObjectByName('F142Dash_Black')
  if(!mesh?.isMesh||mesh.parent?.name!=='F142Cockpit')return
  const {position,normal}=mesh.geometry.attributes
  if(!position||!normal||position.count!==normal.count)return
  // Recognize the unmodified, 65.11 mm outer rim at the cluster end. The
  // same black mesh also carries switches, fasteners and the tachometer hub.
  let round=false
  for(let i=0;i<position.count;i++){
    const up=position.getY(i)+.242
    if(up>.064 && Math.abs(position.getZ(i)+.562)<.00001 &&
       Math.abs(Math.hypot(position.getX(i),up)-.06511)<.00001){round=true;break}
  }
  if(!round)return
  for(let i=0;i<position.count;i++){
    const up=position.getY(i)+.242,depth=position.getZ(i)
    if(up<=0||depth<-.56201||depth>-.51599)continue
    const radius=Math.hypot(position.getX(i),up)
    if(radius<.0632||radius>.06677)continue
    // Match bpycar_f142_cockpit.column in metres. The quadratic drop has a
    // continuous tangent at the sides and vanishes at the wheel end.
    const h=up/.065,t=Math.max(0,(-.516-depth)/.046)
    position.setY(i,position.getY(i)-.013*h*h*t)
    // Inverse transpose of the local deformation, preserving smooth normals.
    const x=normal.getX(i),y=normal.getY(i)/(1-.4*h*t),z=normal.getZ(i)-y*.013*h*h/.046
    const scale=1/(Math.hypot(x,y,z)||1)
    normal.setXYZ(i,x*scale,y*scale,z*scale)
  }
  position.needsUpdate=normal.needsUpdate=true
}
