// Feature names and dependencies in WebGPU section 25 and section 3.6.1.2. Browser-specific
// extensions may be reported in the live inventory, but are not requested as
// mandatory features on either a rendering device or a diagnostic device.
export const catalog = {
  'core-features-and-limits':'核心图形功能',
  'depth-clip-control':'深度裁剪控制',
  'depth32float-stencil8':'深度与模板',
  'texture-compression-bc':'BC 纹理压缩',
  'texture-compression-bc-sliced-3d':'BC 三维切片',
  'texture-compression-etc2':'ETC2 纹理压缩',
  'texture-compression-astc':'ASTC 纹理压缩',
  'texture-compression-astc-sliced-3d':'ASTC 三维切片',
  'timestamp-query':'渲染计时',
  'indirect-first-instance':'间接绘制起始实例',
  'shader-f16':'半精度计算',
  'rg11b10ufloat-renderable':'紧凑 HDR 绘制',
  'bgra8unorm-storage':'BGRA 存储纹理',
  'float32-filterable':'浮点纹理过滤',
  'float32-blendable':'浮点颜色混合',
  'clip-distances':'自定义裁剪平面',
  'dual-source-blending':'双源混合',
  'subgroups':'子组并行',
  'texture-formats-tier1':'扩展纹理格式 1',
  'texture-formats-tier2':'扩展纹理格式 2',
  'primitive-index':'图元索引',
  'texture-component-swizzle':'纹理通道重排',
  'subgroup-size-control':'子组宽度控制',
  'texture-compression-unaligned':'非整块纹理尺寸',
  'atomic-vec2u-min-max':'64 位原子极值',
} as const
export type Feature = keyof typeof catalog
export const names = Object.keys(catalog) as Feature[]
const prerequisites:Partial<Record<Feature,Feature>>={
  'texture-formats-tier2':'texture-formats-tier1',
  'texture-formats-tier1':'rg11b10ufloat-renderable',
  'texture-compression-bc-sliced-3d':'texture-compression-bc',
  'texture-compression-astc-sliced-3d':'texture-compression-astc',
  'subgroup-size-control':'subgroups'
}
export const compressedFamilies:Feature[]=['texture-compression-bc','texture-compression-astc','texture-compression-etc2']

// Intersect every attempt with its own adapter. On a hybrid laptop a retry
// may be serviced by an adapter with a different feature set.
export function capabilities(adapter:GPUAdapter|GPUDevice):Feature[]{
  return names.filter(name=>adapter.features.has(name as GPUFeatureName))
}
export function requested(available:readonly Feature[],want:readonly Feature[]):GPUFeatureName[]{
  const features=new Set<Feature>()
  function add(name:Feature):boolean{
    if(features.has(name))return true
    if(!available.includes(name))return false
    const prerequisite=prerequisites[name]
    // An experimental feature may be exposed by a partial implementation.
    // Do not let a missing prerequisite break unrelated work on that device.
    if(prerequisite&&!add(prerequisite))return false
    if(name==='texture-compression-unaligned'){
      const family=compressedFamilies.find(f=>available.includes(f))
      if(!family||!add(family))return false
    }
    features.add(name)
    return true
  }
  want.forEach(add)
  return Array.from(features) as GPUFeatureName[]
}
