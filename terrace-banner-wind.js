// Use the original instance axes and top hem on every frame. A gust striking
// the reverse of a hanging banner bends it towards the stand. Limit that
// travel because the back of the cloth is close to the mounting rail.
export function swingBanner(current,start,rest,slot,breeze,clock,race,flow){
  const east=rest[slot],south=rest[slot+1],depth=rest[slot+2]
  if(!(depth>0))return
  let exposure=rest[slot+3]
  // The existing phase is fixed at each site, even when the gust turns.
  const phase=rest[slot+4]
  if(race){
    const speed=flow?Math.hypot(flow.x,flow.z):0
    if(speed>1e-6){
      const normal=(east*flow.x+south*flow.z)/(depth*speed)
      exposure=Math.max(-.36,normal)*Math.min(1.5,speed/6)
    }else exposure=0
  }
  const angle=exposure*breeze*(.036+.033*Math.sin(phase-clock*3.19))
  const sine=Math.sin(angle),cosine=Math.cos(angle)
  current[start+4]=-east*sine/depth
  current[start+5]=cosine
  current[start+6]=-south*sine/depth
  current[start+8]=east*cosine
  current[start+9]=depth*sine
  current[start+10]=south*cosine
  current[start+12]=rest[slot+5]-.605*current[start+4]
  current[start+13]=rest[slot+6]+.605*(1-cosine)
  current[start+14]=rest[slot+7]-.605*current[start+6]
}

// Clear every group on entry to still air, even if a hidden terrace was
// last seen in a gust. Further calm frames need no uploads or CPU work.
export function updateBannerGroups(groups,breeze,clock,race,flow){
  for(const {mesh,rest} of groups){
    if(!mesh.visible&&(!race||flow))continue
    const current=mesh.instanceMatrix.array
    for(let start=0,slot=0;slot<rest.length;start+=16,slot+=8){
      swingBanner(current,start,rest,slot,breeze,clock,race,flow)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}
