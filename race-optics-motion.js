import {Frustum,Matrix4,Sphere,Vector3} from 'three'
import {opticsLowLight,opticsWetness,opticsWiperPhase} from './race-optics-weather.js'

// Simulation time sets the shutter angle. Wall time only guards against a
// suspended tab. A slow frame can still carry useful exposure information.
export function frameResponse(continuous,seconds,gap){
  const meter=continuous&&gap>=0&&gap<1500&&seconds>=0&&seconds<.8
  const valid=meter&&seconds<=.25
  const temporal=valid?Math.min(1,.05/Math.max(.05,seconds)):0
  const shutter=valid&&seconds>0?Math.min(2,1/(60*seconds)):0
  return {valid,meter,temporal,shutter}
}

// Rain highlights already soften the image. Reduce synthetic streaking while
// the external lens is wet so braking boards and road edges remain legible.
export function motionBlurScale(settings,sim){
  const lowLight=opticsLowLight(settings,sim)
  if(!settings?.wet)return lowLight ? .82 : 1
  return Math.max(.56,1-.28*opticsWetness(sim)-.16*opticsWiperPhase(sim))*(lowLight ? .82 : 1)
}

export function temporalHistoryScale(settings,sim){
  return settings?.wet ? 1-.38*opticsWetness(sim) : 1
}

// Return the old-minus-new UV jitter displacement. Subtract it from the
// measured old-minus-current screen position to leave camera and car motion.
export function jitterVelocity(out,last,next,width,height,native){
  return out.set((next[0]-last[0])/(16*width),(next[1]-last[1])*(native?-1:1)/(16*height))
}

// Use fixed uniform slots so overtaking changes only their values, never the
// material or its bound matrix objects. History belongs to a vehicle, not the
// slot it happened to occupy during the previous frame.
export function motionVehicles(limit=8){
  const frustum=new Frustum(),sphere=new Sphere(),eye=new Vector3()
  const slots=Array.from({length:limit},()=>({local:new Matrix4(),move:new Matrix4()}))
  const history=new WeakMap(),nearby=[],inverse=new Matrix4(),offset=new Matrix4()
  const bindings=Array.from({length:limit+1},(_,count)=>{
    const inputs={}
    for(let i=0;i<count;i++){
      inputs['local'+i]=slots[i].local
      inputs['move'+i]=slots[i].move
    }
    return inputs
  })
  function select(root,car){
    if(!root?.visible||!car)return
    const width=car.width||2,height=car.height||1.35,length=car.length||4.8
    sphere.center.set(0,height*.5,0).applyMatrix4(root.matrixWorld)
    sphere.radius=.52*Math.hypot(width,height,length)
    if(!frustum.intersectsSphere(sphere))return
    const distance=sphere.center.distanceToSquared(eye)
    let index=nearby.length
    while(index>0&&nearby[index-1].distance>distance)index--
    if(index>=limit)return
    let entry=history.get(root)
    if(!entry){entry={old:new Matrix4(),bounds:new Matrix4(),last:-2};history.set(root,entry)}
    entry.root=root;entry.distance=distance
    // The root is on the road. Leave a small allowance for suspension,
    // mirrors and body roll while excluding stationary asphalt underneath.
    entry.bounds.makeScale(1/(width*.54+.05),1/(height*.53+.035),1/(length*.52+.04))
      .multiply(offset.makeTranslation(0,-height*.53-.06,0))
    nearby.splice(index,0,entry)
    if(nearby.length>limit)nearby.pop()
  }
  return function track(camera,current,previous,sim,rig,opponents,cam,turn,valid){
    nearby.length=0
    frustum.setFromProjectionMatrix(current,camera.coordinateSystem)
    eye.setFromMatrixPosition(camera.matrixWorld)
    if(cam<3)select(rig?.root,sim.car)
    for(let i=0;i<opponents.length;i++)select(opponents[i].root,sim.rivals?.[i]?.car??sim.car)
    const count=Math.min(limit,opponents.length+Number(cam<3))
    for(let i=0;i<count;i++){
      const slot=slots[i],entry=nearby[nearby.length-1-i]
      if(!entry){
        // The disabled transform maps every fragment outside the unit box.
        slot.local.makeScale(0,0,0).setPosition(2,2,2);slot.move.identity();continue
      }
      const world=entry.root.matrixWorld
      if(!valid||entry.last!==turn-1)entry.old.copy(world)
      inverse.copy(world).invert().multiply(camera.matrixWorld)
      slot.local.multiplyMatrices(entry.bounds,inverse)
      slot.move.multiplyMatrices(previous,entry.old).multiply(inverse)
      entry.old.copy(world);entry.last=turn
    }
    return {count,inputs:bindings[count]}
  }
}
