import {Quaternion,Vector3} from 'three'

const offset=new Vector3(),relative=new Quaternion()
const fade=(value,low,high)=>{
  const t=Math.max(0,Math.min(1,(value-low)/(high-low)))
  return 1-t*t*(3-2*t)
}

// Road texels are stationary even when the viewer is travelling or turns
// to look behind. Ignore rival motion and camera angle for this receiver.
export function drivePavementConfidence(pose,root,clock){
  const elapsed=clock-pose.clock
  if(!(elapsed>=0&&elapsed<.48))return 0
  return Math.min(fade(elapsed,.24,.48),fade(pose.position.distanceToSquared(root.position),144,441))
}

// Use the actual displacement since dispatch, not the worker's completion
// time. A driver braking at a gantry should not advance into its shadow.
export function driveSunVisibility(strip,pose,root,confidence){
  if(!strip||!pose||!confidence)return 1
  const {step,samples}=strip
  offset.subVectors(root.position,pose.position).applyQuaternion(pose.rotation)
  const x=step[0],y=step[1],z=step[2],d=x*x+y*y+z*z
  const t=d>1e-8?Math.min(samples.length-1,Math.max(0,(offset.x*x+offset.y*y+offset.z*z)/d)):0
  const i=Math.floor(t),u=t-i
  const value=samples[i]+u*(samples[Math.min(i+1,samples.length-1)]-samples[i])
  const error=(offset.x-x*t)**2+(offset.y-y*t)**2+(offset.z-z*t)**2
  return 1-(1-value)*confidence*fade(error,.16,3.24)
}

// A newer job may already be pending while a previous result is displayed.
// Each result owns its sampling pose and clock, including the local position
// of each opponent. Cars travelling side by side can keep useful history.
export function drivePose(root,rotation,nearby,clock){
  return {position:root.position.clone(),rotation:rotation.clone(),clock,
    rivals:nearby.map(({model})=>({model,
      offset:model.root.position.clone().sub(root.position).applyQuaternion(rotation),
      rotation:rotation.clone().multiply(model.root.quaternion),
      wheels:(model.wheels??[]).filter(({pivot,axle})=>pivot?.visible&&pivot.parent===model.root&&axle?.visible&&axle.parent===pivot)
    }))}
}

export function driveConfidence(pose,root,rotation,scene,clock){
  const elapsed=clock-pose.clock
  if(!(elapsed>=0&&elapsed<.32))return 0
  let weight=Math.min(fade(elapsed,.145,.32),fade(pose.position.distanceToSquared(root.position),144,625),
    fade(1-Math.abs(rotation.dot(pose.rotation)),.004,.03))
  for(const rival of pose.rivals){
    const {model}=rival
    if(!model.root.visible||model.root.parent!==scene||!model.body.visible)return 0
    for(const {pivot,axle} of rival.wheels){
      if(!pivot.visible||pivot.parent!==model.root||!axle.visible||axle.parent!==pivot)return 0
    }
    offset.subVectors(model.root.position,root.position).applyQuaternion(rotation)
    const distance=rival.offset.length(),error=offset.distanceTo(rival.offset)
    weight=Math.min(weight,fade(error,.24+.08*distance,.95+.24*distance),
      fade(1-Math.abs(rival.rotation.dot(relative.copy(rotation).multiply(model.root.quaternion))),.006,.045))
  }
  return weight
}
