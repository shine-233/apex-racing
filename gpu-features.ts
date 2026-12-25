import {attachLab} from './gpu-lab-panel.ts'
import {capabilities,catalog,names,requested,type Feature} from './gpu-catalog.ts'

// Separate features exposed by the adapter from actual recorded use.
const workloads=new WeakMap<GPUDevice,Map<string,string>>()
const reports=new WeakMap<GPUDevice,Set<()=>void>>()
const attached=new WeakMap<HTMLElement,()=>void>()
export function consumed(device:GPUDevice,feature:string,label:string){
  if(!device.features?.has(feature as GPUFeatureName))return
  let uses=workloads.get(device)
  if(!uses)workloads.set(device,uses=new Map())
  const previous=uses.get(feature)
  if(previous?.split('、').includes(label))return
  uses.set(feature,previous?previous+'、'+label:label)
  reports.get(device)?.forEach(draw=>draw())
}

// Avoid hanging startup when waking a discrete GPU, and retire late devices
// after the caller has switched to another backend. No timers survive a retry.
function deadline<T>(operation:Promise<T>,ms:number,late?:(value:T)=>void){
  return new Promise<T>((resolve,reject)=>{
    let expired=false
    const timer=setTimeout(()=>{expired=true;reject(Error('WebGPU 初始化超时'))},ms)
    operation.then(value=>{
      clearTimeout(timer)
      if(expired)late?.(value);else resolve(value)
    },error=>{clearTimeout(timer);reject(error)})
  })
}
const racingProfile:Feature[]=[
  'depth-clip-control','texture-compression-bc','texture-compression-etc2','texture-compression-astc',
  'timestamp-query','indirect-first-instance','shader-f16','rg11b10ufloat-renderable','float32-filterable',
  'float32-blendable','clip-distances','dual-source-blending','subgroups'
]
const minimalProfile:Feature[]=['timestamp-query','shader-f16','float32-filterable']
// The compact HTML loader can start the first high-performance adapter request
// while inflating this script. Raw HTML and direct module users skip this path.
type BootScript=HTMLScriptElement & {apexAdapter?:Promise<GPUAdapter|null>}
let firstAdapter=(globalThis.document?.currentScript as BootScript|null)?.apexAdapter
export async function graphicsDevice(allowSoftware:boolean){
  const gpu=globalThis.navigator?.gpu
  if(!gpu?.requestAdapter)throw Error('当前环境未提供 WebGPU')
  const queued=firstAdapter
  firstAdapter=undefined
  const high={powerPreference:'high-performance' as const}
  const profiles=[names,racingProfile,minimalProfile,[] as Feature[]]
  const until=performance.now()+10000,remaining=()=>Math.max(1,Math.min(4800,until-performance.now()))
  const failures:string[]=[]
  let candidate:GPUDevice|undefined
  let useDefault=false
  for(const [profile,want] of profiles.entries()){
    if(performance.now()>=until)break
    try{
      // Never request another device on a consumed adapter. Recheck its
      // fallback status and supported features for every request.
      const defaults=useDefault||profile===profiles.length-1
      // When selection fails do not burn the full startup budget repeatedly
      // waking the same discrete GPU. Keep a chance to use an integrated GPU.
      useDefault=true
      const operation=profile===0&&queued?queued:gpu.requestAdapter(defaults?{}:high)
      const adapter=await deadline(operation,remaining())
      if(!adapter||(!allowSoftware&&(adapter.info?.isFallbackAdapter??(adapter as any).isFallbackAdapter))){
        failures.push(adapter?'当前适配器为软件渲染':'找不到 WebGPU 适配器')
        // Smaller feature profiles change requestDevice, never requestAdapter.
        // Try integrated hardware after a rejected discrete adapter, then let
        // the game use WebGL instead of repeating the same default selection.
        if(defaults)break
        continue
      }
      useDefault=defaults
      const available=Array.from(adapter.features).sort()
      const requiredFeatures=requested(capabilities(adapter),want)
      candidate=await deadline(adapter.requestDevice({label:'APEX / racing',requiredFeatures}),remaining(),d=>d.destroy())
      let lost:GPUDeviceLostInfo|undefined
      // A fulfilled request may already own a lost device. Do not publish it
      // until the loss callback has had a chance to run.
      candidate.lost?.then(info=>{lost=info})
      await Promise.resolve()
      if(lost)throw Error('WebGPU 设备已丢失 · '+(lost.reason||'unknown'))
      if(!allowSoftware&&candidate.adapterInfo?.isFallbackAdapter)throw Error('仅获得软件渲染设备')
      return {device:candidate,available,profile,failures,selection:defaults?'default':'high-performance'}
    }catch(error){
      candidate?.destroy();candidate=undefined
      failures.push(String((error as Error)?.message??error).slice(0,240))
    }
  }
  throw Error(failures.at(-1)??'WebGPU 设备不可用')
}

export function featureReport(element:HTMLElement,renderer:any,other?:GPUDevice){
  const device:GPUDevice|undefined=renderer.backend?.device??other
  attached.get(element)?.()
  const summary=document.createElement('summary'),details=document.createElement('section')
  const live=document.createElement('details'),label=document.createElement('summary')
  const note=document.createElement('small'),telemetry=document.createElement('section')
  let closed=false
  element.replaceChildren(summary)
  const mode=renderer.isWebGPURenderer?'WebGPU 渲染':device?'WebGL 2 渲染 · WebGPU 计算':'WebGL 2 渲染'
  const enabled=new Set<string>(device?.features??[])
  const available:string[]=renderer.gpuInventory?.available??Array.from(enabled).sort()
  const snapshot=()=>{
    const usage=device?workloads.get(device):undefined
    const track=renderer.gpuDrivenRacing,particles=renderer.gpuTrackParticles
    const info=device?.adapterInfo
    return {mode,profile:renderer.gpuInventory?.profile,selection:renderer.gpuInventory?.selection,fallbacks:renderer.gpuInventory?.failures,available:renderer.gpuInventory?.available,
      vendor:info?.vendor,architecture:info?.architecture,software:info?.isFallbackAdapter,
      enabled:Array.from(enabled),uses:Object.fromEntries(usage??[]),timer:renderer.passTimer?.stats,
      track:track?{status:track.status,failure:track.failure,stats:track.stats,hiz:{status:track.hizStatus,failure:track.hizFailure,stats:track.hiz},
        meshlets:{status:track.meshletStatus,failure:track.meshletFailure,stats:track.meshlets}}:undefined,
      particles:particles?{status:particles.status,failure:particles.failure,stats:particles.stats}:undefined}
  }
  const phases:Record<string,string>={waiting:'等待绘制',ready:'就绪',compiling:'编译中',fallback:'已回退',disabled:'未启用',disposed:'已释放'}
  const phase=(name:string)=>phases[name]??name
  const seen=(part:any,visible:string,total:string)=>part?.sampledAt>0?(' · 最近采样可见 '+part[visible]+' / '+part[total]):''
  function updateStats(){
    if(closed||!live.open)return
    const {timer,track,particles}=snapshot()
    const lines:string[]=[]
    if(timer)lines.push('GPU 渲染通道 · '+(timer.failure?'计时已停止':timer.samples?timer.lastMs.toFixed(2)+' ms · '+timer.passCount+' 个通道':'等待采样'))
    if(track){
      const {hiz,meshlets,stats}=track
      lines.push('赛道实例 · '+phase(track.status)+' · 间接绘制 '+stats.indirectDraws+seen(stats,'sampledVisible','sampledCandidates'))
      lines.push('分层深度 · '+phase(hiz.status)+(hiz.stats?' · '+hiz.stats.levels+' 层 · '+hiz.stats.passes+' 次':''))
      lines.push('三角簇 · '+phase(meshlets.status)+(meshlets.stats?' · 绘制 '+meshlets.stats.draws+seen(meshlets.stats,'sampledVisible','sampledTriangles'):''))
    }
    if(particles)lines.push('天气粒子 · '+phase(particles.status)+' · 绘制 '+particles.stats.draws+seen(particles.stats,'sampledVisible','sampledCandidates'))
    const text=lines.join('\n')
    if(telemetry.textContent!==text)telemetry.textContent=text
    telemetry.hidden=!lines.length
  }
  function draw(){
    if(closed)return
    const uses=device?workloads.get(device)??new Map<string,string>():new Map<string,string>()
    summary.textContent=mode+' · '+(device?'启用 '+enabled.size+' 项 · 已记录使用 '+uses.size+' 项':'设备功能与检测')
    label.textContent='查看游戏使用记录'+(renderer.gpuInventory?' · 设备支持 '+available.length+' 项':'')
    details.replaceChildren()
    for(const feature of available){
      const row=document.createElement('div'),name=document.createElement('code'),status=document.createElement('span')
      row.style.flexWrap='wrap';row.style.rowGap='2px';name.textContent=feature
      if(Object.hasOwn(catalog,feature))name.title=catalog[feature as Feature]
      status.style.cssText='white-space:normal;overflow-wrap:anywhere'
      status.textContent=uses.get(feature)??(enabled.has(feature)?'已启用 · 暂无记录':'未启用')
      row.append(name,status);details.append(row)
    }
  }
  const removeLab=attachLab(element,snapshot)
  if(device){
    let listeners=reports.get(device)
    if(!listeners)reports.set(device,listeners=new Set())
    listeners.add(draw)
    telemetry.style.cssText='white-space:pre-line;padding:6px 0;line-height:1.75;font-variant-numeric:tabular-nums'
    live.append(label,telemetry,details);element.append(live)
    note.textContent=(renderer.gpuInventory?.profile?'使用兼容配置。':'')+'记录仅统计游戏跟踪的实际用途。离屏检测单独计数。'
  }else note.textContent='当前没有活动的 WebGPU 设备。'
  element.append(note)
  // Dialog contents are regenerated on every open. Do not retain closed
  // reports on the device or rebuild stale DOM after an asynchronous bake.
  const dialog=element.closest('dialog')
  const observer=dialog?new MutationObserver(()=>{if(!dialog.contains(element))detach()}):undefined
  let tick:ReturnType<typeof setInterval>|undefined
  function schedule(){
    clearInterval(tick)
    if(closed||!live.open||!element.hasAttribute('open')||document.hidden||!element.isConnected)return
    updateStats();tick=setInterval(updateStats,1000)
  }
  // Close events are queued. The same dialog can already have reopened with
  // a fresh settings panel by the time a previous close event arrives.
  function close(){if(!dialog?.open)detach()}
  function detach(){
    if(closed)return
    closed=true;observer?.disconnect();dialog?.removeEventListener('close',close)
    clearInterval(tick);document.removeEventListener('visibilitychange',schedule)
    element.removeEventListener('toggle',schedule);live.removeEventListener('toggle',schedule)
    if(device)reports.get(device)?.delete(draw)
    attached.delete(element);removeLab()
  }
  if(dialog){
    dialog.addEventListener('close',close)
    // Observe replacement of the settings contents only. The 25 status rows
    // and live counters change independently inside the report.
    for(let p=element.parentElement;p;p=p.parentElement){
      observer?.observe(p,{childList:true})
      if(p===dialog)break
    }
    document.addEventListener('visibilitychange',schedule)
    element.addEventListener('toggle',schedule);live.addEventListener('toggle',schedule)
  }
  attached.set(element,detach);draw()
  return detach
}

// Sample at most once a second. One readback for all passes, no wait on the
// animation thread. Avoid r170's per-context timestamp tracking.
export function passTimer(renderer:any){
  const backend=renderer.backend,device:GPUDevice=backend.device
  if(!device.features.has('timestamp-query')||!device.createQuerySet||backend.trackTimestamp||
    !backend.initTimestampQuery||!backend.beginRender)return
  let active=false,pending=false,disposed=false,last=-Infinity,count=0
  const capacity=128,size=capacity*8
  let queries:GPUQuerySet|undefined,resolve:GPUBuffer|undefined,staging:GPUBuffer|undefined
  const original=backend.initTimestampQuery,start=backend.beginRender
  const stats={samples:0,lastMs:0,lastAt:0,passCount:0,skippedPasses:0,failure:''}
  const pairs=Array.from({length:capacity/2},(_,i)=>({querySet:null as unknown as GPUQuerySet,beginningOfPassWriteIndex:i*2,endOfPassWriteIndex:i*2+1}))
  function release(){
    if(disposed)return
    disposed=true;active=false
    if(backend.initTimestampQuery===mark)backend.initTimestampQuery=original
    if(backend.beginRender===beginRender)backend.beginRender=start
    queries?.destroy();resolve?.destroy();staging?.destroy()
  }
  function fail(error:unknown){
    if(disposed)return
    stats.failure=String((error as Error)?.message??error).slice(0,240)
    release()
  }
  // Optional instrumentation must never poison a renderer command stream
  // after an allocation error. Pop every scope before the first async yield.
  async function allocate(){
    pending=true
    device.pushErrorScope('validation');device.pushErrorScope('out-of-memory');device.pushErrorScope('internal')
    try{
      queries=device.createQuerySet({label:'APEX frame timings',type:'timestamp',count:capacity})
      resolve=device.createBuffer({label:'APEX timer resolve',size,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC})
      staging=device.createBuffer({label:'APEX timer sample',size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      for(const pair of pairs)pair.querySet=queries
    }finally{
      const errors=await Promise.all([device.popErrorScope(),device.popErrorScope(),device.popErrorScope()])
      const error=errors.find(Boolean)
      if(error)throw error
      pending=false
    }
  }
  function begin(){
    if(pending||disposed||performance.now()-last<1000)return
    if(!queries){void allocate().catch(fail);return}
    last=performance.now();count=0;active=true
  }
  // Descriptors are cached and reused for framebuffer copies. Preserve an
  // existing timestamp owner, and touch render descriptors only.
  let marked:GPURenderPassDescriptor|undefined
  function mark(this:any,context:any,descriptor:GPURenderPassDescriptor){
    original.call(this,context,descriptor)
    if(disposed||!active||!descriptor.colorAttachments||descriptor.timestampWrites)return
    if(count>=pairs.length){stats.skippedPasses++;return}
    descriptor.timestampWrites=pairs[count++];marked=descriptor
  }
  function beginRender(this:any,context:any){
    if(!active)return start.call(this,context)
    try{return start.call(this,context)}finally{if(marked){delete marked.timestampWrites;marked=undefined}}
  }
  function end(){
    if(!active)return
    active=false
    if(!count||!queries||!resolve||!staging)return
    const target=staging,bytes=count*16
    try{
      const encoder=device.createCommandEncoder({label:'APEX sampled render passes'})
      encoder.resolveQuerySet(queries,0,count*2,resolve,0)
      encoder.copyBufferToBuffer(resolve,0,target,0,bytes)
      device.queue.submit([encoder.finish()]);pending=true
      target.mapAsync(GPUMapMode.READ,0,bytes).then(()=>{
        if(disposed)return
        try{
          const times=new BigUint64Array(target.getMappedRange(0,bytes));let total=0,n=0
          for(let i=0;i<times.length;i+=2){
            if(times[i+1]===0n||times[i+1]<times[i])continue
            total+=Number(times[i+1]-times[i]);n++
          }
          if(!n)return
          stats.samples++;stats.lastMs=renderer.passMs=total/1e6;stats.passCount=n;stats.lastAt=performance.now()
          consumed(device,'timestamp-query','渲染耗时采样')
        }finally{target.unmap()}
      }).catch(fail).finally(()=>{pending=false})
    }catch(error){fail(error)}
  }
  backend.initTimestampQuery=mark;backend.beginRender=beginRender
  return {begin,end,release,stats}
}
