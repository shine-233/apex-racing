import { Color, DataTexture, LinearFilter, MathUtils, RepeatWrapping, Vector2, Vector3, Vector4, type Scene } from 'three'
import { visualWind } from './visual-race-wind.js'
import { bindCloudField,cloudPeriod as period } from './rain-sky-field.js'

// A low bank of broken clouds, in world metres. All cameras and the direct
// light use the same water field. The 3D volume occupies the higher layers.
const size = 256, mask = size - 1
let cells: Uint8Array | undefined

function waterField() {
  if (cells) return cells
  const data = new Uint8Array(size * size * 4)
  const lattice = new Float32Array(size * size)
  let seed = 43891
  for (let i = 0; i < lattice.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    lattice[i] = (seed >>> 0) / 4294967296
  }
  // Integer periods make the domain warp and its derivatives tile together.
  function noise(u: number, v: number, nx: number, ny = nx) {
    const x = u * nx, z = v * ny, col = Math.floor(x), row = Math.floor(z)
    const i = (col + nx) % nx, j = (row + ny) % ny
    const next = (i + 1) % nx, a = j * size, b = ((j + 1) % ny) * size
    const fx = x - col, fz = z - row
    const s = fx * fx * (3 - 2 * fx), t = fz * fz * (3 - 2 * fz)
    return (lattice[a+i] * (1-s) + lattice[a+next] * s) * (1-t)
         + (lattice[b+i] * (1-s) + lattice[b+next] * s) * t
  }
  for (let y = 0, n = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size, v = (y + .5) / size
    const broad = noise(u, v, 5, 6), curl = noise(u, v, 16, 13)
    const a = u + .047 * broad + .016 * curl, b = v + .039 * curl
    const ridge = noise(a, b, 11, 9), fine = noise(a, b, 47, 51)
    const edge = .65 * fine + .35 * noise(u, v, 111)
    const body = .40 * broad + .31 * ridge + .18 * noise(a, b, 23) + .11 * edge
    // Two column water estimates, elongated ice streaks, then small eddies.
    data[n++] = Math.round(255 * body)
    data[n++] = Math.round(255 * (.48 * broad + .34 * ridge + .18 * curl))
    data[n++] = Math.round(255 * noise(a, v + .028 * broad + .009 * fine, 10, 74))
    data[n++] = Math.round(255 * edge)
  }
  return cells = data
}

// Sample exactly like a repeating normalized texture with linear filtering.
function waterAt(data: Uint8Array, east: number, south: number, rain: number) {
  const x = east * size / period - .5, z = south * size / period - .5
  const i = Math.floor(x), j = Math.floor(z), s = x - i, t = z - j
  const left = i & mask, right = (i + 1) & mask
  const a = (j & mask) * size, b = ((j + 1) & mask) * size
  function at(p: number) { return data[p*4] * (1-rain) + data[p*4+1] * rain }
  return ((at(a+left) * (1-s) + at(a+right) * s) * (1-t)
       + (at(b+left) * (1-s) + at(b+right) * s) * t) / 255
}

// Integrate the race wind, not speed(t)*t, which would make the sky sprint
// backwards on a falling gust. Fixed midpoint samples keep replays independent
// of graphics settings. The private visual sample never mutates driving input.
function displacement() {
  const sample: any = {}, step = .125
  let x = 0, z = 0, t = 0
  return (out: Vector2, sim: any, clock: number, wind?: Vector2) => {
    const flow = sim?.wind
    const air = flow && Number.isFinite(flow.yaw) && Number.isFinite(flow.base) ? flow : null
    const seconds = Number.isFinite(clock) ? Math.max(0, clock) : 0
    if (t > seconds || sample.id !== air?.id || sample.base !== air?.base || sample.yaw !== air?.yaw) {
      x = z = t = 0
    }
    if (air?.id === 'gust') {
      while (t + step <= seconds) {
        const velocity = visualWind(sample, air, t + step / 2)
        x += step * velocity.x; z += step * velocity.z; t += step
      }
      const v = visualWind(sample, air, t + (seconds - t) / 2)
      out.set(x + (seconds-t) * v.x, z + (seconds-t) * v.z)
    } else if (air) {
      const v = visualWind(sample, air, seconds)
      out.set(v.x * seconds, v.z * seconds)
    } else out.set((flow?.east ?? 0) * seconds, (flow?.south ?? 0) * seconds)
    // In practice a mild prevailing wind remains aloft. A race's calm preset
    // has no imposed ground wind. Explicit layer wind is additive in both.
    out.x += seconds * (wind?.x ?? (sim?.settings?.race ? 0 : 3.6))
    out.y += seconds * (wind?.y ?? (sim?.settings?.race ? 0 : 1.4))
  }
}

// Preserve the artist's cloud albedo, but let each deck see the actual
// spectrum of the overlying hemisphere and directional light. The projected
// sky has no direct solar core. Diffuse therefore uses E/π exactly once.
function incidentLight(scene: Scene, sun: any) {
  const sky = scene.userData.driveSky
  const zenith = sky?.zenith.slice(), diffuse = sky?.diffuse.slice(), aroundSun = sky?.circumsolar.slice()
  const sunlight = new Vector3(), ambient = new Vector3()
  const white = new Vector3(1.10,1.05,.96), grey = new Vector3(.46,.51,.57)
  const blue = new Vector3(.32,.411,.565), wet = new Vector3(.113,.15,.198)
  const lower = new Vector3(), upper = new Vector3()
  if (sky) {
    lower.fromArray(diffuse).lerp(upper.fromArray(zenith),.23).multiplyScalar(scene.backgroundIntensity)
    upper.fromArray(diffuse).multiplyScalar(scene.backgroundIntensity)
    if (sun?.color) upper.addScaledVector(new Vector3(sun.color.r,sun.color.g,sun.color.b),sun.intensity/Math.PI)
  }
  let lastRain = -1
  function illuminate(rain: number) {
    if (lastRain === rain) return
    lastRain = rain
    sunlight.copy(white).lerp(grey,rain)
    ambient.copy(blue).lerp(wet,rain)
    if (sky) {
      sunlight.lerp(upper,.33)
      ambient.lerp(lower,.39)
    }
  }
  function overcast(shade: number, rain: number) {
    if (!sky) return
    // The water column redistributes circumsolar radiance into a diffuse
    // field. Keep the horizon untouched so it continues to meet the fog.
    const scattered = shade*(1-.70*rain)
    for (let i=0; i<3; i++) {
      sky.circumsolar[i] = aroundSun[i]+(diffuse[i]-aroundSun[i])*.77*scattered
      sky.zenith[i] = zenith[i]+(diffuse[i]-zenith[i])*.36*scattered
      sky.diffuse[i] = diffuse[i]+(aroundSun[i]-diffuse[i])*.072*scattered
    }
  }
  return {sunlight,ambient,illuminate,overcast}
}

export function cloudBank(scene: Scene, altitude: number, start: any, wind?: Vector2) {
  const data = waterField(), texture = new DataTexture(data, size, size)
  texture.name = 'Atmosphere · water, ice and turbulence'
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.minFilter = texture.magFilter = LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  const deck = new Vector4(), drift = new Vector2(), move = displacement()
  const sun = scene.userData.sun, direction = new Vector3(-.3,.8,-.4).normalize()
  const {sunlight,ambient,illuminate,overcast} = incidentLight(scene,sun)
  const horizon = scene.fog?.color.clone() ?? new Color(.55,.64,.69)
  const fill = scene.children.find((light: any) => light.isHemisphereLight) as any
  const direct = sun?.intensity, diffuse = fill?.intensity
  const originalTransmission = scene.userData.cloudTransmission
  const shadow = bindCloudField(scene,texture,(x:number,z:number,rain:number)=>waterAt(data,x,z,rain))
  let shade = 0, previous = -Infinity, lastSim: any, lastReset: number | undefined
  function update(sim: any, clock: number, cut: number, density: number, rain: number) {
    move(drift, sim, clock, wind)
    illuminate(rain)
    deck.set(altitude, cut, MathUtils.clamp(density, 0, 1.5), rain)
    if (scene.userData.sunOffset) direction.copy(scene.userData.sunOffset).normalize()
    if (!sun || !Number.isFinite(direct)) return
    const road = sim?.road ?? start
    const px=sim?.x??road.x??start.x??0,py=sim?.y??road.y??start.y??0,pz=sim?.z??road.z??start.z??0
    const d = Math.max(0, altitude-py) / Math.max(.032,direction.y)
    const x = px + direction.x * d - drift.x
    const z = pz + direction.z * d - drift.y
    // One player-centred estimate for the directional light. The footprint
    // softens thin edges and a short adaptation avoids flashes at high speed.
    const mass = .48 * waterAt(data,x,z,rain) + .13 * (waterAt(data,x+21,z,rain)
      + waterAt(data,x-21,z,rain) + waterAt(data,x,z-21,rain) + waterAt(data,x,z+21,rain))
    const optical = MathUtils.smoothstep(mass, cut-.06, cut+.17) * deck.z
      * (.96-.35*rain) / (.62+Math.max(0,direction.y))
    const target = (1-Math.exp(-optical)) * MathUtils.smoothstep(direction.y,.032,.18)
    const reset = sim !== lastSim || sim?.resetSerial !== lastReset || clock < previous || !Number.isFinite(previous)
    shade = reset ? target : target + (shade-target) * Math.exp(-3.2*(clock-previous))
    // The driver's cabin has a separate scene and its own calibrated lights.
    // Publish a ratio so it can follow the same shadow without copying lux.
    scene.userData.cloudTransmission = 1 - (.54-.31*rain) * shade
    shadow.update(deck,direction,drift,px,py,pz,scene.userData.cloudTransmission)
    sun.intensity = direct * scene.userData.cloudTransmission
    if (fill) fill.intensity = diffuse * (1 + (.095-.06*rain) * shade)
    overcast(shade,rain)
    previous = clock; lastSim = sim; lastReset = sim?.resetSerial
  }
  return { texture, drift, deck, direction, horizon, sunlight, ambient, update, dispose() {
    if (originalTransmission === undefined) delete scene.userData.cloudTransmission
    else scene.userData.cloudTransmission = originalTransmission
    if (sun) sun.intensity = direct
    if (fill) fill.intensity = diffuse
    overcast(0,0)
    shadow.dispose()
    texture.dispose()
  } }
}

// Generated once for both graphics backends. Composite in increasing depth:
// low water, the native 3D volume if present, then wind-sheared ice crystals.
// Keep radiance premultiplied until the single hardware blend with the sky.
export function bankShader(native: boolean) {
  const f = native ? 'let' : 'float', v2 = native ? 'let' : 'vec2'
  const v3 = native ? 'vec3f' : 'vec3', rgb = native ? 'let' : 'vec3', rgba = native ? 'let' : 'vec4'
  const sample = (uv: string) => native ? 'textureSampleLevel(waterMap,waterSampler,' + uv + ',0.0)' : 'texture2D(waterMap,' + uv + ')'
  const low = `
    ${f} rangeToDeck=(deck.x-eye.y)/ray.y;
    ${f} glow=1.0/(1.0+14.0*(1.0-facing));
    // Project a distant shower onto a vertical slice beneath a wet column.
    // Horizontal range stays fixed across the column, so the streaks descend
    // from their moving cloud instead of swimming with camera pitch.
    if(deck.w>.05 && detail>.46 && rangeToDeck>680.0 && ray.y<.26){
      ${v2} showerUV=(eye.xz+normalize(ray.xz)*680.0-drift)/${period}.0;
      ${rgba} shower=${sample('showerUV')};
      ${f} water=smoothstep(deck.y+.105,deck.y+.38,mix(shower.r,shower.g,deck.w));
      ${f} falloff=smoothstep(680.0,860.0,rangeToDeck)*smoothstep(.032,.071,ray.y);
      ${f} curtain=water*falloff*(1.0-smoothstep(.15,.26,ray.y))*smoothstep(.46,.82,detail);
      ${f} rainAlpha=deck.w*deck.z*curtain*(.074+.12*shower.b+.08*shower.a);
      radiance+=rainAlpha*sky*${v3}(.48,.55,.64);
      transmission*=1.0-rainAlpha;
    }
    if(rangeToDeck>0.0 && rangeToDeck<2950.0){
      ${v2} bankUV=(eye.xz+ray.xz*rangeToDeck-drift)/${period}.0;
      ${rgba} sheet=${sample('bankUV')};
      ${f} column=mix(sheet.r,sheet.g,deck.w);
      // The smaller eddies erode only the near silhouette. Fade them before
      // the projected texel width becomes smaller than a screen pixel.
      ${f} fineScale=1.0-smoothstep(520.0,1590.0,rangeToDeck);
      ${native?'var':'float'} edge=sheet.a-.5;
      if(detail>.48 && fineScale>.01){
        ${rgba} curl=${sample('bankUV*3.73+sheet.ba*.028')};
        edge+=smoothstep(.48,.87,detail)*(.68*(curl.a-.5)+.32*(curl.r-.5));
      }
      ${f} moisture=column+fineScale*edge*.11;
      ${f} core=smoothstep(deck.y-.06,deck.y+.17,moisture);
      if(core>.0001){
        // Trace a short sloping column towards the real sun. The diffuse
        // lower face remains visible beneath a narrow, brighter leading rim.
        ${v2} towardSun=sun.xz*(.017/max(.17,sun.y));
        ${rgba} upSun=${sample('bankUV+towardSun')};
        ${f} shadow=mix(upSun.r,upSun.g,deck.w);
        ${f} blocked=smoothstep(deck.y-.06,deck.y+.17,shadow);
        ${f} lit=clamp(.69+(column-shadow)*1.76+.18*fineScale*edge-.35*blocked-.13*core,.03,1.0);
        ${f} haze=smoothstep(.032,.18,ray.y)*(1.0-smoothstep(1840.0,2950.0,rangeToDeck));
        ${f} tau=core*deck.z*haze*mix(.96,.61,deck.w)/(.62+ray.y);
        ${f} opacityLow=1.0-exp(-tau);
        ${f} lining=glow*(1.0-core)*lit*(1.0-deck.w);
        ${rgb} scatter=mix(cool,warm,lit)+warm*(.23*glow+1.52*lining);
        ${f} distanceFog=smoothstep(260.0,2080.0,rangeToDeck)*(.53+.29*deck.w);
        radiance+=transmission*opacityLow*mix(scatter,sky,distanceFog);
        transmission*=1.0-opacityLow;
      }
    }
  `
  const ice = `
    if(detail>.58 && ray.y>.08 && transmission>.025 && iceBase>eye.y){
      ${f} iceDistance=(iceBase-eye.y)/ray.y;
      ${v2} iceUV=(eye.xz+ray.xz*iceDistance-1.36*drift)/${period}.0;
      ${rgba} crystal=${sample('iceUV')};
      ${f} streaks=smoothstep(.47,.81,crystal.b*.6+crystal.r*.4);
      ${f} visibility=smoothstep(.08,.29,ray.y)*(1.0-smoothstep(1700.0,3150.0,iceDistance));
      ${f} iceOpacity=streaks*deck.z*.14*visibility*(1.0-.71*deck.w)*smoothstep(.58,.86,detail);
      radiance+=transmission*iceOpacity*warm*(.86+glow*.35);
      transmission*=1.0-iceOpacity;
    }
  `
  return {low, ice}
}
