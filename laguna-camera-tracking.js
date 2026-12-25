// Estimate the pan angle of an existing trackside rig in its own deck
// coordinates. The route gate rejects adjacent roads and the position gate
// rejects stale poses. The swivel stops protect the rail and the operator.
export function makeBroadcastPan(station,length,origin,x,rest){
  const c=Math.cos(origin.yaw),s=Math.sin(origin.yaw)
  const px=x+Math.sin(rest)*.2,pz=.29+Math.cos(rest)*.2
  let previous,serial,selected=-2,angle=0,lastApplied=0,session,tilt=0,lastTilt=0
  function reset(){
    previous=undefined;selected=-2;angle=0;lastApplied=0;tilt=0;lastTilt=0
    return 0
  }
  function update(sim,visible,axisY){
    const time=sim?.clock
    if(!visible||!Number.isFinite(time)||sim.started===false||sim.finished||!(length>0))return reset()
    if(session!==sim||serial!==sim.resetSerial||time<previous){
      reset();session=sim;serial=sim.resetSerial
    }
    const dt=previous===undefined?0:Math.min(.1,time-previous)
    if(previous!==undefined&&dt<1/30)return lastApplied
    previous=time
    let best=Infinity,target=0,chosen=-2,aim=0
    const rivals=sim.settings?.race?sim.rivals:null
    for(let slot=-1;slot<(rivals?.length??0);slot++){
      const driver=slot===-1?sim:rivals[slot]
      if(!driver||driver.finished||!(driver.speed>1))continue
      const distance=slot===-1?driver.progress:driver.distance
      const ahead=((station-distance)%length+length)%length
      if(!(ahead>0&&ahead<158))continue
      const road=driver.road
      const wx=slot===-1?driver.x:road?.x+road?.rx*driver.side
      const wz=slot===-1?driver.z:road?.z+road?.rz*driver.side
      const dx=wx-origin.x,dz=wz-origin.z
      const forward=s*dx+c*dz-pz,across=c*dx-s*dz-px
      const range=forward*forward+across*across
      if(!(forward>3&&range<165*165))continue
      const yaw=Math.atan2(across,forward)-rest
      if(Math.abs(yaw)>.67)continue
      // A modest hold advantage keeps the shot on a car during a close pass.
      const score=ahead+(slot===selected?-14:0)
      if(score>=best)continue
      best=score;chosen=slot;target=Math.max(-.165,Math.min(.165,yaw))
      // Follow the point above the vehicle's own lane. The road height is
      // measured at its centre and a positive bank lowers its right side.
      const bodyY=road?.y-(road?.bank??0)*(driver.side??0)+.76
      aim=Number.isFinite(bodyY)&&Number.isFinite(axisY)?Math.max(-.153,Math.min(.104,Math.atan2(bodyY-axisY,Math.sqrt(range)))):0
    }
    selected=chosen
    const speed=chosen===-2?.38:1.3
    const response=chosen===-2?4:10
    const move=(target-angle)*-Math.expm1(-response*dt)
    angle+=Math.max(-speed*dt,Math.min(speed*dt,move))
    const tiltStep=(aim-tilt)*-Math.expm1(-response*dt)
    tilt+=Math.max(-.65*dt,Math.min(.65*dt,tiltStep))
    if(!aim&&Math.abs(tilt)<.0009)tilt=0
    if(!tilt||Math.abs(tilt-lastTilt)>.00085)lastTilt=tilt
    if(chosen===-2&&Math.abs(angle)<.0009)angle=0
    if(!angle||Math.abs(angle-lastApplied)>.00085)lastApplied=angle
    return lastApplied
  }
  return {px,pz,update,get selected(){return selected},get tilt(){return lastTilt}}
}

// Attach to a contiguous suffix of the pre-batched tower, keeping the rest
// of the platform and the tripod fixed. Always rotate from the original
// coordinates to avoid cumulative drift. The operator pivots from the waist.
export function attachBroadcastPan(mesh,pan,rig){
  const {count,level,tiltStart,tiltEnd,grips,yaw}=rig
  const axis=level+1.51,fx=Math.sin(yaw),fz=Math.cos(yaw)
  const geometry=mesh.geometry,{position,normal}=geometry.attributes
  const start=position.count-count,offset=start*3
  const positions=position.array.slice(offset),normals=normal.array.slice(offset)
  const weight=new Float32Array(count),pitch=new Float32Array(count)
  for(let i=0;i<count;i++){
    const t=Math.max(0,Math.min(1,(positions[i*3+1]-level-.862)/.27))
    weight[i]=t*t*(3-2*t)
    if(i>=tiltStart&&i<tiltEnd){
      // The last cable bends down to a fixed leg. Keep the lower ferrule
      // in place while the socket moves with the housing.
      pitch[i]=positions[i*3+1]>level+1.13?1:0
      if(!pitch[i])weight[i]=0
    }
  }
  for(const {forearm,hand,end} of grips){
    for(let i=forearm;i<hand;i++){
      const v=(positions[i*3]-pan.px)*fx+(positions[i*3+2]-pan.pz)*fz
      pitch[i]=v>-.71?1:0
    }
    pitch.fill(1,hand,end)
  }
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.36
  let applied=0,appliedTilt=0
  return (sim,visible)=>{
    const angle=pan.update(sim,visible,mesh.position.y+axis),tilt=pan.tilt
    if(applied===angle&&appliedTilt===tilt)return
    applied=angle;appliedTilt=tilt
    if(!angle&&!tilt){position.array.set(positions,offset);normal.array.set(normals,offset)}
    const cos=Math.cos(angle),sin=Math.sin(angle)
    const ct=Math.cos(tilt),st=Math.sin(tilt)
    for(let i=0;(angle||tilt)&&i<count;i++){
      const t=weight[i],j=i*3
      const c=t===1?cos:Math.cos(t*angle),s=t===1?sin:Math.sin(t*angle)
      let x=positions[j]-pan.px,z=positions[j+2]-pan.pz
      let nx=normals[j],nz=normals[j+2]
      if(pitch[i]){
        const y=positions[j+1]-axis,v=fx*x+fz*z,dv=(ct-1)*v-st*y
        const ny=normals[j+1],nv=fx*nx+fz*nz,dn=(ct-1)*nv-st*ny
        x+=fx*dv;z+=fz*dv;nx+=fx*dn;nz+=fz*dn
        position.array[offset+j+1]=axis+ct*y+st*v
        normal.array[offset+j+1]=ct*ny+st*nv
      }
      position.array[offset+j]=pan.px+c*x+s*z
      position.array[offset+j+2]=pan.pz-s*x+c*z
      normal.array[offset+j]=c*nx+s*nz
      normal.array[offset+j+2]=-s*nx+c*nz
    }
    for(const attribute of [position,normal]){
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(offset,count*3)
      attribute.needsUpdate=true
    }
  }
}
