import * as T from 'three'

export type DetailShot = {
  label: string, target: T.Vector3, axis: T.Vector3, span: number, distance: number,
  remove?: T.Mesh[], reveal?: string, pitchLimit?: number, yawLimit?: number
}

function localBounds(meshes: T.Mesh[]) {
  const bounds = new T.Box3(), part = new T.Box3()
  for (const mesh of meshes) {
    const source = mesh instanceof T.InstancedMesh ? mesh : mesh.geometry
    if (!source.boundingBox) source.computeBoundingBox()
    if (source.boundingBox) bounds.union(part.copy(source.boundingBox).applyMatrix4(mesh.matrixWorld))
  }
  return bounds
}
function surfaces(root: T.Object3D) {
  const result: T.Mesh[] = []
  root.traverseVisible(node => {
    if (node instanceof T.Mesh && node.name !== 'wheel-contact' && node.geometry.hasAttribute('position')) result.push(node)
  })
  return result
}
function materials(mesh: T.Mesh): any[] { return Array.isArray(mesh.material) ? mesh.material : [mesh.material] }

// Merged panels share materials and no longer retain their part names. Aim a
// ray from outside the shell, then use the closest measured vertex on a miss.
// Both paths keep the focus plane on real geometry, even on an open-wheel car.
function surfaceAt(meshes: T.Mesh[], guess: T.Vector3, axis: T.Vector3) {
  axis.normalize()
  const ray = new T.Raycaster(guess.clone().addScaledVector(axis, 5), axis.clone().negate(), 0, 5.7)
  const hit = ray.intersectObjects(meshes, false)[0]
  if (hit && hit.point.distanceTo(guess) < .75) return hit.point
  let nearest = Infinity
  const point = new T.Vector3(), best = new T.Vector3()
  for (const mesh of meshes) {
    if (mesh instanceof T.InstancedMesh) continue
    const positions = mesh.geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
      const d = guess.distanceToSquared(point)
      if (d < nearest) { nearest = d; best.copy(point) }
    }
  }
  return nearest < Infinity ? best : hit?.point
}

export function detailSubjects(root: T.Object3D) {
  root.updateWorldMatrix(true, true)
  const body = root.children.find(o => o.userData.glazing) ?? root.children[0] ?? root
  const surfacesOnBody = surfaces(body), all = surfaces(root)
  const shell = surfacesOnBody.filter(mesh => !(mesh instanceof T.InstancedMesh))
  const paint = shell.filter(mesh => materials(mesh).some(m => m.vehicleFinish?.coating))
  const glass = shell.filter(mesh => materials(mesh).some(m => m === body.userData.glazing || m.vehicleFinish?.coating === false))
  const bounds = localBounds(shell), size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3())
  const shots: DetailShot[] = []
  const swatch: T.Color | undefined = paint.length ? materials(paint[0]).find(m => m.vehicleFinish?.coating)?.color : undefined
  const wing = body.userData.flap ?? body.userData.formulaWing?.hinge ?? body.userData.activeWing?.hinge ?? body.userData.spoiler
  const state = () => [swatch?.getHex(), ...(wing?.matrix?.elements ?? [])].join('/')
  if (bounds.isEmpty()) return {shots, all, state}
  const clamp = T.MathUtils.clamp
  const aim = (label: string, meshes: T.Mesh[], point: T.Vector3, axis: T.Vector3, span: number, distance: number) => {
    const target = surfaceAt(meshes, point, axis)
    if (target) shots.push({label, target, axis, span, distance})
  }
  const axles = root.children.filter(o => o.userData.getContactShadow)
    .map(node => ({node, hub: node.getWorldPosition(new T.Vector3())}))
    .sort((a, b) => a.hub.z - b.hub.z || a.hub.x - b.hub.x)
  const wheel = axles[0]?.hub
  const shoulder = new T.Vector3(center.x - size.x * .36, wheel ? wheel.y * 1.85 : center.y, wheel?.z ?? bounds.min.z + size.z * .23)
  aim('车漆曲面', paint.length ? paint : shell, shoulder, new T.Vector3(-.93, .62, -.48), .74, 1.15)

  const corners: DetailShot[] = []
  for (const {node, hub} of axles) {
    const region = surfaces(node)
    const brakes = region.filter(mesh => materials(mesh).some(m => /^wheel-(brake|caliper|bell)/.test(m.name)))
    const area = localBounds(brakes.length ? brakes : region)
    if (area.isEmpty()) continue
    const target = area.getCenter(new T.Vector3()), extent = area.getSize(new T.Vector3())
    const side = Math.sign(hub.x) || -1
    const name = (side < 0 ? '左' : '右') + (hub.z < 0 ? '前' : '后')
    const diameter = Math.max(extent.y, extent.z)
    const shot: DetailShot = {
      label: name + (brakes.length ? '制动' : '轮组'), target,
      axis: new T.Vector3(side, .15, hub.z < 0 ? -.21 : .21),
      span: clamp(diameter * 1.18, .33, 1.02), distance: clamp(diameter * 1.86, .67, 1.48), yawLimit: .94
    }
    if (brakes.length) {
      shot.remove = region.filter(mesh => !brakes.includes(mesh))
      const contact = node.userData.getContactShadow?.()
      if (contact instanceof T.Mesh) shot.remove.push(contact)
      shot.reveal = '移除轮圈与轮胎'
    }
    corners.push(shot)
  }
  if (corners[0]) shots.push(corners[0])

  const hub = body.userData.steeringWheel as T.Object3D | undefined
  if (hub) {
    const steering = localBounds(surfaces(hub))
    if (!steering.isEmpty()) {
      const dimensions = steering.getSize(new T.Vector3())
      const target = steering.getCenter(new T.Vector3())
      const span = clamp(Math.max(dimensions.x, dimensions.y) * 1.28, .31, .56)
      shots.push({label: '座舱与方向盘', target, axis: new T.Vector3(0, (hub.userData.tilt ?? .2) + .23, 1),
        span, distance: clamp(span * .95, .31, .43), yawLimit: .67, pitchLimit: .52})
    }
  }
  if (glass.length) {
    const glazing = localBounds(glass)
    const aimPoint = glazing.getCenter(new T.Vector3())
    aimPoint.z = glazing.min.z + (glazing.max.z - glazing.min.z) * .18
    aimPoint.x -= size.x * .115
    aim('风挡与座舱', glass, aimPoint, new T.Vector3(-.25, .55, -1), .8, 1.46)
  }
  if (wing) {
    const parts = surfaces(wing)
    const area = localBounds(parts)
    if (!area.isEmpty()) {
      const point = area.getCenter(new T.Vector3())
      point.x = area.min.x * .8 + point.x * .2
      aim('尾翼与铰链', parts, point, new T.Vector3(-.89, .49, 1), .51, 1.07)
    }
  }
  aim('车头导流', shell, new T.Vector3(center.x - size.x * .3, bounds.min.y + .125, bounds.min.z + .075), new T.Vector3(-.49, .19, -1), .58, 1.15)
  aim('车尾下沿', shell, new T.Vector3(center.x - size.x * .19, bounds.min.y + .13, bounds.max.z - .08), new T.Vector3(-.36, .12, 1), .58, 1.09)
  const lights = shell.filter(mesh => materials(mesh).some(m => m === body.userData.stopLens))
  if (lights.length) aim('尾灯灯罩', lights, new T.Vector3(center.x - size.x * .33, center.y, bounds.max.z), new T.Vector3(-.45, .2, 1), .46, .87)
  shots.push(...corners.slice(1))
  return {shots, all, state}
}
