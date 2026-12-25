import * as T from 'three'
import IESSpotLight from 'three/src/lights/webgpu/IESSpotLight.js'
import RectAreaLightNode from 'three/src/nodes/lighting/RectAreaLightNode.js'
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js'
import {RectAreaLightTexturesLib} from 'three/addons/lights/RectAreaLightTexturesLib.js'
import {LightProbeGenerator} from 'three/addons/lights/LightProbeGenerator.js'
import {IESLoader} from 'three/addons/loaders/IESLoader.js'

type Options = {
  studio: T.Scene
  renderer: () => any
  vehicle?: () => {root: T.Object3D, car: any}
  invalidate: () => void
}

const deg = T.MathUtils.degToRad
const setups = [
  {name: '日光展厅', key: 8, strip: 9, spot: 14, fill: 45, heading: -48, height: 335, width: 105, tint: 5400, rim: 0xc4dcff, sun: .48, ambient: .87, walls: 0xe8eff8, floor: 0x6c7886, backdrop: 0xe7edf5, beam: 0},
  {name: '暗棚轮廓', key: 3, strip: 25, spot: 9, fill: 10, heading: 46, height: 245, width: 38, tint: 6400, rim: 0x85bfff, sun: .09, ambient: .33, walls: 0x91aacc, floor: 0x253957, backdrop: 0x0f1725, beam: 1},
  {name: '钨丝暖光', key: 10, strip: 12, spot: 22, fill: 30, heading: -66, height: 219, width: 95, tint: 3200, rim: 0xffd7a0, sun: .27, ambient: .68, walls: 0xf6ce9a, floor: 0x745b4f, backdrop: 0x392d26, beam: 0},
  {name: '双色灯带', key: 14, strip: 21, spot: 12, fill: 21, heading: -91, height: 191, width: 56, tint: 8500, rim: 0xff3270, sun: .14, ambient: .42, walls: 0x8d8dd9, floor: 0x5f275b, backdrop: 0x16152b, beam: 2},
  {name: '车漆检测', key: 18, strip: 15, spot: 5, fill: 37, heading: -78, height: 210, width: 22, tint: 6000, rim: 0xffffff, sun: .26, ambient: .59, walls: 0xf6f8fa, floor: 0x78828a, backdrop: 0x414a55, beam: 1}
]

// Axially symmetric photometric profiles. The vertical samples are at 5°
// intervals. Interpolation and normalization follow the r170 IES loader.
const profiles = [
  {name:'柔边泛光', values: [1000, 995, 961, 880, 750, 575, 375, 180, 72, 25, 5, 0]},
  {name:'窄束聚光', values: [1000, 936, 635, 275, 54, 6, 0]},
  {name:'环形洗墙', values: [430, 570, 850, 1000, 930, 605, 295, 105, 21, 0]}
]

function iesProfile(index: number) {
  const candela = profiles[index].values
  const axis = candela.map((_, i) => i * 5)
  axis.push(180)
  const ies = [
    'IESNA:LM-63-2002', '[TEST] APEX', 'TILT=NONE',
    '1 1000 1 ' + axis.length + ' 1 1 2 0 0 0', '1 1 10',
    axis.join(' '), '0', [...candela, 0].join(' ')
  ].join('\n')
  const result = new IESLoader().parse(ies)
  const values = (result.image.data as Uint16Array).slice(0, 180)
  result.dispose()
  return values
}

function buildSpot(native: boolean) {
  const angle = deg(58)
  const light = native ? new IESSpotLight(0xffffff, 1, 12, angle, .04, 2) : new T.SpotLight(0xffffff, 1, 12, angle, .04, 2)
  const map = native ? new T.DataTexture(new Uint16Array(180), 180, 1, T.RedFormat, T.HalfFloatType) :
    new T.DataTexture(new Uint8Array(192 * 192 * 4), 192, 192, T.RGBAFormat, T.UnsignedByteType)
  map.minFilter = map.magFilter = T.LinearFilter
  if (native) (light as IESSpotLight).iesMap = map
  else light.map = map
  let current = -1
  function beam(index: number) {
    if (current === index) return
    current = index
    const profile = iesProfile(index)
    if (native) map.image.data.set(profile)
    else {
      // WebGL SpotLight projects a 2D cookie. Reconstruct each ray's polar
      // angle from the projection, then interpolate the same candela data.
      const {data, width: size} = map.image
      const linear = Float32Array.from(profile, T.DataUtils.fromHalfFloat)
      const slope = Math.tan(angle)
      for (let i = 0; i < size * size; ++i) {
        const x = (i % size + .5) * 2 / size - 1, y = (Math.floor(i / size) + .5) * 2 / size - 1
        const a = Math.max(0, Math.atan(Math.hypot(x, y) * slope) * 180 / Math.PI - .5)
        const base = Math.floor(a)
        const value = T.MathUtils.lerp(linear[base], linear[base + 1], a - base)
        data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = Math.round(value * 255)
        data[4 * i + 3] = 255
      }
    }
    map.needsUpdate = true
  }
  return {light, beam, dispose() {map.dispose(); light.dispose()}}
}

// Make a low-resolution, linear cube for middle-grey bounce lighting. This
// copy is independent of PMREM and never keeps the user's source file alive.
function bounceCube(pixel: (face: number, u: number, v: number, color: T.Color) => void) {
  const size = 16, color = new T.Color()
  const faces = Array.from({length: 6}, (_, face) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const image = ctx.createImageData(size, size)
    for (let i = 0; i < size * size; ++i) {
      pixel(face, (i % size + .5) / size, (Math.floor(i / size) + .5) / size, color)
      image.data[4 * i] = color.r * 255
      image.data[4 * i + 1] = color.g * 255
      image.data[4 * i + 2] = color.b * 255
      image.data[4 * i + 3] = 255
    }
    ctx.putImageData(image, 0, 0)
    return canvas
  })
  const cube = new T.CubeTexture(faces)
  cube.colorSpace = T.LinearSRGBColorSpace
  try {
    return LightProbeGenerator.fromCubeTexture(cube).sh
  } finally {
    cube.dispose()
    for (const face of faces) face.width = face.height = 1
  }
}

function sampler(face: HTMLCanvasElement | T.DataTexture) {
  if (face instanceof T.DataTexture) {
    const {width, height, data} = face.image
    return (u: number, v: number, color: T.Color) => {
      const index = (Math.min(height - 1, Math.floor(v * height)) * width + Math.min(width - 1, Math.floor(u * width))) * 4
      const channel = (offset: number) => {
        const linear = T.DataUtils.fromHalfFloat(data[index + offset])
        return linear / (1 + linear)
      }
      color.setRGB(channel(0), channel(1), channel(2))
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(face, 0, 0, 128, 64)
  const data = ctx.getImageData(0, 0, 128, 64).data
  canvas.width = canvas.height = 1
  return (u: number, v: number, color: T.Color) => {
    const index = (Math.min(63, Math.floor(v * 64)) * 128 + Math.min(127, Math.floor(u * 128))) * 4
    color.setRGB(data[index] / 255, data[index + 1] / 255, data[index + 2] / 255, T.SRGBColorSpace)
  }
}

export function sourceProbe(texture: T.Texture) {
  if (texture instanceof T.CubeTexture) {
    const faces = texture.images.map(sampler)
    return bounceCube((i, u, v, color) => faces[i](u, v, color))
  }
  const dir = new T.Vector3()
  const lookup = texture instanceof T.DataTexture ? sampler(texture) : sampler(texture.image)
  return bounceCube((i, u, v, color) => {
    const x = u * 2 - 1, y = 1 - v * 2
    if (i === 0) dir.set(-1, y, -x)
    else if (i === 1) dir.set(1, y, x)
    else if (i === 2) dir.set(-x, 1, -y)
    else if (i === 3) dir.set(-x, -1, y)
    else if (i === 4) dir.set(-x, y, 1)
    else dir.set(x, y, -1)
    dir.normalize()
    const angle = Math.atan2(dir.z, dir.x) / (2 * Math.PI) + .5
    const latitude = Math.asin(dir.y) / Math.PI
    lookup(angle, .5 + (texture instanceof T.DataTexture ? latitude : -latitude), color)
  })
}

// A 3-point Gauss rule in elevation and 8 equally spaced azimuths integrate
// all degree-four products needed to rotate a second-order SH expansion.
function rotateProbe(source: T.SphericalHarmonics3, destination: T.SphericalHarmonics3, yaw: number) {
  if (!yaw) return destination.copy(source)
  destination.zero()
  const dir = new T.Vector3(), rgb = new T.Vector3(), basis = new Array<number>(9)
  const matrix = new T.Matrix4().makeRotationY(-yaw)
  for (const y of [-Math.sqrt(.6), 0, Math.sqrt(.6)]) {
    const r = Math.sqrt(1 - y * y), weight = (y ? 5 / 9 : 8 / 9) * Math.PI / 4
    for (let i = 0; i < 8; ++i) {
      const a = i * Math.PI / 4
      dir.set(r * Math.cos(a), y, r * Math.sin(a))
      T.SphericalHarmonics3.getBasisAt(dir, basis)
      source.getAt(dir.applyMatrix4(matrix), rgb)
      destination.coefficients.forEach((coefficient, j) => coefficient.addScaledVector(rgb, basis[j] * weight))
    }
  }
  return destination
}

let ltcUsers = 0
function acquireLTC() {
  if (!ltcUsers++) {
    if (!RectAreaLightTexturesLib.LTC_HALF_1) RectAreaLightUniformsLib.init()
    RectAreaLightNode.setLTC(RectAreaLightTexturesLib)
  }
  return () => {
    if (--ltcUsers !== 0) return
    const lib = RectAreaLightTexturesLib
    for (const texture of [lib.LTC_FLOAT_1, lib.LTC_FLOAT_2, lib.LTC_HALF_1, lib.LTC_HALF_2]) texture.dispose()
  }
}

function lightRig(options: Options) {
  const {studio, renderer} = options
  const release = acquireLTC()
  const vehicle = options.vehicle?.()
  const bounds = vehicle ? new T.Box3().setFromObject(vehicle.root) : null
  const extent = bounds?.getSize(new T.Vector3()) ?? new T.Vector3(2, 1.3, 4.5)
  const length = T.MathUtils.clamp(vehicle?.car.length || extent.z, 3.2, 6)
  const height = T.MathUtils.clamp(vehicle?.car.height || extent.y, .8, 2.2)
  const width = T.MathUtils.clamp(vehicle?.car.width || extent.x, 1.5, 2.5)
  const house = studio.children.filter((node: any) => node.isLight).map((node: any) => ({light: node, intensity: node.intensity}))
  const group = new T.Group()
  group.name = 'APEX studio lighting'
  const key = new T.RectAreaLight(), rim = new T.RectAreaLight(), bounce = new T.LightProbe()
  const spot = buildSpot(renderer().isWebGPURenderer)
  const target = spot.light.target
  group.add(key, rim, bounce, spot.light, target)
  studio.add(group)
  let walls: T.SphericalHarmonics3 | undefined, current = -1
  const indoor = new T.SphericalHarmonics3()
  return {
    apply(preset: number, values: Record<string, number>, source: T.SphericalHarmonics3 | null, yaw: number, ev: number) {
      const scene = setups[preset]
      if (!scene) return
      if (current !== preset) {
        const ceiling = new T.Color(scene.walls), floor = new T.Color(scene.floor)
        walls = bounceCube((face, _u, v, color) => {
          const level = face === 2 ? 1 : face === 3 ? 0 : 1 - v
          color.copy(floor).lerp(ceiling, level)
        })
        current = preset
      }
      for (const {light, intensity} of house) light.intensity = intensity * scene.sun
      const angle = deg(values.heading)
      const lateral = Math.sin(angle), depth = -Math.cos(angle)
      const distance = width + 1.15
      const tint = values.tint
      const neutral = new T.Color(0xfff9f2)
      if (tint < 5500) neutral.lerp(new T.Color(0xff9942), (5500 - tint) / 3000)
      else neutral.lerp(new T.Color(0x85c3ff), (tint - 5500) / 3500)
      if (preset === 3) neutral.multiply(new T.Color(0x37cdff))
      key.color.copy(neutral)
      key.intensity = values.key
      key.position.set(lateral * distance, values.height / 100, depth * distance)
      key.width = length * 1.12
      key.height = values.width / 100
      key.lookAt(0, .45 * height, 0)
      rim.color.setHex(scene.rim)
      rim.intensity = values.strip
      rim.position.set(-lateral * distance, height + .92, -depth * distance)
      rim.width = length * 1.04
      rim.height = .32
      rim.lookAt(0, height * .65, 0)
      spot.light.position.set(-width * .25, height + 2.6, -length * .62)
      spot.light.color.copy(neutral).lerp(new T.Color(0xffffff), .35)
      spot.light.intensity = values.spot
      spot.beam(values.beam)
      target.position.set(0, height * .47, length * values.aim / 100)
      bounce.sh.copy(walls!)
      if (source) {
        rotateProbe(source, indoor, deg(yaw))
        bounce.sh.lerp(indoor, .84)
      }
      bounce.intensity = values.fill / 100 * (source ? 2 ** ev : 1)
    },
    dispose() {
      for (const {light, intensity} of house) light.intensity = intensity
      group.removeFromParent()
      group.clear()
      key.dispose()
      rim.dispose()
      spot.dispose()
      release()
    }
  }
}

const sliders = [
  ['key','主光',0,32,1,''], ['strip','轮廓光',0,36,1,''], ['heading','方位',-180,180,1,'°'],
  ['height','灯高',90,500,5,' cm'], ['width','灯宽',10,225,1,' cm'], ['tint','色温',2500,9000,100,' K'],
  ['spot','聚光',0,100,1,' cd'], ['aim','落点',-45,45,1,'%'], ['fill','反弹光',0,100,1,'%']
] as const

export function bindStudioLighting(panel: HTMLElement, options: Options, changed: () => void) {
  const {invalidate} = options
  const presets = document.createElement('div')
  presets.className = 'se-presets'
  presets.setAttribute('aria-label', '影棚布光预设')
  const controls = document.createElement('fieldset')
  controls.disabled = true
  const heading = document.createElement('div')
  heading.className = 'se-subtitle'
  heading.textContent = '长条柔光箱'
  controls.append(heading)
  const values: Record<string, number> = {}
  const inputs = new Map<string, HTMLInputElement>()
  const profile = document.createElement('select')
  profile.id = 'studioBeam'
  for (const beam of profiles) profile.add(new Option(beam.name))
  for (const [key, label, min, max, step, suffix] of sliders) {
    if (key === 'spot') {
      const title = document.createElement('div'), field = document.createElement('label')
      title.className = 'se-subtitle'
      title.textContent = '聚光与反弹光'
      field.className = 'se-select-row'
      field.append('光束', profile)
      controls.append(title, field)
    }
    const field = document.createElement('label'), range = document.createElement('input')
    const out = document.createElement('output')
    field.className = 'se-slider'
    range.type = 'range'
    range.min = String(min)
    range.max = String(max)
    range.step = String(step)
    range.id = 'studioLight-' + key
    range.setAttribute('aria-label', label)
    if (key === 'aim') range.title = '向左照车头，向右照车尾'
    inputs.set(key, range)
    field.append(label, range, out)
    controls.append(field)
  }
  const restore = document.createElement('button')
  restore.type = 'button'
  restore.textContent = '恢复默认布光'
  restore.id = 'studioLightsReset'
  restore.style.width = '100%'
  panel.append(presets, controls, restore)
  let rig: ReturnType<typeof lightRig> | null = null
  let preset = -1, source: T.SphericalHarmonics3 | null = null, yaw = 0, ev = 0
  const colors = setups.map(s => new T.Color(s.backdrop))
  function update() {
    rig?.apply(preset, values, source, yaw, ev)
    invalidate()
  }
  function showValues() {
    for (const [key, , , , , suffix] of sliders) {
      const range = inputs.get(key)!
      values[key] = range.valueAsNumber
      const text = values[key] + suffix
      range.nextElementSibling!.textContent = text
      range.setAttribute('aria-valuetext', text)
    }
    values.beam = profile.selectedIndex
  }
  function choose(index: number) {
    preset = index
    for (const [i, button] of Array.from(presets.children).entries())
      button.setAttribute('aria-pressed', String(i === index))
    const setup = setups[index] ?? setups[0]
    const params: Record<string, any> = {...setup, aim: -28}
    for (const [key, range] of inputs) range.value = String(params[key])
    profile.selectedIndex = setup.beam
    showValues()
    controls.disabled = restore.disabled = index < 0
    if (index < 0) {
      rig?.dispose()
      rig = null
    } else {
      rig ??= lightRig(options)
    }
    changed()
    update()
  }
  setups.forEach((setup, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.studioPreset = String(i)
    button.textContent = setup.name
    button.style.setProperty('--swatch', '#' + setup.backdrop.toString(16).padStart(6, '0'))
    button.onclick = () => choose(i)
    presets.append(button)
  })
  controls.oninput = () => {showValues(); update()}
  restore.onclick = () => choose(-1)
  for (const [key, input] of inputs) input.value = String(({...setups[0], aim: -28} as Record<string, any>)[key])
  restore.disabled = true
  showValues()
  return {
    get enabled() {return preset >= 0},
    get backdrop() {return colors[preset] ?? null},
    get scale() {return setups[preset]?.ambient ?? 1},
    bindSource(sh: T.SphericalHarmonics3 | null, rotation: number, exposure: number) {
      if (source === sh && yaw === rotation && ev === exposure) return
      source = sh
      yaw = rotation
      ev = exposure
      update()
    },
    reset() {
      source = null
      yaw = ev = 0
      if (rig) choose(-1)
    }
  }
}
