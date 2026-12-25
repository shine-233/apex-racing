import * as T from 'three'
import {STLExporter} from 'three/addons/exporters/STLExporter.js'
import {USDZExporter} from 'three/addons/exporters/USDZExporter.js'

// STL bakes the transform, while USDZ keeps it but cannot represent negative
// scales reliably in Quick Look. Give both a right-handed copy of each mesh.
// The profile and diagram still use the original snapshot while this runs.
export async function exportSolid(model: T.Group, format: 'stl' | 'usdz', signal: AbortSignal) {
  const group = new T.Group(), mirrors = new Map<T.BufferGeometry, T.BufferGeometry>()
  const reflectX = new T.Matrix4().makeScale(-1, 1, 1)
  function mirror(source: T.BufferGeometry) {
    let geometry = mirrors.get(source)
    if (geometry) return geometry
    geometry = source.clone().applyMatrix4(reflectX)
    mirrors.set(source, geometry)
    const index = source.index, count = index?.count ?? source.getAttribute('position').count
    const faces = new Uint32Array(count)
    for (let i = 0; i < count; i += 3) {
      faces[i] = index?.getX(i) ?? i
      faces[i + 1] = index?.getX(i + 2) ?? i + 2
      faces[i + 2] = index?.getX(i + 1) ?? i + 1
    }
    geometry.setIndex(new T.BufferAttribute(faces, 1))
    return geometry
  }
  try {
    // Let the busy state paint before encoding a high-polygon car.
    await new Promise<void>(resolve => window.setTimeout(resolve, 0))
    signal.throwIfAborted()
    model.updateMatrixWorld(true)
    model.traverse(part => {
      if (!(part instanceof T.Mesh)) return
      const transform = part.matrixWorld, flipped = transform.determinant() < 0
      const mesh = new T.Mesh(flipped ? mirror(part.geometry) : part.geometry, part.material)
      mesh.name = part.name
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(transform)
      if (flipped) mesh.matrix.multiply(reflectX)
      group.add(mesh)
    })
    if (format === 'stl') {
      // STL has no unit metadata. Use millimetres and Z up for CAD/slicers.
      group.scale.setScalar(1000)
      group.rotation.x = Math.PI / 2
      group.updateMatrixWorld(true)
      const mesh = new STLExporter().parse(group, {binary: true})
      return new Blob([mesh], {type: 'model/stl'})
    }
    group.updateMatrixWorld(true)
    const archive = await new USDZExporter().parseAsync(group, {quickLookCompatible: true, maxTextureSize: 1024})
    signal.throwIfAborted()
    return new Blob([archive], {type: 'model/vnd.usdz+zip'})
  } finally {
    mirrors.forEach(geometry => geometry.dispose())
    group.clear()
  }
}
