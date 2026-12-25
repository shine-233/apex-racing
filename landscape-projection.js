// A projected ring is a scaled copy of the landscape about the active eye.
// Keep the survey transform intact for picking, mirrors and the next pass.
// Replacing the preview by the HD survey only changes the scale and datum.
const projections=new WeakMap()

export function projectRidge(ring,scale,vertical=scale,local=false){
  const {ridgeOrigin:origin,ridgeShift:shift}=ring.userData
  if(!origin?.isVector3)return ()=>{}
  const active=projections.get(ring)
  if(active){
    active.restore()
    const old=active.projection
    active.projection={scale,vertical,local}
    return ()=>{active.restore();active.projection=old}
  }
  const before=ring.onBeforeRender,after=ring.onAfterRender
  const ownBefore=Object.hasOwn(ring,'onBeforeRender'),ownAfter=Object.hasOwn(ring,'onAfterRender')
  const previous=shift?.clone()
  let ox=0,oy=0,oz=0,adjusted=false
  function restore(){
    if(!adjusted)return
    const world=ring.matrixWorld.elements
    world[12]=ox;world[13]=oy;world[14]=oz
    if(previous)shift.copy(previous)
    adjusted=false
  }
  const state={restore,projection:{scale,vertical,local}}
  projections.set(ring,state)
  function prepare(renderer,scene,camera,geometry,material,group){
    restore()
    if(ownBefore)before.call(ring,renderer,scene,camera,geometry,material,group)
    const world=ring.matrixWorld.elements,eye=camera.matrixWorld.elements
    ox=world[12];oy=world[13];oz=world[14]
    const {scale,vertical,local}=state.projection
    const dx=origin.x-eye[12],dy=(local?0:origin.y)-eye[13],dz=origin.z-eye[14]
    world[12]=eye[12]+dx*scale
    world[13]=eye[13]+(scale===vertical?dy*scale:Math.max(-29,Math.min(29,dy*vertical)))
    world[14]=eye[14]+dz*scale
    // Variable-range summits use this same origin in their vertex shader.
    if(previous){previous.copy(shift);shift.set(dx,dy,dz)}
    adjusted=true
  }
  function finish(renderer,scene,camera,geometry,material,group){
    restore()
    if(ownAfter)after.call(ring,renderer,scene,camera,geometry,material,group)
  }
  ring.onBeforeRender=prepare
  ring.onAfterRender=finish
  return ()=>{
    restore()
    projections.delete(ring)
    if(ring.onBeforeRender===prepare){
      if(ownBefore)ring.onBeforeRender=before
      else delete ring.onBeforeRender
    }
    if(ring.onAfterRender===finish){
      if(ownAfter)ring.onAfterRender=after
      else delete ring.onAfterRender
    }
  }
}
