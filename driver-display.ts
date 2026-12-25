import type {PerspectiveCamera} from 'three'

export interface DriverDisplayOptions {
  eyeRightCm: number
  eyeUpCm: number
  referencePixelsPerCm: number
}
interface DisplaySettings {
  driverDisplay?: DriverDisplayOptions
  screenHeight: number
  eyeDistance: number
}
interface DisplayProjection {
  fov: number
  width: number
  height: number
  offsetX: number
  offsetY: number
  left: number
  right: number
  up: number
  down: number
  heightCm: number
}
const degrees = 180 / Math.PI
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))
const finite = (n: number | undefined, fallback = 0) => typeof n === 'number' && Number.isFinite(n) ? n : fallback
const displayConfig = (input?: Partial<DriverDisplayOptions>) => ({
  eyeRightCm: clamp(finite(input?.eyeRightCm), -100, 100),
  eyeUpCm: clamp(finite(input?.eyeUpCm), -100, 100),
  referencePixelsPerCm: clamp(finite(input?.referencePixelsPerCm), 0, 1000)
})

// The monitor is a plane perpendicular to the vehicle's neutral forward axis.
// X is positive to the user's right, and Y is positive above screen center.
// A calibrated off-axis frustum keeps each real screen pixel at its own angle.
export function planDriverDisplay(heightCm: number, distanceCm: number, options: DriverDisplayOptions | undefined,
  width: number, height: number, deviceScale = 1): DisplayProjection | undefined {
  width = finite(width); height = finite(height); deviceScale = finite(deviceScale,1)
  if (!(width > 0 && height > 0 && deviceScale > 0) || !Number.isFinite(heightCm) || !Number.isFinite(distanceCm) ||
      heightCm < 5 || heightCm > 400 || distanceCm < 10 || distanceCm > 600) return
  const nominal = 2 * Math.atan2(heightCm*.5, distanceCm) * degrees
  if (nominal < 10 - 1e-12 || nominal > 110 + 1e-12) return
  const {eyeRightCm,eyeUpCm,referencePixelsPerCm} = displayConfig(options)
  if (referencePixelsPerCm > 0) heightCm = height*deviceScale / referencePixelsPerCm
  // Avoid a degenerate near-zero frustum in a transient layout. Keep the pitch
  // and horizontal offset physically consistent with the resulting scale.
  const fov = clamp(2 * Math.atan2(heightCm*.5,distanceCm) * degrees, .5, 110)
  heightCm = 2 * distanceCm * Math.tan(fov / degrees * .5)
  const halfWidthCm = heightCm*.5 * width/height
  const perspectiveAngle = (cm: number) => Math.atan2(cm,distanceCm) * degrees
  return {
    fov, width, height, heightCm,
    offsetX: -eyeRightCm * height / heightCm,
    offsetY: eyeUpCm * height / heightCm,
    left: perspectiveAngle(-halfWidthCm - eyeRightCm),
    right: perspectiveAngle(halfWidthCm - eyeRightCm),
    up: perspectiveAngle(heightCm*.5 - eyeUpCm),
    down: perspectiveAngle(-heightCm*.5 - eyeUpCm)
  }
}

const owned = new WeakMap<PerspectiveCamera,DisplayProjection>()

// Keeps garage composition offsets and differential near/far planes intact.
// Call after assigning fov/aspect to both the road lens and the cockpit lens.
export function applyDriverDisplay(camera: PerspectiveCamera, plan?: DisplayProjection) {
  if (plan && (Math.abs(plan.offsetX) > 1e-6 || Math.abs(plan.offsetY) > 1e-6)) {
    owned.set(camera, plan)
    camera.setViewOffset(plan.width,plan.height,plan.offsetX,plan.offsetY,plan.width,plan.height)
    return
  }
  const old = owned.get(camera)
  owned.delete(camera)
  const v = camera.view
  if (old && v?.enabled && v.offsetX === old.offsetX && v.offsetY === old.offsetY &&
     v.fullWidth === old.width && v.fullHeight === old.height && v.width === old.width && v.height === old.height) {
    camera.clearViewOffset()
  } else camera.updateProjectionMatrix()
}

// Mounts inside the existing measured-FOV settings. Persistence remains with
// the game's normal options dialog and its storage error handling.
export function bindDriverDisplayCalibration(monitor: HTMLElement, settings: DisplaySettings, persist: () => unknown) {
  const holder = document.createElement('details')
  holder.className = 'driver-display-calibration'
  holder.innerHTML = `<summary>偏轴屏幕标定</summary>
    <p>以游戏画面中心为零点。眼睛在中心右边或上方填正数，左边或下方填负数。请保持正常驾驶坐姿，用尺测量。</p>
    <label class="row">眼位横向偏移（厘米）<input data-eye="eyeRightCm" type="number" min="-100" max="100" step="any" inputmode="decimal"></label>
    <label class="row">眼位纵向偏移（厘米）<input data-eye="eyeUpCm" type="number" min="-100" max="100" step="any" inputmode="decimal"></label>
    <div class="buttons"><button type="button" data-record>记录当前窗口尺度</button><button type="button" data-reset>清除偏轴标定</button></div>
    <p data-scale></p><p data-result aria-live="polite"></p>
    <div aria-hidden="true" data-screen style="max-width:16rem;width:100%;height:75px;margin:8px auto;position:relative;overflow:hidden;border:1px solid currentColor;border-radius:4px;background:linear-gradient(90deg,transparent 49.5%,currentColor 49.75%,currentColor 50.25%,transparent 50.5%),linear-gradient(0deg,transparent 49.5%,currentColor 49.75%,currentColor 50.25%,transparent 50.5%);color:#6987ad"><span style="width:10px;height:10px;border-radius:50%;position:absolute;transform:translate(-50%,-50%);background:#ff7522"></span></div>
    <p>橙点是平视轴线在画面上的落点。记录窗口尺度后，大小调整会按同一屏幕的实际像素密度更新视野。更换显示器时请重新测量。</p>`
  monitor.append(holder)
  const query = <E extends HTMLElement = HTMLElement>(s: string) => holder.querySelector<E>(s)!
  const fields = Array.from(holder.querySelectorAll<HTMLInputElement>('[data-eye]'))
  const heightField = monitor.querySelector<HTMLInputElement>('#screenHeight')!
  const distanceField = monitor.querySelector<HTMLInputElement>('#eyeDistance')!
  const record = query<HTMLButtonElement>('[data-record]'), reset = query<HTMLButtonElement>('[data-reset]')
  const dot = query('[data-screen] span'), scale = query('[data-scale]'), result = query('[data-result]')
  const scope = new AbortController(), {signal} = scope
  const config = () => displayConfig(settings.driverDisplay)
  function syncInputs() {
    const value = config()
    for (const field of fields) field.value = String(value[field.dataset.eye as 'eyeRightCm' | 'eyeUpCm'])
  }
  function readPreview() {
    const value = config()
    for (const field of fields) if (field.validity.valid && Number.isFinite(field.valueAsNumber)) {
      value[field.dataset.eye as 'eyeRightCm' | 'eyeUpCm'] = field.valueAsNumber
    }
    const h = heightField.valueAsNumber, d = distanceField.valueAsNumber
    const vp = planDriverDisplay(h,d,value,innerWidth,innerHeight,devicePixelRatio)
    record.disabled = !planDriverDisplay(h,d,undefined,innerWidth,innerHeight,devicePixelRatio)
    reset.disabled = !value.eyeRightCm && !value.eyeUpCm && !value.referencePixelsPerCm
    scale.textContent = value.referencePixelsPerCm > 0
      ? '当前窗口已记录 · 每厘米 ' + value.referencePixelsPerCm.toFixed(1) + ' 像素'
      : '未记录窗口尺度 · 始终使用上方的画面高度'
    if (!vp) { result.textContent = '请先输入有效的画面高度和观看距离。'; dot.hidden = true; return }
    const l = Math.round(vp.offsetX/vp.width*1000)/10, t = Math.round(vp.offsetY/vp.height*1000)/10
    dot.style.left = (50 - l) + '%'; dot.style.top = (50 - t) + '%'
    const off = Math.max(Math.abs(l),Math.abs(t)) > 50
    dot.hidden = off
    result.textContent = '水平 ' + (vp.right-vp.left).toFixed(1) + '°　垂直 ' + (vp.up-vp.down).toFixed(1) +
      '°　画面高 ' + vp.heightCm.toFixed(1) + ' cm' + (off ? '。平视点落在画面外。' : '。')
  }
  for (const field of fields) {
    field.addEventListener('input',event => { event.stopPropagation(); readPreview() },{signal})
    field.addEventListener('change',event => {
      event.stopPropagation()
      const stored = config(), key = field.dataset.eye as 'eyeRightCm' | 'eyeUpCm'
      if (!Number.isFinite(field.valueAsNumber)) field.value = String(stored[key])
      else {
        stored[key] = clamp(field.valueAsNumber,-100,100)
        field.value = String(stored[key])
        settings.driverDisplay = stored
        persist()
      }
      readPreview()
    },{signal})
    field.addEventListener('keydown',event => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      field.blur()
    },{signal})
  }
  record.addEventListener('click',() => {
    if (record.disabled) return
    settings.driverDisplay = {...config(),referencePixelsPerCm: innerHeight*devicePixelRatio/heightField.valueAsNumber}
    persist()
    readPreview()
  },{signal})
  reset.addEventListener('click',() => {
    delete settings.driverDisplay
    syncInputs()
    persist()
    readPreview()
  },{signal})
  for (const field of [heightField,distanceField]) field.addEventListener('input',readPreview,{signal})
  holder.addEventListener('toggle',readPreview,{signal})
  window.addEventListener('resize',readPreview,{signal})
  monitor.closest('dialog')?.addEventListener('close',() => scope.abort(),{signal,once:true})
  syncInputs()
  readPreview()
  return {refresh: readPreview, dispose: () => scope.abort()}
}
