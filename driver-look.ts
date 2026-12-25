import {Vector3, type PerspectiveCamera} from 'three'

const headTravel = new Vector3()

// The road camera already includes the seat translation and tilt. The cabin
// camera has the translated eye including the arc around the driver's neck.
export function applyDriverLook(road: PerspectiveCamera, cabin: PerspectiveCamera,
  tilt: number, yaw: number, pitch: number, lift: number, reach: number) {
  cabin.rotation.set(tilt + pitch, yaw, 0, 'YXZ')
  if (!yaw && !pitch) return
  // Return to the mount axes before applying the eye displacement and the
  // same local orientation. Never rotate the seat around the vehicle origin.
  road.rotateX(-tilt)
  headTravel.set(cabin.position.x, cabin.position.y - lift, cabin.position.z - reach)
  road.position.add(headTravel.applyQuaternion(road.quaternion))
  road.quaternion.multiply(cabin.quaternion)
}
