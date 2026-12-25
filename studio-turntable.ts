import * as T from 'three'

// Fit a common lens and orbit radius to all eight bounding-box projections.
// Keeping the radius fixed preserves scale as the car turns across the sheet.
export function makeTurntable(count = 8) {
  const lenses = Array.from({length: count}, () => Object.assign(new T.PerspectiveCamera(), {viewport: new T.Vector4()}))
  const rig = new T.ArrayCamera(lenses)
  const center = new T.Vector3(), extent = new T.Vector3(), axis = new T.Vector3()
  const viewport = new T.Vector4()
  let unsupported: any

  function arrange(source: T.Camera, bounds: T.Box3, renderer: any, columns: number) {
    const canvas = renderer.domElement as HTMLCanvasElement
    const rows = lenses.length / columns
    const aspect = canvas.width * rows / (canvas.height * columns)
    bounds.getCenter(center)
    bounds.getSize(extent).multiplyScalar(.5)
    source.getWorldDirection(axis).negate()
    const heading = Math.atan2(axis.x, -axis.z)
    const pitch = T.MathUtils.clamp(Math.asin(T.MathUtils.clamp(axis.y, -1, 1)), .025, 1.42)
    const flat = Math.cos(pitch), rise = Math.sin(pitch)
    const fov = source instanceof T.PerspectiveCamera ? source.getEffectiveFOV() : 28
    const tangent = Math.tan(T.MathUtils.degToRad(fov / 2))
    const native = renderer.isWebGPURenderer
    const ratio = native ? renderer.getPixelRatio() : 1
    let radius = .5
    for (let i = 0; i < lenses.length; i++) {
      const angle = heading + i * Math.PI * 2 / lenses.length, east = Math.sin(angle), south = -Math.cos(angle)
      const camera = lenses[i]
      camera.position.set(east * flat, rise, south * flat)
      for (const x of [-extent.x, extent.x]) for (const y of [-extent.y, extent.y]) for (const z of [-extent.z, extent.z]) {
        const along = x * east + z * south
        const width = Math.abs(x * south - z * east)
        const height = Math.abs(y * flat - along * rise)
        const depth = along * flat + y * rise
        radius = Math.max(radius, depth + .12, depth + Math.max(width / aspect, height) * 1.13 / tangent)
      }
    }
    for (let i = 0; i < lenses.length; i++) {
      const camera = lenses[i]
      camera.position.multiplyScalar(radius).add(center)
      camera.lookAt(center)
      camera.coordinateSystem = renderer.coordinateSystem ?? T.WebGLCoordinateSystem
      camera.layers.mask = source.layers.mask
      camera.fov = fov
      camera.aspect = aspect
      camera.near = .035
      camera.far = Math.max(80, radius + 22)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      // WebGPU's common renderer applies pixel ratio and uses top-left Y.
      // WebGL's array camera consumes bottom-left device-pixel coordinates.
      const col = i % columns, row = Math.floor(i / columns)
      const x = Math.round(col * canvas.width / columns), y = Math.round(row * canvas.height / rows)
      const right = Math.round((col + 1) * canvas.width / columns), bottom = Math.round((row + 1) * canvas.height / rows)
      camera.viewport.set(x, native ? y : canvas.height - bottom, right - x, bottom - y).divideScalar(ratio)
      if (native) camera.viewport.addScalar(.00001)
    }
    // The parent supplies Three's shared culling frustum. The entire car is
    // visible in each view, so the first lens can safely supply that frustum.
    rig.copy(lenses[0], false)
    rig.updateMatrixWorld()
    return lenses
  }

  function draw(renderer: any, studio: T.Scene) {
    if (unsupported === renderer) return false
    renderer.getViewport(viewport)
    try {
      renderer.render(studio, rig)
      return true
    } catch {
      // Preserve eight separate views on backends without array viewports.
      unsupported = renderer
      return false
    } finally {
      renderer.setViewport(viewport)
    }
  }
  return {arrange, draw}
}
