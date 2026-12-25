import * as T from 'three'

type Options = {
  vehicle?: () => {root: T.Object3D, car: any}
  invalidate: () => void
}
type Surface = T.Material & {
  color?: T.Color, roughness?: number, metalness?: number, clearcoat?: number, clearcoatRoughness?: number,
  vehicleFinish?: {coating: boolean}, carbonWeave?: boolean, map?: T.Texture, vertexColors: boolean
}
const groups = {
  all: '整车', paint: '车漆', glass: '玻璃', carbon: '碳纤维', brake: '制动盘与卡钳',
  tread: '轮胎', rim: '轮圈与附件', stop: '刹车灯罩', other: '其他表面'
}
type Group = keyof typeof groups
type Entry = {source: Surface, group: Group, uses: number}
type Slot = T.Material | T.Material[]
type Binding = {mesh: T.Mesh, original: Slot, display: Slot}
function category(m: Surface, glass: T.Material, stop: T.Material): Group {
  if (m.vehicleFinish?.coating === true) return 'paint'
  if (m === glass || m.vehicleFinish?.coating === false) return 'glass'
  if (m === stop) return 'stop'
  if (m.carbonWeave) return 'carbon'
  if (/^wheel-(brake|caliper|bell)/.test(m.name)) return 'brake'
  if (m.userData.footprint || /^wheel-(sidewall|tyre|tread)/.test(m.name)) return 'tread'
  if (m.name.startsWith('wheel-')) return 'rim'
  return 'other'
}
function hex(source: Surface) { return source.color ? '#' + source.color.getHexString().toUpperCase() : '' }

// Substitutions live only for the duration of the synchronous studio draw. A
// GLB export, car change, or race always sees the game's own material objects.
export function bindStudioMaterials(panel: HTMLElement, options: Options) {
  panel.innerHTML =
    '<label class="se-select-row">分类<select data-group aria-label="材质分类"></select></label>' +
    '<label class="se-select-row">材质<select data-item aria-label="单独查看材质"></select></label>' +
    '<div class="se-note" data-count></div>' +
    '<div data-spec style="border-left:7px solid #b3c1dd;padding:3px 8px;margin:8px 0;background:#eff3fa;font-size:12px;font-variant-numeric:tabular-nums"></div>' +
    '<label class="se-select-row">显示<select data-channel aria-label="材质显示方式">' +
    '<option value="full">原始着色</option><option value="highlight">高亮选中部位</option>' +
    '<option value="base">基础色</option><option value="roughness">粗糙度</option>' +
    '<option value="metalness">金属度</option><option value="clearcoat">清漆强度</option>' +
    '<option value="normal">视空间法线</option><option value="wire">三角网格</option></select></label>' +
    '<label class="se-check"><input type="checkbox" data-isolate>仅显示选中的材质</label>' +
    '<div class="se-note" data-hint></div>' +
    '<fieldset data-paint><div class="se-row"><b>试色</b><input type="color" aria-label="临时车漆颜色" style="width:54px;height:29px;cursor:pointer;border:1px solid #c6d2e0;background:#fff;border-radius:4px"></div>' +
    '<label class="se-slider">粗糙度<input type="range" min="0" max="1" step="0.001" data-field="roughness"><output></output></label>' +
    '<label class="se-slider">金属度<input type="range" min="0" max="1" step="0.001" data-field="metalness"><output></output></label>' +
    '<label class="se-slider">清漆糙度<input type="range" min="0" max="1" step="0.001" data-field="clearcoatRoughness"><output></output></label>' +
    '<label class="se-check"><input type="checkbox" data-apply>在影棚应用试色</label></fieldset>' +
    '<div class="se-row"><button type="button" data-reset>恢复原材质</button><button type="button" data-photo>去拍摄</button></div>' +
    '<div class="se-note">预览可随照片导出，离开车库细看时自动恢复。</div>'
  const find = <E extends HTMLElement = HTMLElement>(s: string) => panel.querySelector<E>(s)!
  const group = find<HTMLSelectElement>('[data-group]'), item = find<HTMLSelectElement>('[data-item]')
  const channel = find<HTMLSelectElement>('[data-channel]'), isolate = find<HTMLInputElement>('[data-isolate]')
  const spec = find('[data-spec]'), hint = find('[data-hint]'), count = find('[data-count]')
  const color = find<HTMLInputElement>('[type=color]'), apply = find<HTMLInputElement>('[data-apply]')
  const fields = Array.from(panel.querySelectorAll<HTMLInputElement>('[data-field]'))
  let current: T.Object3D | undefined, paint: Surface | undefined
  const meshes: T.Mesh[] = [], entries: Entry[] = [], bindings: Binding[] = []
  const selected = new Set<Surface>(), shaders = new Map<string, T.Material>()
  const paints = new Map<Surface, {color: T.Color, roughness: number, metalness: number, clearcoatRoughness: number}>()
  let rebuild = true
  let baseSwatch = ''
  function refreshFields() {
    for (const field of fields) {
      const value = field.valueAsNumber.toFixed(3)
      field.nextElementSibling!.textContent = value
      field.setAttribute('aria-valuetext', value)
    }
  }
  function preset() {
    apply.checked = false
    find('[data-paint]').hidden = !paint
    if (!paint) return
    color.value = hex(paint)
    for (const field of fields) field.value = String(paint[field.dataset.field as 'roughness' | 'metalness' | 'clearcoatRoughness'] ?? 0)
    refreshFields()
  }
  function describe() {
    selected.clear()
    let meshes = 0
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]
      if ((group.value === 'all' || e.group === group.value) && (item.value === '' || Number(item.value) === i)) {
        selected.add(e.source)
        meshes += e.uses
      }
    }
    const target: Surface | undefined = selected.size === 1 ? selected.values().next().value : undefined
    count.textContent = selected.size + ' 种材质 · ' + meshes + ' 次网格引用'
    spec.hidden = !target
    if (target) {
      const parts = [hex(target) || target.type]
      if (target.roughness != null) parts.push('粗糙度 ' + target.roughness.toFixed(3))
      if (target.metalness != null) parts.push('金属度 ' + target.metalness.toFixed(3))
      if (target.clearcoat) parts.push('清漆 ' + target.clearcoat.toFixed(2))
      if (target.opacity < 1) parts.push('不透明度 ' + Math.round(target.opacity * 100) + '%')
      if (target.map) parts.push('含贴图')
      if (target.vertexColors) parts.push('含顶点色')
      spec.style.borderColor = hex(target) || '#b3c1dd'
      spec.textContent = '原始参数 · ' + parts.join(' · ')
    }
    hint.textContent = channel.value === 'normal' ? 'RGB 分别显示相机空间的 X、Y、Z 法线分量。' :
      channel.value === 'base' ? '以纯色显示基础色参数，忽略照明、贴图、顶点色及着色器变化。' :
      ['roughness', 'metalness', 'clearcoat'].includes(channel.value) ? '黑至白对应基础参数 0 至 1。紫色表示无此参数。' :
      channel.value === 'highlight' ? '橙色标示选中的材质。' : ''
    hint.hidden = !hint.textContent
    isolate.disabled = selected.size === entries.length || !selected.size
    if (isolate.disabled) isolate.checked = false
    rebuild = true
    options.invalidate()
  }
  function list() {
    item.replaceChildren(new Option('此部位全部材质', ''))
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i], source = entry.source
      if (group.value !== 'all' && entry.group !== group.value) continue
      const label = [String(i + 1).padStart(2, '0'), groups[entry.group], source.name, hex(source)].filter(Boolean).join(' · ')
      item.add(new Option(label, String(i)))
    }
    item.disabled = item.length < 3
    if (item.length === 2) item.selectedIndex = 1
    describe()
  }
  function reset() {
    for (const shader of shaders.values()) shader.dispose()
    shaders.clear()
    entries.length = bindings.length = meshes.length = 0
    paints.clear()
    baseSwatch = ''
    selected.clear()
    paint = current = undefined
    channel.value = 'full'
    isolate.checked = apply.checked = false
    group.replaceChildren()
    item.replaceChildren()
    rebuild = true
  }
  function open() {
    const root = options.vehicle?.().root
    if (!root || root === current) return
    reset()
    current = root
    const body = root.children.find(object => object.userData.glazing)
    const byMaterial = new Map<T.Material, Entry>()
    root.traverseVisible(node => {
      if (!(node instanceof T.Mesh)) return
      meshes.push(node)
      if (node.name === 'wheel-contact') return
      for (const source of new Set<Surface>(Array.isArray(node.material) ? node.material : [node.material])) {
        if (!source.visible) continue
        let entry = byMaterial.get(source)
        if (!entry) {
          entry = {source, group: category(source, body?.userData.glazing, body?.userData.stopLens), uses: 0}
          byMaterial.set(source, entry)
          entries.push(entry)
          if (entry.group === 'paint' && source.color) {
            paint ??= source
            paints.set(source, {color: source.color.clone(), roughness: source.roughness!, metalness: source.metalness!, clearcoatRoughness: source.clearcoatRoughness!})
          }
        }
        ++entry.uses
      }
    })
    const available = new Set(entries.map(e => e.group))
    for (const key of Object.keys(groups) as Group[]) if (key === 'all' || available.has(key)) group.add(new Option(groups[key], key))
    group.value = paint ? 'paint' : 'all'
    preset()
    list()
  }
  function shader(key: string, create: () => T.Material) {
    let next = shaders.get(key)
    if (!next) {
      next = create()
      next.name = 'Studio ' + key
      next.side = T.DoubleSide
      next.toneMapped = false
      next.fog = false
      shaders.set(key, next)
    }
    return next
  }
  function display(source: Surface, mesh: T.Mesh): T.Material {
    if (!source.visible) return source
    if (mesh.name === 'wheel-contact' || !selected.has(source)) return isolate.checked ?
      shader('hidden', () => new T.MeshBasicMaterial({visible: false})) : source
    const key = channel.value
    if (key === 'full') return source
    if (key === 'normal' && mesh.geometry.hasAttribute('normal')) return shader(key, () => new T.MeshNormalMaterial())
    if (key === 'wire') return shader(key, () => new T.MeshBasicMaterial({wireframe: true, color: 0x2357ed}))
    const scalar = source[key as 'roughness' | 'metalness' | 'clearcoat']
    const tint = key === 'highlight' ? new T.Color(0xff6a12) : key === 'base' && source.color ? source.color.clone() :
      typeof scalar === 'number' ? new T.Color().setScalar(T.MathUtils.clamp(scalar, 0, 1)) : new T.Color(0x9a58d2)
    return shader('color-' + tint.getHexString(), () => new T.MeshBasicMaterial({color: tint}))
  }
  function build() {
    bindings.length = 0
    if (channel.value !== 'full' || isolate.checked) {
      for (const mesh of meshes) {
        const original = mesh.material
        const preview = Array.isArray(original) ? original.map(m => display(m, mesh)) : display(original, mesh)
        if (original !== preview) bindings.push({mesh, original, display: preview})
      }
    }
    rebuild = false
  }
  function render<A>(draw: () => A): A {
    if (!current) return draw()
    if (options.vehicle?.().root !== current) open()
    if (!apply.checked && channel.value === 'full' && !isolate.checked) return draw()
    // The garage may change the active swatch while this panel is open. Save
    // every original first because moving wings can share the body's Color.
    if (apply.checked) for (const [source, saved] of paints) {
      saved.color.copy(source.color!)
      saved.roughness = source.roughness!
      saved.metalness = source.metalness!
      saved.clearcoatRoughness = source.clearcoatRoughness!
    }
    try {
      if (apply.checked) for (const source of paints.keys()) {
        source.color!.set(color.value)
        for (const field of fields) source[field.dataset.field as 'roughness' | 'metalness' | 'clearcoatRoughness'] = field.valueAsNumber
      }
      if (paint && channel.value === 'base') {
        const swatch = hex(paint)
        if (swatch !== baseSwatch) {baseSwatch = swatch; rebuild = true}
      }
      if (rebuild) build()
      for (const binding of bindings) binding.mesh.material = binding.display
      return draw()
    } finally {
      for (const binding of bindings) binding.mesh.material = binding.original
      if (apply.checked) for (const [source, saved] of paints) {
        source.color!.copy(saved.color)
        source.roughness = saved.roughness
        source.metalness = saved.metalness
        source.clearcoatRoughness = saved.clearcoatRoughness
      }
    }
  }
  group.onchange = list
  item.onchange = describe
  isolate.onchange = channel.onchange = describe
  apply.onchange = describe
  for (const field of [color, ...fields]) field.oninput = () => {
    apply.checked = true
    refreshFields()
    if (channel.value !== 'full') channel.value = 'full'
    if (isolate.checked && !Array.from(paints.keys()).some(p => selected.has(p))) isolate.checked = false
    describe()
  }
  find('[data-reset]').onclick = () => {reset(); open()}
  find('[data-photo]').onclick = () => panel.closest('aside')?.querySelector<HTMLButtonElement>('[aria-controls="studioCameraTools"]')?.click()
  function locate(source: T.Material) {
    open()
    const index = entries.findIndex(e => e.source === source)
    if (index < 0) return
    group.value = entries[index].group
    channel.value = 'full'
    isolate.checked = false
    list()
    item.value = String(index)
    describe()
    channel.focus({preventScroll:true})
  }
  function visible(source: T.Material) {
    return source.visible && (!isolate.checked || selected.has(source as Surface))
  }
  return {open, render, reset, locate, visible, get enabled() {return apply.checked || channel.value !== 'full' || isolate.checked}}
}
