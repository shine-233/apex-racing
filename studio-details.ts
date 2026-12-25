import * as T from 'three'
import {detailSubjects, type DetailShot} from './studio-subjects.ts'
import {makeStudioAperture} from './studio-aperture.ts'

type Options = {
  studio: T.Scene
  renderer: () => any
  available: () => boolean
  vehicle?: () => {root: T.Object3D, car: any}
  surfaceVisible?: (surface: T.Material) => boolean
  inspectSurface?: (surface: T.Material) => void
  invalidate: () => void
}

const controls =
  '#viewer #studioNear[aria-pressed=true]{color:white;background:#214cfa}' +
  '#viewer.near-mode nav [data-angle].active:not(:hover){color:#16243a;background:transparent}' +
  '#viewer.near-mode :is(#closer,#further,#viewerZoom,#aeroModes){display:none}' +
  '#viewer #nearControls{position:absolute;z-index:2;bottom:68px;left:50%;transform:translateX(-50%);width:min(438px,100%);background:#fffffff5;border-radius:9px;box-shadow:0 4px 24px #0b24552a;padding:6px 8px;box-sizing:border-box;color:#132445;font:12px/1.4 system-ui,sans-serif;pointer-events:auto;touch-action:pan-y}' +
  '#nearControls .near-row{display:flex;gap:5px;align-items:center}#viewer #nearControls button,#nearControls select{padding:6px 9px;height:34px;min-width:31px;color:#153463;background:#edf2fb;border:0;border-radius:5px;font:600 13px system-ui,sans-serif;cursor:pointer;white-space:nowrap}' +
  '#viewer #nearControls button:is(:hover,:focus-visible,[aria-expanded=true]){background:#214cfa;color:white}#viewer #nearControls button:disabled{opacity:.42;cursor:default}' +
  '#nearSubject{flex:1;width:5em}#nearControls #nearReadout{display:block;text-align:center;font-variant-numeric:tabular-nums;line-height:1.6;color:#405370;white-space:nowrap;font-size:11px;margin-top:3px}' +
  '#nearOptions{margin:4px 0;max-height:min(205px,32vh);overflow:auto;overscroll-behavior:contain;padding:2px 5px}#nearOptions label{display:flex;gap:6px;align-items:center;min-height:30px;margin-bottom:2px}' +
  '#nearOptions input{accent-color:#214cfa;margin:0}#nearOptions input[type=range],#nearOptions select{min-width:0;flex:1;cursor:pointer}#nearOptions output{min-width:48px;text-align:right;font-variant-numeric:tabular-nums}' +
  '#nearOptions .near-row{justify-content:space-between}#nearOptions p{color:#52647c;font-size:11px;margin:4px 0 8px}' +
  '@media(max-width:540px),(max-height:490px){#viewer #nearControls{padding:4px 5px;bottom:53px}#nearControls .near-row{gap:3px}#viewer #nearControls button,#nearControls select{padding:5px 6px;font-size:12px;min-width:27px;height:32px}#nearControls #nearReadout{font-size:10px}#nearOptions p{display:none}}' +
  '@media(max-height:430px){#viewer #nearControls{width:min(356px,100%)}#nearControls #nearReadout{display:none}}' +
  '</style>' +
  '<div class="near-row"><button type="button" data-prev aria-label="上一个部位" title="上一个部位 [">‹</button>' +
  '<select id="nearSubject" aria-label="近景部位"></select><button type="button" data-next aria-label="下一个部位" title="下一个部位 ]">›</button>' +
  '<button type="button" data-minus aria-label="缩小近景">−</button><button type="button" data-plus aria-label="放大近景">＋</button>' +
  '<button type="button" data-options aria-expanded="false" aria-controls="nearOptions">对焦</button><button type="button" data-close title="退出近景 Esc" aria-label="退出近景">×</button></div>' +
  '<div id="nearReadout"></div><section id="nearOptions" hidden>' +
  '<label>光圈<select id="nearAperture" aria-label="景深光圈"><option value="0">关闭景深</option><option value="1.4">f/1.4 · 浅景深</option><option value="2.8" selected>f/2.8</option><option value="5.6">f/5.6</option><option value="11">f/11 · 深景深</option></select></label>' +
  '<label>焦平面<input type="range" min="10" max="300" value="100" step="0.1" id="nearFocus" aria-label="调节对焦距离"><output></output></label>' +
  '<div class="near-row" data-spot hidden><span></span><button type="button" data-surface>查看此材质</button><button type="button" data-unlock>取消锁定</button></div>' +
  '<label hidden><input id="nearRemove" type="checkbox" checked><span></span></label>' +
  '<p>轻点表面对焦，双击移至画面中心。拖动或方向键旋转，双指、滚轮或 ± 缩放。[ ] 换部位，F 中心对焦，Home 复位。</p>' +
  '<div class="near-row"><button type="button" data-home>复位</button><button type="button" data-focus>中心对焦</button><button type="button" data-photo>拍摄近景</button></div></section>'

export function bindStudioDetails(cameraPanel: HTMLElement, options: Options, enter: () => void) {
  const viewer = cameraPanel.closest<HTMLElement>('#viewer')!
  const nav = viewer.querySelector('nav')!, studio = cameraPanel.closest('aside')!
  const launch = document.createElement('button'), panel = document.createElement('section'), host = document.createElement('div')
  launch.id = 'studioNear'
  launch.type = 'button'
  launch.textContent = '近景'
  launch.title = '查看车身细节与景深 · D'
  launch.setAttribute('aria-controls', 'nearControls')
  launch.setAttribute('aria-pressed', 'false')
  const anchor = nav.querySelector('[data-angle]')
  if (anchor) anchor.after(launch)
  else nav.prepend(launch)
  panel.id = 'nearControls'
  panel.hidden = true
  panel.setAttribute('aria-label', '车身近景')
  panel.innerHTML = controls
  viewer.append(panel)
  host.id = 'studioNearGestures'
  host.hidden = true
  host.style.cssText = 'position:fixed;inset:0;touch-action:none;cursor:grab;user-select:none;overflow:hidden'
  host.setAttribute('aria-hidden', 'true')
  const reticle = document.createElement('div')
  reticle.style.cssText = 'position:absolute;transform:translate(-50%,-50%);width:25px;height:25px;border-radius:50%;border:2px solid white;box-shadow:0 0 0 1px #16346498,inset 0 0 0 1px #16346498;pointer-events:none'
  reticle.hidden = true
  host.append(reticle)
  const aperture = makeStudioAperture(host, options.invalidate)
  const camera = new T.PerspectiveCamera(), ray = new T.Raycaster(), focusDirection = new T.Vector3()
  const aim = new T.Vector3(), screen = new T.Vector2()
  const find = <E extends HTMLElement = HTMLElement>(selector: string) => panel.querySelector<E>(selector)!
  const select = find<HTMLSelectElement>('#nearSubject'), settings = find('#nearOptions')
  const focus = find<HTMLInputElement>('#nearFocus'), iris = find<HTMLSelectElement>('#nearAperture')
  const remove = find<HTMLInputElement>('#nearRemove'), result = find('#nearReadout')
  const minus = find<HTMLButtonElement>('[data-minus]'), plus = find<HTMLButtonElement>('[data-plus]')
  const listeners = new AbortController(), {signal} = listeners
  let vehicle: T.Object3D | undefined, shots: DetailShot[] = [], meshes: T.Mesh[] = [], shot: DetailShot | undefined
  let yaw = 0, pitch = 0, scale = 1, distance = 1, reticleTimer = 0, broken = false
  let lastTap = 0, lastX = 0, lastY = 0, previousFocus = 1
  let modelState: (() => string) | undefined, renderedState = ''
  let lock: T.Vector3 | undefined, surface: T.Material | undefined
  const offset = new T.Vector3()
  function unlock() {
    lock = surface = undefined
    find('[data-spot]').hidden = true
    reticle.hidden = true
  }
  const pointers = new Map<number, {x: number, y: number, firstX: number, firstY: number, moved: boolean}>()
  function redraw() {
    aperture.reset()
    options.invalidate()
  }
  function controlsOpen(value: boolean) {
    settings.hidden = !value
    find('[data-options]').setAttribute('aria-expanded', String(value))
    redraw()
  }
  function zoom(value: number) {
    scale = T.MathUtils.clamp(value, .7, 6)
    minus.disabled = scale <= .7
    plus.disabled = scale >= 6
    redraw()
  }
  function rotate(horizontal: number, vertical: number) {
    if (!shot) return
    const max = shot.yawLimit ?? 1.18, limit = shot.pitchLimit ?? 1.14
    yaw = T.MathUtils.clamp(yaw + horizontal, -max, max)
    pitch = T.MathUtils.clamp(pitch + vertical, -limit, limit)
    redraw()
  }
  function choose(index: number) {
    if (!shots.length) return
    select.selectedIndex = (index + shots.length) % shots.length
    shot = shots[select.selectedIndex]
    aim.copy(shot.target)
    unlock()
    yaw = pitch = lastTap = 0
    previousFocus = -1
    distance = shot.distance
    focus.value = '100'
    remove.parentElement!.hidden = !shot.reveal
    remove.checked = true
    remove.nextElementSibling!.textContent = shot.reveal ?? ''
    reticle.hidden = true
    zoom(1)
  }
  function cancelPointers() {
    for (const id of pointers.keys()) if (host.hasPointerCapture(id)) host.releasePointerCapture(id)
    pointers.clear()
    host.style.cursor = 'grab'
  }
  function close(restoreFocus = true) {
    if (!shot) return
    cancelPointers()
    clearTimeout(reticleTimer)
    launch.setAttribute('aria-pressed', 'false')
    viewer.classList.remove('near-mode')
    panel.hidden = host.hidden = true
    host.remove()
    shot = undefined
    vehicle = undefined
    unlock()
    modelState = undefined
    renderedState = ''
    meshes = []
    shots = []
    select.replaceChildren()
    aperture.release()
    if (restoreFocus && viewer.isConnected && !viewer.hidden) launch.focus({preventScroll: true})
    options.invalidate()
  }
  function open() {
    const root = options.vehicle?.().root
    if (!options.available() || !root) return
    const subjects = detailSubjects(root)
    if (!subjects.shots.length) return
    if (!studio.hidden) studio.querySelector<HTMLButtonElement>('[data-close]')?.click()
    enter()
    vehicle = root
    modelState = subjects.state
    shots = subjects.shots
    meshes = subjects.all
    select.replaceChildren(...shots.map((v, i) => new Option(v.label, String(i))))
    launch.setAttribute('aria-pressed', 'true')
    viewer.classList.add('near-mode')
    options.renderer().domElement.after(host)
    panel.hidden = host.hidden = false
    broken = false
    iris.value = '2.8'
    controlsOpen(false)
    choose(0)
    launch.focus({preventScroll: true})
  }
  function makeCamera() {
    if (!shot) return
    const width = Math.max(1, innerWidth), height = Math.max(1, innerHeight)
    const dock = nav.getBoundingClientRect()
    panel.style.bottom = Math.max(47, Math.round(dock.height + 8)) + 'px'
    panel.style.visibility = studio.hidden ? '' : 'hidden'
    const top = Math.max(viewer.firstElementChild!.getBoundingClientRect().bottom, viewer.querySelector('#leave')!.getBoundingClientRect().bottom) + 4
    // Preserve the composition when the studio opens over the near controls.
    const bottom = panel.getBoundingClientRect().top - 5
    const usableHeight = Math.max(height * .32, bottom - top)
    const span = shot.span * Math.max(height / usableHeight, height / (width * .89)) / scale
    const subjectY = T.MathUtils.clamp((top + bottom) / 2, height * .26, height * .73)
    const angle = Math.atan2(shot.axis.x, shot.axis.z) + yaw
    const elevation = Math.atan2(shot.axis.y, Math.hypot(shot.axis.x, shot.axis.z)) + pitch
    const minimum = Math.asin(T.MathUtils.clamp((.045 - aim.y) / distance, -.82, .85))
    const tilt = T.MathUtils.clamp(elevation, minimum, 1.46)
    camera.position.set(Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt)).multiplyScalar(distance).add(aim)
    camera.lookAt(aim)
    camera.near = .012
    camera.far = 80
    // A picked point remains in focus as the observer orbits around the part.
    // Moving the manual distance slider releases that world-space lock.
    const depth = lock ? camera.getWorldDirection(focusDirection).dot(offset.subVectors(lock, camera.position)) : 0
    camera.focus = lock ? T.MathUtils.clamp(depth, .025, distance * 3) : Math.max(.025, distance * focus.valueAsNumber / 100)
    if (lock) focus.value = String(camera.focus / distance * 100)
    camera.fov = T.MathUtils.clamp(T.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance))), 3.8, 113)
    camera.setViewOffset(width, height, 0, height / 2 - subjectY, width, height)
    camera.updateMatrixWorld()
    if (previousFocus !== camera.focus || !find('output').textContent) {
      previousFocus = camera.focus
      const text = camera.focus.toFixed(3) + ' m'
      focus.setAttribute('aria-valuetext', text)
      find('output').textContent = text
    }
  }
  function pick(x: number, y: number, centerSubject = false) {
    if (!shot) return
    makeCamera()
    screen.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2)
    ray.setFromCamera(screen, camera)
    const visible = meshes.filter(m => m.visible && !(remove.checked && shot?.remove?.includes(m)))
    function sourceAt(hit: T.Intersection) {
      const source = (hit.object as T.Mesh).material
      return Array.isArray(source) ? source[hit.face?.materialIndex ?? 0] : source
    }
    const hit = ray.intersectObjects(visible, false).find(point => {
      const m = sourceAt(point)
      return !!m && (options.surfaceVisible?.(m) ?? m.visible)
    })
    if (!hit) {
      result.textContent = '未选中部件，请轻点可见表面。'
      return
    }
    lock = hit.point.clone()
    surface = sourceAt(hit)
    find('[data-spot]').hidden = false
    find('[data-spot] span').textContent = '已锁定表面'
    find('[data-surface]').hidden = !options.inspectSurface
    if (centerSubject) {
      aim.copy(hit.point)
      focus.value = '100'
    }
    reticle.style.left = x + 'px'
    reticle.style.top = y + 'px'
    reticle.hidden = false
    clearTimeout(reticleTimer)
    reticleTimer = window.setTimeout(() => {reticle.hidden = true}, 750)
    redraw()
  }
  function centerFocus() {
    makeCamera()
    const point = aim.clone().project(camera)
    pick(innerWidth * (point.x + 1) / 2, innerHeight * (1 - point.y) / 2)
  }
  function render(saving: boolean, progress: (n: number, total: number) => void) {
    if (!shot) return null
    if (options.vehicle?.().root !== vehicle) {close(false); return null}
    host.hidden = false
    const stamp = modelState?.() ?? ''
    if (stamp !== renderedState) {renderedState = stamp; aperture.reset()}
    makeCamera()
    const renderer = options.renderer(), studioScene = options.studio
    const mirror = studioScene.userData.mirror, visible = mirror?.visible
    const reveal = remove.checked ? shot.remove?.filter(o => o.visible) : undefined
    if (mirror) mirror.visible = false
    if (reveal) for (const mesh of reveal) mesh.visible = false
    try {
      let frame: ReturnType<typeof aperture.render>
      try {
        frame = aperture.render(renderer, studioScene, camera, Number(iris.value), saving)
      } catch (error) {
        if (iris.value === '0') throw error
        iris.value = '0'
        broken = true
        frame = aperture.render(renderer, studioScene, camera, 0, saving)
      }
      const ready = frame.sample === frame.samples
      if (saving) progress(frame.sample, frame.samples)
      const status = broken ? '设备暂不支持景深' : iris.value === '0' ? '景深关闭' : 'f/' + iris.value +
        (ready ? '' : ' · ' + Math.round(100 * frame.sample / frame.samples) + '%')
      const message = '×' + scale.toFixed(1) + '　' + camera.focus.toFixed(3) + ' m　' + status +
        (reveal?.length ? '　已拆轮' : '') + (settings.hidden ? lock ? '　已锁焦' : '　轻点对焦' : '')
      if (result.textContent !== message) result.textContent = message
      return ready ? frame.canvas : null
    } finally {
      if (mirror) mirror.visible = visible
      if (reveal) for (const mesh of reveal) mesh.visible = true
    }
  }
  launch.onclick = () => {if (shot) close(); else open()}
  select.onchange = () => choose(select.selectedIndex)
  find('[data-prev]').onclick = () => choose(select.selectedIndex - 1)
  find('[data-next]').onclick = () => choose(select.selectedIndex + 1)
  find('[data-home]').onclick = () => choose(select.selectedIndex)
  find('[data-close]').onclick = () => close()
  find('[data-options]').onclick = () => controlsOpen(settings.hidden)
  find('[data-focus]').onclick = centerFocus
  find('[data-surface]').onclick = () => {
    if (!surface) return
    controlsOpen(false)
    options.inspectSurface?.(surface)
  }
  find('[data-unlock]').onclick = () => {unlock(); focus.value = '100'; redraw()}
  find('[data-photo]').onclick = () => {
    controlsOpen(false)
    if (studio.hidden) viewer.querySelector<HTMLButtonElement>('#studioEnvironment')?.click()
    studio.querySelector<HTMLButtonElement>('[aria-controls="studioCameraTools"]')?.click()
    studio.querySelector<HTMLButtonElement>('#studioSave')?.focus({preventScroll: true})
  }
  minus.onclick = () => zoom(scale / 1.25)
  plus.onclick = () => zoom(scale * 1.25)
  focus.oninput = () => {unlock(); redraw()}
  remove.onchange = () => {unlock(); focus.value = '100'; redraw()}
  iris.onchange = () => {broken = false; redraw()}
  nav.addEventListener('click', event => {
    if (!shot) return
    const control = (event.target as HTMLElement).closest('button')
    if (control?.matches('[data-angle],#vehicleInspector')) close(false)
    else if (control?.id === 'studioEnvironment') redraw()
  }, {capture: true, signal})
  for (const event of ['click', 'input', 'change']) studio.addEventListener(event, e => {
    if (shot && !(e.target as HTMLElement).closest('a')) redraw()
  }, {capture: true, signal})
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || event.defaultPrevented || !options.available()) return
    const target = event.target as HTMLElement
    if (event.key === 'Escape' && shot && studio.hidden) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!settings.hidden) {controlsOpen(false); find('[data-options]').focus({preventScroll:true})}
      else close()
      return
    }
    if (target.isContentEditable || target.closest?.('input,select,textarea,dialog')) return
    if (event.code === 'KeyD' && studio.hidden) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) launch.click()
      return
    }
    if (!shot) return
    if (/^[0-6]$/.test(event.key)) {close(false); return}
    const amount = event.shiftKey ? .015 : .075
    switch (event.key) {
      case 'ArrowLeft': rotate(amount, 0); break
      case 'ArrowRight': rotate(-amount, 0); break
      case 'ArrowUp': rotate(0, amount); break
      case 'ArrowDown': rotate(0, -amount); break
      case '+': case '=': zoom(scale * 1.18); break
      case '-': zoom(scale / 1.18); break
      case 'Home': choose(select.selectedIndex); break
      case '[': if (!event.repeat) choose(select.selectedIndex - 1); break
      case ']': if (!event.repeat) choose(select.selectedIndex + 1); break
      case 'f': case 'F': if (!event.repeat) centerFocus(); break
      default: return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }, {capture: true, signal})
  host.onpointerdown = event => {
    if (event.button !== 0 || pointers.size >= 2 || !options.available()) return
    event.preventDefault()
    if (studio.hidden) launch.focus({preventScroll: true})
    const {clientX: x, clientY: y} = event
    host.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, {x, y, firstX:x, firstY:y, moved: false})
    if (pointers.size === 2) for (const pointer of pointers.values()) pointer.moved = true
    host.style.cursor = 'grabbing'
  }
  host.onpointermove = event => {
    const p = pointers.get(event.pointerId)
    if (!p) return
    if (!options.available()) return cancelPointers()
    const {clientX:x, clientY:y} = event
    if (!p.moved && Math.hypot(x - p.firstX, y - p.firstY) < 4) return
    p.moved = true
    if (pointers.size === 2) {
      const other = Array.from(pointers.values()).find(q => q !== p)!
      const old = Math.hypot(other.x - p.x, other.y - p.y)
      if (old > 8) zoom(scale * Math.hypot(other.x - x, other.y - y) / old)
    } else rotate((p.x - x) * .008, (y - p.y) * .006)
    p.x = x
    p.y = y
  }
  function end(event: PointerEvent) {
    const p = pointers.get(event.pointerId)
    if (!p) return
    pointers.delete(event.pointerId)
    if (!pointers.size) host.style.cursor = 'grab'
    if (p.moved || event.type !== 'pointerup') return
    const time = performance.now()
    const second = time - lastTap < 370 && Math.hypot(lastX - p.x, lastY - p.y) < 28
    pick(p.x, p.y, second)
    lastTap = second ? 0 : time
    lastX = p.x
    lastY = p.y
  }
  host.onpointerup = host.onpointercancel = host.onlostpointercapture = end
  host.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || !event.deltaY) return
    event.preventDefault()
    const d = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 190 : 1)
    zoom(scale * Math.exp(-T.MathUtils.clamp(d, -200, 200) * .0018))
  }, {passive:false, signal})
  window.addEventListener('blur', cancelPointers, {signal})
  return {
    render,
    get active() {return !!shot},
    invalidate() {if (shot) aperture.reset()},
    reset() {close(false)},
    dispose() {
      close(false)
      listeners.abort()
      aperture.dispose()
      host.remove()
      launch.remove()
      panel.remove()
    }
  }
}
