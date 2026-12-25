import * as T from 'three'

import {makeTurntable} from './studio-turntable.ts'

type Mount = {studio: T.Scene, renderer: () => any, invalidate: () => void}

// Copy completed frames so the game's native HDR resolve and mirror passes can
// use their regular presentation buffers, viewport and resolution throughout.
export function bindStudioViews(panel: HTMLElement, options: Mount) {
  panel.innerHTML =
    '<label class="se-select-row">画面<select id="studioLayout" aria-label="照片布局">' +
      '<option value="single">单张</option><option value="parallel">立体 · 平行眼</option>' +
      '<option value="crossed">立体 · 交叉眼</option><option value="four">四格 · 当前与三视图</option>' +
      '<option value="six">六格 · 环车视角</option><option value="orbit">八格 · 360° 环拍</option></select></label>' +
    '<label class="se-slider" hidden>眼距<input id="studioIPD" type="range" min="30" max="100" value="64" aria-label="双眼间距"><output>64 mm</output></label>' +
    '<div class="se-note" hidden></div>' +
    '<label class="se-check" hidden><input type="checkbox" id="studioLarge">高分辨率拼图导出</label>' +
    '<div class="se-hint" hidden></div>'
  const mode = panel.querySelector('select')!, ipd = panel.querySelector('input')!
  const note = panel.querySelector('.se-note')!, label = panel.querySelector('output')!
  const large = panel.querySelector<HTMLInputElement>('#studioLarge')!, dimensions = panel.querySelector('.se-hint')!
  const turntable = makeTurntable()
  const sheet = document.createElement('canvas')
  sheet.id = 'studioSheet'
  sheet.setAttribute('aria-hidden', 'true')
  sheet.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
  sheet.hidden = true
  const stereo = new T.StereoCamera(), base = new T.PerspectiveCamera()
  const direction = new T.Vector3(), size = new T.Vector3(), center = new T.Vector3()
  const plans = Array.from({length: 6}, () => new T.OrthographicCamera())
  let context: CanvasRenderingContext2D | null = null
  let perspective = true, focus = 0, tiles = [1, 1], landscape = true
  function exportSize(width: number, height: number) {
    const [columns, rows] = tiles
    // Match the pixel density of a single rendered view. Cap the temporary
    // bitmap at 16 MP and a maximum edge of 8192 on high-DPI devices.
    const scale = large.checked ? Math.max(1, Math.min(columns, rows, 8192 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)))) : 1
    return [Math.max(1, Math.floor(width * scale / columns)), Math.max(1, Math.floor(height * scale / rows))]
  }
  function resolution(canvas: HTMLCanvasElement) {
    if (dimensions.hidden) return
    const [width, height] = exportSize(canvas.width, canvas.height)
    const [cols, rows] = tiles
    const size = width * cols + ' × ' + height * rows + ' px · 每格 ' + width + ' × ' + height
    if (dimensions.textContent !== size) dimensions.textContent = size
  }
  function layout() {
    const id = mode.value
    return !perspective && (id === 'parallel' || id === 'crossed') ? 'single' : id
  }
  function update() {
    const id = layout(), pair = id === 'parallel' || id === 'crossed'
    for (const opt of Array.from(mode.options)) if (opt.value === 'parallel' || opt.value === 'crossed') opt.disabled = !perspective
    tiles = id === 'orbit' ? (landscape ? [4, 2] : [2, 4]) : id === 'six' ? [3, 2] : id === 'four' ? [2, 2] : pair ? [2, 1] : [1, 1]
    large.parentElement!.hidden = tiles[1] === 1
    dimensions.hidden = tiles[1] === 1
    label.textContent = ipd.value + ' mm'
    ipd.setAttribute('aria-valuetext', label.textContent)
    ipd.parentElement!.hidden = !pair
    note.textContent = pair ? (id === 'crossed' ? '右眼在左，左眼在右。' : '左眼在左，右眼在右。') +
      (focus ? '零视差平面距相机 ' + focus.toFixed(2) + ' m。' : '') :
      id === 'four' ? '从左上起依次为当前视角、正面、左侧、俯视。' :
      id === 'six' ? '上排为当前视角、正面、车尾，下排为左侧、右侧、俯视。' :
      id === 'orbit' ? '从当前方位开始，每格旋转 45°。拖动车身可更改起点和仰角，八张照片使用相同焦距与距离。' :
      mode.value !== id ? '立体画面仅适用于透视视角。当前显示单张。' : ''
    note.hidden = !note.textContent
    if (id === 'single') sheet.hidden = true
  }
  function eyes(input: T.PerspectiveCamera, bounds: T.Box3, coordinateSystem: T.CoordinateSystem) {
    base.copy(input, false)
    // Each eye takes half the width. Preserve horizontal framing and the
    // garage's vertical offset, which accounts for the title and toolbars.
    base.zoom *= .5
    base.coordinateSystem = coordinateSystem
    base.updateMatrixWorld()
    base.getWorldDirection(direction)
    const distance = direction.dot(bounds.getCenter(center).sub(base.position))
    focus = base.focus = Math.max(base.near + .05, distance)
    base.updateProjectionMatrix()
    stereo.eyeSep = ipd.valueAsNumber / 1000
    stereo.aspect = .5
    stereo.update(base)
    for (const camera of [stereo.cameraL, stereo.cameraR]) {
      // r170 updates matrixWorld and part of the projection. Supply the other
      // camera state for native rendering, reflections and unprojection.
      camera.coordinateSystem = coordinateSystem
      camera.near = base.near
      camera.far = base.far
      camera.zoom = base.zoom
      camera.focus = base.focus
      camera.fov = base.fov
      camera.aspect = base.aspect * stereo.aspect
      camera.layers.mask = base.layers.mask
      camera.matrix.copy(camera.matrixWorld)
      camera.matrix.decompose(camera.position, camera.quaternion, camera.scale)
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
      const projection = camera.projectionMatrix.elements, source = base.projectionMatrix.elements
      // View offsets and coordinate systems do not invalidate the stereo cache.
      for (const i of [5, 9, 10, 14]) projection[i] = source[i]
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }
    return layout() === 'crossed' ? [stereo.cameraR, stereo.cameraL] : [stereo.cameraL, stereo.cameraR]
  }
  function contactSheet(input: T.Camera, bounds: T.Box3, aspect: number) {
    bounds.getSize(size)
    bounds.getCenter(center)
    const distance = 2 * size.length() + 1
    const plan = (i: number, x: number, y: number, z: number) => {
      const camera = plans[i]
      const width = x || y ? size.z : size.x, height = y ? size.x : size.y
      const half = Math.max(width / aspect, height) * .57
      Object.assign(camera, {left: -half * aspect, right: half * aspect, top: half, bottom: -half, near: .01, far: distance * 3})
      camera.layers.mask = input.layers.mask
      camera.up.set(y ? 1 : 0, y ? 0 : 1, 0)
      camera.position.set(x, y, z).multiplyScalar(distance).add(center)
      camera.lookAt(center)
      camera.updateProjectionMatrix()
      return camera
    }
    const front = plan(0, 0, 0, -1), side = plan(1, -1, 0, 0), top = plan(2, 0, 1, 0)
    if (layout() === 'four') return [input, front, side, top]
    const rear = plan(3, 0, 0, 1), opposite = plan(4, 1, 0, 0)
    // Preserve horizontal framing when the first tile changes aspect in 3x2.
    let hero: T.Camera = input
    if (input instanceof T.PerspectiveCamera) {
      base.copy(input, false)
      base.zoom *= aspect / base.aspect
      const offsetY = input.view?.enabled ? input.view.offsetY / input.view.fullHeight : 0
      base.setViewOffset(aspect, 1, 0, offsetY, aspect, 1)
      hero = base
    } else if (input instanceof T.OrthographicCamera) {
      const ortho = plans[5]
      ortho.copy(input, false)
      ortho.top = (input.right - input.left) / aspect / 2
      ortho.bottom = -ortho.top
      ortho.updateProjectionMatrix()
      hero = ortho
    }
    return [hero, front, rear, side, opposite, top]
  }
  function render(input: T.Camera, bounds: T.Box3, saving: boolean) {
    const renderer = options.renderer(), source: HTMLCanvasElement = renderer.domElement
    const {studio} = options
    const wasPerspective = perspective, wasLandscape = landscape
    landscape = source.width >= source.height
    perspective = input instanceof T.PerspectiveCamera
    if (wasPerspective !== perspective || wasLandscape !== landscape) update()
    if (layout() === 'single' || bounds.isEmpty()) {
      sheet.hidden = true
      renderer.render(studio, input)
      return source
    }
    if (sheet.previousElementSibling !== source) source.after(sheet)
    const [cols, rows] = tiles
    const width = Math.max(1, Math.floor(source.width / cols)), height = Math.max(1, Math.floor(source.height / rows))
    if (sheet.width !== width * cols || sheet.height !== height * rows) {
      sheet.width = width * cols
      sheet.height = height * rows
    }
    context ??= sheet.getContext('2d', {alpha: false})
    if (!context) throw new Error('Canvas2D unavailable')
    resolution(source)
    const orbit = layout() === 'orbit'
    const cameras = orbit ? turntable.arrange(input, bounds, renderer, cols) : rows === 1 ?
      eyes(input as T.PerspectiveCamera, bounds, renderer.coordinateSystem ?? T.WebGLCoordinateSystem) : contactSheet(input, bounds, width / height)
    const mirror = studio.userData.mirror, visible = mirror?.visible
    try {
      const [outWidth, outHeight] = exportSize(source.width, source.height)
      const high = saving && large.checked && rows > 1 && (outWidth > width || outHeight > height)
      if (orbit) {
        if (mirror) mirror.visible = false
        if (!high && turntable.draw(renderer, studio)) {
          sheet.hidden = true
          return source
        }
      }
      const file = high ? document.createElement('canvas') : null
      if (file) { file.width = outWidth * cols; file.height = outHeight * rows }
      const output = file?.getContext('2d', {alpha: false})
      if (output && file) {
        output.fillStyle = '#e6ebf2'
        output.fillRect(0, 0, file.width, file.height)
      }
      context.fillStyle = '#e6ebf2'
      context.fillRect(0, 0, sheet.width, sheet.height)
      for (let i = 0; i < cameras.length; ++i) {
        const camera = cameras[i]
        if (mirror) mirror.visible = !orbit && visible && camera instanceof T.PerspectiveCamera
        renderer.render(studio, camera)
        context.drawImage(source, i % cols * width, Math.floor(i / cols) * height, width, height)
        output?.drawImage(source, i % cols * outWidth, Math.floor(i / cols) * outHeight, outWidth, outHeight)
      }
      sheet.hidden = false
      if (rows === 1) update()
      return output && file ? file : sheet
    } finally {
      if (mirror) mirror.visible = visible
    }
  }
  function reset() {
    mode.value = 'single'
    large.checked = false
    ipd.value = '64'
    focus = 0
    sheet.remove()
    sheet.width = sheet.height = 1
    update()
  }
  panel.oninput = () => { update(); options.invalidate() }
  reset()
  return {render, reset, hide() {sheet.hidden = true}, get mode() {return layout()}, get tiles() {return tiles}}
}

