// The isolated lab uses actual off-screen results, not feature flags or the
// absence of a validation error. It never borrows or destroys the race device.
import {names,capabilities,requested,compressedFamilies,type Feature} from './gpu-catalog.ts'
export {names}

const vertex=`@vertex fn vs(@builtin(vertex_index) i:u32,@builtin(instance_index) instance:u32)->@builtin(position) vec4f {
  let p=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
  return vec4f(p[i%3u],.5,1.);
}`
const fragment='@fragment fn fs()->@location(0) vec4f {return vec4f(.25,.5,1.,1.);}'
const output='@group(0) @binding(0) var<storage,read_write> result:array<u32>;'
const main='@compute @workgroup_size(64) fn main(@builtin(local_invocation_index) i:u32){'
const stride=256,pixelBytes=4*stride
function match(actual:number,expected:number,tolerance=0){
  if(!Number.isFinite(actual)||Math.abs(actual-expected)>tolerance)throw Error('回读值 '+actual+'，期望 '+expected)
}
function confirm(values:ArrayLike<number>,expected:number[],tolerance=0){
  expected.forEach((value,i)=>match(values[i],value,tolerance))
}
function sampleColor(pixel:Uint8Array,green:boolean){
  // ETC2 individual mode has a minimum +2 modifier. Decoders may round
  // intermediate components by 1 LSB, so allow 3 out of 255.
  confirm(pixel,green?[0,255,0,255]:[255,0,0,255],3)
}
function compressedBlock(family:string,green:boolean){
  if(family==='bc')return Uint8Array.of(green?224:0,green?7:248,0,0,0,0,0,0)
  if(family==='etc2')return Uint8Array.of(green?0:255,green?255:0,0,0,0,0,0,0)
  // ASTC LDR void-extent block. The final eight bytes contain RGBA16.
  const block=new Uint8Array(16).fill(255)
  block[0]=252;block[1]=253;block.fill(0,8,14);block.fill(255,green?10:8,green?12:10)
  return block
}

type Read=(data:ArrayBuffer)=>string
type ShaderSource={stage:'vertex'|'fragment'|'compute',module:GPUShaderModule}
const errorText=(error:unknown)=>String((error as Error)?.message??error).trim()
async function buildPipeline<T>(operation:()=>Promise<T>,shaders:ShaderSource[]):Promise<T>{
  try{return await operation()}catch(error){
    try{
      const reports=await within(Promise.all(shaders.map(async({module,stage})=>{
        try{
          const messages=(await module.getCompilationInfo()).messages
          return messages.filter(m=>m.type==='error').slice(0,2).map(m=>{
            const at=m.lineNum>0?' 第 '+m.lineNum+' 行'+(m.linePos>0?'第 '+m.linePos+' 列':''):''
            return stage+at+' · '+m.message.replace(/\s+/g,' ').trim().slice(0,150)
          })
        }catch{return []}
      })),300)
      const details=reports.flat().slice(0,2)
      if(details.length)throw new ShaderDiagnostic('WGSL · '+details.join(' / '),error)
    }catch(diagnostic){if(diagnostic instanceof ShaderDiagnostic)throw diagnostic}
    throw error
  }
}
class ShaderDiagnostic extends Error {
  constructor(message:string,cause:unknown){super(message,{cause})}
}
async function exercise(d:GPUDevice,name:Feature):Promise<string>{
  const owned:Array<{destroy():void}>=[]
  const keep=<T extends {destroy():void}>(item:T):T=>{owned.push(item);return item}
  const texture=(format:GPUTextureFormat,usage:number,size=[4,4,1],dimension:GPUTextureDimension='2d',viewFormats:GPUTextureFormat[]=[])=>
    keep(d.createTexture({label:name,size,format,dimension,usage,viewFormats}))
  const buffer=(size:number,usage:GPUBufferUsageFlags)=>keep(d.createBuffer({label:name,size,usage}))
  const module=(code:string)=>d.createShaderModule({label:name,code})
  d.pushErrorScope('validation');d.pushErrorScope('out-of-memory');d.pushErrorScope('internal')
  let failed=false
  try{
    const encoder=d.createCommandEncoder({label:name})
    // Each row in a texture-to-buffer copy is aligned to 256 bytes. The last
    // sixteen bytes of the staging buffer are reserved for two timestamps.
    const staging=buffer(pixelBytes+16,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST)
    function readTexture(target:GPUTexture,width=4,height=4){
      encoder.copyTextureToBuffer({texture:target},{buffer:staging,bytesPerRow:stride},[width,height])
    }
    async function compute(src:string,resources:GPUBindingResource[],out?:GPUBuffer){
      const shader=module(src)
      const pipeline=await buildPipeline(()=>d.createComputePipelineAsync({label:name,layout:'auto',compute:{module:shader,entryPoint:'main'}}),[{stage:'compute',module:shader}])
      const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:resources.map((resource,binding)=>({binding,resource}))})
      const pass=encoder.beginComputePass({label:name})
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(1);pass.end()
      if(out)encoder.copyBufferToBuffer(out,0,staging,0,out.size)
    }
    const storage=(size=256)=>buffer(size,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST)
    async function render():Promise<Read>{
      const format:GPUTextureFormat=name==='float32-blendable'?'rgba32float':name==='rg11b10ufloat-renderable'?'rg11b10ufloat':
        name==='texture-formats-tier1'?'rgba16unorm':name==='core-features-and-limits'?'rgba8unorm-srgb':'rgba8unorm'
      const surface=texture(format==='rgba8unorm-srgb'?'rgba8unorm':format,GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC,
        [4,4,1],'2d',format==='rgba8unorm-srgb'?[format]:[])
      const target:GPUColorTargetState={format}
      const clearValue:GPUColor=[0,0,0,1]
      const desc:GPURenderPassDescriptor={label:name,colorAttachments:[{view:surface.createView({format}),loadOp:'clear',storeOp:'store',clearValue}]}
      let vs=vertex,fs=fragment,title='离屏绘制'
      switch(name){
        case 'core-features-and-limits':title='同一纹理的线性与 sRGB 格式视图';break
        case 'depth-clip-control':
          title='远裁剪面外三角形';vs=vs.replace('.5,1.','1.5,1.');break
        case 'depth32float-stencil8':title='深度与模板两次比对';break
        case 'indirect-first-instance':
          title='间接绘制实例 7';vs=vs.replace('p[i%3u]','p[i%3u]+select(vec2f(8.),vec2f(0.),instance==7u)');break
        case 'clip-distances':
          title='裁剪半幅画面';vs=`enable clip_distances;
            struct Out {@builtin(position) p:vec4f,@builtin(clip_distances) plane:array<f32,1>}
            @vertex fn vs(@builtin(vertex_index) i:u32)->Out {
              let x=select(-1.,3.,i==1u);
              return Out(vec4f(x,select(-1.,3.,i==2u),0.,1.),array<f32,1>(x));
            }`;break
        case 'primitive-index':
          title='按三角形编号着色';fs=`enable primitive_index;
            @fragment fn fs(@builtin(primitive_index) n:u32,@builtin(position) p:vec4f)->@location(0) vec4f {
              if((n==0u)!=(p.x<2.)){discard;}
              return vec4f(f32(n),.5,1.,1.);
            }`;break
        case 'dual-source-blending':
          title='双源通道混合';fs=`enable dual_source_blending;
            struct Out {@location(0) @blend_src(0) a:vec4f,@location(0) @blend_src(1) b:vec4f}
            @fragment fn fs()->Out {return Out(vec4f(.5,.25,.75,1.),vec4f(.25,1.,.5,1.));}`
          target.blend={color:{srcFactor:'src1',dstFactor:'one'},alpha:{}};break
        case 'float32-blendable':
          title='32 位浮点叠加';target.blend={color:{srcFactor:'one',dstFactor:'one'},alpha:{}};break
        case 'rg11b10ufloat-renderable':title='紧凑 HDR 浮点写入';break
        case 'texture-formats-tier1':title='16 位归一化颜色写入';break
      }
      const vertexModule=module(vs),fragmentModule=module(fs)
      const state:GPURenderPipelineDescriptor={label:name,layout:'auto',vertex:{module:vertexModule,entryPoint:'vs'},
        fragment:{module:fragmentModule,entryPoint:'fs',targets:[target]}}
      const pipelineFor=(descriptor:GPURenderPipelineDescriptor)=>buildPipeline(()=>d.createRenderPipelineAsync(descriptor),
        [{stage:'vertex',module:vertexModule},{stage:'fragment',module:fragmentModule}])
      if(name==='depth-clip-control')state.primitive={unclippedDepth:true}
      let seed:GPURenderPipeline|undefined
      if(name==='depth32float-stencil8'){
        const format='depth32float-stencil8'
        const replace:GPUStencilFaceState={passOp:'replace'},compare:GPUStencilFaceState={compare:'equal'}
        desc.depthStencilAttachment={view:texture(format,GPUTextureUsage.RENDER_ATTACHMENT).createView(),
          depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1,stencilLoadOp:'clear',stencilStoreOp:'store',stencilClearValue:0}
        seed=await pipelineFor({...state,fragment:{...state.fragment!,targets:[{...target,writeMask:0}]},
          depthStencil:{format,depthWriteEnabled:true,depthCompare:'less',stencilFront:replace,stencilBack:replace}})
        state.depthStencil={format,depthWriteEnabled:false,depthCompare:'equal',stencilFront:compare,stencilBack:compare}
      }
      let query:GPUQuerySet|undefined
      if(name==='timestamp-query'){
        query=keep(d.createQuerySet({type:'timestamp',count:2}))
        desc.timestampWrites={querySet:query,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1}
      }
      const pipeline=await pipelineFor(state)
      const pass=encoder.beginRenderPass(desc)
      if(seed){pass.setStencilReference(91);pass.setPipeline(seed);pass.draw(3)}
      pass.setPipeline(pipeline)
      if(name==='indirect-first-instance'){
        const args=buffer(16,GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST)
        d.queue.writeBuffer(args,0,new Uint32Array([3,1,0,7]));pass.drawIndirect(args,0)
      }else pass.draw(name==='primitive-index'?6:3,name==='float32-blendable'?2:1)
      pass.end()
      if(query){
        const times=buffer(16,GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC)
        encoder.resolveQuerySet(query,0,2,times,0)
        encoder.copyBufferToBuffer(times,0,staging,pixelBytes,16)
      }
      readTexture(surface)
      return data=>{
        for(let y=0;y<4;y++)for(let x=0;x<4;x++){
          const row=y*stride
          if(format==='rgba32float')confirm(new Float32Array(data,row+x*16,4),[.5,1,2,1],1e-6)
          else if(format==='rgba16unorm')confirm(new Uint16Array(data,row+x*8,4),[16384,32768,65535,65535],1)
          else if(format==='rg11b10ufloat'){
            // R11 G11 B10 have 6, 6, 5 mantissa bits and biased exponents.
            const packed=new Uint32Array(data,row+x*4,1)[0]
            confirm([packed&2047,(packed>>>11)&2047,packed>>>22],[13<<6,14<<6,15<<5])
          }else{
            const pixel=new Uint8Array(data,row+x*4,4)
            const expected=name==='core-features-and-limits'?[137,188,255,255]:name==='dual-source-blending'?[32,64,96,255]:
              name==='clip-distances'&&x<2?[0,0,0,255]:name==='primitive-index'?[x<2?0:255,128,255,255]:[64,128,255,255]
            confirm(pixel,expected,2)
          }
        }
        if(query){
          const [first,last]=new BigUint64Array(data,pixelBytes,2)
          if(last<first||last===0n)throw Error('时间戳无效或被设备重置')
          return first===last?'时间戳相同，低于计时精度':'离屏通道 '+(Number(last-first)/1e6).toFixed(3)+' ms'
        }
        return title+' · 16 像素'
      }
    }
    async function compressed():Promise<Read>{
      const family=name==='texture-compression-unaligned'?compressedFamilies.find(k=>d.features.has(k as GPUFeatureName))?.slice(20):name.slice(20).split('-')[0]
      if(!family)throw Error('缺少可用的压缩格式族')
      const format:GPUTextureFormat=family==='bc'?'bc1-rgba-unorm':family==='astc'?'astc-4x4-unorm':'etc2-rgb8unorm'
      const volume=name.endsWith('sliced-3d'),layers=volume?2:1,edge=name.endsWith('unaligned')?7:8
      const dest=texture(format,GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST,[edge,edge,layers],volume?'3d':'2d')
      const block=compressedBlock(family,false),other=compressedBlock(family,true),bytesPerRow=block.length*2
      const source=new Uint8Array(bytesPerRow*2*layers)
      // Distinguish the last (possibly partial) block and the second slice.
      for(let i=0;i<layers*4;i++)source.set(i===3||i===4?other:block,i*block.length)
      d.queue.writeTexture({texture:dest},source,{bytesPerRow,rowsPerImage:2},[8,8,layers])
      // Draw the actual corner texels, including the last partial block and
      // both depth slices, through the same sampling path as the race.
      const surface=texture('rgba8unorm',GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC,[2*layers,1,1])
      const vs=module(vertex),fs=module(`
        @group(0) @binding(0) var t:texture_${volume?'3d':'2d'}<f32>;
        @group(0) @binding(1) var point:sampler;
        @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
          let i=u32(p.x);
          let xy=vec2f((f32((i&1u)*${edge-1}u)+0.5)/${edge}.0);
          return textureSampleLevel(t,point,${volume?'vec3f(xy,(f32(i/2u)+0.5)/2.0)':'xy'},0.0);
        }`)
      const pipeline=await buildPipeline(()=>d.createRenderPipelineAsync({label:name,layout:'auto',vertex:{module:vs,entryPoint:'vs'},
        fragment:{module:fs,entryPoint:'fs',targets:[{format:'rgba8unorm'}]}}),[{stage:'vertex',module:vs},{stage:'fragment',module:fs}])
      const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:dest.createView()},{binding:1,resource:d.createSampler()}]})
      const pass=encoder.beginRenderPass({label:name,colorAttachments:[{view:surface.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end()
      readTexture(surface,2*layers,1)
      return data=>{
        for(let i=0;i<layers*2;i++)sampleColor(new Uint8Array(data,i*4,4),i===1||i===2)
        return format+' · '+edge+'×'+edge+'×'+layers+' 解码采样'
      }
    }
    async function calculate():Promise<Read>{
      if(name.startsWith('texture-compression-'))return compressed()
      if(name==='shader-f16'){
        const out=storage()
        await compute('enable f16;'+output+main+'let u=f16(i)*0.5h+0.25h;result[i]=bitcast<u32>(f32(u));}',[{buffer:out}],out)
        return data=>{
          const f=new Float32Array(data)
          for(let i=0;i<64;i++)match(f[i],i*.5+.25)
          return '64 个半精度乘加结果'
        }
      }
      if(name==='subgroups'||name==='subgroup-size-control'){
        const custom=name==='subgroup-size-control'
        const info=d.adapterInfo
        const width=custom?[32,64,16,8,4,128].find(n=>n>=(info?.subgroupMinSize??1)&&n<=(info?.subgroupMaxSize??128)):undefined
        if(custom&&!width)throw Error('无法选择合法的子组宽度')
        const out=storage(128*8)
        // Invocation order is unspecified. One elected thread per subgroup
        // writes its partial sum at its own index. The CPU folds the sums.
        await compute((width?'enable subgroup_size_control;':'enable subgroups;')+output+(width?'@subgroup_size('+width+') ':'')+`
          @compute @workgroup_size(128) fn main(@builtin(local_invocation_index) i:u32,@builtin(subgroup_size) size:u32){
            let subtotal=subgroupAdd(i+1u);
            result[i]=select(0u,subtotal,subgroupElect());result[i+128u]=size;
          }`,[{buffer:out}],out)
        return data=>{
          const values=new Uint32Array(data,0,128),sizes=new Uint32Array(data,512,128)
          match(values.reduce((a,b)=>a+b,0),8256)
          const measured=sizes[0]
          if(measured===0||measured>128||(measured&(measured-1))!==0)throw Error('子组宽度无效')
          for(const size of sizes)match(size,width??measured)
          return (custom?'指定':'实际')+'宽度 '+measured+' · 求和 8256'
        }
      }
      if(name==='atomic-vec2u-min-max'){
        const out=storage(16)
        d.queue.writeBuffer(out,0,new Uint32Array([0xffffffff,0xffffffff,0,0]))
        await compute(`enable atomic_vec2u_min_max;
          struct Range {lo:atomic<vec2u>,hi:atomic<vec2u>}
          @group(0) @binding(0) var<storage,read_write> limits:Range;
          ${main}let value=vec2u(100u-i,i/8u+1u);atomicStoreMin(&limits.lo,value);atomicStoreMax(&limits.hi,value);}`,[{buffer:out}],out)
        return data=>{confirm(new Uint32Array(data),[93,1,44,8]);return '64 位整对比较 · 最小值与最大值'}
      }
      if(name==='bgra8unorm-storage'||name==='texture-formats-tier2'){
        const second=name==='texture-formats-tier2',format=second?'r8uint':'bgra8unorm'
        const target=texture(format,GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC|GPUTextureUsage.COPY_DST)
        if(second)d.queue.writeTexture({texture:target},Uint8Array.from({length:16},(_,i)=>i+1),{bytesPerRow:4},[4,4])
        await compute(`@group(0) @binding(0) var t:texture_storage_2d<${format},${second?'read_write':'write'}>;
          @compute @workgroup_size(4,4) fn main(@builtin(global_invocation_id) id:vec3u){
            textureStore(t,id.xy,${second?'textureLoad(t,id.xy)+vec4u(29u)':'vec4f(.125,.25,.75,1.)'});
          }`,[target.createView()])
        readTexture(target)
        return data=>{
          for(let y=0;y<4;y++)for(let x=0;x<4;x++){
            if(second)match(new Uint8Array(data)[y*stride+x],30+x+y*4)
            else confirm(new Uint8Array(data,stride*y+x*4,4),[191,64,32,255],1)
          }
          return second?'R8 纹理原地读写 · 16 像素':'BGRA 存储通道 · 16 像素'
        }
      }
      if(name==='texture-component-swizzle'||name==='float32-filterable'){
        const flip=name==='texture-component-swizzle'
        const tex=texture(flip?'rgba8unorm':'r32float',GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST,[2,1,1])
        const payload=flip?Uint8Array.of(12,36,57,255,198,48,20,210):Float32Array.of(2.25,9.75)
        d.queue.writeTexture({texture:tex},payload,{bytesPerRow:8},[2,1])
        const out=storage(4)
        const view=tex.createView(flip?{swizzle:'bgra'} as GPUTextureViewDescriptor:{})
        await compute(output+`
          @group(0) @binding(1) var t:texture_2d<f32>;
          @group(0) @binding(2) var s:sampler;
          @compute @workgroup_size(1) fn main(){
            let value=textureSampleLevel(t,s,vec2f(${flip?'.25':'.5'},.5),0.);
            result[0]=${flip?'pack4x8unorm(value)':'bitcast<u32>(value.x)'};
          }`,[{buffer:out},view,d.createSampler({minFilter:'linear',magFilter:'linear'})],out)
        return data=>{
          if(flip)confirm(new Uint8Array(data),[57,36,12,255],1)
          else match(new Float32Array(data)[0],6,.0001)
          return flip?'RGBA → BGRA · 四通道采样':'2.25 与 9.75 线性插值为 6'
        }
      }
      return render()
    }
    const read=await calculate()
    d.queue.submit([encoder.finish()])
    await staging.mapAsync(GPUMapMode.READ)
    try{return read(staging.getMappedRange())}finally{staging.unmap()}
  }catch(error){failed=true;throw error}
  finally{
    const errors=Promise.allSettled([d.popErrorScope(),d.popErrorScope(),d.popErrorScope()])
    for(const x of owned)x.destroy()
    // Scope errors after a failed operation often repeat a less specific pipeline error.
    for(const result of await errors){
      if(failed)break
      if(result.status==='rejected')throw result.reason
      if(result.value)throw Error(result.value.message)
    }
  }
}

export type FeatureReporter=(key:Feature,state:'等待执行'|'未提供'|'执行中'|'已执行'|'失败',description:string)=>void
export type LabInfo={vendor:string,architecture:string,software:boolean,provided:string[],enabled:string[],wgsl:string[],
  limits:Record<string,number>,profile:number,work:Feature[]}
export type LabIssue={stage:'adapter'|'device'|'exercise'|'deadline',reason:string,work:Feature[],retry:boolean}
type LabOptions={signal?:AbortSignal,onDevice?:(info:LabInfo)=>void,onIssue?:(issue:LabIssue)=>void}
class TimedOut extends Error{}
class DeviceLost extends Error{}
function abortError(){return new DOMException('已停止本次检测','AbortError')}
function within<T>(operation:Promise<T>,milliseconds:number,signal?:AbortSignal,onLate?:(value:T)=>void){
  return new Promise<T>((resolve,reject)=>{
    let done=false
    const timer=setTimeout(()=>{stop();reject(new TimedOut('GPU 响应超时'))},milliseconds)
    function stop(){done=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
    function cancel(){stop();reject(abortError())}
    if(signal?.aborted)cancel()
    else signal?.addEventListener('abort',cancel,{once:true})
    operation.then(value=>{
      if(done){onLate?.(value);return}
      stop();resolve(value)
    },error=>{if(!done){stop();reject(error)}})
  })
}
function inventory(adapter:GPUAdapter,device:GPUDevice,profile:number,work:Feature[]):LabInfo{
  const info=device.adapterInfo??adapter.info
  const limits:Record<string,number>={}
  for(const key of ['maxTextureDimension2D','maxTextureDimension3D','maxBufferSize','maxStorageBufferBindingSize',
    'maxStorageBuffersPerShaderStage','maxComputeInvocationsPerWorkgroup','maxComputeWorkgroupStorageSize','maxBindGroups'] as const){
    limits[key]=device.limits[key]
  }
  return {vendor:info?.vendor??'',architecture:info?.architecture??'',software:!!(info?.isFallbackAdapter??(adapter as any).isFallbackAdapter),
    provided:Array.from(adapter.features).sort(),enabled:Array.from(device.features).sort(),wgsl:Array.from(navigator.gpu.wgslLanguageFeatures??[]).sort(),
    limits,profile,work:work.slice()}
}

// A rejected feature combination must not suppress independent checks. Retry
// smaller groups on newly requested adapters only when negotiation fails. A
// stuck driver is bounded, and late devices are destroyed before publication.
export async function testFeatures(report:FeatureReporter,{signal,onDevice,onIssue}:LabOptions={}){
  const gpu=globalThis.navigator?.gpu
  if(!gpu?.requestAdapter)throw Error('当前浏览器没有提供 WebGPU，请使用支持 WebGPU 的安全上下文。')
  const deadline=performance.now()+90000
  const budget=(ms:number)=>Math.max(1,Math.min(ms,deadline-performance.now()))
  const reason=(error:unknown)=>errorText(error).slice(0,350)
  // Keep the successful preference for the next batch. A rejected promise,
  // a null adapter and a hung driver all allow a second selection policy.
  let preferHigh=true,preferCompatibility=false
  async function discover(work:Feature[]){
    let message='找不到 WebGPU 适配器'
    const choices=[preferCompatibility,!preferCompatibility].flatMap(compatibility=>
      [preferHigh,!preferHigh].map(high=>({compatibility,high})))
    for(const [i,{compatibility,high}] of choices.entries()){
      if(signal?.aborted)throw abortError()
      if(performance.now()>=deadline)break
      try{
        const options:{featureLevel?:'compatibility',powerPreference?:'high-performance'}={}
        if(compatibility)options.featureLevel='compatibility'
        if(high)options.powerPreference='high-performance'
        const adapter=await within(gpu.requestAdapter(Object.keys(options).length?options:undefined),budget(6000),signal)
        if(!adapter)throw Error('未返回适配器')
        preferHigh=high;preferCompatibility=compatibility
        return adapter
      }catch(error){
        if(signal?.aborted)throw abortError()
        message=(compatibility?'兼容级 ':'')+(high?'高性能':'默认')+'适配器请求失败 · '+reason(error)
        onIssue?.({stage:'adapter',reason:message,work:work.slice(),retry:i+1<choices.length&&performance.now()<deadline})
      }
    }
    throw Error(message)
  }
  let first:GPUAdapter|undefined=await discover(names)
  const features=Array.from(first.features),supported=capabilities(first)
  for(const name of names){
    if(supported.includes(name))report(name,'等待执行','')
    else report(name,'未提供','初始适配器未声明此功能')
  }
  const batches:Feature[][]=supported.length?[supported]:[]
  const deviceRetries=new Set<Feature>(),exerciseRetries=new Set<Feature>()
  function expired(work:Feature[]){
    const message='超过 90 秒总时限，未获得检测结果'
    onIssue?.({stage:'deadline',reason:message,work:work.slice(),retry:false})
    for(const name of work)report(name,'失败',message)
  }
  let profile=0
  while(batches.length){
    if(signal?.aborted)throw abortError()
    const batch=batches.shift()!
    if(performance.now()>=deadline){expired(batch);continue}
    let device:GPUDevice|undefined
    try{
      const adapter=first??await discover(batch)
      first=undefined
      const requiredFeatures=requested(capabilities(adapter),batch)
      if(performance.now()>=deadline){expired(batch);continue}
      try{
        device=await within(adapter.requestDevice({requiredFeatures,label:'APEX / isolated feature lab'}),budget(8000),signal,d=>d.destroy())
      }catch(error){
        if(signal?.aborted)throw abortError()
        if(error instanceof TimedOut){
          const retry=performance.now()<deadline&&!batch.some(name=>deviceRetries.has(name))
          onIssue?.({stage:'device',reason:reason(error),work:batch.slice(),retry})
          if(!retry)throw Error('请求检测设备超时')
          batch.forEach(name=>deviceRetries.add(name))
          preferHigh=!preferHigh
          batches.unshift(batch);continue
        }
        onIssue?.({stage:'device',reason:reason(error),work:batch.slice(),retry:batch.length>1})
        if(batch.length===1)throw Error('无法启用功能 · '+reason(error))
        const p=Math.ceil(batch.length/2)
        batches.unshift(batch.slice(0,p),batch.slice(p));continue
      }
      onDevice?.(inventory(adapter,device,++profile,batch))
      const lost=device.lost.then(info=>new DeviceLost('检测设备已丢失 · '+(info.message||info.reason)))
      for(let i=0;i<batch.length;i++){
        if(signal?.aborted)throw abortError()
        const name=batch[i]
        if(!device.features.has(name as GPUFeatureName)){report(name,'失败','本次重试设备未启用该特性');continue}
        if(performance.now()>=deadline){expired(batch.slice(i));break}
        report(name,'执行中','')
        try{
          const result=await within(Promise.race([exercise(device,name),lost]),budget(7500),signal)
          if(result instanceof Error)throw result
          report(name,'已执行',result)
        }catch(error){
          if(signal?.aborted)throw abortError()
          const invalid=error instanceof TimedOut||error instanceof DeviceLost
          const retry=invalid&&!exerciseRetries.has(name)&&performance.now()<deadline
          onIssue?.({stage:'exercise',reason:reason(error),work:[name],retry})
          if(retry){
            // Finish other features before retrying an expensive or broken
            // pipeline. Never run more work on the timed-out device.
            exerciseRetries.add(name);batches.push([name]);report(name,'等待执行','等待新设备重试')
          }else report(name,'失败',reason(error))
          if(invalid){if(i+1<batch.length)batches.unshift(batch.slice(i+1));break}
        }
      }
    }catch(error){
      if(signal?.aborted)throw abortError()
      for(const name of batch)report(name,'失败',String(error).slice(0,400))
    }finally{device?.destroy()}
  }
  return features
}
