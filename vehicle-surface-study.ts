import * as T from 'three'

export const finishes = {
  original: '原车材质', zebra: '反射条纹', matcap: '高光泥模', normal: '表面法线',
  deviation: '法线偏角', depth: '前后深度', facets: '三角面'
}
export type Finish = keyof typeof finishes
export const readings: Record<Finish, string> = {
  original: '', zebra: '反射条纹在接缝附近的折断、错位或骤变可用于观察曲面连续性。',
  matcap: '固定高光随视角移动，可观察轮拱与肩线的曲率变化。',
  normal: 'RGB 对应视图中的横向、纵向与朝向镜头的法线分量。',
  deviation: '插值法线与三角面法线夹角。蓝色约 0°，黄色 15°，红色 ≥ 30°。曲面平滑处理也会产生偏角。',
  depth: '按各视图的包围盒范围映射，近处亮，远处暗。',
  facets: '使用三角面法线，便于观察多边形密度、折边与轮廓。'
}

// A projected studio hemisphere with two rectangular softboxes, sampled in
// reflection space. No environment download required for the offline build.
function clayCap() {
  const n = 256, pixels = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .5) * 2 / n - 1, y = (j + .5) * 2 / n - 1
    const z = Math.sqrt(Math.max(0, 1 - x*x - y*y))
    const a = 2*x*z, b = 2*y*z, c = 2*z*z-1
    const strip = Math.exp(-Math.pow((b - .55 + a*.18) * 8, 4)) * (.35 + .65 * Math.max(0,c))
    const edge = Math.exp(-Math.pow((a - .76) * 11, 4)) * Math.exp(-Math.pow(b*1.7, 4))
    const rim = Math.pow(1-z, 3)
    const base = .12 + .28 * Math.max(0, .75*z + .61*y - .24*x) + .43*strip + .56*edge
    const k = 4 * (i + j*n)
    pixels[k] = Math.min(255, 255*(base + .3*rim))
    pixels[k+1] = Math.min(255, 255*(base + .47*rim + .023))
    pixels[k+2] = Math.min(255, 255*(base + .65*rim + .055))
    pixels[k+3] = 255
  }
  const map = new T.DataTexture(pixels,n,n)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function createSurfaceStudy() {
  const cap = clayCap()
  const clay = new T.MeshMatcapMaterial({matcap: cap, side: T.DoubleSide, toneMapped: false})
  const shader = new T.ShaderMaterial({
    clipping: true, side: T.DoubleSide, toneMapped: false,
    uniforms: {mode: {value: 0}, bands: {value: 9}, direction2: {value: new T.Vector2()}, depthRange: {value: new T.Vector2()}},
    vertexShader:     `#include <clipping_planes_pars_vertex>
    varying vec3 nEye, pEye;
    void main() {
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      nEye = normalMatrix * normal;
      pEye = mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
      #include <clipping_planes_vertex>
    }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
    uniform int mode;
    uniform float bands;
    uniform vec2 direction2, depthRange;
    varying vec3 nEye, pEye;
    void main() {
      vec3 face = normalize(cross(dFdx(pEye), dFdy(pEye)));
      vec3 n = dot(nEye,nEye) > 1e-12 ? normalize(nEye) : face;
      if (!gl_FrontFacing) n = -n;
      vec3 r = reflect(vec3(0.,0.,-1.), n);
      float frequency = dot(r.xy, direction2) * bands;
      float width = max(fwidth(frequency), .001);
      #include <clipping_planes_fragment>
      vec3 col;
      if (mode == 0) {
        float stripe = smoothstep(-width, width, abs(fract(frequency)-.5)-.22);
        stripe = mix(stripe, .56, smoothstep(.35,1.,width));
        col = mix(vec3(.013,.03,.065), vec3(.96,.985,1.),stripe) * (.55+.45*abs(n.z));
      } else if (mode == 1) {
        float angle = degrees(acos(clamp(dot(n,face),-1.,1.)));
        col = mix(vec3(.018,.09,.37), vec3(1.,.69,.03), smoothstep(0.,15.,angle));
        col = mix(col, vec3(.94,.025,.008), smoothstep(15.,30.,angle));
      } else {
        float depth = clamp((pEye.z + depthRange.x) / depthRange.y + .5,0.,1.);
        col = mix(vec3(.008,.016,.035),vec3(.78,.91,1.),depth*depth);
      }
      gl_FragColor = vec4(col,1.);
      #include <colorspace_fragment>
    }`
  })
  const normal = new T.MeshNormalMaterial({side: T.DoubleSide})
  const facets = new T.MeshPhongMaterial({side: T.DoubleSide, color:0x9fb6ce, flatShading:true, shininess:44})
  return {
    material(finish: Finish, angle: number, count: number, distance: number, span: number) {
      if (finish === 'original') return null
      if (finish === 'matcap') return clay
      if (finish === 'normal') return normal
      if (finish === 'facets') return facets
      const u = shader.uniforms
      u.mode.value = finish === 'zebra' ? 0 : finish === 'deviation' ? 1 : 2
      u.bands.value = count
      const radians = angle*Math.PI/180
      u.direction2.value.set(Math.cos(radians), Math.sin(radians))
      u.depthRange.value.set(distance, Math.max(.0001, span))
      return shader
    },
    dispose() { cap.dispose(); clay.dispose(); shader.dispose(); normal.dispose(); facets.dispose() }
  }
}
