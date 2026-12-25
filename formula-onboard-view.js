// Optical centre of the existing right T-camera. Units are metres in
// chassis space. A 60 mm near plane clears the camera's own retaining lip.
export const formulaCameraMount=Object.freeze({across:.107,height:.955,depth:.3848})
export const onboardIndex=5
export function hasOnboardCamera(car){
  return car?.type==='F'&&(car.id===1||car.id===2||car.id===4)
}

export function onboardView(view,root,body,steady){
  const {across,height,depth}=formulaCameraMount
  // The origin must follow even when motion is reduced to avoid sliding
  // inside the camera housing on sudden suspension compression.
  view.position.set(across,height,depth).applyQuaternion(body.quaternion).add(body.position)
  view.position.applyQuaternion(root.quaternion).add(root.position)
  view.quaternion.copy(root.quaternion)
  if(!steady)view.quaternion.multiply(body.quaternion)
  view.rotateX(-.095)
}
