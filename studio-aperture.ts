import * as T from 'three'

// Progressive thin-lens rendering. Each ray bundle comes from a different point
// on the aperture, with an off-axis projection converging on the focus plane.
// Transparent glazing, reflections and hidden surfaces are sampled by the same
// renderer as the car, without requiring a readable GPU depth attachment.
export function makeStudioAperture(host: HTMLElement, invalidate: () => void) {
  const output = document.createElement('canvas'), frame = document.createElement('canvas')
  output.hidden = true
  output.setAttribute('aria-hidden', 'true')
  output.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  host.prepend(output)
  const lens = new T.PerspectiveCamera()
  const offset = new T.Vector3(), angle = Math.PI * (3 - Math.sqrt(5))
  let sum: CanvasRenderingContext2D | null = null, stage: CanvasRenderingContext2D | null = null
  let sample = 0, timer = 0, stop = 0, paused = false, signature = ''
  function reset() {
    clearTimeout(timer)
    timer = 0
    sample = stop = 0
    paused = false
    signature = ''
    output.hidden = true
  }
  function defer() {
    paused = true
    timer = window.setTimeout(() => {paused = false; timer = 0; invalidate()}, 130)
  }
  function render(renderer: any, studio: T.Scene, base: T.PerspectiveCamera, aperture: number, saving: boolean) {
    const source = renderer.domElement as HTMLCanvasElement
    const width = source.width, height = source.height
    const samples = saving ? 25 : width * height > 2_400_000 ? 9 : 13
    if (!aperture) {
      reset()
      renderer.render(studio, base)
      return {canvas: source, sample: 1, samples: 1}
    }
    if (base.coordinateSystem !== renderer.coordinateSystem && renderer.coordinateSystem !== undefined) {
      base.coordinateSystem = renderer.coordinateSystem
      base.updateProjectionMatrix()
    }
    base.updateMatrixWorld()
    const key = [width, height, base.focus, aperture, renderer.toneMappingExposure,
      ...base.matrixWorld.elements, ...base.projectionMatrix.elements].join('/')
    if (signature !== key || saving && stop < samples) {
      reset()
      signature = key
      stop = samples
      if (!saving) defer()
    }
    if (output.width !== width || output.height !== height) {
      frame.width = output.width = width
      frame.height = output.height = height
    }
    sum ??= output.getContext('2d', {alpha: false})
    stage ??= frame.getContext('2d', {alpha: false})
    if (!sum || !stage) throw new Error('Canvas2D unavailable')
    if (sample < stop && (sample === 0 || !paused)) {
      lens.copy(base, false)
      if (sample) {
        // Paired points cancel image drift, including midway through convergence.
        const pair = Math.floor((sample - 1) / 2)
        const radius = Math.sqrt((pair + .5) / ((stop - 1) * .5)) * base.getFocalLength() * .0005 / aperture
        const theta = pair * angle + (sample % 2 ? 0 : Math.PI)
        const x = Math.cos(theta) * radius, y = Math.sin(theta) * radius
        lens.position.add(offset.set(x, y, 0).applyQuaternion(base.quaternion))
        const projection = lens.projectionMatrix.elements
        projection[8] -= x * projection[0] / base.focus
        projection[9] -= y * projection[5] / base.focus
        lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
      }
      renderer.render(studio, lens)
      stage.fillStyle = '#e6ebf2'
      stage.fillRect(0, 0, width, height)
      stage.drawImage(source, 0, 0)
      sum.globalAlpha = 1 / ++sample
      sum.drawImage(frame, 0, 0)
      sum.globalAlpha = 1
      output.hidden = false
      if (sample < stop && !paused) invalidate()
    }
    return {canvas: output, sample, samples: stop}
  }
  function release() {
    reset()
    frame.width = frame.height = output.width = output.height = 1
  }
  return {render, reset, release, dispose() {release(); output.remove()}}
}
