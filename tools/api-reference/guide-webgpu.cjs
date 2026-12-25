'use strict';
// Use the IDL and definition links from the same W3C CRD as the text snapshot.
const fs = require('node:fs');
const path = require('node:path');
const spec = fs.readFileSync(path.join(__dirname, 'webgpu-spec.txt'), 'utf8').replace(/\r/g, '');
const base = 'https://www.w3.org/TR/2026/CRD-webgpu-20261116/';
const indexStart = spec.lastIndexOf('interface mixin GPUObjectBase {');
const idl = spec.slice(indexStart, spec.indexOf('/* Boilerplate: script-dom-helper */',indexStart))
  .replace(/" href="#[^"]*">/g, '').replace(/&lt;/g,'<').replace(/\/\/[^\n]*/g,'')
  .replace(/\[(?:Exposed|NewObject|SameObject|AllowShared|Clamp|EnforceRange)[^\]]*\]/g, '').replace(/\s+/g,' ');
const defs = new Map();
for (const m of spec.matchAll(/^"#([^"]+)": (\{"displayText":.*\}),?\s*$/gm)) {
  const d = JSON.parse(m[2]);
  if (!['attribute','interface','method','constructor','dictionary','dict-member','enum','enum-value','const','namespace','typedef','interface-mixin'].includes(d.type)) continue;
  const key = [...d.for_, d.text.replace(/"/g,'').split('(')[0]].join('.');
  defs.set(key, m[1]);
}
const types = new Map();
for (const [,kind,name,parent,body,type,alias] of idl.matchAll(/(?:partial )?(interface mixin|interface|dictionary|enum|namespace) (\w+)(?: : (\w+))? \{((?:[^{}]|\{\})*?)\};|typedef (.*?) (\w+);/g)) {
  const obj = types.get(name) || {name: name || alias, kind: kind || 'typedef', type, parent, members: new Map(), includes: []};
  if (kind === 'enum') {
    for (const [,item] of body.matchAll(/"([^"]+)"/g)) obj.members.set(item, {kind:'enum',type:item});
  } else if (body) {
    for (let sig of body.split(';').map(x => x.trim()).filter(Boolean)) {
      if (sig.includes('setlike<')) { obj.setlike = true; continue; }
      const split = sig.split(/\s*=\s*/);
      const op = kind!=='dictionary' && sig.match(/^(?:(\S+) )?(\w+)\((.*)\)$/);
      if(op) {
        const method = op[2];
        const data = obj.members.get(method) || {kind:'method', type:op[1],args:[]};
        data.args.push(op[3].trim());
        obj.members.set(method,data);
      } else {
        const k = split[0].split(' ').at(-1);
        const type = split[0].slice(0,-k.length).trim().replace(/^(?:required |const |(?:readonly )?attribute )/,'');
        obj.members.set(k,{kind, type, required:sig.startsWith('required '), value:split[1]});
      }
    }
  }
  types.set(obj.name, obj);
}
for (const [,host,mixin] of idl.matchAll(/(\w+) includes (\w+);/g)) types.get(host)?.includes.push(mixin);
const notes = new Map();
let group, owner;
function rows(data) {
  for (const line of data.trim().split('\n').map(x => x.trim()).filter(Boolean)) {
    if (line[0]==='#') { group=line.slice(1); continue; }
    const [key,desc,usage] = line.split('|');
    if (!key.startsWith('.')) owner=key;
    notes.set(key.startsWith('.')?owner+key:key, {group,desc,usage});
  }
}
rows(`
#入口与设备
NavigatorGPU|为浏览器主线程与 Worker 提供 WebGPU 入口的接口混入。|在安全上下文中访问 navigator.gpu，Worker 渲染还需可用的 OffscreenCanvas。
.gpu|当前全局对象的 WebGPU 入口，同一上下文重复读取返回同一对象。|先判断 navigator.gpu 是否存在，再处理申请适配器失败的情况。
GPU|负责选择适配器、查询画布首选格式及浏览器支持的 WGSL 语言特性。|加载赛道前完成能力探测，失败时提供其他渲染路径。
.requestAdapter|依据偏好异步选择适配器，无合适设备时可返回 null。|高性能偏好只是提示。主路径失败后可显式尝试兼容模式并降低资源需求。
.getPreferredCanvasFormat|查询系统推荐的 8 位 SDR 显示格式，结果为 bgra8unorm 或 rgba8unorm。|配置画布与最终颜色目标时使用同一返回值，减少不必要的呈现转换。
.wgslLanguageFeatures|浏览器公开的 WGSL 语言扩展集合，作用域为当前 GPU 入口。|对新语法调用 has()，同时按需检查相关设备功能。
GPURequestAdapterOptions|指定适配器级别、功耗偏好和特殊用途的选项。|省略时请求核心级别。兼容模式需另行设计材质和绑定预算。
.featureLevel|选择 core 或 compatibility。后者允许返回遵循额外约束及较低默认限额的设备。|查询 core-features-and-limits 确定实际能力，不能凭选项字符串推断。
.powerPreference|向浏览器提示优先降低功耗或提高性能。|长时间移动端比赛可优先节能，桌面高画质可提示高性能。
.forceFallbackAdapter|要求回退适配器，找不到时结果为空。|用于兼容性测试。回退实现可能是软件渲染，需控制像素负载。
.xrCompatible|请求与 WebXR 兼容的适配器。|沉浸式驾驶视图还需独立检测 WebXR 和会话支持。
GPUPowerPreference|适配器选择时的功耗提示。|浏览器可结合电源策略、硬件状态与隐私设置自行选择。
.low-power|偏好较低功耗的适配器。|移动端耐力赛可结合降低分辨率和阴影更新频率。
.high-performance|偏好性能较高的适配器。|高刷新率驾驶可尝试此项，仍需实测持续帧时间。
GPUAdapter|代表浏览器选择的 GPU 实现，公开申请设备之前可查询的能力。|设备创建成功会消耗这个适配器对象。重建设备时重新申请适配器。
.features|当前适配器可向设备提供的功能集合。|申请纹理压缩、时间戳前先调用 has()，为缺失项准备替代路径。
.limits|适配器能够接受的资源与执行限额。|用来判断 requiredLimits 是否可申请。运行时以实际 device.limits 为准。
.info|返回当前适配器的只读信息。|可用于诊断，浏览器可能隐去品牌和型号。
.requestDevice|依照描述符异步创建设备，功能或限额不满足时可能拒绝。|只申请确有用途的能力。创建后订阅 device.lost 并保留可重建的资产来源。
GPUAdapterInfo|适配器身份、子组规模和回退状态的不可变快照。|型号可能为空或近似，画质分档优先依据限额、功能和实测耗时。
.vendor|规范化的供应商标识，可能为空。|用于汇总测试环境，避免据此硬编码性能档位。
.architecture|驱动公开的架构或产品族标识，可能为空。|记录画面异常时可附带该值，并保留未知类。
.device|适配器的设备标识字符串，可能经过简化。|仅作诊断线索，不能当作稳定硬件编号。
.description|面向人的适配器描述字符串。|显示在本地性能面板，允许空值。
.subgroupMinSize|适配器支持 subgroups 时报告最小子组大小。|写并行归约时避免把子组固定为 32 个调用。
.subgroupMaxSize|适配器支持 subgroups 时报告最大子组大小。|在范围内设计归约并处理尾部，实际子组规模可变。
.isFallbackAdapter|指示适配器是否属于回退实现。|可先采用保守画质，再依据帧时间调整。
GPUSupportedFeatures|只读字符串集合，在适配器上表示可申请项，在设备上表示已启用项。|先用 adapter.features.has() 决定申请内容，再用 device.features.has() 选择管线。
WGSLLanguageFeatures|浏览器实现的 WGSL 语言特性集合，可迭代，名称来自 WGSL 规范。|查询语法扩展时用 navigator.gpu.wgslLanguageFeatures.has()。设备功能另查 device.features。
GPUDeviceDescriptor|设备申请参数，集中指定功能、限额与默认队列。|不要把适配器全部限额原样传入，按资源预算申请。
.requiredFeatures|要求启用的功能名列表，缺少任意必需项会导致申请失败。|将可选压缩、时间戳等先与 adapter.features 取交集。
.requiredLimits|设定所需的额外资源上限或更小的对齐粒度。|只要求高于默认值的必要上限。对齐值越小越宽松，且必须为二的幂。
.defaultQueue|设备默认提交队列的描述符。|可为主队列添加 label，提交时通过 device.queue 获取。
GPUObjectBase|多个 GPU 对象共用的可写标签接口。|对象创建后仍可更新 label，便于录帧与错误定位。
.label|供调试工具或诊断信息显示的字符串。|标记赛道分块、阴影层或帧序号，不参与资源等价性判断。
GPUObjectDescriptorBase|带标签描述符的通用基类。|创建资源时传入易识别的 label，便于追查无效对象。
.label|新对象的初始调试名称。|例如给左右后视镜的纹理分别命名，便于识别错绑。
GPUDevice|创建资源、编译管线、提交命令以及报告错误的逻辑设备。|不同设备的资源不能混用。设备丢失后需要重建依赖它的 GPU 对象。
.features|当前设备已启用的功能，含隐式依赖与默认功能。|选择 BC、ASTC 或无压缩纹理路径时以此为准。
.limits|创建后实际执行验证所依据的限额。|按它计算实例块大小、动态偏移、工作组规模及最大画布尺寸。
.adapterInfo|创建设备的适配器信息。|在调试面板标明是否回退以及已公开的子组参数。
.queue|接收命令缓冲、数据写入和外部图像复制的默认队列。|按依赖顺序上传变换，再提交使用这些变换的绘制。
.destroy|显式终止设备并释放其资源，使关联对象不再可供新任务使用。|彻底关闭渲染器时调用。设备丢失原因为 destroyed 时避免自动重启循环。
.createBuffer|按字节大小和用途分配线性 GPU 缓冲区。|为动态顶点同时声明 VERTEX 和 COPY_DST，静态数据可在创建时映射填充。
.createTexture|按尺寸、维度、格式、层级、样本数和用途创建纹理。|根据实际渲染分辨率复用深度图和中间目标，改变尺寸时重建依赖资源。
.createSampler|创建可复用的寻址、过滤和深度比较状态。|让多张路面贴图共享同一组各向异性采样设置。
.importExternalTexture|将视频元素或 VideoFrame 导入为可在着色器中读取的外部纹理。|赛道大屏可采样视频。视频元素导入对象会过期，按当前帧重新导入并管理绑定。
.createBindGroupLayout|创建绑定组中各编号的资源种类与阶段可见性约定。|为车辆材质定义共享布局以便在多个管线间复用绑定组。
.createPipelineLayout|组合按组编号排列的布局和即时数据区大小。|相机、材质、实例分组固定，减少切换管线时重复绑定。
.createBindGroup|将实际缓冲区、采样器和纹理与指定布局对应。|缓存静态材质组，只在引用的资源或范围改变时更新组。
.createShaderModule|从 WGSL 源码创建着色器模块。|在加载阶段获取编译诊断。模块成功创建仍需检查管线阶段的验证结果。
.createComputePipeline|为计算入口创建可派发的管线，立即返回对象。|用于粒子积分等任务。避免每帧重新构建，错误可通过作用域捕获。
.createRenderPipeline|将顶点、图元、深度、采样及片元状态组合成绘制管线。|按材质、附件格式和样本数缓存变体，避免比赛中途同步编译。
.createComputePipelineAsync|异步构造计算管线，失败时以 GPUPipelineError 拒绝。|在进赛道前预编译剔除或粒子更新入口，等待成功后再派发。
.createRenderPipelineAsync|异步构造渲染管线，编译或验证失败会拒绝 Promise。|在加载期间预热晴天、雨天和车漆变体，降低首次使用卡顿风险。
.createCommandEncoder|创建用于记录复制、计算、渲染和查询解析命令的编码器。|每帧按依赖顺序记录，结束所有 pass 后调用 finish()。
.createRenderBundleEncoder|按附件布局创建可复用绘制命令的录制器。|固定护栏和看台可预录，资源变化后检查布局兼容性。
.createQuerySet|按查询种类和槽数创建 GPU 查询集合。|遮挡查询用于可见性反馈，时间戳查询需先启用 timestamp-query。
.lost|设备丢失时兑现并返回丢失原因与消息的 Promise。|停止提交，重新申请适配器和设备，再重建画布配置、管线和资产。
.pushErrorScope|压入捕获指定错误种类的作用域。|在创建高分辨率反射目标前可跟踪内存不足。每次 push 要配对 pop。
.popErrorScope|弹出最新作用域并异步返回其中捕获的首个错误，未捕获时为 null。|作用域为空时调用会失败。按后进先出顺序处理嵌套范围。
.onuncapturederror|接收未被作用域捕获的 GPU 错误事件。|集中收集 event.error，并借助资源 label 追查问题，设备丢失另行监听。
`);
rows(`
#设备功能
GPUFeatureName|本版规范第 25 节列明的设备功能名称。浏览器实现进度可能不同。|可选功能经 adapter.features.has() 确认后交给 requiredFeatures。设备创建后以 device.features 为准。
.core-features-and-limits|启用核心级别默认限额并解除兼容模式特有的额外验证。默认请求返回的适配器提供这一能力。|请求 compatibility 后仍要检查设备实际能力。若缺少此项，缩减渲染目标和顶点阶段存储绑定。
.depth-clip-control|允许通过图元状态关闭深度裁剪，仍保留深度测试配置。|阴影投射物跨越光源近平面时，可尝试将 unclippedDepth 设为 true。
.depth32float-stencil8|允许显式创建 32 位浮点深度与 8 位模板组合纹理。|驾驶舱窗口遮罩与反向深度共用附件时可选。缺失时考虑 depth24plus-stencil8。
.texture-compression-bc|开放二维 BC1 到 BC7 系列块压缩格式，涵盖 S3TC、RGTC、BPTC。|赛道颜色可用 BC7，法线可用 BC5。运行时需上传已编码的块。
.texture-compression-bc-sliced-3d|允许把 BC 二维压缩块逐切片用于三维纹理，隐式启用 texture-compression-bc。|三维烟尘密度场可按 z 分片编码，层间仍按三维纹理规则寻址。
.texture-compression-etc2|允许二维 ETC2 和 EAC 压缩格式。|移动端可对车身贴花选 ETC2，对双通道法线选 EAC。此项不开放三维压缩纹理。
.texture-compression-astc|提供 4×4 到 12×12 多种二维 ASTC 块尺寸。|以较小块保存车漆文字，大块压缩远处山体和看台，实际效果需比对。
.texture-compression-astc-sliced-3d|允许三维纹理每个切片使用二维 ASTC 块，隐式启用 texture-compression-astc。|可减少静态雾场存储。这里的压缩块深度为一层。
.timestamp-query|开放 timestamp 查询和计算、渲染 pass 边界的时间戳写入。|用两个槽记录阴影 pass 首尾，解析并延迟回读求差。时间精度可能被浏览器降低。
.indirect-first-instance|允许两种间接绘制命令的实例起点非零。|GPU 剔除后可引用同一实例表内的不同区段。未启用时非零值会令该间接绘制不执行。
.shader-f16|允许 WGSL 使用 16 位浮点类型，着色器仍需声明 enable f16。|雨滴和材质中间量可尝试半精度，世界坐标与远距离深度要先验证误差。
.rg11b10ufloat-renderable|允许 rg11b10ufloat 作为颜色附件、参与混合、多采样及解析，也允许相应外部图像复制。|无需透明度的正值 HDR 泛光可试用此格式，避免写入负数。
.bgra8unorm-storage|允许 bgra8unorm 纹理使用 STORAGE_BINDING。|计算后处理直写该格式画布时还要在 configure 中声明匹配用途，缺失时写中间纹理。
.float32-filterable|允许对 r32float、rg32float 和 rgba32float 进行过滤采样。|需要浮点高度场插值时启用，缺失时选择非过滤采样器或手动插值。
.float32-blendable|允许对 r32float、rg32float 和 rgba32float 颜色附件执行固定功能混合。|多层光照高精度累加可选用，线性过滤能力需独立查询。
.clip-distances|开放 WGSL 的 clip_distances 扩展，允许顶点提供自定义裁剪距离。|平面反射可裁去水面背侧几何。着色器要声明 enable clip_distances。
.dual-source-blending|允许片元着色器在位置 0 提供两个带 @blend_src 的源输出给同一颜色附件。|启用 WGSL 的 dual_source_blending，可单独传递颜色与混合权重。仅用于单颜色目标。
.subgroups|开放 WGSL 子组和四邻域操作，适配器同时可报告子组规模。|声明 enable subgroups 后可优化可见实例计数。子组大小不固定，保留工作组归约路径。
.texture-formats-tier1|引入六种 16 位归一化 R、RG、RGBA 格式，扩展部分小格式渲染与独立读写能力，隐含 rg11b10ufloat-renderable。|可对精度敏感的湿度场尝试 r16unorm。具体混合、解析和存储能力逐格式查询。
.texture-formats-tier2|隐含 texture-formats-tier1，并为指定的 R8、R16、RGBA8、RGBA16、RGBA32 格式增加同一存储视图的读写能力。|例如 rgba16float 可做 read-write。并行更新邻居数据仍应隔离读写以避免数据竞争。
.primitive-index|允许 WGSL 使用 primitive_index 内建值获取图元编号。|声明 enable primitive_index 后，可在片元阶段按图元查路面类型。编号要与本次绘制的数据对应。
.texture-component-swizzle|允许采样纹理视图重排通道或替换为常量，并规定深度模板读取时的通道行为。|复用单通道车灯遮罩时可用 rrr1 视图。重排只影响采样绑定，不改原始存储。
.subgroup-size-control|允许 WGSL 用 @subgroup_size 设置计算子组规模，隐含 subgroups。|启用 subgroup_size_control 并选取适配器支持的大小，实测后再固定归约策略。
.texture-compression-unaligned|允许块压缩纹理创建时的宽高不是完整块的整数倍。|导入非整块尺寸的贴花时仍按物理块准备数据，并遵守拷贝的块对齐条件。
.atomic-vec2u-min-max|允许 WGSL 对 atomic<vec2u> 进行 64 位无符号原子最小值与最大值操作。|启用 atomic_vec2u_min_max 后，可将量化深度和对象序号打包选取极值。该功能不提供通用 64 位原子算术。
#设备限额
GPUSupportedLimits|适配器或设备的只读限额集合。下列默认值依据这版规范，若未另列兼容值则两个模式相同。|更高的最大值与更低的最小对齐值更宽松。实际资源均依据 device.limits 分配。
.maxTextureDimension1D|一维纹理的最大宽度，默认 8192，兼容模式 4096。|控制色带和曲线查找表的采样点数。
.maxTextureDimension2D|二维纹理每条边的最大长度，默认 8192，兼容模式 4096。|缩放画布、反射图和阴影图时分别限制宽高。
.maxTextureDimension3D|三维纹理宽、高、深各轴的上限，默认 2048。|体雾纹理还受显存制约。三轴同时扩大一倍会令体素数增至八倍。
.maxTextureArrayLayers|二维纹理数组的最大层数，默认 256。|为每辆车分配涂装层时超限可拆数组，立方体每个占六层。
.maxBindGroups|管线布局中绑定组槽位数上限，默认 4。|可按全局相机、材质、对象及附加资源分组。
.maxBindGroupsPlusVertexBuffers|同时使用的绑定组槽和顶点缓冲槽合计上限，默认 24。最高索引之前的空位也计数。|避免留下大量空槽，创建管线和执行绘制均会验证。
.maxImmediateSize|管线即时数据区的字节上限，默认 64。|刚好能容纳一个 f32 的 4×4 矩阵。更大对象数据可用 uniform 或 storage。
.maxBindingsPerBindGroup|每个绑定组可用绑定编号空间的大小，默认 1000，即编号 0 到 999。|实际可绑定资源总数还受各阶段按资源种类计算的限额约束。
.maxDynamicUniformBuffersPerPipelineLayout|整个管线布局中带动态偏移的 uniform 缓冲绑定上限，默认 8。|将多辆车变换打包后用同一绑定切换对齐的动态偏移。
.maxDynamicStorageBuffersPerPipelineLayout|整个管线布局中带动态偏移的存储缓冲绑定上限，默认 4。|实例表与粒子表可各自占一个动态槽，其余按静态范围绑定。
.maxSampledTexturesPerShaderStage|每个着色阶段的采样纹理绑定上限，默认 16。|统计所有对片元可见的材质、阴影与反射图，超限可用纹理数组。
.maxSamplersPerShaderStage|每个着色阶段的采样器绑定上限，默认 16。|多个材质贴图共用相同采样器绑定可减少占用。
.maxStorageBuffersPerShaderStage|每个着色阶段的存储缓冲通用上限，默认 8。|计算剔除时合并小表。顶点和片元还要看对应的阶段值。
.maxStorageBuffersInVertexStage|顶点阶段存储缓冲绑定上限，默认 8，兼容模式 0。|上限为零时可把车辆变换拆为实例顶点属性。
.maxStorageBuffersInFragmentStage|片元阶段存储缓冲绑定上限，默认 8，兼容模式 4。|将灯光索引与灯光参数分配到少数连续表中。
.maxStorageTexturesPerShaderStage|每阶段存储纹理绑定的通用上限，默认 4。|多输出计算滤波可拆成若干派发，图形阶段还需查看独立上限。
.maxStorageTexturesInVertexStage|顶点阶段存储纹理绑定上限，默认 4，兼容模式 0。|不可用时可改为只读采样纹理，或提前用计算生成顶点数据。
.maxStorageTexturesInFragmentStage|片元阶段存储纹理绑定上限，默认 4。|只做读取的画面效果可优先采用采样纹理绑定。
.maxUniformBuffersPerShaderStage|每阶段 uniform 缓冲绑定上限，默认 12。|把相机、时间和天气等同频数据打包，按阶段收紧可见性。
.maxUniformBufferBindingSize|单个 uniform 缓冲绑定范围的上限，默认 65536 字节，兼容模式 16384 字节。|大量实例矩阵可分批绑定，或在支持时改用存储缓冲。
.maxStorageBufferBindingSize|单个只读或读写存储缓冲绑定范围上限，默认 128 MiB。|粒子表过大时分块处理，创建整个缓冲还要满足 maxBufferSize。
.minUniformBufferOffsetAlignment|uniform 的静态与动态偏移需为该字节值的整数倍，默认 256。|用 Math.ceil(size / alignment) * alignment 计算每辆车的记录步长。
.minStorageBufferOffsetAlignment|存储缓冲的静态与动态绑定偏移对齐粒度，默认 256 字节。|按此值对齐子分配起点，着色器内部数组步长仍遵循 WGSL 布局规则。
.maxVertexBuffers|管线顶点缓冲槽数上限，默认 8。|可交错存储位置与法线，将每实例属性单列。
.maxBufferSize|单个 GPUBuffer 创建大小上限，默认 256 MiB。|超大赛道按空间分段加载，此值不代表剩余显存或最大可绑定范围。
.maxVertexAttributes|所有顶点缓冲合计的顶点属性数上限，默认 16。|实例矩阵需要多个位置，压缩姿态时可尝试四元数加平移。
.maxVertexBufferArrayStride|相邻顶点或实例记录之间的最大步长，默认 2048 字节。|步长还需为 4 字节倍数，可将稀用属性拆至其他数据流。
.maxInterStageShaderVariables|跨阶段传输变量的数量上限，默认 16，兼容模式 15。|在顶点与片元间打包 UV 等数据，注意特殊内建变量也可能占用预算。
.maxColorAttachments|颜色附件槽数量上限，默认 8，兼容模式 4。|延迟渲染可将粗糙度及金属度放入已有目标的空闲通道。
.maxColorAttachmentBytesPerSample|所有颜色目标合计的单样本成本上限，默认 32 字节。|按规范的目标成本及分量对齐计算，不能简单相加纹理存储字节。
.maxComputeWorkgroupStorageSize|单个计算工作组可用的工作组共享存储上限，默认 16384 字节。|计算模糊时控制共享图块及边缘区大小，并计入对齐开销。
.maxComputeInvocationsPerWorkgroup|工作组尺寸 x、y、z 的乘积上限，默认 256，兼容模式 128。|16×16 需要 256 个调用。较低上限可选 8×8 并调整派发数。
.maxComputeWorkgroupSizeX|工作组 x 轴调用数上限，默认 256，兼容模式 128。|一维实例剔除先选合适的 x，再按实例数向上取整派发。
.maxComputeWorkgroupSizeY|工作组 y 轴调用数上限，默认 256，兼容模式 128。|二维雨幕模拟需同时满足 y 上限及三维乘积限制。
.maxComputeWorkgroupSizeZ|工作组 z 轴调用数上限，默认 64。|体积光可用较小 z 尺寸，沿深度增加派发组数。
.maxComputeWorkgroupsPerDimension|一次派发在每个维度的工作组数量上限，默认 65535。|超大任务可分多次派发并传入起始编号。组数与每组调用数分开计算。
`);
rows(`
#缓冲区与映射
GPUBuffer|由字节组成的线性存储，可用于几何、常量、计算结果或数据传输。|用 usage 声明计划用途。GPU 使用与 CPU 映射必须错开。
.size|创建时分配的字节数。|检查顶点和索引子区间，TypedArray 的 length 是元素数，byteLength 才是字节数。
.usage|固定的用途位掩码。|写入前检查 COPY_DST。用途创建后无法追加。
.mapState|反映当前是否已映射或正在等待映射。|同一回读缓冲等待期间不要再次 mapAsync，可轮换多个暂存缓冲。
.mapAsync|等待可安全映射后开放指定字节区间，起点按 8 字节对齐，长度为 4 的倍数。|读查询结果前等待此 Promise 即可，避免为此等待整条队列。映射期间禁止新提交使用该缓冲。
.getMappedRange|取得映射范围内的 ArrayBuffer，偏移相对缓冲起点，已返回的活动区间不能重叠。|要在 unmap 后保留圈时分析数据，先用 slice 等方式复制出来。
.unmap|解除映射，分离映射得到的 ArrayBuffer，并使写映射结果可供后续 GPU 操作使用。|创建时写完网格就解除映射。等待中的映射可被此操作取消。
.destroy|解除映射并销毁该缓冲，已提交的使用完成后实现可回收内存。|卸载赛道时释放失去用途的大缓冲，不要再提交引用它的新命令。
GPUBufferDescriptor|描述缓冲区容量、使用方式及初始映射状态。|区分只上传一次的模型与逐帧更新的变换表。
.size|分配的字节数，不得超过 maxBufferSize。|若 mappedAtCreation 为 true，大小须为 4 的倍数。索引尾部必要时补齐。
.usage|非空用途位组合，决定此缓冲可执行哪些操作。|动态实例缓冲可组合 VERTEX 与 COPY_DST，映射用途有单独限制。
.mappedAtCreation|创建后立即开放写入，初次映射不必带 MAP_WRITE。|静态车身顶点可直接填入映射区，完成后必须 unmap。
GPUBufferMapState|CPU 映射的可观察状态。|只有 mapped 状态可以读取映射区间，销毁状态需由应用另行跟踪。
.unmapped|当前没有映射，也未等待映射。|仍应确保缓冲有效且尚未销毁，再提交 GPU 工作。
.pending|已有异步映射请求尚未完成。|等待原 Promise，避免重复申请或继续提交对同一缓冲的使用。
.mapped|映射区域已开放给 CPU。|调用 getMappedRange 读写，最后解除映射。
GPUBufferUsage|声明缓冲可承担用途的位标志命名空间。|用按位或组合兼容常量，避免为所有缓冲盲目附加映射权限。
.MAP_READ|允许 CPU 申请只读映射。|仅可另配 COPY_DST。先把 GPU 统计结果拷入暂存缓冲再读取。
.MAP_WRITE|允许 CPU 申请可写映射。|仅可另配 COPY_SRC。可用作批量上传的暂存缓冲。
.COPY_SRC|允许作为缓冲复制的源。|计算输出或查询解析结果需要回读时添加此位。
.COPY_DST|允许拷贝写入、队列 writeBuffer 或 clearBuffer。|逐帧更新相机、轮胎角度和灯光参数时需要。
.INDEX|允许绑定为索引流。|配合 setIndexBuffer 和 drawIndexed 复用车轮顶点。
.VERTEX|允许绑定为顶点输入流。|既能提供网格属性，也能在 stepMode 为 instance 时提供实例属性。
.UNIFORM|允许作为只读统一缓冲区绑定。|存放相机矩阵、时间与天气等小型共享参数，布局遵循 WGSL 对齐。
.STORAGE|允许着色器以存储缓冲方式读取或读写数据。|粒子状态或实例列表可用此位，读写权限由布局和 WGSL 同时决定。
.INDIRECT|允许 GPU 从此缓冲读取绘制或派发参数。|计算剔除结果可配合 STORAGE 写入，后续在独立 pass 间接绘制。
.QUERY_RESOLVE|允许接收 resolveQuerySet 解析的查询结果。|常与 COPY_SRC 配对，再复制到 MAP_READ 暂存缓冲。
GPUMapMode|mapAsync 的读取或写入模式常量。|单次映射二选一，且需对应的 MAP_READ 或 MAP_WRITE 用途。
.READ|申请读取 GPU 已完成的数据。|读映射上的改动不会作为正常写入提交，结果保留需自行复制。
.WRITE|申请写入随后要供 GPU 读取的数据。|填充上传区后解除映射，再发出拷贝命令。
#纹理与视图
GPUTexture|持有图像、数组层或体数据及其 mip 层的 GPU 存储。|将存储与视图分开，后视镜、阴影和后处理可分别选取子资源。
.createView|选择纹理的格式、维度、层级、数组层与深度模板方面，创建共享底层数据的视图。|预先缓存阴影数组的逐层视图。多个视图重叠时仍须遵守读写冲突规则。
.destroy|销毁纹理并结束其后续使用，关联视图也无法继续用于新提交。|尺寸改动后释放旧的多采样、深度和反射目标。
.width|基础 mip 层的宽度，以纹素为单位。|推算某级宽度时除以二的层级次幂并向下取整，最小为 1。
.height|基础 mip 层的高度。|画面滤波时按实际目标高度换算纵向纹素步长。
.depthOrArrayLayers|三维纹理的基础深度，或二维纹理的数组层数。|三维深度会随 mip 递减，二维数组层数固定。
.mipLevelCount|实际分配的 mip 层总数。|只表示存在这些层，缩小采样前还需写入或生成各层内容。
.sampleCount|每个纹素的样本数。|多采样附件应和管线及同 pass 其他主附件的样本数匹配。
.dimension|底层存储的维度。|立方体纹理底层为二维数组，cube 是视图维度。
.format|纹理本体的通道排列和编码。|在选择纹理复制、渲染目标与存储读写方式前核对格式能力。
.usage|纹理创建时指定的用途位掩码。|若要把反射结果作为采样输入，需同时声明对应附件和采样用途。
.textureBindingViewDimension|兼容模式下限制绑定视图维度的属性。核心设备上读取结果为 undefined（不受此限制）。|兼容环境需提前选择 2d-array 或 cube 等实际绑定维度。
GPUTextureDescriptor|指定纹理尺寸、格式、维度、层级、样本数与用途。|比较资源开销时同时计算分辨率、层数、mip、样本和格式大小。
.size|基础层的尺寸和深度或数组层数。|正尺寸且不超设备限额。块压缩宽高默认须整块，除非启用 texture-compression-unaligned。
.mipLevelCount|分配的 mip 总层数，包含基础层。|完整二维链为 1 + floor(log2(max(width,height)))。分配后需自行生成内容。
.sampleCount|每纹素样本数，本版一般使用 1 或 4。|四倍多采样要求受支持的二维、单层、单 mip 渲染附件，不可用作存储纹理。
.dimension|选择一维、二维或三维存储。|全景反射需二维六层，烟雾体数据可用三维。
.format|决定每个纹素或压缩块如何解释。|颜色、法线、整数编号、深度应分别选择适用格式和设备功能。
.usage|纹理非空用途位集合。|只声明需要的复制、采样、存储和渲染用途，核对格式支持。
.viewFormats|除原始格式外允许创建的兼容视图格式。|核心设备可预声明仅 sRGB 后缀不同的配对格式，多余声明可能影响性能。
.textureBindingViewDimension|缺少核心功能时指定此纹理用于绑定的视图维度，核心设备会忽略它。|兼容模式创建六层环境图时显式指定 cube，避免被默认视为二维数组。
GPUTextureDimension|创建纹理时决定存储轴数。|数组层与三维深度在寻址、过滤和 mip 缩放上不同。
.1d|单一宽度的纹理，另两维为 1。|适合一维颜色曲线，需遵守一维纹理的格式和层级限制。
.2d|按宽高存储，可包含多个独立数组层。|车身贴图、阴影图、天空盒底层存储均可使用。
.3d|具有连续深度轴的体纹理。|可对雾场按三维坐标采样，压缩格式需额外的切片能力。
GPUTextureUsage|纹理用途的位标志命名空间。|组合前核对维度、样本数和格式限制。
.COPY_SRC|允许纹理作为拷贝源。|截图或回读深度相关数据时需提前声明并核对格式可复制性。
.COPY_DST|允许纹理成为拷贝或队列写入目标。|上传道路颜色纹理或更新动态广告牌时使用。
.TEXTURE_BINDING|允许着色器以采样纹理等只读绑定访问。|反射 pass 的输出供车漆采样时需要此位。
.STORAGE_BINDING|允许纹理用作存储纹理绑定。|计算着色器写入路面积水图时确认格式和访问模式匹配。
.RENDER_ATTACHMENT|允许作为颜色、深度模板或解析附件。|主视图、后视镜和阴影图都应选择可渲染格式。
.TRANSIENT_ATTACHMENT|表示本 pass 之外无需保留的临时附件，只能与 RENDER_ATTACHMENT 组合。|单层单 mip 二维、无额外视图格式，必须 clear 后 discard。适合解析到单样本目标的临时多采样附件。
GPUTextureView|引用底层纹理选定子资源的对象，本身不复制纹素。|为环境贴图创建 cube 采样视图和逐面 2d 渲染视图时需确认模式支持。
GPUTextureViewDescriptor|定义子资源范围、访问维度、格式和通道映射。|渲染到某个 mip 时指定单层级，读取其他层时避免意外重叠。
.format|视图解读数据所用的兼容格式。|切换线性和 sRGB 表示需在创建纹理时声明兼容格式并确认设备能力。
.dimension|视图给着色器或附件呈现的维度。|必须与绑定布局和 WGSL 纹理类型一致，立方体要求方形面。
.usage|视图允许的纹理用途子集，零值遵循规范默认推导。|限制某视图仅作采样，避免请求该格式不支持的附加用途。
.aspect|指定全部数据、仅深度或仅模板。|采样深度模板组合图时按所需分量选单独方面。
.baseMipLevel|第一个可访问的 mip 层编号。|生成反射缩略图时可将上一层作为单独输入。
.mipLevelCount|从起始 mip 开始暴露的层数，省略通常覆盖剩余层。|用单层视图明确读写子资源，层数须为正且不越界。
.baseArrayLayer|起始数组层编号。|阴影级联或单个立方体面通过该值选取。
.arrayLayerCount|从起始数组层起可见的层数，默认值受视图维度影响。|cube 恰需六层，cube-array 需六的倍数。
.swizzle|四字符采样通道映射，可用 rgba 及常量 0、1。|使用非默认映射需 texture-component-swizzle。可将单通道遮罩映射为 rrr1。
GPUTextureViewDimension|决定纹理视图对应的寻址与着色器类型。|同一底层纹理的多个视图仍受使用方式和子资源冲突约束。
.1d|一维纹理视图。|颜色曲线可绑定给 texture_1d。
.2d|一个二维平面或数组的单层视图。|给后视镜目标或阴影单层建视图。
.2d-array|可按离散层号访问的二维纹理数组。|同尺寸车队涂装放在不同层，层与层之间不会做三维插值。
.cube|按方向向量访问的六面立方体视图。|环境反射图需六张正方形面，面序与方向应匹配。
.cube-array|多个立方体共享的数组视图。|可容纳多个环境探针，六层为一组，兼容模式受限。
.3d|按三个空间坐标访问的体纹理视图。|体积烟雾可沿深度过滤。作为颜色附件时另选 depthSlice。
GPUTextureAspect|指定纹理中要处理的颜色、深度或模板方面。|组合格式的复制和绑定有专门约束。
.all|选择纹理的全部方面。|颜色纹理使用该值，组合深度模板附件通常也使用它。
.stencil-only|只选择含模板格式的模板方面。|读取驾驶舱遮罩时避免把深度一并解释为模板。
.depth-only|只选择含深度格式的深度方面。|为阴影比较或软粒子读取深度创建视图。
`);
rows(`
#纹理格式
GPUTextureFormat|决定纹素通道、位宽、数值解码与可用操作。格式枚举存在并不保证当前设备已启用。|先查 device.features，再按规范第 26 节核对过滤、混合、渲染、解析、存储与复制。列出的复制字节不含行填充和实现内部开销。
.rgb9e5ufloat|RGB 正值共享 5 位指数，每分量 9 位尾数，合计 4 字节，可过滤。|适合静态 HDR 环境图，不能用作渲染附件或多采样目标。
.rgb10a2uint|RGB 各 10 位、A 为 2 位的无符号整数，共 4 字节。|可装压缩编号与 2 位标志。存储绑定需要 texture-formats-tier1，颜色附件成本为 8 字节。
.rgb10a2unorm|RGB 各 10 位、A 为 2 位的归一化值，共 4 字节。|可存较高精度颜色，透明度只有四档。存储绑定需 texture-formats-tier1，附件成本为 8 字节。
.rg11b10ufloat|R、G 各 11 位，B 为 10 位的非负浮点格式，无透明度，共 4 字节。|HDR 泛光可用，渲染需 rg11b10ufloat-renderable，存储需 texture-formats-tier1。颜色附件成本为 8 字节。
.stencil8|8 位模板，缓冲拷贝按每纹素 1 字节处理。|可标记挡风玻璃内外区域，采样模板时选 uint 类型。
.depth16unorm|16 位无符号归一化深度，线性拷贝每纹素 2 字节。|小范围阴影可用。覆盖距离增大时留意深度精度。
.depth24plus|至少 24 位级别的深度，由实现选择具体表示。|适合通用深度测试。不能通过线性缓冲直接复制深度方面，可在着色器中读取。
.depth24plus-stencil8|实现选择的深度表示与 8 位模板组合。|适合驾驶舱和遮罩共用一次深度模板附件。线性拷贝可选模板，不能直接复制其深度方面。
.depth32float|32 位浮点深度，读到线性缓冲时每纹素 4 字节。|大范围场景可配合反向深度。不能从缓冲直接写入该深度方面。
.depth32float-stencil8|32 位浮点深度和 8 位模板组合，实际内存布局由实现决定。|必须先启用同名设备功能。模板和深度的复制规则不同，拷贝时显式选择方面。
`);
const enc = {unorm:'无符号归一化值，解码到 [0, 1]',snorm:'有符号归一化值，解码到 [−1, 1]',uint:'无符号整数',sint:'有符号整数',float:'浮点数'};
const channelsUse = {
  r:['积水或遮罩权重','路面横向扰动','对象编号','温度偏差索引','亮度或高度场'],
  rg:['材质的粗糙度与金属度','法线的两个分量','一对分类编号','二维整数位移','屏幕运动向量'],
  rgba:['车身线性颜色或材质通道','带符号的向量场','多种分类与标志','带符号的四分量属性','HDR 颜色与透明度'],
  bgra:['与平台显示顺序匹配的颜色']
};
const packed = {
  bc1:['RGBA 颜色与可选的单比特透明度',8,'远处围栏与不透明墙面'],
  bc2:['RGBA 颜色与显式四位透明度',16,'透明度分层的旧版贴花'],
  bc3:['RGBA 颜色与插值透明度',16,'渐变透明的车队标志'],
  bc4:['单通道 R',8,'磨损与湿度标量'],
  bc5:['双通道 RG',16,'车身法线的两个分量'],
  bc6h:['HDR RGB，无透明度',16,'高亮天空及环境反射'],
  bc7:['高质量 RGBA',16,'含精细文字的车队涂装'],
  'etc2-rgb8':['RGB 颜色，无透明度',8,'不透明路面颜色'],
  'etc2-rgb8a1':['RGB 与单比特透明度',8,'镂空铁丝网'],
  'etc2-rgba8':['RGBA 与连续透明度',16,'树叶和贴花'],
  'eac-r11':['单通道 R，11 位精度',8,'高度或磨损遮罩'],
  'eac-rg11':['双通道 RG，11 位精度',16,'法线与流向贴图']
};
const srgbText = '采样时 RGB 按 sRGB 解码为线性值，若含透明度则该通道不做此转换。';
for (const fmt of types.get('GPUTextureFormat').members.keys()) {
  const key='GPUTextureFormat.'+fmt;
  if (notes.has(key)) continue;
  const srgb=fmt.endsWith('-srgb');
  const raw=fmt.replace(/-srgb$/,'');
  const plain=raw.match(/^(r|rg|rgba|bgra)(8|16|32)(unorm|snorm|uint|sint|float)$/);
  let desc,usage,group='纹理格式';
  if(plain) {
    const [,ch,bits,t]=plain;
    const cost=ch.length*Number(bits)/8;
    const conditions=[];
    if (raw==='bgra8unorm' && srgb) conditions.push('需 core-features-and-limits');
    if (srgb) conditions.push('可渲染和过滤，不提供存储绑定');
    if (ch==='rg' && bits==='32') conditions.push('只读或只写存储绑定需 core-features-and-limits');
    if (bits==='32') conditions.push(raw==='r32float'?'多采样需 core-features-and-limits，不支持固定功能解析':'不支持多采样及固定功能解析');
    if (ch==='r' && bits==='32') conditions.push('支持对同一存储视图读写');
    if (t.endsWith('int')) conditions.push('不能做颜色混合或过滤'+(bits!=='32'?'，多采样需 core-features-and-limits':''));
    if (raw==='bgra8unorm' && !srgb) conditions.push('存储用途需 bgra8unorm-storage');
    if (t.endsWith('norm') && bits==='16') conditions.push('创建需 texture-formats-tier1，采样类型用 unfilterable-float');
    if (t==='snorm' && bits==='8') conditions.push('作为渲染目标需 texture-formats-tier1');
    if (t==='float' && bits==='32') conditions.push('线性过滤和混合分别需 float32-filterable 和 float32-blendable');
    if (t.endsWith('int')) conditions.push('按 '+t+' 采样类型绑定，整数读取可用 textureLoad');
    if (ch.length<3 && bits!=='32' && !raw.includes('16unorm') && !raw.includes('16snorm')) conditions.push('存储用途需 texture-formats-tier1');
    if (/^(r8|rgba8)(unorm|uint|sint)$|^(r16|rgba16|rgba32)(uint|sint|float)$/.test(raw)) conditions.push('同一存储视图 read-write 需 texture-formats-tier2');
    if (/^(rgba8|bgra8)(s|u)norm$/.test(raw)) conditions.push('颜色附件按每样本 8 字节计费');
    if (raw==='rgba16float') conditions.push('多采样及解析需 core-features-and-limits');
    desc=ch.toUpperCase()+' 每通道 '+bits+' 位'+enc[t]+'，每纹素 '+cost+' 字节。'+(srgb?srgbText:'');
    usage='可用于'+(srgb?'按 sRGB 编码的车身颜色或贴花':channelsUse[ch][Object.keys(enc).indexOf(t)])+'。'+(conditions.length?conditions.join('。')+'。':'');
  } else {
    const astc=raw.match(/^astc-(\d+)x(\d+)-/);
    const family=astc?'astc':raw.startsWith('bc')?'bc':'etc2';
    const [x,y]=astc?[+astc[1],+astc[2]]:[4,4];
    const [kind,bytes,use]=astc?['RGBA',16,x*y<=30?'近景车漆与仪表细节':x*y<=64?'道路、建筑和看台':'远景山体、广告背景和低频颜色']:packed[raw.split('-')[0]]||packed[raw.replace(/[su]norm$/,'')];
    const dataType=raw.endsWith('snorm')?'有符号归一化':raw.endsWith('ufloat')?'非负浮点':raw.endsWith('float')?'有符号浮点':'无符号归一化';
    const bpp=Number((8*bytes/(x*y)).toFixed(2));
    group='块压缩纹理';
    desc=kind+'，'+dataType+'。每 '+x+'×'+y+' 纹素块 '+bytes+' 字节，完整块平均约 '+bpp+' 位/纹素。'+(srgb?srgbText:'');
    usage='适合'+use+'。需 texture-compression-'+family+'，'+(family==='etc2'?'仅限二维。':'三维另需 texture-compression-'+family+'-sliced-3d。')+'只供采样和复制，上传已压缩的数据。';
  }
  notes.set(key,{group,desc,usage});
}
rows(`
#外部图像与采样
GPUExternalTexture|视频帧的只读外部纹理表示，可包含多平面数据和色彩转换。|在提交引用它的命令前保持源有效。视频元素导入对象会自动过期，VideoFrame 关闭也会使其失效。
GPUExternalTextureDescriptor|指定导入的视频来源与目标颜色空间。|以当前帧调用 importExternalTexture，配合 WGSL 的 texture_external 使用。
.source|HTML 视频元素或 VideoFrame。|需可访问且跨源权限合规，VideoFrame 不得已经关闭。
.colorSpace|外部纹理采样结果使用的颜色空间。|赛道大屏视频与最终输出的色彩处理应统一，避免重复转换。
GPUSampler|控制纹理坐标越界、缩放过滤、mip 选择及比较的独立状态。|将采样器按参数缓存，与多张纹理复用。
GPUSamplerDescriptor|定义各坐标轴的寻址方式、过滤精度、LOD 限制、比较和各向异性。|斜视沥青可用三种 linear 过滤与适度各向异性，实测带宽代价。
.addressModeU|控制第一纹理坐标越界时的寻址方式。|沿赛道长度平铺路面纹理时可设 repeat。
.addressModeV|控制第二纹理坐标越界时的寻址方式。|车道边缘图集可钳制坐标，并为子图准备边距。
.addressModeW|控制第三纹理坐标越界时的寻址方式。|三维噪声可用 repeat，二维数组的离散层号不由此控制。
.magFilter|纹理放大时的层内过滤。|近景车贴可用 linear，像素化仪表可使用 nearest。
.minFilter|纹理缩小时每个选中层内的过滤。|远处赛道可配合 mipmapFilter 与完整 mip 链减少闪烁。
.mipmapFilter|在相邻 mip 层间取近邻或线性插值。|高速移动时使用 linear 减小明显的层级跳变。
.lodMinClamp|允许采样的最低细节级别编号，不能为负。|提高最小编号可限制读取最高分辨率层。
.lodMaxClamp|允许采样的最大细节级别编号，不能小于 lodMinClamp。|只填充了部分 mip 时限制到最后一个有效层。
.compare|指定参考值与纹理深度比较的函数，设置后成为比较采样器。|阴影测试应搭配 comparison 绑定和 textureSampleCompare，反向深度同步改变比较方向。
.maxAnisotropy|各向异性过滤的请求上限，至少为 1，实际可由实现限制。|大于 1 时 magFilter、minFilter 和 mipmapFilter 都须为 linear。斜视路面最值得试用。
GPUAddressMode|描述纹理坐标超出标准区间后的处理。|重复纹理先保证边界内容可平铺。
.clamp-to-edge|越界坐标固定在最近边缘。|适合屏幕后处理与不希望重复的贴图。
.repeat|以单位长度重复坐标。|平铺连续路面、护栏和轮胎花纹。
.mirror-repeat|相邻重复区域交替镜像。|可减轻部分边界断裂，文字与方向性法线需谨慎。
GPUFilterMode|决定同一 mip 层中的纹素选择与插值。|线性过滤要求格式支持过滤及相容的绑定布局。
.nearest|选择最近的纹素。|保留像素边界，离散数据还可直接用 textureLoad。
.linear|在相邻纹素间插值。|二维车漆贴图可双线性过滤，连续三维纹理会沿三轴插值。
GPUMipmapFilterMode|决定在相邻缩略图级别间怎样取值。|只有有效 mip 链才能提供正确的多层过滤内容。
.nearest|选取最接近所需 LOD 的单一层。|采样成本较低，快速接近标牌时可能看到层级切换。
.linear|在相邻两个 mip 层结果之间插值。|与二维层内线性过滤结合可实现常说的三线性过滤。
GPUCompareFunction|对传入值与已存值执行比较，供深度、模板和比较采样器使用。|传入深度、模板参考值或采样参考值位于比较式左侧。
.never|比较始终失败。|可专门触发模板失败操作。
.less|传入值小于已存值时通过。|常规深度可清为 1，保留更近表面。
.equal|两值相等时通过。|可按模板编号限制车窗或驾驶舱绘制区域。
.less-equal|传入值小于或等于已存值时通过。|常规深度下可让与已写表面等深的片元通过。
.greater|传入值大于已存值时通过。|反向深度通常清为 0，并配合相应投影矩阵。
.not-equal|两值不等时通过。|绘制模板标记区域之外的轮廓。
.greater-equal|传入值大于或等于已存值时通过。|反向深度且允许等深片元时适用。
.always|比较始终通过。|绘制不受已有深度限制的覆盖层时同时控制深度写入。
#绑定与布局
GPUBindGroupLayout|一组绑定编号、资源类型和可见阶段的固定约定。|把共用的相机布局在不同渲染管线间复用。
GPUBindGroupLayoutDescriptor|创建绑定组布局的条目集合。|同组编号唯一，所有可见资源都要计入相应阶段的限额。
.entries|定义各绑定的类型与可见性。|按实际 WGSL 声明组织，数组顺序不代替 binding 编号。
GPUBindGroupLayoutEntry|描述单个绑定槽。五种资源布局成员必须恰选一个。|例如通过 buffer 定义相机，通过 texture 和 sampler 分别定义道路纹理与采样器。
.binding|组内绑定编号，对应 WGSL 的 @binding。|小于 maxBindingsPerBindGroup，同组不能重复。
.visibility|可访问此资源的着色阶段位集合。|材质纹理若仅用于片元，指定 FRAGMENT 可减少其他阶段占用。
.buffer|缓冲槽的类型、动态偏移和最小长度定义。|选择 uniform、storage 或 read-only-storage，与着色器一致。
.sampler|采样器绑定槽定义。|深度比较采样器需显式匹配 comparison。
.texture|采样纹理槽定义。|对不支持过滤的浮点纹理选择 unfilterable-float。
.storageTexture|存储纹理的访问权限、格式和视图维度。|按设备格式能力决定使用单向写入或读写。
.externalTexture|用于外部纹理的空布局字典。|以 externalTexture 字段声明视频槽，并预算额外隐含绑定消耗。
GPUShaderStage|指定资源对哪些阶段可见的常量。|可用按位或合并多个实际使用阶段。
.VERTEX|允许顶点阶段访问。|相机与实例变换通常在这里使用。注意兼容模式存储资源限额。
.FRAGMENT|允许片元阶段访问。|用于车漆颜色、天空反射、阴影和光照数据。
.COMPUTE|允许计算阶段访问。|用于粒子表、剔除结果和间接参数生成。
GPUBufferBindingType|确定缓冲的地址空间和访问权限。|缓冲用途、布局类型与着色器变量声明要相符。
.uniform|统一缓冲的只读绑定。|存放视图投影矩阵等小型常量，遵守 uniform 布局与偏移对齐。
.storage|读写存储缓冲绑定。|可供计算更新粒子，不能让顶点阶段访问可写存储缓冲。
.read-only-storage|只读存储缓冲绑定。|适合大型实例或灯光列表，仍要求 STORAGE 用途。
GPUBufferBindingLayout|描述一个缓冲绑定的约束。|提前指定可靠的最小绑定大小有助于在创建阶段发现错误。
.type|选择 uniform、可写存储或只读存储。|仅需读取的车队实例表可声明 read-only-storage。
.hasDynamicOffset|允许在 setBindGroup 时再叠加一个动态字节偏移。|多辆车共用布局时按绑定编号升序传入已对齐的偏移。
.minBindingSize|最低可绑定字节数，零值将与着色器最小需求相关的检查推迟至绘制或派发。|按含对齐填充的 WGSL 结构大小填写，不能只相加字段原始字节数。
GPUSamplerBindingType|描述一个槽可接受的采样器种类。|与纹理格式的过滤能力和 WGSL 采样函数对应。
.filtering|允许普通可过滤采样器。|为车身颜色等可过滤纹理使用，不能绑定比较采样器。
.non-filtering|只接受不执行过滤的普通采样器。|无 float32-filterable 时可配合 unfilterable-float 和全 nearest 采样器。
.comparison|只接受带比较函数的采样器。|用于深度阴影比较，着色器中使用 sampler_comparison。
GPUSamplerBindingLayout|定义采样器槽接受的类型。|将深度比较与常规材质采样器分配给不同槽。
.type|选择普通、非过滤或比较采样器约束。|不能把开启深度比较的对象绑定到普通采样器槽。
GPUTextureSampleType|约束纹理采样返回值种类以及是否可过滤。|结合 GPUTextureFormat 与设备功能确定。
.float|允许过滤的浮点采样类型，包含可过滤的归一化纹理。|车身颜色可选此项，32 位浮点格式需要 float32-filterable。
.unfilterable-float|不要求格式具备过滤能力的浮点纹理绑定。|使用 textureLoad 或匹配的无过滤采样器读取浮点高度场。
.depth|深度纹理类型。|配合 texture_depth_2d 等类型进行投影阴影测试。
.sint|有符号整数纹理类型。|用 textureLoad 读取保留符号的整数位移。
.uint|无符号整数纹理类型。|读取对象编号或模板视图，避免颜色过滤混合编号。
GPUTextureBindingLayout|指定采样纹理所需的返回值类型、维度和多采样状态。|根据 WGSL 中的纹理变量构造布局。
.sampleType|规定可接受的通道数据类型和过滤条件。|自动布局若要求 float 而格式不能过滤，改用显式布局。
.viewDimension|要求绑定视图的维度。|环境图使用 cube，涂装数组可用 2d-array。
.multisampled|标记此槽是否读取多样本纹理。|为 true 时要求二维且 sampleType 不能为 float，按样本索引读取。
GPUStorageTextureAccess|规定着色器对存储纹理的访问方向。|格式支持的访问模式不同，仍需满足同一使用范围内的资源冲突规则。
.write-only|只允许向纹理写入。|计算后处理写入独立目标时使用，WGSL 访问模式为 write。
.read-only|只允许从存储纹理读取。|按整数坐标读取，WGSL 访问模式为 read。需确认语言及格式支持。
.read-write|允许从同一存储视图读取和写入。|WGSL 使用 read_write。多种格式需 texture-formats-tier2，跨调用依赖不能靠此标志解决。
GPUStorageTextureBindingLayout|规定存储纹理的权限、精确格式与维度。|与 texture_storage_2d 等 WGSL 声明逐项匹配。
.access|允许的存储访问模式。|只写滤波目标使用默认值，原地更新需核对读写权限和数据竞争。
.format|存储纹理视图必须具备的精确格式。|选择 rgba16float 等格式时，检查设备对相应访问模式的支持。
.viewDimension|存储纹理的视图维度，不允许 cube 或 cube-array。|计算生成环境图时可改用二维数组或逐面二维视图。
GPUExternalTextureBindingLayout|外部纹理槽使用的空字典。|设置 externalTexture 为 {} 即可声明视频资源类型，具体对象在创建组时提供。
GPUBindGroup|将一组具体资源与布局中的各绑定编号配对的对象。|更新同一缓冲的内容无需重建绑定组，替换缓冲或视图则需要新组。
GPUBindGroupDescriptor|定义创建绑定组所需的布局和实际资源。|为每种稳定材质组合缓存对象，动态参数优先更新缓冲内容。
.layout|此组遵循的布局对象。|显式共享布局可支持跨管线复用，自动推导的布局有管线专属限制。
.entries|与布局逐项匹配的实际资源条目。|每个布局编号对应一个资源，不能漏项、重号或混入其他设备的资源。
GPUBindGroupEntry|一个实际资源和组内绑定编号的配对。|将相机缓冲和材质纹理分别交给其布局编号。
.binding|资源所占用的组内编号。|与布局和 WGSL 的 @binding 一致，不能只看数组下标。
.resource|具体采样器、纹理或视图、外部纹理、缓冲或缓冲范围。|需要精确选择 mip、数组层或字节范围时，显式传视图或 GPUBufferBinding。
GPUBufferBinding|用偏移和大小选择缓冲内一段连续字节。|可从实例大缓冲切出每批数据，遵循用途相关的对齐条件。
.buffer|被引用的底层缓冲。|需含 UNIFORM 或 STORAGE 对应用途，且来自同一设备。
.offset|静态字节起点，可另叠加动态偏移。|按 minUniformBufferOffsetAlignment 或 minStorageBufferOffsetAlignment 对齐。
.size|范围长度，省略则使用从静态偏移到末尾的全部字节。|动态偏移非零时建议指定有限范围，防止平移后越过末尾。
GPUPipelineLayout|对所有绑定组槽和即时数据范围的统一定义。|多条管线可共用稳定的前几组布局，减少重复切换。
GPUPipelineLayoutDescriptor|指定逐组布局和即时数据区容量。|创建后用于 compute 或 render 管线的 layout 字段。
.bindGroupLayouts|按组编号排列的布局序列，允许用 null 留出空槽。|序列索引对应 @group，空位仍可能计入槽数限制。
.immediateSize|为着色器即时数据预留的字节数，须为 4 的倍数且不超过 maxImmediateSize。|传递小型逐次绘制常量，实际使用前确认浏览器实现了即时数据接口。
`);
rows(`
#着色器与管线
GPUShaderModule|封装 WGSL 程序及其入口点，可供多个管线使用。|相同源码可共享模块，入口常量变化时按需要创建管线变体。
.getCompilationInfo|异步取得模块编译诊断。|启动时定位 WGSL 错误，管线布局不匹配等问题还需单独捕获。
GPUShaderModuleDescriptor|创建着色器模块时使用的源码和编译提示。|保存生成后完整 WGSL 与源码位置映射，便于追查报错。
.code|传给浏览器的 WGSL 文本。|需要可选扩展时先申请功能，再在源码中声明相应 enable。
.compilationHints|向编译器预告将使用的入口与布局。|可提升预编译机会，浏览器有权忽略提示，实际收益应测量。
GPUShaderModuleCompilationHint|针对特定入口的可选预编译信息。|多种车漆共用同一模块时可提示常用入口。
.entryPoint|预期使用的入口函数名。|与模块中的 WGSL 函数对应。
.layout|提示该入口会搭配的管线布局或自动布局。|尽量与实际创建管线时使用的布局一致。
GPUCompilationInfo|模块的编译诊断结果。|检查 messages 中的错误和警告并保留模块标签。
.messages|只读编译消息数组，可为空。|按 type 分类并高亮源码区间。
GPUCompilationMessage|单条编译信息，包括严重性、文字与源码位置。|源码位置按 UTF-16 码元解释，与 JS 字符串索引对应。
.message|实现生成的诊断文字。|用于日志或编辑器提示，不依赖特定浏览器的文本措辞分支。
.type|诊断等级。|区分 error、warning 及 info，先定位导致编译失败的项。
.lineNum|源代码起始行号，从 1 开始，无具体位置时为 0。|高亮 WGSL 错误行，生成代码需要换算原始模板行号。
.linePos|行内起始 UTF-16 码元位置，从 1 开始，无位置时为 0。|制表符显示宽度与字符索引可能不同。
.offset|从整个源码开头计的零基 UTF-16 偏移。|可配合 length 调用 code.slice(offset, offset + length)。
.length|对应源码片段的 UTF-16 码元长度。|为零时没有可直接高亮的片段，仍可显示行号和消息。
GPUCompilationMessageType|模块编译诊断的严重级别。|分级汇总材质着色器的构建结果。
.error|模块存在着色器创建错误。|修复对应源码，避免继续使用无效模块。
.warning|编译器提示潜在问题。|评估是否影响画面或可移植性。
.info|一般编译信息。|在开发诊断面板显示，避免逐帧重复记录。
GPUPipelineBase|渲染与计算管线共用的布局查询接口。|通过实际管线对象取得指定组的布局。
.getBindGroupLayout|按组索引获取布局对象，对自动布局尤其有用。|用返回布局创建相匹配的绑定组，自动布局不要跨管线复用。
GPUPipelineDescriptorBase|所有计算与渲染管线共有的参数。|显式决定资源布局或请求自动推导。
.layout|指定 GPUPipelineLayout 对象或 auto。|跨材质共享绑定组时优先采用显式布局。
GPUAutoLayoutMode|要求管线从着色器实际静态使用的资源推断布局。|适合单独使用的管线和快速原型。
.auto|依据着色器入口生成专属绑定组布局。|用 pipeline.getBindGroupLayout() 取回。非过滤纹理、自定义动态偏移等常需显式布局。
GPUProgrammableStage|将着色器模块、入口函数和覆盖常量组合为一个可编程阶段。|计算、顶点和片元阶段均使用这些参数。
.module|包含该阶段代码的着色器模块。|须与管线属于同一设备且包含相应阶段入口。
.entryPoint|选中的 WGSL 入口函数名。|该模块对相应阶段恰有一个入口时可省略，否则显式指定。
.constants|按 WGSL override 名称或数值 ID 字符串提交的特化值。|适合固定阴影采样次数，逐帧时间等频繁变化数据宜用缓冲。
GPUComputePipeline|包含计算阶段入口、特化常量与资源布局的对象。|在计算 pass 中绑定后派发工作组，复用同一粒子更新管线。
GPUComputePipelineDescriptor|定义计算管线的布局与计算阶段。|创建前检查工作组乘积、各轴和共享内存限额。
.compute|所用 @compute 入口与特化常量。|工作组大小由着色器决定，派发命令提供工作组数。
GPURenderPipeline|固定一组顶点输入、图元、深度模板、采样和片元输出状态。|按兼容状态对车辆与赛道绘制排序，减少切换。
GPURenderPipelineDescriptor|描述完整绘图管线。|颜色、深度格式与样本必须和目标 pass 匹配。
.vertex|顶点阶段与缓冲布局。|把网格属性与实例变换映射到 WGSL 输入位置。
.primitive|图元组装、正面定义、面剔除及深度裁剪状态。|车身封闭网格可剔除背面，双面围栏需单独处理。
.depthStencil|深度测试、写入、偏移和模板规则。|常规不透明物体可写深度，透明粒子可保留测试并禁写。
.multisample|样本数、样本位掩码和透明度转覆盖。|多采样管线需绑定相同样本数的主附件。
.fragment|片元着色器和各颜色目标，可按需要省略。|纯深度阴影可省略，镂空树叶仍需判断透明度。
GPUPrimitiveState|规定顶点组装、绕序、剔除与裁剪。|检查镜像变换是否翻转了车身的正面。
.topology|图元组装类型。|普通赛道网格选 triangle-list，路线调试可选 line-strip。
.stripIndexFormat|索引条带的元素类型，同时决定图元重启标记。|索引 strip 绘制要与 setIndexBuffer 的格式一致，列表拓扑不能填此项。
.frontFace|定义哪种绕序属于正面。|反射视图或负缩放导致绕序翻转时修正剔除状态。
.cullMode|指定剔除正面、背面或均保留。|封闭车壳适合 back，薄片双面几何可用 none。
.unclippedDepth|关闭深度方向的图元裁剪。|开启需 depth-clip-control，深度测试另由 depthStencil 控制。
GPUPrimitiveTopology|定义顶点或索引序列如何组成图元。|根据模型的实际拓扑选择，避免把独立三角形当成条带。
.point-list|每个顶点产生一个点。|可视化路线采样点，较大粒子可改用面片。
.line-list|每两个顶点组成独立线段。|绘制碰撞盒、法向或悬挂方向。
.line-strip|首个顶点后，每一点与前一点形成线段。|绘制连续赛车轨迹，分段时可在索引流中插入重启标记。
.triangle-list|每三个顶点独立组成三角形。|适合常规索引车身、护栏和赛道路面。
.triangle-strip|从第三点起，每个新顶点与前两点形成三角形并交替调整绕序。|适合连续带状路肩或轮胎印，注意条带重启和索引格式。
GPUFrontFace|设定判定正面所用的三角形绕序。|按规范的帧缓冲坐标约定核对网格方向。
.ccw|逆时针绕序视为正面。|常用网格默认选择，镜像变换后应核对。
.cw|顺时针绕序视为正面。|可用于采用相反绕序的资产或镜像视图。
GPUCullMode|根据三角形朝向剔除图元。|对点和线没有三角形背面剔除的收益。
.none|保留正反两面。|树叶或未建厚度的旗帜可使用。
.front|剔除正面。|从内部观察封闭壳体或制作外扩轮廓时可用。
.back|剔除背面。|外观车身可减少背面光栅化，先确认网格绕序一致。
GPUMultisampleState|规定每像素样本数量与覆盖掩码。|衡量边缘质量时同时记录多采样带来的显存与解析开销。
.count|每像素样本数，通常 1 或 4。|与颜色及深度主附件匹配，解析目标保持单采样。
.mask|对所有图元生效的样本位掩码。|低位对应较低样本索引，普通绘制通常保留全位。
.alphaToCoverageEnabled|把第一个颜色输出的透明度转换为多样本覆盖掩码。|需多采样和带 alpha 的位置 0 输出，不能同时输出 sample_mask。可减轻树叶锯齿。
GPUFragmentState|片元阶段以及按输出位置排列的颜色目标。|为车身光照与速度向量配置独立目标。
.targets|各片元结果对应的目标描述符序列，可用 null 留空。|索引对应 @location，格式与附件一致并满足附件数和字节上限。
GPUColorTargetState|单个颜色输出所用格式、混合和写通道。|不透明几何可省略混合状态。
.format|颜色目标的可渲染格式。|与实际视图格式一致，包括是否 sRGB。
.blend|可选的源与目标混合规则。|格式必须允许混合，区分预乘与直通透明度数据。
.writeMask|选择允许写入的颜色通道。|可只写单个材质通道，零值表示禁写颜色。
GPUBlendState|分别配置 RGB 与透明度两条混合方程。|预乘颜色常用源系数 one、目标系数 one-minus-src-alpha。
.color|RGB 颜色的混合分量配置。|非预乘源的常规透明混合可用 src-alpha 和 one-minus-src-alpha。
.alpha|透明度通道的独立混合配置。|常规覆盖合成可用 one 与 one-minus-src-alpha，避免把源透明度再次平方。
GPUColorWrite|控制颜色写入通道的位常量。|按位或选择多个通道，禁写通道保留旧值。
.RED|允许写 R。|单独更新磨损强度。
.GREEN|允许写 G。|单独更新粗糙度遮罩。
.BLUE|允许写 B。|单独更新金属度或分类掩码。
.ALPHA|允许写 A。|只更新透明度，保留 RGB。
.ALL|允许写入全部颜色通道。|常规材质输出使用默认全通道写入。
GPUBlendComponent|指定源与目标因子以及合并运算。|RGB 和 alpha 可以使用不同参数。
.operation|选择相加、两种相减或逐分量极值。|发光尾迹可用 add，取极值时两项因子必须是 one。
.srcFactor|对当前片元输出施加的系数。|预乘颜色通常选 one，非预乘颜色可用 src-alpha。
.dstFactor|对附件旧值施加的系数。|让前景覆盖背景时可用 one-minus-src-alpha。
GPUBlendOperation|规定两个混合项怎样组合。|源项和目标项分别为颜色值乘对应因子的结果。
.add|源项加目标项。|普通透明合成与加法车灯光晕均可使用不同因子实现。
.subtract|源项减去目标项。|构造带方向的差值效果，归一化附件可能钳制负值。
.reverse-subtract|目标项减去源项。|从已有亮度中扣除贡献，注意格式范围。
.min|逐分量取源与目标的较小值。|累积最小遮罩时两项系数须设为 one。
.max|逐分量取源与目标的较大值。|叠加路面湿度峰值时两项系数须设为 one。
GPUBlendFactor|固定功能混合中源或目标的乘数。|src 表示当前片元，dst 表示原附件值，src1 需要双源混合功能。
.zero|系数恒为零，消除对应项。|完全覆盖旧颜色时将目标系数设为 zero。
.one|系数恒为一，完整保留对应项。|亮度累加可将两项都设为 one。
.src|取片元输出的各对应通道。|可让已有颜色逐通道乘当前色值。
.one-minus-src|逐通道取一减源值。|可构造滤色式叠加。
.src-alpha|各通道乘源透明度。|常用于非预乘透明贴花的源颜色。
.one-minus-src-alpha|各通道乘一减源透明度。|普通透明合成中衰减背景。
.dst|取附件已有颜色各通道。|让当前泥点颜色与原路面相乘。
.one-minus-dst|逐通道取一减目标值。|可减少亮区继续增亮的幅度。
.dst-alpha|各通道乘目标透明度。|将已有透明度作为局部遮罩。
.one-minus-dst-alpha|各通道乘一减目标透明度。|将内容补到未覆盖区域。
.src-alpha-saturated|RGB 乘 min(源透明度, 1−目标透明度)，A 乘 1。|可限制重叠覆盖的源颜色贡献。
.constant|按当前混合常量各通道缩放。|用 setBlendConstant 调整效果强度，默认常量为零。
.one-minus-constant|逐通道取一减混合常量。|配合 constant 在前后景间过渡。
.src1|采用第二个片元输出的各通道。|需 dual-source-blending，可独立控制 RGB 权重。
.one-minus-src1|逐通道取一减第二个片元输出。|需 dual-source-blending，可按颜色通道衰减背景。
.src1-alpha|各通道乘第二个输出的透明度。|需 dual-source-blending 且第二输出含 alpha。
.one-minus-src1-alpha|各通道乘一减第二输出的透明度。|需 dual-source-blending，可让独立覆盖率决定背景保留量。
`);
rows(`
#深度与模板
GPUDepthStencilState|控制深度比较写入、模板操作和深度偏移。|与 pass 深度模板格式和只读状态匹配，避免天空盒覆盖近处车辆。
.format|管线要求的深度或模板格式。|使用模板操作时须含模板方面，深度测试需相应深度方面。
.depthWriteEnabled|允许通过测试的片元更新深度，含深度的格式需要明确指定。|透明水汽一般只测试不写入，减少后绘粒子被提前遮挡。
.depthCompare|比较新片元深度与现有深度的函数。|写深度或依赖深度失败模板操作时必须指定。常规可用 less，反向深度可用 greater。
.stencilFront|正面图元的模板测试与写入设置。|建立挡风玻璃遮罩，在通过测试时写入编号。
.stencilBack|背面图元的模板规则。|双面区域可按绕序分别增加或减少计数。
.stencilReadMask|比较前作用于参考值和已有模板值的位掩码。|仅测试表示车窗区域的低几位。
.stencilWriteMask|限定模板操作可修改的位。|多种遮罩共用一个模板时保留其他系统占用的位。
.depthBias|作用于三角形片元的常量深度偏移，实际尺度取决于深度格式。|可减少路面贴花重叠闪烁，点线拓扑须为零。
.depthBiasSlopeScale|按最大深度坡度放大的偏移系数。|斜坡阴影可减轻自遮挡，过大易产生悬浮。点线拓扑须为零。
.depthBiasClamp|限制偏移量，正值设上界，负值设下界，零表示不钳制。|强倾斜路面可限制过大偏移，兼容模式和点线拓扑须为零。
GPUStencilFaceState|一侧图元的模板比较及三种测试结果操作。|将遮罩生成与仅测试遮罩的管线状态分离。
.compare|比较经读取掩码处理的参考值和模板值。|用 equal 限制只在后视镜形状内部绘制。
.failOp|模板比较失败时的操作。|通常保留已有分类，特殊遮罩可用 zero 清除。
.depthFailOp|模板通过但深度失败时的操作。|可按遮挡关系累积体积计数。
.passOp|模板和深度均通过时的操作。|用 replace 把当前参考值写入可见区。
GPUStencilOperation|决定模板测试后如何生成新值。|最终修改还受 stencilWriteMask 限制。
.keep|保留原模板值。|仅读取遮罩时使用。
.zero|将允许写入的模板位清零。|局部清除驾驶舱遮罩。
.replace|用当前模板参考值替换。|先 setStencilReference 指定车窗编号。
.invert|按位翻转模板值。|反复绘制切换选区的奇偶性。
.increment-clamp|加一，达到可表示的最大值后保持。|累积覆盖层数且避免溢出回零。
.decrement-clamp|减一，降至零后保持。|减少遮罩计数同时防止下溢。
.increment-wrap|加一，超过最大值后回到零。|适合允许循环的正反面配对计数。
.decrement-wrap|减一，从零下溢后回到最大值。|和 increment-wrap 配合做环绕计数。
#顶点与索引
GPUIndexFormat|索引缓冲中单个顶点索引的编码。|setIndexBuffer 必须与实际数据一致，条带拓扑还要匹配 stripIndexFormat。
.uint16|每个索引为 2 字节无符号整数。|较小网格节省带宽，索引条带中 0xFFFF 是重启标记。
.uint32|每个索引为 4 字节无符号整数。|大型赛道分块可引用更多顶点，索引条带的重启标记为 0xFFFFFFFF。
GPUVertexFormat|声明单个顶点属性的分量数、位宽和解释方式。|属性偏移按 min(4, 属性字节数) 对齐，记录步长另按 4 字节对齐。归一化与浮点属性的 WGSL 输入为 f32 标量或向量，包括按半精度存储的属性。
.unorm10-10-10-2|四个无符号归一化分量，前三项各 10 位，末项 2 位，合计 4 字节。|可打包压缩法线与状态位，法线方向需从 [0,1] 映射回有符号范围。
.snorm10-10-10-2|四个有符号归一化分量，10、10、10、2 位压入 4 字节。|压缩切线与手性，解码后可重新归一化方向。
.unorm8x4-bgra|以 BGRA 存储的四个 8 位无符号归一化分量，读取时重排为 RGBA。|导入已有 BGRA 顶点色可免去逐顶点交换通道。
GPUVertexStepMode|指定顶点缓冲按顶点号还是实例号推进。|将几何和每实例数据置于不同缓冲槽。
.vertex|每个顶点推进一条记录，下一实例复用同一几何。|适合位置、法线和纹理坐标。
.instance|每个实例推进一条记录，同一实例的各顶点共享。|适合同款护栏、树木和车辆的变换或颜色。
GPUVertexState|继承可编程阶段配置并增加顶点缓冲槽定义。|顶点入口可从缓冲读取属性或依据 vertex_index 程序生成。
.buffers|按槽位排列的顶点布局序列，可含 null。|序列索引与 setVertexBuffer 的 slot 一致，空槽也要注意索引上限。
GPUVertexBufferLayout|一条顶点或实例记录的步长、推进方式和属性集合。|和上传的实际二进制布局一致，避免混合位宽产生偏移错误。
.arrayStride|相邻记录间的字节距离，须为 4 的倍数且不超限。|位置和法线各用 float32x3 交错时可设 24，零步长表示地址不推进。
.stepMode|决定何时前进一条记录。|重复渲染路灯时将位姿缓冲设为 instance。
.attributes|从本缓冲中提取的属性列表。|检查偏移、字节数和输入位置，不同缓冲之间也不能重复位置。
GPUVertexAttribute|把记录中一段字节映射给顶点入口的某个输入位置。|减少属性体积时可量化法线和颜色，验证近景误差。
.format|控制属性的尺寸以及载入时进行的解码。|如 unorm8x4 可把 4 字节颜色解包为浮点向量。
.offset|属性相对记录首字节的偏移。|按 min(4, 格式字节数) 对齐，不能与绑定整个缓冲时的起点混淆。
.shaderLocation|对应顶点入口 @location 的整数编号。|同一管线各属性位置唯一，需小于 maxVertexAttributes。
`);
for (const fmt of types.get('GPUVertexFormat').members.keys()) {
  const key='GPUVertexFormat.'+fmt;
  if(notes.has(key)) continue;
  const [,k,bit,count='1']=fmt.match(/^(uint|sint|float|unorm|snorm)(8|16|32)(?:x([234]))?$/);
  const scalar=k==='uint'?'u32':k==='sint'?'i32':'f32';
  const wgsl=count==='1'?scalar:'vec'+count+'<'+scalar+'>';
  const use={uint:['实例编号','一对材质索引','三项分区编号','骨骼或区域索引'],sint:['带符号分类','二维网格偏移','三维整数坐标','四项带符号标志'],float:['轮胎转角','贴图坐标','三维顶点位置','变换矩阵的一列'],unorm:['磨损权重','量化 UV','颜色','顶点色或权重'],snorm:['转向归一值','压缩方向','法线','切线与手性']}[k][+count-1];
  notes.set(key,{group:'顶点属性格式',desc:count+' 个 '+bit+' 位'+enc[k]+'，共 '+(+count*bit/8)+' 字节。',usage:'可用于'+use+'，典型 WGSL 输入为 '+wgsl+'。'+(k==='float'&&bit==='16'?'用 f32 接收时无需因存储位宽申请 shader-f16。':'')});
}
rows(`
#数据上传与命令编码
GPUTexelCopyBufferLayout|描述纹理数据在线性内存中的起点、行距和层距。|块压缩数据以块行计算。写入时区分队列与编码器对行距的不同要求。
.offset|第一行数据在缓冲或数据源内的字节起点。|编码器拷贝需按格式的块字节数或深度模板规则对齐。
.bytesPerRow|相邻纹素块行起点间的字节数，跨多行或多层时需要。|编码器缓冲与纹理间拷贝要求为 256 的倍数，queue.writeTexture 没有这一额外对齐要求。
.rowsPerImage|相邻层之间跨过的块行数，多层复制时需要。|一层的字节跨度为 bytesPerRow × rowsPerImage，压缩数据按块高折算。
GPUTexelCopyBufferInfo|把线性纹理数据布局与一个 GPU 缓冲关联。|用于编码器的缓冲到纹理或反向复制。
.buffer|提供或接收纹理数据的 GPU 缓冲。|确认 COPY_SRC 或 COPY_DST，并为行尾填充和多层跨度留足空间。
GPUTexelCopyTextureInfo|指定参与拷贝的纹理、mip、起点和方面。|实际宽高和层数由复制调用单独给出。
.texture|被复制的纹理对象。|选择正确的 COPY_SRC 或 COPY_DST 用途，不能直接传纹理视图。
.mipLevel|要拷贝的 mip 编号。|上传远景缩略图时按本级尺寸和块对齐计算范围。
.origin|纹理中的起始坐标。|z 在二维数组中表示首层，在三维纹理中表示深度起点。
.aspect|选择全部方面、深度或模板。|线性缓冲复制组合格式时选合法的单一方面。
GPUCopyExternalImageDestInfo|在目标纹理坐标之外指定外部图像的颜色与透明度转换。|目标必须是支持该操作的二维单采样颜色纹理。
.colorSpace|写入外部图像时采用的目标颜色空间。|车身广告与 UI 图像按实际资产及着色流程设置。
.premultipliedAlpha|指示目标 RGB 是否已乘透明度。|与后续混合设置保持一致，避免透明边缘发黑。
GPUCopyExternalImageSourceInfo|描述浏览器图像源、裁剪起点和竖向翻转。|从视频或画布更新广告屏时只复制变化区域。
.source|待复制的图像、视频、帧、位图或画布对象。|源必须可用且符合源安全要求，跨域图像需正确的访问许可。
.origin|待拷贝矩形在源图像中的二维起点。|从图集中取队标时核对源矩形不越界。
.flipY|竖向翻转所选源区域。|将图片坐标与网格 UV 约定匹配，避免着色器再做一次翻转。
GPUCommandBuffer|编码完成的一次性命令序列。|交给同设备队列提交一次，重复绘制命令可预录为渲染包。
GPUCommandBufferDescriptor|finish 时给完成的命令缓冲附加标签。|可按帧序号和任务阶段命名。
GPUCommandsMixin|规范中供不同命令编码器共享记录状态与验证逻辑的空混入。|没有可单独构造的对象，调用具体编码器的方法。
GPUCommandEncoder|记录多个 pass、数据拷贝、清零和查询解析的编码器。|某个 pass 开始后父编码器会锁定，直到调用对应 end()。
.beginRenderPass|开始一次具有确定颜色和深度模板附件的渲染过程。|先绘制阴影再绘制主视图，不能在未结束的 pass 内嵌套新 pass。
.beginComputePass|开始一组计算命令。|先计算可见实例，结束后再将结果作为后续渲染输入。
.copyBufferToBuffer|记录两个不同缓冲间的字节复制，可省略双方偏移，未给长度时复制源剩余部分。|源和目标分别需 COPY_SRC、COPY_DST，两端偏移及长度为 4 的倍数且不越界。
.copyBufferToTexture|把缓冲内的线性块数据拷到纹理。|批量上传赛道贴图，显式行距须为 256 字节倍数，目标需 COPY_DST。
.copyTextureToBuffer|将纹理选区写到线性缓冲。|截图可写入 COPY_DST 加 MAP_READ 缓冲，映射后跳过每行的对齐填充。
.copyTextureToTexture|在兼容的纹理子资源之间复制，不能借此缩放或执行颜色空间转换。|复制后视镜历史图时确认格式兼容、样本数相等且源目标子资源不冲突。
.clearBuffer|把目标缓冲指定范围清零。|目标需 COPY_DST，起点与长度为 4 的倍数，可用于重置剔除计数器。
.resolveQuerySet|把连续查询结果写入 QUERY_RESOLVE 缓冲，每项为 8 字节。|目标偏移须为 256 的倍数。再复制至回读缓冲，避免主线程同步等待。
.finish|关闭编码器并产生一次性命令缓冲。|所有 pass 和调试分组必须先结束，之后提交给 queue.submit。
GPUCommandEncoderDescriptor|创建命令编码器的标签配置。|按帧阶段标识主场景或离屏任务。
GPUBindingCommandsMixin|计算 pass、渲染 pass 和渲染包编码器共用的资源绑定操作。|每次绘制或派发前确保所需组和即时数据已设置。
.setBindGroup|把绑定组放入指定组槽，传 null 可解除绑定。动态偏移可用序列或 Uint32Array 的一段。|动态字节偏移按 binding 升序排列，数量和对齐需匹配。复用偏移数组可减少临时分配。
.setImmediates|写入后续绘制或计算使用的小段即时数据。目标偏移和传输字节数需为 4 的倍数。|TypedArray 的源偏移与长度按元素计，其他源按字节计。检查实现支持、maxImmediateSize 和布局声明。
GPUDebugCommandsMixin|命令编码器与各 pass、渲染包编码器共有的调试标记操作。|便于录帧工具区分阴影、反射和主画面，不用于精确计时。
.pushDebugGroup|开启一层具名调试分组。|将多个阴影级联绘制归到同一组。
.popDebugGroup|结束最近的调试分组。|与同一编码器上的 push 配对，结束编码前清空嵌套。
.insertDebugMarker|在当前命令位置插入一个单独标签。|可标识切换到透明喷雾的时刻，不能替代时间戳查询。
GPUQueueDescriptor|创建默认队列时的描述符。|通过 GPUDeviceDescriptor.defaultQueue 提供可读标签。
GPUQueue|按提交顺序处理命令缓冲和数据上传的设备队列。|批量提交独立绘制，减少大量细碎上传，保持写入和使用顺序。
.submit|把一组命令缓冲按序送入队列，调用返回时 GPU 未必执行完。|同一命令缓冲不能重复提交，关联资源必须有效且未映射。
.onSubmittedWorkDone|此前已入队的工作全部完成后兑现 Promise。|适合限制积压或等待批次完成，每帧立即等待会削弱 CPU 与 GPU 并行。
.writeBuffer|从 JS 数据源写入 COPY_DST 缓冲。目标偏移与写入字节数须为 4 的倍数。|TypedArray 的 dataOffset 和 size 按元素计，其他数据源按字节计。可合并全车队变换上传。
.writeTexture|按给定布局把 CPU 端数据写入纹理子区域。|目标需 COPY_DST，行距无需额外按 256 对齐。压缩格式仍要提交完整的块数据。
.copyExternalImageToTexture|将浏览器图像源快照复制到纹理，可处理颜色空间、预乘和翻转。|目标须为合格的二维单采样颜色格式，并含 COPY_DST 与 RENDER_ATTACHMENT。可更新赛场直播屏。
#计算与渲染命令
GPUComputePassEncoder|记录计算管线、资源绑定和直接或间接工作组派发。|独立计算粒子、光源列表或赛道剔除，结束后可把结果传给下一阶段。
.setPipeline|为后续派发选择计算管线。|切换管线后确保之前设置的绑定组仍与新布局兼容。
.dispatchWorkgroups|直接指定 x、y、z 三轴工作组数量。|若每组 64 个调用，对 N 个车灯派发 Math.ceil(N / 64) 组，并在着色器防止尾部越界。
.dispatchWorkgroupsIndirect|从 INDIRECT 缓冲的连续三个 u32 读取三轴工作组数。|偏移按 4 字节对齐，至少留 12 字节。前一阶段可在 GPU 上生成任务数量。
.end|关闭计算 pass，解除父命令编码器锁定。|完成剔除后即可开始渲染或拷贝统计结果。
GPUComputePassDescriptor|计算 pass 的标签与可选边界时间戳。|无需计时时可直接使用默认描述符。
.timestampWrites|指定计算开始和结束时写入的查询位置。|需启用 timestamp-query，测量实例剔除或粒子更新的 GPU 时间。
GPURenderPassEncoder|记录当前附件上的渲染状态、绘制、遮挡查询及渲染包执行。|动态状态在 pass 中设置，结束后不能继续记录。
.setViewport|将规范化设备坐标映射到目标矩形和深度区间。|分屏比赛或后视镜可用不同视口。矩形应在附件范围内，深度端点在 [0,1]。
.setScissorRect|用整数像素矩形限制允许产生结果的区域。|只更新仪表盘局部区域时使用，不能借此缩放投影。
.setBlendConstant|更新 constant 或 one-minus-constant 因子所引用的 RGBA。|用固定系数淡入转场，普通透明混合无需此状态。
.setStencilReference|设置模板比较与 replace 操作使用的参考值。|按车窗编号更新，结合模板读取和写入掩码控制范围。
.beginOcclusionQuery|开始统计给定查询槽内绘制是否有样本通过测试。|需在 pass 中提供 occlusionQuerySet，不可嵌套，同一 pass 内不要重复使用同一槽。
.endOcclusionQuery|结束正在进行的遮挡查询。|在关闭 pass 前配对结束，延后读取结果以免等待 GPU。
.executeBundles|按顺序执行与本 pass 兼容的预录渲染包。|执行后管线、绑定组、顶点和索引缓冲等状态会重置。后续普通绘制需重新绑定。
.end|关闭渲染 pass，执行所选保存与解析操作。|结束活动查询和调试组，再向父编码器添加后处理或复制。
GPURenderCommandsMixin|渲染 pass 与渲染包共用的管线、顶点、索引和绘制命令。|重复的静态绘制可用同一份记录逻辑生成渲染包。
.setPipeline|设置后续绘制采用的渲染管线。|确认颜色目标、深度模板、样本数和只读约束均与 pass 匹配。
.setIndexBuffer|绑定含 INDEX 用途的缓冲及索引编码、字节起点和范围。|起点按索引宽度对齐，uint16 为 2 字节，uint32 为 4 字节。
.setVertexBuffer|把 VERTEX 缓冲一段绑定到指定输入槽，null 可解除绑定。|字节起点按 4 对齐。网格与实例数据可分槽，每批只替换实例区间。
.draw|直接按顶点数、实例数和起始编号绘制，不经索引流。|全屏后处理可用 vertex_index 生成三角形，调用 draw(3)。
.drawIndexed|按索引数和实例数绘制，并可指定首索引、带符号的基础顶点及首实例。|同款赛道护栏共享索引几何，以不同实例数据一次绘制。
.drawIndirect|从 INDIRECT 缓冲连续读取四个 u32，依次为顶点数、实例数、首顶点和首实例。|起点按 4 字节对齐，至少留 16 字节。非零首实例需 indirect-first-instance。
.drawIndexedIndirect|读取索引数、实例数、首索引、带符号基础顶点和首实例五个 32 位字段。|起点按 4 字节对齐，至少留 20 字节并绑定索引缓冲。非零首实例需 indirect-first-instance。
`);
rows(`
#渲染附件与渲染包
GPURenderPassDescriptor|指定渲染 pass 的附件、查询和绘制次数上限。|颜色与深度目标必须具有兼容的渲染尺寸和样本数。
.colorAttachments|按输出槽位指定颜色附件，允许用 null 跳过位置。|纯深度 pass 可传空数组并提供深度附件。所有颜色目标还受总字节上限约束。
.depthStencilAttachment|可选的深度或模板附件，包含加载、保存与只读策略。|复用预先生成的深度时采用只读配置并禁用管线深度写入。
.occlusionQuerySet|本 pass 的遮挡查询池。|需要遮挡统计时传入 occlusion 类型，再按查询槽成对开始与结束。
.timestampWrites|渲染 pass 边界上的时间戳写入设置。|需 timestamp-query。可单独测量主画面、阴影与后处理。
.maxDrawCount|允许的最大绘制命令数，包含执行渲染包中的绘制。|给复杂赛道设置合理上限，计数按绘制命令而非三角形或实例。
GPURenderPassColorAttachment|指定一个颜色输出的目标、初始值、解析及保存策略。|无须旧内容时使用 clear，后续需要读取结果则使用 store。
.view|输出到的可渲染纹理或视图。|目标需 RENDER_ATTACHMENT，用视图可精确指定 mip 与数组层。
.depthSlice|三维颜色视图中接收渲染的深度切片。|三维视图必须给出且不越界，其他维度必须省略。
.resolveTarget|保存多样本解析结果的单样本目标。|源为多采样，目标与源格式和渲染尺寸相同，且格式支持解析。
.clearValue|loadOp 为 clear 时的初始颜色，省略则为透明黑。|按实际目标数值类型提供可转换的四个分量。
.loadOp|开始时载入旧颜色或填入清除值。|首次完整绘制可用 clear，叠加 UI 并保留场景时用 load。
.storeOp|结束时保存或丢弃本颜色附件的结果。|若只需已解析图像，多采样主附件可 discard。
GPURenderPassDepthStencilAttachment|为深度和模板方面分别控制清除、加载、保存和只读访问。|可在同一纹理上为两个方面选择不同策略。
.view|实际深度模板纹理或可渲染视图。|与管线格式匹配，尺寸、样本数与其他主附件一致。
.depthClearValue|清深度时必填的 [0,1] 数值。|普通深度常用 1，反向深度常用 0，须与投影和比较函数一起设置。
.depthLoadOp|开始时深度的加载方式。|存在可写深度时必须设置，深度只读或缺失时省略。
.depthStoreOp|结束时深度的保存方式。|后续软粒子需读取深度时选 store，深度只读或缺失时省略。
.depthReadOnly|将深度方面标记为只读。|只读时不传深度加载和保存操作，所用管线也不能写深度。
.stencilClearValue|清模板时使用的初始整数。|通常清为零，非零值分配给车窗、驾驶舱和交互区域。
.stencilLoadOp|开始时模板的加载方式。|存在可写模板时必须设置，只读或缺失时省略。
.stencilStoreOp|结束时模板的保存方式。|后续 pass 要复用窗口遮罩时选 store，只读或缺失时省略。
.stencilReadOnly|将模板方面标记为只读。|只读时不设置模板加载和保存操作，并确保所用管线不写模板。
GPULoadOp|决定 pass 如何取得附件初始内容。|初始内容无用时通常优先清除，尤其在分块渲染设备上。
.load|保留并载入之前的内容。|多次 pass 合成车内 UI 时保留主场景，临时附件不能用。
.clear|用指定值初始化附件。|无需旧内容时可减少读取带宽。临时附件必须使用。
GPUStoreOp|决定 pass 结束后是否保留附件内容。|依据下一次真实读取选择，避免无用写回。
.store|保存渲染结果供后续操作访问。|主画面、后视镜或之后要采样的阴影图使用此项。
.discard|不保留此附件的渲染结果。|适合一次性深度或已另行解析的多样本颜色附件，后续不可依赖原结果。
GPURenderPassLayout|用颜色格式、深度模板格式与样本数描述渲染目标兼容性。|渲染包需要匹配执行它的 pass 布局。
.colorFormats|按位置指定颜色格式，可包含空槽。|与实际颜色附件逐槽匹配，处理仅深度的包时传空序列。
.depthStencilFormat|需要匹配的深度模板格式。|不同阴影格式或有无模板通常要分别录制兼容的包。
.sampleCount|布局中主附件的样本数。|不能把四倍多采样包直接用于单采样 pass。
GPURenderBundle|可重复执行的一组已录制渲染命令。|固定赛道几何可减少每帧 JS 编码成本，GPU 仍会执行其中的绘制。
GPURenderBundleDescriptor|完成渲染包时的标签描述符。|按赛道分段命名，以便录帧查看包内绘制。
GPURenderBundleEncoder|只记录可复用绘制及相关状态的编码器，布局在创建时确定。|可按看台、围栏分区预录。缓冲内容可更新，绑定对象或绘制参数变化通常需要重新录制。
.finish|结束录制并返回可复用的渲染包。|在兼容的渲染 pass 内通过 executeBundles 执行。
GPURenderBundleEncoderDescriptor|在渲染布局基础上规定包内深度与模板只读承诺。|按目标格式与样本数缓存不同包。
.depthReadOnly|声明包内绘制不会修改深度。|要在深度只读的 pass 中执行时需为 true，并保持包内管线禁写深度。
.stencilReadOnly|声明包内绘制不会修改模板。|只读模板 pass 需使用符合该约定的渲染包。
#性能查询
GPUQuerySet|同一类型的 GPU 查询结果槽集合，结果经解析后写到缓冲。|使用多帧轮换回读，避免当前帧等待统计数据。
.destroy|销毁查询集合。|切换场景或关闭分析工具时释放，不再提交引用该集合的新命令。
.type|集合内所有槽位的查询种类。|时间戳与遮挡查询应分别创建集合。
.count|可使用的查询槽位数量。|分配索引时严格小于 count，每个解析结果占 8 字节。
GPUQuerySetDescriptor|创建查询集合时指定种类和槽位数。|根据每帧测量的 pass 及环形回读策略预留槽。
.type|选择 occlusion 或 timestamp。|时间戳需先启用 timestamp-query。
.count|创建的槽位数，规范上限为 4096。|每个 pass 测首尾通常占用两个槽。
GPUQueryType|查询集合的结果语义。|解析后可按 64 位无符号整数读取。
.occlusion|查询一段绘制中是否有样本通过所有逐片元测试。|零表示无样本通过，非零表示可见。用作延迟可见性提示，避免依赖精确像素数。
.timestamp|记录 GPU 队列时间线上的纳秒时间戳，精度会受隐私策略限制。|需要 timestamp-query。先以 BigInt 求差再转为毫秒，多帧汇总以降低抖动。
`);
for(const [kind,zh] of [['Render','渲染'],['Compute','计算']]) {
  rows('GPU'+kind+'PassTimestampWrites|指定'+zh+' pass 的首尾时间戳槽位。|至少指定一个边界，两个索引须不同且都小于查询槽数。\n'+
    '.querySet|用于测量'+zh+' pass 的时间戳查询集合。|需要 timestamp-query 功能，集合类型必须为 timestamp。\n'+
    '.beginningOfPassWriteIndex|记录'+zh+' pass 开始时间的槽位。|可为第 i 个测量区间使用 2 × i 号槽。\n'+
    '.endOfPassWriteIndex|记录'+zh+' pass 结束时间的槽位。|可用 2 × i + 1 号槽，解析后用结束时间减去开始时间。');
}
rows(`
#画布与呈现
GPUCanvasContext|将 WebGPU 渲染结果接到 HTML 画布或离屏画布的上下文。|用 canvas.getContext('webgpu') 获取并处理 null，配置后再取当前帧纹理。
.canvas|与此上下文关联的 HTMLCanvasElement 或 OffscreenCanvas。|通过画布实际像素宽高管理绘图尺寸，CSS 尺寸只影响页面布局。
.configure|指定设备、画布纹理格式、用途和显示参数，替换旧绘图缓冲。|初始化或更换设备和格式时调用。每帧重新配置会使旧当前纹理失效。
.unconfigure|解除设备与画布的配置并使当前纹理失效。|暂停或释放渲染器时使用，恢复前重新 configure。
.getConfiguration|取得当前配置的副本，未配置时返回 null。|可核对显示格式和色调映射选项，修改副本不会直接改变上下文。
.getCurrentTexture|返回当前可绘制纹理，未配置会抛出 InvalidStateError。|每帧在提交绘制的同一任务内取得并创建视图，避免跨帧缓存会过期的纹理。
GPUCanvasConfiguration|规定画布当前纹理的设备、格式、用途和显示合成方式。|主视图优先使用平台推荐格式，HDR 还需要显示链支持。
.device|画布纹理所属的逻辑设备。|设备丢失恢复时改用新设备重新配置。
.format|画布纹理格式，可选 rgba8unorm、bgra8unorm 或 rgba16float。|SDR 优先用 getPreferredCanvasFormat()，HDR 路径可评估 rgba16float。
.usage|画布纹理用途。显式赋值会覆盖默认值。|若要渲染又截图，须同时包含 RENDER_ATTACHMENT 和 COPY_SRC。不能包含 TRANSIENT_ATTACHMENT。
.viewFormats|允许额外创建的兼容视图格式。|借助 sRGB 视图做输出转换时检查设备能力，避免多次编码。
.colorSpace|画布显示时解释颜色值的颜色空间。|按显示环境选择 srgb 或 display-p3，并使最终着色器输出与其一致。
.toneMapping|画布显示时使用的色调映射参数，由 HTML 画布规范定义。|扩展动态范围需核对浏览器实现与显示设备，保留标准动态范围输出。
.alphaMode|画布内容参与显示或图像复制时的透明度语义。|不透明游戏视口可用 opaque，页面叠加时采用匹配的预乘结果。
GPUCanvasAlphaMode|决定画布与网页合成的透明度方式。|这是画布呈现配置，管线内部混合状态独立设置。
.opaque|把呈现内容视为不透明，忽略纹理中透明度对页面合成的影响。|适合完整覆盖背景的赛车主画面。
.premultiplied|画布颜色按已经乘过透明度的 RGB 与背景合成。|透明仪表层需输出匹配的预乘颜色，避免边缘色晕。
#异常与设备恢复
GPUDeviceLostInfo|设备丢失时返回的原因与实现消息。|先停止旧帧循环，再根据是否主动销毁决定重建。
.reason|适合程序判断的丢失原因。|主动销毁一般无需恢复，意外丢失可重试并限制重试频率。
.message|供人阅读的设备丢失详情。|记录到测试日志，不解析特定厂商的字符串做流程控制。
GPUDeviceLostReason|设备失效的原因分类。|由 device.lost 的兑现结果读取。
.unknown|非明确主动销毁的丢失原因。|重新请求适配器、设备和资源，失败时采用备用显示路径。
.destroyed|应用显式销毁设备。|退出游戏或卸载渲染器时通常无需自动重建。
GPUError|设备产生的验证、内存或内部错误的公共基类。|用错误作用域和 uncapturederror 处理，异步管线创建的拒绝另行捕获。
.message|错误的实现相关说明。|连同对象标签、资源描述和帧序号记录，避免只依赖错误措辞。
GPUValidationError|API 参数、对象状态或资源兼容性违反验证规则。|检查错误指出的布局、偏移、格式及编码顺序，避免继续提交无效对象。
.constructor|用说明字符串构造验证错误对象。|可用于测试错误界面，手工构造不会触发设备验证。
GPUOutOfMemoryError|设备无法完成所需的资源分配。|降低反射和阴影分辨率，释放闲置目标，避免立即反复申请同样的大资源。
.constructor|用说明字符串构造内存不足错误对象。|可模拟资源分配失败，测试降级策略。
GPUInternalError|实现内部出现错误。|记录复现路径，尝试精简管线。设备是否失效另看 device.lost。
.constructor|用说明字符串构造内部错误对象。|可测试诊断逻辑，不会改变实际设备状态。
GPUErrorFilter|定义 pushErrorScope 捕获哪一类设备错误。|按需要嵌套作用域，后进先出弹出并等待结果。
.validation|捕获参数、资源或状态验证错误。|用于定位新材质绑定和渲染附件不兼容。
.out-of-memory|捕获分配内存失败的错误。|创建高分辨率反射或超大纹理时可触发降级策略。
.internal|捕获实现内部错误。|用于隔离驱动或浏览器异常，结合设备丢失信号处理。
GPUUncapturedErrorEvent|设备发出的未被作用域捕获的错误事件。|通过 device.addEventListener('uncapturederror', handler) 统一记录。
.constructor|以事件类型和含 GPUError 的字典创建事件。|可在测试中合成错误事件，真实错误由设备派发。
.error|对应的 GPUError 对象。|按错误子类决定修正输入、降低画质或记录实现异常。
GPUUncapturedErrorEventInit|构造未捕获错误事件所需的初始化字典。|构造测试事件时传入具体 GPUError 实例。
.error|事件携带的错误对象。|可传入模拟验证错误以测试日志格式。
GPUPipelineError|异步管线创建失败时使用的 DOMException 子类。|捕获 createRenderPipelineAsync 或 createComputePipelineAsync 的拒绝，按原因处理。
.constructor|按消息和原因字典构建管线异常。|可为预编译测试构造具有指定 reason 的异常。
.reason|区分验证失败和实现内部失败。|先修正可复现的资源布局错误，内部错误可记录并切换备用材质。
GPUPipelineErrorInit|创建管线异常时的初始化参数。|构造时必须指定合法的 reason。
.reason|管线创建错误的原因枚举。|选择 validation 或 internal，便于统一处理。
GPUPipelineErrorReason|异步管线创建异常的分类。|比根据浏览器消息文本判断更稳定。
.validation|管线描述、着色器或资源布局未通过验证。|核对输出位置、样本数、混合格式及布局匹配。
.internal|管线因实现内部问题未能建立。|记录最小复现内容，失败时可改用较简单的渲染变体。
`);
rows(`
#类型与坐标
GPUBufferUsageFlags|组合 GPUBufferUsage 常量的无符号 32 位掩码。|按需组合顶点、索引、存储、复制等标志，注意映射用途的互斥条件。
GPUMapModeFlags|申请映射时的 32 位模式值。|每次只能选 READ 或 WRITE 中的一项。
GPUTextureUsageFlags|组合 GPUTextureUsage 的无符号 32 位掩码。|检查格式和维度允许这些用途，视图用途须受底层纹理约束。
GPUShaderStageFlags|声明可见着色阶段的 32 位掩码。|通过按位或选取 VERTEX、FRAGMENT 和 COMPUTE 的所需组合。
GPUColorWriteFlags|描述颜色写入通道的 32 位掩码。|只使用 GPUColorWrite 定义的低四位，零表示完全禁写颜色。
GPUBindingResource|允许出现在绑定条目中的资源类型联合。|缓冲可绑定全部或指定范围，纹理可用默认或显式视图。实际资源需与布局类型匹配。
GPUPipelineConstantValue|传入 WGSL override 的有限数值，经目标类型转换。|按入口约定给 bool、i32、u32、f32 或已启用的 f16 提供可表示值。
GPUCopyExternalImageSource|外部复制支持的浏览器图像源联合类型。|可用 ImageBitmap、ImageData、图片、视频、VideoFrame 或常规及离屏画布，注意图像可访问性。
GPUBufferDynamicOffset|setBindGroup 叠加到静态缓冲起点的无符号 32 位字节偏移。|按绑定类别对齐，偏移后整个绑定区间必须仍在缓冲范围内。
GPUStencilValue|无符号 32 位模板参考值、清除值或掩码。|有效位数受模板格式限制，常用 stencil8 仅有 8 位。
GPUSampleMask|无符号 32 位多采样覆盖掩码。|每个位对应一个样本，实际只处理样本数覆盖的位。
GPUDepthBias|带符号 32 位常量深度偏移参数。|结合深度格式和比较方向微调阴影偏移，避免把它当作固定的世界长度。
GPUSize64|用于缓冲容量、范围或偏移等输入的无符号 64 位整数类型。|JavaScript Number 超出安全整数范围会丢精度，实际还受设备限额控制。
GPUIntegerCoordinate|纹理尺寸、偏移及像素坐标使用的无符号 32 位整数输入。|避免传入负数，按实际物理像素计算裁剪区域。
GPUIndex32|表示绑定、位置或输入槽索引的无符号 32 位整数。|编号须满足对应设备上限，不能由类型宽度推断可用槽数。
GPUSize32|用于计数、长度和工作组等参数的无符号 32 位整数。|以接口要求的单位为准，分别区分字节、索引和工作组。
GPUSignedOffset32|带符号 32 位偏移量。|drawIndexed 的 baseVertex 可为负，仍需保证数据访问有效。
GPUSize64Out|浏览器返回的无符号 64 位大小。|读取 buffer.size 得到字节数，JavaScript 中使用 Number 表示。
GPUIntegerCoordinateOut|浏览器返回的无符号 32 位尺寸或坐标。|例如读取纹理宽高、数组层数及 mip 数。
GPUSize32Out|浏览器返回的无符号 32 位计数。|例如查询槽数或多样本纹理的样本数。
GPUFlagsConstant|描述位标志常量和用途属性的无符号 32 位值。|用按位与测试特定位，多个用途并存时避免直接比较整个掩码。
GPUColor|四个有限数值组成的序列，或具名 RGBA 字典。|数组要恰好四项，用于设置清除颜色和混合常量。实际范围取决于目标格式。
GPUColorDict|用 r、g、b、a 表达颜色及透明度。|所有分量必填，例如不透明黑可传 {r:0,g:0,b:0,a:1}。
.r|红色分量。|用作清除色时按目标格式转换。
.g|绿色分量。|设置混合常量时可独立控制绿色通道。
.b|蓝色分量。|即使底层格式为 BGRA，字典仍使用 b 表示蓝色。
.a|透明度分量。|透明画布清除常用 0，不透明背景常用 1。
GPUOrigin2D|最多两个整数的序列，或具有 x 和 y 的起点字典，缺少的坐标为 0。|用于外部图片裁剪，例如 [128,64]。
GPUOrigin2DDict|以命名字段指定外部图像中的二维起点。|和拷贝范围一起确定源矩形。
.x|相对图像起点的横向偏移。|从车队标识图集中选取起始列。
.y|相对图像起点的纵向偏移。|按源图像坐标确定起始行，再按需翻转。
GPUOrigin3D|最多三个非负整数的序列或具名起点字典，缺项默认为 0。|纹理数组第三项为首层，例如 [0,0,3] 从第四层开始。
GPUOrigin3DDict|指定纹理拷贝开始的横纵坐标与深度或层号。|块压缩纹理需按块对齐横纵起点。
.x|横向纹素偏移。|局部更新贴花时从指定列开始。
.y|纵向纹素偏移。|复制某个 mip 时核对该级的实际高度。
.z|三维纹理的深度偏移或二维数组起始层。|更新第六个立方体面时，单个立方体可取 5。
GPUExtent3D|由一到三个无符号整数或尺寸字典表示的宽、高及深度或层数，省略后两项默认为 1。|二维贴图可写 [width,height]，六面反射图可写 [size,size,6]。
GPUExtent3DDict|以具名字段定义纹理分配尺寸和拷贝范围。|尺寸表示长度，起点另由 origin 指定。
.width|沿 x 轴的纹素数量。|创建时不得为零，拷贝时与起点一起满足边界条件。
.height|沿 y 轴的纹素数量。|一维纹理保持 1，二维和三维纹理依实际尺寸填写。
.depthOrArrayLayers|三维深度或二维数组的层数。|多层贴图和批量上传时与 rowsPerImage、目标起始层协调。
`);
const out=[];
const categoryOrder=[...new Set(Array.from(notes.values(),n=>n.group))];
function put(name,n,extra='',linkKey=name,ownerKey=linkKey.split('.')[0]) {
  const section = defs.get(linkKey) || defs.get(linkKey.replace(/^GPUSupportedLimits\./,'supported limits.')) || defs.get(ownerKey) || defs.get(ownerKey+'Flags') || 'idl-index';
  out.push({group:n.group,name,description:n.desc+extra,usage:n.usage,source:base+'#'+section});
}
function signature(m,method){
  const params = m.args.map(args=>args.split(/,\s*/).filter(Boolean).map(p=>{
    const [raw,def]=p.split(/\s*=\s*/);
    const value=raw.trim().split(' ').at(-1);
    return value+(def!==undefined?'='+def:raw.startsWith('optional ')?'?':'');
  }).join(', '));
  const result=m.type&&m.type!=='undefined'?' → '+m.type:'';
  return ' '+params.map(args=>method+'('+args+')').join(' 或 ')+result+'。';
}
const collectionMethods={
  size:['返回只读集合中当前字符串的数量。','用于诊断摘要。判断具体能力请直接调用 has()。'],
  'has()':['判断给定名称是否在当前集合中。','参数为字符串。未知名称返回 false，适合探测较新的功能。'],
  'values()':['迭代集合内的功能名称。','可用 Array.from() 收集可见功能，勿依赖特定枚举顺序。'],
  'keys()':['迭代集合的键，键和值都是功能名。','需要列出所有可用名称时也可用 values()。'],
  'entries()':['迭代由同一功能名组成的 [名称, 名称] 对。','可接入要求键值对迭代器的展示逻辑。'],
  'forEach()':['对集合每个名称调用回调，参数依次为值、同名键和集合。','可填充调试面板，集合本身不能用 add 或 delete 修改。'],
  '[Symbol.iterator]()':['按集合顺序逐项产生功能名称。','可直接用 for...of 或展开语法遍历只读集合。']
};
const labels={'interface':'接口','interface mixin':'共享接口','dictionary':'字典',enum:'枚举',namespace:'常量组',typedef:'类型别名'};
for(const [name,object] of types){
  const n=notes.get(name);
  const extra=object.parent?' 继承 '+object.parent+'。':object.type?' 底层类型为 '+object.type+'。':object.kind==='enum'?' 本版共 '+object.members.size+' 个值。':'';
  const direct={...n,desc:'【'+labels[object.kind]+'】'+n.desc};
  put(name,direct,extra);
  if(object.setlike){
    for(const [op,[desc,usage]] of Object.entries(collectionMethods)){
      put(name+'.'+op,{group:n.group,desc,usage},'',name);
    }
  }
  // Dictionary and error subclasses expose inherited fields, including layout and module.
  // Keep the URL on the declaring type and exclude external HTML/DOM members.
  for(let ancestor=types.get(object.parent);ancestor;ancestor=types.get(ancestor.parent)){
    for(const [field,m] of ancestor.members){
      if(m.kind==='method'||object.members.has(field)) continue;
      const original=ancestor.name+'.'+field;
      const detail=notes.get(original);
      const required=m.kind==='dictionary'?(m.required?'必填，':'可选，'):'';
      const extra=' 继承自 '+ancestor.name+'，'+required+'类型为 '+m.type+(m.value!==undefined?'，默认值为 '+m.value:'')+'。';
      put(name+'.'+field,{...detail,group:n.group},extra,original);
    }
  }
  for(const [item,m] of object.members){
    const key=name+'.'+item;
    const detail=notes.get(key);
    const isMethod=m.kind==='method';
    const suffix=isMethod?'()':'';
    let extra='';
    if(isMethod) extra=signature(m,item==='constructor'?'new '+name:item);
    else if(m.kind==='dictionary') extra=' '+(m.required?'必填':'可选')+'，类型为 '+m.type+(m.value!==undefined?'，默认值为 '+m.value:'')+'。';
    else if(m.kind==='namespace') extra=' 位值为 '+m.value+'。';
    else if(m.kind==='enum'&&name==='GPUFeatureName') extra=' 见第 25.'+([...object.members.keys()].indexOf(item)+1)+' 节。';
    else if(m.kind!=='enum'&&name!=='GPUSupportedLimits') extra=' 类型为 '+m.type+'。';
    put(key+suffix,detail,extra,key);
    // Mixins have no JS constructors. Show the callable receiver(s) for search and code navigation.
    if(object.kind==='interface mixin'){
      const hosts=name==='NavigatorGPU'?['Navigator','WorkerNavigator']:[...types.values()].filter(t=>t.includes.includes(name)).map(t=>t.name);
      for(const host of hosts) {
        put(host+'.'+item+suffix,{...detail,group:notes.get(host)?.group||detail.group},extra+' 由 '+name+' 提供。',key);
      }
    }
  }
}
out.sort((a,b)=>categoryOrder.indexOf(a.group)-categoryOrder.indexOf(b.group));
fs.writeFileSync(path.join(__dirname,'guide-webgpu.json'), JSON.stringify(out,null,2)+'\n');
