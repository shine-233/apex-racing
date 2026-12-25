import * as T from 'three'
import {bindStudioViews} from './studio-views.ts'
import {bindStudioDetails} from './studio-details.ts'

type Options = {
  studio: T.Scene
  renderer: () => any
  available: () => boolean
  vehicle?: () => {root: T.Object3D, car: any}
  surfaceVisible?: (surface: T.Material) => boolean
  inspectSurface?: (surface: T.Material) => void
  invalidate: () => void
}

// Own only the additional photographic camera. The garage still owns orbit,
// perspective clearance, wing inspection, view offsets and orthographic views.
export function bindStudioCamera(panel: HTMLElement, options: Options, close: () => void) {
  panel.innerHTML = `
    <div class="se-subtitle">摄影机</div>
    <label class="se-select-row">焦距<select id="studioLens" aria-label="摄影焦距"><option value="">原始视角</option></select></label>
    <label class="se-check"><input id="studioFit" type="checkbox" checked>换镜头时保持主体大小</label>
    <label class="se-slider">曝光<input id="studioEV" type="range" min="-3" max="3" step="0.1" value="0" aria-label="摄影曝光"><output>0.0 EV</output></label>
    <div id="studioViewTools"></div>
    <label class="se-check"><input id="studioGrid" type="checkbox">三分构图线</label>
    <div class="se-row"><button type="button" id="studioFrame">收起面板预览</button><button type="button" class="se-reset" id="studioFrameReset">复位镜头</button></div>
    <div class="se-note" id="studioPose"></div>
    <button type="button" id="studioSave" style="width:100%">保存照片　PNG</button>
    <button type="button" class="se-reset" id="studioCancelPhoto" hidden>取消生成</button>
    <div class="se-status" role="status" aria-live="polite"></div>
    <a id="studioDownload" style="display:block;color:#214cfa;margin-top:8px" hidden>下载上一张照片</a>`
  const input = (id: string) => panel.querySelector<HTMLInputElement>('#' + id)!
  const lens = panel.querySelector<HTMLSelectElement>('#studioLens')!
  for (const value of [24, 35, 50, 85, 105]) lens.add(new Option(value + ' mm', String(value)))
  const exposure = input('studioEV'), fit = input('studioFit'), grid = input('studioGrid')
  const output = panel.querySelector('output')!, note = panel.querySelector('#studioPose')!
  const status = panel.querySelector('.se-status')!, save = panel.querySelector<HTMLButtonElement>('#studioSave')!
  const download = panel.querySelector<HTMLAnchorElement>('#studioDownload')!
  const cancel = panel.querySelector<HTMLButtonElement>('#studioCancelPhoto')!
  const views = bindStudioViews(panel.querySelector('#studioViewTools')!, options)
  const details = bindStudioDetails(panel, options, () => views.reset())
  panel.querySelector<HTMLSelectElement>('#studioLayout')!.addEventListener('input', e => {
    if ((e.target as HTMLSelectElement).value !== 'single') details.reset()
  })
  const overlay = document.createElement('div')
  overlay.setAttribute('aria-hidden', 'true')
  overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1;background:linear-gradient(to right,transparent calc(100% - 1px),#ffffffa6 0) 0 0 / 33.333333% 100%,linear-gradient(to top,#ffffffa6 1px,transparent 1px) 0 0 / 100% 33.333333%;filter:drop-shadow(0 1px 1px #06112770)'
  overlay.hidden = true
  // Keep the title as the viewer's first element. frameGarage measures it.
  panel.closest('#viewer')!.append(overlay)
  const framing = new T.PerspectiveCamera()
  const center = new T.Vector3(), direction = new T.Vector3(), points = new T.Box3()
  let measured: T.Object3D | undefined, subject = false
  let pending = false, session = 0, timer = 0, url = ''
  let projection = ''

  function update() {
    const ev = exposure.valueAsNumber
    output.textContent = (ev > 0 ? '+' : '') + ev.toFixed(1) + ' EV'
    exposure.setAttribute('aria-valuetext', output.textContent)
    overlay.hidden = !grid.checked
    fit.disabled = lens.disabled || !lens.value
    options.invalidate()
  }
  function restore() {
    details.reset()
    views.reset()
    lens.value = ''
    fit.checked = true
    exposure.value = '0'
    grid.checked = false
    update()
  }
  function measure() {
    const root = options.vehicle?.().root
    if (!root || root === measured) return
    measured = root
    points.makeEmpty()
    root.updateWorldMatrix(true, true)
    const part = new T.Box3()
    root.traverseVisible(object => {
      if (!(object instanceof T.Mesh) || object.name === 'wheel-contact') return
      if (object instanceof T.InstancedMesh) {
        if (!object.count) return
        if (!object.boundingBox) object.computeBoundingBox()
        if (object.boundingBox) points.union(part.copy(object.boundingBox).applyMatrix4(object.matrixWorld))
      } else {
        if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
        if (object.geometry.boundingBox) points.union(part.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld))
      }
    })
    subject = !points.isEmpty()
    points.getCenter(center)
  }
  function cameraFor(camera: T.Camera) {
    const perspective = camera instanceof T.PerspectiveCamera
    const next = details.active ? 'detail' : !perspective ? 'plan' : document.getElementById('wing')?.classList.contains('active') ? 'wing' : 'normal'
    if (next !== projection) {
      projection = next
      lens.disabled = next !== 'normal'
      fit.disabled = lens.disabled || !lens.value
      note.textContent = next === 'detail' ? '当前拍摄近景。景深会在保存时精细采样，选择多视图会退出近景。' : next === 'plan' ? '正交视图保持平行投影，切回透视视角可更换镜头。' : next === 'wing' ?
        '尾翼视图保持局部特写，返回整车透视视角可换镜头。' : '可拖动车身旋转、滚轮缩放。照片仅包含三维画面，构图线和面板不会入镜。'
    }
    if (!perspective || lens.disabled || !lens.value) return camera
    framing.copy(camera, false)
    framing.filmGauge = 36
    framing.setFocalLength(Number(lens.value))
    if (fit.checked) {
      measure()
      if (subject) {
        camera.getWorldDirection(direction)
        const distance = direction.dot(center) - direction.dot(camera.position)
        const scale = Math.tan(camera.fov * Math.PI / 360) / Math.tan(framing.fov * Math.PI / 360)
        // Stop a wide-angle dolly at the closest corner of the vehicle. This
        // also preserves the garage's near-plane protection during close-ups.
        const nearest = direction.x * (direction.x > 0 ? points.min.x : points.max.x)
          + direction.y * (direction.y > 0 ? points.min.y : points.max.y)
          + direction.z * (direction.z > 0 ? points.min.z : points.max.z)
        const travel = Math.min(distance * (1 - scale), Math.max(0, nearest - direction.dot(camera.position) - camera.near - .08))
        framing.position.addScaledVector(direction, travel)
        framing.focus = Math.max(framing.near, distance - travel)
      }
    }
    return framing
  }
  function revoke() {
    download.hidden = true
    download.removeAttribute('href')
    if (url) URL.revokeObjectURL(url)
    url = ''
  }
  function complete(text = '', error = false) {
    ++session
    pending = false
    clearTimeout(timer)
    save.disabled = false
    cancel.hidden = true
    save.removeAttribute('aria-busy')
    save.textContent = '保存照片　PNG'
    status.textContent = text
    status.toggleAttribute('data-error', error)
  }
  function capture(canvas: HTMLCanvasElement) {
    pending = false
    const request = session, renderer = options.renderer()
    const id = options.vehicle?.().car?.id ?? 'garage'
    const name = 'APEX-' + id + '-studio-' + (details.active ? 'detail' : views.mode) + '-' + Date.now() + '.png'
    const resolution = canvas.width + ' × ' + canvas.height
    try {
      // Snapshot in the same task as render so a non-preserved drawing buffer
      // is still valid for either WebGL or WebGPU.
      canvas.toBlob(blob => {
        if (session !== request) return
        if (!options.available() || renderer !== options.renderer()) return complete()
        if (!blob?.size) return complete('照片生成失败，请重试。', true)
        revoke()
        download.href = url = URL.createObjectURL(blob)
        download.download = name
        download.hidden = false
        complete('已生成 ' + resolution + ' PNG')
        if (!document.hidden && document.hasFocus()) download.click()
      }, 'image/png')
    } catch {
      complete('无法保存画面，请重试。', true)
    }
  }
  function render(frame: T.Camera) {
    const renderer = options.renderer(), before = renderer.toneMappingExposure
    const active = options.available()
    if (!active) {
      views.hide()
      renderer.render(options.studio, frame)
      return
    }
    const camera = cameraFor(frame)
    measure()
    renderer.toneMappingExposure = before * 2 ** exposure.valueAsNumber
    try {
      const canvas = details.active ? details.render(pending, (step, total) => {
        if (total > 1) save.textContent = '景深采样　' + step + ' / ' + total
      }) : views.render(camera, points, pending)
      if (grid.checked) {
        const [cols, rows] = views.tiles
        overlay.style.backgroundSize = (100 / (cols * 3)) + '% 100%, 100% ' + (100 / (rows * 3)) + '%'
      }
      if (pending && canvas) capture(canvas)
    } catch (error) {
      if (details.active) {
        details.reset()
        complete('当前设备无法生成近景，已返回整车视角。', true)
        renderer.render(options.studio, frame)
        return
      }
      if (views.mode === 'single') throw error
      views.reset()
      complete('当前设备无法生成多视图，已切回单张。', true)
      renderer.render(options.studio, camera)
    } finally {
      renderer.toneMappingExposure = before
    }
  }
  panel.oninput = update
  panel.querySelector<HTMLButtonElement>('#studioFrame')!.onclick = close
  panel.querySelector<HTMLButtonElement>('#studioFrameReset')!.onclick = restore
  cancel.onclick = () => {
    complete('已取消生成。')
    details.invalidate()
    options.invalidate()
    save.focus({preventScroll:true})
  }
  save.onclick = () => {
    if (!options.available() || save.disabled) return
    save.disabled = true
    cancel.hidden = false
    save.setAttribute('aria-busy', 'true')
    save.textContent = '生成照片中…'
    status.textContent = ''
    pending = true
    timer = window.setTimeout(() => complete('照片生成超时，请重试。', true), 30000)
    options.invalidate()
  }
  function reset() {
    measured = undefined
    subject = false
    projection = ''
    revoke()
    complete()
    restore()
  }
  restore()
  return {
    cameraFor, render, reset, invalidateDetails: details.invalidate,
    dispose() {
      details.dispose()
      views.reset()
      revoke()
      complete()
      overlay.remove()
      panel.replaceChildren()
    }
  }
}
