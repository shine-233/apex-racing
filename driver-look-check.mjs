import assert from 'node:assert/strict'
import {Euler, PerspectiveCamera, Quaternion, Vector3} from 'three'
import {applyDriverLook} from './driver-look.ts'

const road = new PerspectiveCamera(), cabin = new PerspectiveCamera()
const base = new Vector3(-1.7, .72, 7.2)
const mount = new Quaternion().setFromEuler(new Euler(-.04, 1.35, -.2, 'YXZ'))
const neck = new Vector3(0, .104, -.074)
let cases = 0
for (const [lift, reach, tilt] of [[0, 0, 0], [.09, -.06, .12], [-.04, .12, -.11]]) {
  for (const yaw of [.62, -.62, 0]) for (const pitch of [.24, -.24, 0]) {
    const seat = new Vector3(0, lift, reach)
    const head = neck.clone().applyEuler(new Euler(pitch, yaw, 0, 'YXZ')).sub(neck)
    cabin.position.copy(seat).add(head)
    road.position.copy(seat).applyQuaternion(mount).add(base)
    road.quaternion.copy(mount)
    road.rotateX(tilt)
    applyDriverLook(road, cabin, tilt, yaw, pitch, lift, reach)
    const facing = new Vector3(-Math.sin(yaw) * Math.cos(pitch + tilt),
      Math.sin(pitch + tilt), -Math.cos(yaw) * Math.cos(pitch + tilt))
    assert.ok(cabin.getWorldDirection(new Vector3()).distanceTo(facing) < 1e-12)
    assert.ok(road.getWorldDirection(new Vector3()).distanceTo(facing.applyQuaternion(mount)) < 1e-12)
    assert.ok(cabin.position.distanceTo(seat.add(head)) < 1e-12)
    assert.ok(road.position.distanceTo(seat.applyQuaternion(mount).add(base)) < 1e-12)
    cases++
  }
}
console.log('Driver cameras aligned across', cases, 'seat and head poses')
