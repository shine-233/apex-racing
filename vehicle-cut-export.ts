import * as T from 'three'

// Clip the frozen snapshot, in its local vehicle frame. Keep the original
// object transforms so reflection, scale, tangent handedness and UV seams
// survive GLB export. Open sections are intentional for non-manifold car parts.
export async function cutForExport(model: T.Group, plane: T.Plane, signal: AbortSignal,
  progress: (n: number) => void) {
  const result = new T.Group(), generated = new Set<T.BufferGeometry>()
  result.name = model.name
  const local = new T.Plane(), inverse = new T.Matrix4(), point = new T.Vector3()
  const dispose = () => {
    result.clear()
    generated.forEach(g => g.dispose())
    generated.clear()
  }
  let last = performance.now()
  try {
    for (let n = 0; n < model.children.length; n++) {
      signal.throwIfAborted()
      if (performance.now() - last > 20) {
        progress(Math.floor(n / model.children.length * 100))
        await new Promise<void>(resolve => window.setTimeout(resolve, 0))
        signal.throwIfAborted()
        last = performance.now()
      }
      const mesh = model.children[n] as T.Mesh
      if (!mesh.isMesh || mesh.matrix.determinant() === 0) continue
      const src = mesh.geometry
      local.copy(plane).applyMatrix4(inverse.copy(mesh.matrix).invert())
      if (!src.boundingBox) src.computeBoundingBox()
      const box = src.boundingBox!
      let geometry = src
      if (box.intersectsPlane(local)) {
        const clipped = clipTriangles(src, local)
        if (!clipped) continue
        geometry = clipped
        if (src !== geometry) generated.add(geometry)
      } else if (local.distanceToPoint(box.getCenter(point)) < 0) continue
      const copy = new T.Mesh(geometry, mesh.material)
      copy.name = mesh.name
      copy.matrixAutoUpdate = false
      copy.matrix.copy(mesh.matrix)
      result.add(copy)
    }
    result.updateMatrixWorld(true)
    return {model: result, dispose}
  } catch (error) {
    dispose()
    throw error
  }
}

function clipTriangles(src: T.BufferGeometry, plane: T.Plane) {
  const position = src.getAttribute('position'), count = position.count
  const d = new Float64Array(count), point = new T.Vector3()
  let inside = 0
  for (let i = 0; i < count; i++) {
    const distance = plane.distanceToPoint(point.fromBufferAttribute(position,i))
    d[i] = Math.abs(distance) < 1e-8 ? 0 : distance
    if (d[i] >= 0) inside++
  }
  if (!inside) return null
  if (inside === count) return src
  // Reuse an intersection on the same source edge. Do not weld unrelated
  // vertices by coordinate: different UVs or normals often share a position.
  const vertices = new Map<number,number>()
  const channels = Object.entries(src.attributes).map(([name,a]) => ({name, a, values: [] as number[]}))
  function append(i: number, j = i) {
    if (j < i) [i,j] = [j,i]
    const key = i * count + j
    const old = vertices.get(key)
    if (old !== undefined) return old
    const next = vertices.size
    vertices.set(key, next)
    const t = i === j ? 0 : d[i] / (d[i]-d[j])
    for (const {name,a,values} of channels) {
      const start = values.length
      for (let k = 0; k < a.itemSize; k++) {
        const v = a.array[i*a.itemSize + k], w = a.array[j*a.itemSize + k]
        values.push(i === j ? v : v + (w-v)*t)
      }
      if (i !== j && (name === 'normal' || name === 'tangent')) {
        point.fromArray(values,start).normalize().toArray(values,start)
        if (name === 'tangent') values[start+3] = values[start+3] < 0 ? -1 : 1
      }
    }
    return next
  }
  const faces: number[] = [], polygon: number[] = []
  const index = src.index, end = index?.count ?? count
  for (let i = 0; i + 2 < end; i += 3) {
    polygon.length = 0
    let prev = index?.getX(i+2) ?? i+2
    for (let k = 0; k < 3; k++) {
      const curr = index?.getX(i+k) ?? i+k
      if (d[prev] * d[curr] < 0) polygon.push(append(prev,curr))
      if (d[curr] >= 0) polygon.push(append(curr))
      prev = curr
    }
    for (let k = 2; k < polygon.length; k++) faces.push(polygon[0],polygon[k-1],polygon[k])
  }
  if (!faces.length) return null
  const out = new T.BufferGeometry()
  out.setIndex(faces)
  for (const {name,a,values} of channels) out.setAttribute(name,new T.Float32BufferAttribute(values,a.itemSize))
  out.computeBoundingBox()
  return out
}
