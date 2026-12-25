import {Frustum, Matrix4, WebGPUCoordinateSystem} from 'three'
import {consumed} from './gpu-features.ts'
import {createTrackHiZ,hiZTest,opaqueTrackMesh,trackChecked,type TrackHiZ} from './gpu-track-hiz.ts'
import {createTrackMeshlets,type TrackMeshlets} from './gpu-track-meshlets.ts'
import {createTrackRelief} from './gpu-track-relief.ts'
import {acceptsTrackCommands,trackSubmit} from './gpu-track-submit.ts'

// Installed in prepareRenderer() after native-geometry.js. The original track
// meshes, materials, their sorted draw order and their CPU LOD windows remain
// authoritative. Only the last instance stream and draw command are replaced.
// Static instance data is either 16 floats (affine) or 19 (affine + linear RGB).
// Keeping the RGB tightly packed matters: vec3 in a storage array has stride 16.

const tileSize=256,maskWords=tileSize/32,tileWords=maskWords+1,maxScatterGroups=128
function cullWGSL(subgroups:boolean,depth=false){
  // A subgroup may assign local indices to arbitrary lanes. Reduce masks
  // addressed by the original index, never by subgroup invocation order.
  const mark=subgroups?`
    let lo = subgroupOr(select(0u,bit,live && lane<32u));
    let hi = subgroupOr(select(0u,bit,live && lane>=32u));
    if(subgroupElect()){
      if(lo!=0u){atomicOr(&masks[pair],lo);}
      if(hi!=0u){atomicOr(&masks[pair+1u],hi);}
    }
  `:`
    if(live){atomicOr(&masks[pair+lane/32u],bit);}
  `
  const sum=subgroups?`
  let subtotal = subgroupAdd(previous);
  if(subgroupElect() && subtotal!=0u){atomicAdd(&priorCount,subtotal);}
  `:`
  if(previous!=0u){atomicAdd(&priorCount,previous);}
  `
  return (subgroups?'enable subgroups;\n':'')+`
struct Cull {
  planes: array<vec4f, 6>,
  sphere: vec4f,
  span: vec4u,
  layoutData: vec4u,
  halfExtent: vec4f,
  grove: vec3f,
  telemetry: u32,
  clip: mat4x4f,
}
${depth?hiZTest:''}
@group(0) @binding(0) var<uniform> job: Cull;
@group(0) @binding(1) var<storage, read> inputWords: array<f32>;
@group(0) @binding(2) var<storage, read_write> visibleWords: array<f32>;
@group(0) @binding(3) var<storage, read_write> commands: array<u32>;
const TILE = ${tileSize}u;
const MASK_WORDS = ${maskWords}u;
const TILE_WORDS = ${tileWords}u;
var<workgroup> masks: array<atomic<u32>, MASK_WORDS>;
var<workgroup> priorCount: atomic<u32>;
fn xyzAt(i: u32) -> vec3f {
  return vec3f(inputWords[i], inputWords[i+1u], inputWords[i+2u]);
}
fn intersects(i: u32) -> bool {
  let root = xyzAt(i+12u);
  if(job.grove.z>0.0){
    let delta = root.xz - job.grove.xy;
    if(dot(delta,delta)>job.grove.z){return false;}
  }
  let x = xyzAt(i);
  let y = xyzAt(i+4u);
  let z = xyzAt(i+8u);
  let center = root+x*job.sphere.x+y*job.sphere.y+z*job.sphere.z;
  // Use the same animated LOD envelope as the CPU probe pass when available.
  // Project its three transformed half-axes onto the plane normal. This stays
  // tight on thin rails, raked grandstands and sheared terrain even at yaw.
  for(var p=0u; p<6u; p++) {
    let plane = job.planes[p];
    let signedDistance = dot(plane.xyz, center)+plane.w;
    if(signedDistance < 0.0) {
      let n = vec3f(dot(x,plane.xyz),dot(y,plane.xyz),dot(z,plane.xyz));
      if(job.halfExtent.w>0.0){
        if(-signedDistance > dot(job.halfExtent.xyz,abs(n))){return false;}
      }else if(signedDistance*signedDistance > job.sphere.w*job.sphere.w*dot(n,n)){return false;}
    }
  }
  ${depth?`
  if(job.layoutData.w!=0u){
    let h=select(vec3f(job.sphere.w),job.halfExtent.xyz,job.halfExtent.w>0.);
    if(obscured(job.clip*vec4f(center,1.),job.clip*vec4f(x*h.x,0.),job.clip*vec4f(y*h.y,0.),
                job.clip*vec4f(z*h.z,0.),0u,(job.telemetry&2u)!=0u)){return false;}
  }`:''}
  return true;
}
// Derive each destination from all and only lower source indices. Equal-depth
// spectators, rails and sign brackets retain the direct draw's tie breaking.
fn emitTile(tile:u32,lane:u32,prior:u32)->u32{
  let stride = job.layoutData.x;
  let bit = 1u << (lane & 31u);
  var total = prior;
  let limit=min(MASK_WORDS,((job.span.y-tile*TILE+63u)/64u)*2u);
  for(var pair=0u;pair<limit;pair+=2u){
    let index = tile*TILE + pair*32u + lane;
    let lo = atomicLoad(&masks[pair]);
    let hi = atomicLoad(&masks[pair+1u]);
    let chosen = select(lo,hi,lane>=32u);
    let lowCount = countOneBits(lo);
    if((chosen & bit)!=0u){
      let rank = total + select(0u,lowCount,lane>=32u) + countOneBits(chosen & (bit-1u));
      let sourceWord = (job.span.x+index)*stride;
      let outputWord = job.span.z+rank*stride;
      for(var k=0u;k<stride;k++){visibleWords[outputWord+k]=inputWords[sourceWord+k];}
    }
    total+=lowCount+countOneBits(hi);
  }
  if(lane==0u && tile+1u==job.layoutData.z){
    commands[job.span.w]=total;
    if((job.telemetry&1u)!=0u){commands[${commandBytes/4}u+job.span.w/${wordsPerDraw}u]=total;}
  }
  return total;
}
@compute @workgroup_size(64)
fn classify(@builtin(workgroup_id) gid: vec3u, @builtin(local_invocation_index) lane: u32) {
  let tile = gid.x;
  let bit = 1u << (lane & 31u);
  let limit=min(MASK_WORDS,((job.span.y-tile*TILE+63u)/64u)*2u);
  for(var pair=0u;pair<limit;pair+=2u){
    let index = tile*TILE + pair*32u + lane;
    var live = false;
    if(index<job.span.y){live = intersects((job.span.x+index)*job.layoutData.x);}
    ${mark}
  }
  workgroupBarrier();
  // Most track batches fit one tile. No second dispatch or scratch traffic.
  if(job.layoutData.z==1u){_ = emitTile(tile,lane,0u);return;}
  let addr = job.layoutData.y+tile*TILE_WORDS;
  if(lane<MASK_WORDS){commands[addr+lane]=atomicLoad(&masks[lane]);}
  if(lane==0u){
    var total=0u;
    for(var i=0u;i<MASK_WORDS;i++){total+=countOneBits(atomicLoad(&masks[i]));}
    commands[addr+MASK_WORDS]=total;
  }
}
// Workgroups can complete in any order. A separate dispatch makes the whole
// mask table visible before summing the preceding tiles in this draw only.
// Bound the number of independent prefix scans for very long windows. Each
// group carries the exact rank forward through its own consecutive tiles.
@compute @workgroup_size(64)
fn scatter(@builtin(workgroup_id) gid: vec3u, @builtin(local_invocation_index) lane: u32) {
  let span=(job.layoutData.z+${maxScatterGroups-1}u)/${maxScatterGroups}u;
  let tile=gid.x*span;
  let addr = job.layoutData.y+tile*TILE_WORDS;
  if(lane<MASK_WORDS){atomicStore(&masks[lane],commands[addr+lane]);}
  var previous=0u;
  for(var i=lane;i<tile;i+=64u){previous+=commands[job.layoutData.y+i*TILE_WORDS+MASK_WORDS];}
  ${sum}
  workgroupBarrier();
  var total=emitTile(tile,lane,atomicLoad(&priorCount));
  let end=min(job.layoutData.z,tile+span);
  for(var next=tile+1u;next<end;next++){
    workgroupBarrier();
    if(lane<MASK_WORDS){atomicStore(&masks[lane],commands[job.layoutData.y+next*TILE_WORDS+lane]);}
    workgroupBarrier();
    total=emitTile(next,lane,total);
  }
}
`
}

interface RacingOptions {
  /** Allow subgroup visibility masks and prefix sums on the racing device. */
  subgroups?: boolean
  minInstances?: number
  maxPages?: number
  /** Includes all output matrices, draw commands, mask tiles and readback. */
  budgetBytes?: number
  /** Idle extension pages are eligible for release after this delay. */
  idleMs?: number
  /** Expand local-space bounds for procedural wind and billboard animation. */
  boundsScale?: number
  /** Sample a completed draw list asynchronously, never gate rendering on it. */
  sampleMs?: number
  /** Build a conservative current-view depth pyramid from opaque track draws. */
  hiz?: boolean
  hizBudgetBytes?: number
  hizSampleMs?: number
  depthClipControl?: boolean
  /** Blend the nearest conservative occluder into a single R32F attachment. */
  floatDepthBlend?: boolean
  /** Compact indexed static terrain and road ribbons by 64-triangle clusters. */
  meshlets?: boolean
  meshletBudgetBytes?: number
  subgroupSizeControl?: boolean
  /** Reuse contiguous surviving index spans directly when 64-bit min/max is enabled. */
  atomicRanges?: boolean
}

const cullBytes=240, drawsPerPage=192, wordsPerDraw=5, KiB=1024, MiB=1024*KiB
const commandBytes=wordsPerDraw*4*drawsPerPage
// A second tile is needed only for draws larger than 256 transforms. Even
// with partial tails, two tiles per full 256 matrix interval are sufficient.
const maskBytes=(bytes:number)=>Math.ceil(bytes/(tileSize*64))*2*tileWords*4
function visibilityBudget(device:GPUDevice){
  const ram=Number((globalThis.navigator as any)?.deviceMemory)||0
  // WebGPU exposes allocation limits, not total VRAM. Keep these conservative
  // on browsers reporting limited system RAM, or a software fallback adapter.
  if((device as any).adapterInfo?.isFallbackAdapter||ram&&ram<=2)return 1*MiB
  if(ram&&ram<=4)return 3*MiB
  return ram>=8?12*MiB:6*MiB
}
const installations=new WeakMap<object,ReturnType<typeof attach>>()

function attach(renderer:any,options:RacingOptions){
  const backend=renderer.backend,device:GPUDevice=backend.device
  const minInstances=Math.max(1,Math.floor(options.minInstances??24))
  const budget=Math.max(0,Math.floor(options.budgetBytes??visibilityBudget(device)))
  const preferredSize=budget<=MiB?128*KiB:budget<=3*MiB?256*KiB:MiB
  const maxPages=Math.min(64,Math.max(1,Math.floor(options.maxPages??Math.min(12,Math.ceil(budget/preferredSize)))))
  const boundScale=Math.max(1,options.boundsScale??1.24)
  const sampleMs=options.sampleMs??1200
  const idleMs=Math.max(0,options.idleMs??15000)
  const maxSize=Math.min(device.limits.maxStorageBufferBindingSize,device.limits.maxBufferSize)
  // Keep room for the ordinary compactor even if every optional stage is
  // requested. A small/fallback adapter never attempts a second depth pass.
  const allowDepth=options.hiz!==false&&budget>=2*MiB&&device.limits.maxStorageBuffersPerShaderStage>=4&&
    device.limits.maxBindGroups>=2&&device.limits.maxComputeWorkgroupSizeY>=8&&
    ((device.limits as any).maxStorageBuffersInVertexStage??1)>0&&!!device.createRenderPipelineAsync&&
    !renderer.logarithmicDepthBuffer&&!renderer.reversedDepthBuffer&&!backend.parameters?.reversedDepthBuffer
  const depthBudget=allowDepth?Math.max(0,Math.floor(Math.min(maxSize,budget*.375,options.hizBudgetBytes??3*MiB))):0
  let reservedDepth=depthBudget>=384*KiB?depthBudget:0
  const meshletBudget=options.meshlets!==false&&budget>=2*MiB&&device.limits.maxStorageBuffersPerShaderStage>=4?
    Math.floor(Math.min(maxSize,budget*.2,options.meshletBudgetBytes??2*MiB)):0
  let reservedClusters=meshletBudget>=96*KiB?meshletBudget:0
  const align=device.limits.minUniformBufferOffsetAlignment
  const step=Math.ceil(cullBytes/align)*align
  const dynamicOffsets=Uint32Array.from({length:drawsPerPage},(_,i)=>i*step)
  const sampleBytesPerPage=sampleMs>0?drawsPerPage*4:0
  const argumentBytes=commandBytes+sampleBytesPerPage
  const perPageBytes=step*drawsPerPage+argumentBytes
  const readbackBytes=sampleBytesPerPage*maxPages
  const hasFirst=device.features.has('indirect-first-instance')
  const matrix=new Matrix4(),frustum=new Frustum()
  const {draw,finishRender,createAttribute}=backend
  const submission=trackSubmit(renderer,finishRender)
  const relief=createTrackRelief(renderer)
  const dispose=renderer.dispose
  const stats={passes:0,indirectDraws:0,candidates:0,workgroups:0,latestDraws:0,
    latestCandidates:0,sampledCandidates:0,sampledVisible:0,sampledDraws:0,
    sampledAt:0,bufferBytes:0,capacityFallbacks:0,nonzeroFirstInstance:0,
    envelopeDraws:0,woodlandDraws:0,allocationFailures:0,subgroupDraws:0,
    stableDraws:0,multiTileDraws:0,budgetBytes:budget,peakBufferBytes:0,pages:0,
    retiredPages:0,recoveredDraws:0,hizPasses:0,hizFallbacks:0,hizCandidates:0,hizBudgetBytes:reservedDepth,
    textureBytes:0,meshletBudgetBytes:reservedClusters,meshletDraws:0,meshletFallbacks:0,relief:relief.stats,
    readbackBytes:0,pressuredViews:0,planeReuses:0,backfilledDraws:0,argumentUploadBytes:0,argumentReuseBytes:0,
    submission:submission.stats,insideDraws:0,insideInstances:0,smallDirectDraws:0,instanceBindingReuses:0,ribbonDirectDraws:0}
  let status='compiling',failure='',enabled=true,disposed=false
  let depthStatus=reservedDepth?'compiling':'disabled',depthFailure=''
  let depth:TrackHiZ|undefined
  let meshletStatus=reservedClusters?'compiling':'disabled',meshletFailure=''
  let meshlets:TrackMeshlets|undefined
  let subgroupPath=false
  type Pipelines={classify:GPUComputePipeline,scatter:GPUComputePipeline}
  let pipeline:Pipelines|undefined,depthPipeline:Pipelines|undefined
  let bindings:GPUBindGroupLayout
  let readback:GPUBuffer|undefined,pendingRead=false,lastRead=-Infinity,readFailed=false
  let allocating=false,full=false,nextTrim=0
  const trackedShaders=new WeakMap<object,{streams:any[],view:any,slot:number}>()
  const pages:ReturnType<typeof newPage>[]=[]
  type Batch={pages:ReturnType<typeof newPage>[],draws:number,candidates:number,
    camera?:any,scene?:any,pv:Matrix4,depthCandidates:number,depthVertices:number,largestInstance:number,ambiguous:boolean,meshletDraws:number,
    activeDepth?:TrackHiZ,sampledMeshlets:boolean,sampledDepth:boolean,sampleBytes:number,multiTile:number}
  const batches=new WeakMap<object,Batch>(),pool:Batch[]=[]
  const instances=makeBridge(),staticIndices=indexBridge()

  function dropDepth(error?:any){
    if(error){depthStatus='fallback';depthFailure=String(error?.message??error)}
    if(depth){
      meshlets?.detachDepth()
      stats.bufferBytes-=depth.stats.bufferBytes;stats.textureBytes=0
      depth.release();depth=undefined
    }
    reservedDepth=0;stats.hizBudgetBytes=0;depthPipeline=undefined;full=false
  }
  function suspendMeshlets(error:any){
    meshletStatus='fallback';meshletFailure=String(error?.message??error)
    // A nested camera can still own unsubmitted drawIndexedIndirect commands.
    // Release these streams only after the final owner has been submitted.
    if(!meshlets?.inUse())dropMeshlets()
  }
  function dropMeshlets(){
    if(meshlets){
      stats.bufferBytes-=meshlets.stats.bufferBytes
      meshlets.release();meshlets=undefined
    }
    reservedClusters=0;stats.meshletBudgetBytes=0;full=false
  }
  function viewBatch(key:GPUCommandEncoder){
    let batch=batches.get(key)
    if(!batch){
      batch=pool.pop()??{pages:[],pv:new Matrix4(),draws:0,candidates:0,depthCandidates:0,depthVertices:0,largestInstance:0,ambiguous:false,meshletDraws:0,
        sampledMeshlets:false,sampledDepth:false,sampleBytes:0,multiTile:0}
      batches.set(key,batch)
    }
    return batch
  }
  // Most track objects have the same identity world transform. Keep value
  // snapshots because Three mutates the camera and matrix objects in place.
  const viewProjection=new Matrix4(),projection=new Matrix4(),inverse=new Matrix4(),world=new Matrix4()
  const planes=new Float32Array(24)
  let projectionReady=false,planesReady=false,coordinateSystem:number|undefined
  function updateProjection(camera:any){
    if(projectionReady&&projection.equals(camera.projectionMatrix)&&inverse.equals(camera.matrixWorldInverse))return
    projection.copy(camera.projectionMatrix);inverse.copy(camera.matrixWorldInverse)
    viewProjection.multiplyMatrices(projection,inverse)
    projectionReady=true;planesReady=false
  }
  function writePlanes(camera:any,object:any,out:Float32Array,offset:number){
    updateProjection(camera)
    const coord=camera.coordinateSystem??WebGPUCoordinateSystem
    if(!planesReady||coord!==coordinateSystem||!world.equals(object.matrixWorld)){
      world.copy(object.matrixWorld);matrix.multiplyMatrices(viewProjection,world)
      frustum.setFromProjectionMatrix(matrix,coord)
      for(let i=0;i<6;i++){
        const plane=frustum.planes[i]
        plane.normal.toArray(planes,i*4);planes[i*4+3]=plane.constant+.15
      }
      planesReady=true;coordinateSystem=coord
    }else stats.planeReuses++
    out.set(planes,offset)
  }
  function depthView(batch:Batch,entry:any){
    const {scene,camera}=entry
    if(batch.ambiguous)return false
    updateProjection(camera)
    if(!batch.camera){batch.camera=camera;batch.scene=scene;batch.pv.copy(viewProjection)}
    else if(batch.camera!==camera||batch.scene!==scene||!batch.pv.equals(viewProjection))batch.ambiguous=true
    return !batch.ambiguous
  }

  function fail(error:any){
    if(disposed)return
    failure=String(error?.message??error)
    status='fallback';enabled=false
  }
  // The normal renderer owns the source buffer. Add STORAGE only for the
  // matrix views emitted by native-geometry. Already-created vertex-only
  // attributes and every WebGL resource keep their original behavior.
  function matrixStream(view:any){
    return view?.isInstancedInterleavedBuffer && view.columns?.length===4 &&
      (view.stride===16||view.stride===19) && view.array instanceof Float32Array &&
      view.count>=minInstances && view.array.byteLength<=maxSize
  }
  function create(this:any,attribute:any){
    if(!disposed&&enabled&&reservedDepth&&attribute?.trackGroundPositions&&attribute.itemSize===3&&
       attribute.array instanceof Float32Array&&attribute.array.byteLength<=maxSize&&
       ((device.limits as any).maxStorageBuffersInVertexStage??2)>=2)return this.createStorageAttribute(attribute)
    if(!disposed&&enabled&&matrixStream(attribute))return this.createStorageAttribute(attribute)
    return createAttribute.call(this,attribute)
  }
  function newPage(bytes:number,buffers:GPUBuffer[]){
    function allocate(descriptor:GPUBufferDescriptor){
      const buffer=device.createBuffer(descriptor)
      buffers.push(buffer)
      return buffer
    }
    const vertices=allocate({label:'APEX visible transforms + RGB',size:bytes,
      usage:GPUBufferUsage.STORAGE|GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
    const params=allocate({label:'APEX frustum jobs',size:step*drawsPerPage,
      usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const args=allocate({label:'APEX indirect race draws and visibility tiles',size:argumentBytes+maskBytes(bytes),
      usage:GPUBufferUsage.INDIRECT|GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC})
    const sample=!pages.length&&readbackBytes?allocate({label:'APEX visibility sample',size:readbackBytes,
      usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}):undefined
    const f32=new Float32Array(step*drawsPerPage/4)
    return {vertices,params,args,sample,f32,u32:new Uint32Array(f32.buffer),counts:new Uint32Array(wordsPerDraw*drawsPerPage),
      groups:new WeakMap<GPUBuffer,GPUBindGroup>(),active:[] as GPUBindGroup[],sources:[] as GPUBuffer[],
      used:0,draws:0,candidates:0,tiles:0,inUse:false,lastUse:performance.now(),dirtyFirst:drawsPerPage,dirtyEnd:0}
  }
  type Page=ReturnType<typeof newPage>
  function retire(before:number){
    // The first page also owns the shared sample buffer. Keep it warm, and
    // never release a page held by a nested shadow or reflection encoder.
    let bytes=0
    for(let i=pages.length-1;i>0;i--){
      const page=pages[i]
      if(page.inUse||page.lastUse>before)continue
      bytes+=page.vertices.size+page.params.size+page.args.size
      page.vertices.destroy();page.params.destroy();page.args.destroy()
      pages.splice(i,1);stats.retiredPages++
    }
    if(bytes){
      stats.bufferBytes-=bytes;stats.pages=pages.length
      full=false
    }
    return bytes
  }
  async function requestPage(bytes:number){
    if(full||allocating||pages.length>=maxPages||bytes>maxSize||disposed)return
    const instanceBytes=stats.bufferBytes-(depth?.stats.bufferBytes??0)-(meshlets?.stats.bufferBytes??0)
    const available=budget-reservedDepth-reservedClusters-instanceBytes-perPageBytes-(pages.length?0:readbackBytes)
    const target=Math.min(maxSize,Math.max(preferredSize,2**Math.ceil(Math.log2(bytes))))
    // Clamp the final page to the actual remaining byte budget, including
    // scratch, instead of rounding a partial page up to the next MiB.
    let size=target
    if(target+maskBytes(target)>available){
      size=Math.floor((available-maskBytes(Math.max(0,available)))/4)*4
      if(size<bytes){
        if(available<minInstances*64+maskBytes(minInstances*64))full=true
        if(!pages.length)fail('赛道实例显存预算不足')
        return
      }
    }
    allocating=true
    const buffers:GPUBuffer[]=[]
    try{
      // Scope only these allocations and pop synchronously before yielding to
      // Three. Never encode an indirect draw into an unconfirmed GPU buffer.
      device.pushErrorScope('out-of-memory')
      device.pushErrorScope('validation')
      let page:Page
      try{
        page=newPage(size,buffers)
      }finally{
        const [validation,allocation]=await Promise.all([device.popErrorScope(),device.popErrorScope()])
        if(validation||allocation)throw validation??allocation
      }
      if(disposed||status==='fallback')return
      pages.push(page)
      readback??=page.sample
      for(const b of buffers)stats.bufferBytes+=b.size
      stats.peakBufferBytes=Math.max(stats.peakBufferBytes,stats.bufferBytes)
      stats.pages=pages.length
      buffers.length=0
    }catch(error){
      full=true
      stats.allocationFailures++
      // Existing pages remain usable under memory pressure. Extra batches use
      // the original instance matrix with the same track window for this view.
      if(!pages.length)fail(error)
    }finally{
      for(const b of buffers)b.destroy()
      allocating=false
    }
  }
  function acquire(batch:{pages:Page[]},bytes:number){
    let page:Page|undefined
    for(const candidate of pages){
      if(!candidate.inUse&&candidate.vertices.size>=bytes){page=candidate;break}
    }
    if(!page){
      if(!allocating&&!full&&pages.length<maxPages)void requestPage(bytes)
      return
    }
    page.inUse=true;page.used=page.draws=page.candidates=page.tiles=0
    batch.pages.push(page)
    return page
  }
  function group(page:Page,source:GPUBuffer){
    let value=page.groups.get(source)
    if(!value){
      value=device.createBindGroup({label:'APEX instance compaction',layout:bindings,entries:[
        {binding:0,resource:{buffer:page.params,size:cullBytes}},
        {binding:1,resource:{buffer:source}},
        {binding:2,resource:{buffer:page.vertices}},
        {binding:3,resource:{buffer:page.args}}
      ]})
      page.groups.set(source,value)
    }
    return value
  }
  // Draw arguments are unchanged except instanceCount (the compute counter)
  // and firstInstance (the start of this compact output interval). The native
  // track window shim provides both legs independently when a lap wraps.
  function smallWindow(count:number,vertices:number){
    // Tiny quads can be cheaper to draw directly than to copy 64-76 bytes
    // per survivor and validate another indirect draw.
    return options.minInstances===undefined&&count*vertices<(count<96?12288:3072)
  }
  function record(job:any,indexed:boolean,vertices:number,count:number,start:number,base:number,first:number){
    const {entry,source,view,pass,slot,encoder}=job
    const tiles=Math.ceil(count/tileSize)
    if(!enabled||!pipeline||count<minInstances||first<0||first+count>view.count||
      !Number.isSafeInteger(first)||!Number.isSafeInteger(count)||vertices<=0||
      tiles>device.limits.maxComputeWorkgroupsPerDimension)return false
    // Near spectators and detailed trees can cost hundreds of triangles each.
    // Submit even a partial row, but avoid dispatching tiny fence fragments.
    if(smallWindow(count,vertices))return false
    const batch=viewBatch(encoder)
    const stride=view.stride*4,bytes=count*stride
    let page:Page|undefined=batch.pages.at(-1)
    let offset=page?Math.ceil(page.used/stride)*stride:0
    if(!page||offset+bytes>page.vertices.size||page.draws===drawsPerPage){
      // Large matrix windows can leave usable holes at the end of earlier
      // pages. Native draw order is independent of compute page order.
      page=undefined
      for(let i=batch.pages.length-2;i>=0;i--){
        const previous=batch.pages[i]
        if(previous.draws===drawsPerPage)continue
        offset=Math.ceil(previous.used/stride)*stride
        if(offset+bytes<=previous.vertices.size){page=previous;stats.backfilledDraws++;break}
      }
      if(!page){page=acquire(batch,bytes);offset=0}
    }
    if(!page){stats.capacityFallbacks++;return false}
    const id=page.draws,word=id*step/4,cmd=id*wordsPerDraw
    const {f32,u32,counts}=page
    const {geometry,object,scene,camera}=entry
    writePlanes(camera,object,f32,word)
    const box=object.layers.envelope??(object.layers.probe?geometry.boundingBox:null)
    if(box&&!box.isEmpty()){
      const {min,max}=box
      f32[word+24]=(min.x+max.x)*.5;f32[word+25]=(min.y+max.y)*.5;f32[word+26]=(min.z+max.z)*.5
      f32[word+36]=(max.x-min.x)*.5*job.scale+job.extra
      f32[word+37]=(max.y-min.y)*.5*job.scale+job.extra
      f32[word+38]=(max.z-min.z)*.5*job.scale+job.extra
      f32[word+39]=1
      stats.envelopeDraws++
    }else{
      const sphere=geometry.boundingSphere
      sphere.center.toArray(f32,word+24)
      f32[word+27]=sphere.radius*job.scale+job.extra
      f32[word+39]=0
    }
    // Match nativeWoodland's treeCoverage. The driver, not the mirror or
    // reflection camera, determines when the last crown disappears. Shadow
    // passes use the undeformed canopy and must keep the full casting range.
    f32[word+42]=0
    if(job.grove){
      const viewer=scene.userData.woodlandViewer??camera.position
      f32[word+40]=viewer.x;f32[word+41]=viewer.z
      f32[word+42]=745*745
      stats.woodlandDraws++
    }
    u32[word+28]=first;u32[word+29]=count;u32[word+30]=offset/4
    u32[word+31]=cmd+1;u32[word+32]=view.stride
    u32[word+33]=argumentBytes/4+page.tiles*tileWords;u32[word+34]=tiles
    u32[word+35]=0
    if(depth&&job.useDepth&&depthView(batch,entry)){
      matrix.toArray(f32,word+44)
      u32[word+35]=1;batch.depthCandidates+=count;batch.depthVertices+=vertices*count
      batch.largestInstance=Math.max(batch.largestInstance,vertices)
    }
    const firstOutput=hasFirst?offset/stride:0
    // The final tile always overwrites instanceCount, including empty draws.
    // The other four words can stay resident until a window or layout moves.
    const fourth=(indexed?base:firstOutput)>>>0,fifth=indexed?firstOutput:0
    if(counts[cmd]!==vertices||counts[cmd+2]!==start||counts[cmd+3]!==fourth||counts[cmd+4]!==fifth){
      counts[cmd]=vertices;counts[cmd+2]=start;counts[cmd+3]=fourth;counts[cmd+4]=fifth
      page.dirtyFirst=Math.min(page.dirtyFirst,id);page.dirtyEnd=id+1
    }
    page.active[id]=group(page,source)
    page.sources[id]=source
    if(tiles>1)page.tiles+=tiles
    page.draws++;page.used=offset+bytes;page.candidates+=count
    batch.draws++;batch.candidates+=count
    if(hasFirst){
      // Adjacent draws often share one packed GPU page. The firstInstance
      // word already points at this draw's own range inside the full buffer.
      if(job.bound===page.vertices)stats.instanceBindingReuses++
      else pass.setVertexBuffer(slot,page.vertices)
      job.bound=page.vertices
    }else{
      pass.setVertexBuffer(slot,page.vertices,offset,bytes)
      job.bound=null
    }
    if(indexed)pass.drawIndexedIndirect(page.args,cmd*4)
    else pass.drawIndirect(page.args,cmd*4)
    if(firstOutput!==0){
      if(!stats.nonzeroFirstInstance)consumed(device,'indirect-first-instance','赛道实例剔除与间接绘制')
      stats.nonzeroFirstInstance++
    }
    return true
  }
  // r170 binds resources synchronously inside draw(). Forward the current
  // pass through reusable adapters so every shadow and reflection avoids
  // constructing a fresh set of bound methods and native window wrappers.
  function drawState(state:any){
    return {
      setPipeline(pipeline:GPURenderPipeline){state.pass.setPipeline(pipeline)},
      setBindGroup(i:number,group:GPUBindGroup){state.pass.setBindGroup(i,group)},
      beginOcclusionQuery(i:number){state.pass.beginOcclusionQuery(i)},
      endOcclusionQuery(){state.pass.endOcclusionQuery()}
    }
  }
  function makeBridge(){
    const job:any={pass:null,slot:-1}
    function issue(indexed:boolean,vertices:number,count:number,start:number,base:number,first:number){
      let done=false
      try{done=record(job,indexed,vertices,count,start,base,first)}catch(error){fail(error)}
      if(done)return
      const pass=job.pass
      if(job.bound!==job.view)pass.setVertexBuffer(job.slot,job.source)
      job.bound=job.view
      if(indexed)pass.drawIndexed(vertices,count,start,base,first)
      else pass.draw(vertices,count,start,first)
    }
    return {job,...drawState(job),
      setIndexBuffer(buffer:GPUBuffer,format:GPUIndexFormat){job.pass.setIndexBuffer(buffer,format)},
      setVertexBuffer(i:number,buffer:GPUBuffer){if(i!==job.slot)job.pass.setVertexBuffer(i,buffer)},
      draw(v:number,n:number,s=0,f=0){issue(false,v,n,s,0,f)},
      drawIndexed(v:number,n:number,s=0,b=0,f=0){issue(true,v,n,s,b,f)}
    }
  }
  // The native renderer records both sections of a wrapped ribbon through
  // this bridge. Keep the original index binding available for either piece
  // independently, including a small tail after a successful compact draw.
  function indexBridge(){
    const state:any={entry:null,encoder:null,source:null,pass:null,format:'uint32'}
    return {state,...drawState(state),
      setVertexBuffer(i:number,buffer:GPUBuffer){state.pass.setVertexBuffer(i,buffer)},
      setIndexBuffer(buffer:GPUBuffer,format:GPUIndexFormat){state.source=buffer;state.format=format},
      drawIndexed(vertices:number,n=1,start=0,base=0,first=0){
        const {encoder,source,entry,format,pass}=state
        if(meshlets&&meshletStatus==='ready'&&n===1&&!base&&!first){
          try{
            const batch=viewBatch(encoder)
            const includeDepth=state.useDepth&&depth&&meshlets.canUseDepth(depth)&&depthView(batch,entry)
            if(meshlets.record(entry,encoder,pass,source,vertices,start,state)){
              if(includeDepth)batch.depthVertices+=vertices
              // Meshlet depth access is selected for the entire dispatch.
              // Never use one camera's pyramid for a mixed-view encoder.
              else if(depth&&meshlets.canUseDepth(depth))batch.ambiguous=true
              batch.meshletDraws++
              return
            }
          }catch(error){suspendMeshlets(error)}
        }
        stats.meshletFallbacks++
        if(state.bound!==state.index)pass.setIndexBuffer(source,format)
        state.bound=state.index;pass.drawIndexed(vertices,n,start,base,first)
      }
    }
  }
  function drawStatic(entry:any,ctx:any,info:any,index:any,source:GPUBuffer,useDepth:boolean){
    const pass=ctx.currentPass
    const bridge=staticIndices.state.pass?indexBridge():staticIndices
    const state=bridge.state
    state.pass=pass;state.entry=entry;state.encoder=ctx.encoder;state.source=source;state.useDepth=useDepth
    state.bound=ctx.currentSets.index;state.index=index
    state.format=index.array instanceof Uint16Array?'uint16':'uint32'
    ctx.currentPass=bridge
    try{return draw.call(backend,entry,info)}finally{
      ctx.currentPass=pass;ctx.currentSets.index=state.bound
      state.entry=state.encoder=state.source=state.pass=state.bound=state.index=null
    }
  }
  function drawRacing(this:any,entry:any,info:any){
    if(!enabled||disposed||!pipeline||!entry.scene?.userData?.sun)return draw.call(this,entry,info)
    const {object,geometry,matrixView:view,camera,material}=entry
    if(!object.isBatchedMesh&&!geometry.indirect&&(entry.drawRange?.count===0||entry.group?.count===0))return draw.call(this,entry,info)
    const depthViewEnabled=!!depth&&camera?.isPerspectiveCamera&&entry.context?.depth&&
      entry.context.width>=480&&entry.context.height>=240&&depth.wantsView(camera,entry.scene)
    if(depth&&depthViewEnabled){
      // The native pass has not been submitted yet. Keep the GPU stream
      // owners for this encoder only, including draws that are not instanced.
      try{depth.collect(entry)}catch(error){dropDepth(error)}
    }
    // Each remaining 16-quad leaf already meets the CPU frustum. A coarser
    // 64-triangle cluster cannot narrow either leg without independent Z.
    if(!object.isInstancedMesh&&entry.drawRange?.ribbonInside===camera&&camera&&
       (!depthViewEnabled||!depth||!meshlets?.canUseDepth(depth))){
      stats.ribbonDirectDraws++;return draw.call(this,entry,info)
    }
    if(meshlets&&meshletStatus==='ready'&&!object.isInstancedMesh&&meshlets.eligible(entry)){
      const ctx=this.get(entry.context),index=entry.getIndex(),source=index&&this.get(index).buffer
      if(ctx.encoder&&ctx.currentPass?.drawIndexedIndirect&&source&&source.usage&GPUBufferUsage.COPY_SRC){
        return drawStatic(entry,ctx,info,index,source,depthViewEnabled)
      }
    }
    if(!view||!object.isInstancedMesh||
       object.frustumCulled===false||object.userData?.gpuDriven===false||
       geometry.userData?.gpuDriven===false||object.isBatchedMesh||object.morphTexture||entry.bundle||
       entry.drawRange?.ribbonTail||geometry.indirect||geometry.isInstancedBufferGeometry||
       material.transparent||material.wireframe||material.displacementMap||!material.depthWrite||
       !camera?.projectionMatrix||camera.isArrayCamera||!matrixStream(view))return draw.call(this,entry,info)
    // Test the larger leg before looking up GPU resources or binding the
    // bridge. A short first leg can still wrap into a large useful second leg.
    const span=Math.max(object.count,object.layers.tailCount??0)
    if(span<minInstances)return draw.call(this,entry,info)
    const vertices=Math.min(geometry.index?.count??geometry.attributes.position?.count??Infinity,
      entry.drawRange?.count??Infinity,entry.group?.count??Infinity)
    if(smallWindow(span,vertices)){stats.smallDirectDraws++;return draw.call(this,entry,info)}
    const grove=geometry.userData?.woodland&&geometry.userData?.near&&camera.isPerspectiveCamera&&
      !material.isShadowNodeMaterial&&!!material.positionNode
    const useDepth=depthViewEnabled&&!!depth&&opaqueTrackMesh(entry)&&!object.occlusionTest
    // The CPU has proved the whole animated envelope is inside THIS view.
    // Keep the native firstInstance/tail windows and bypass the compute job
    // only when there is no independent depth or tree-distance test left.
    if(!grove&&!useDepth&&object.layers.insideView===camera){
      stats.insideDraws++;stats.insideInstances+=object.count+(object.layers.tailCount??0)
      return draw.call(this,entry,info)
    }
    const ctx=this.get(entry.context),pass=ctx.currentPass,encoder=ctx.encoder
    const source:GPUBuffer=this.get(view).buffer
    if(!source||!(source.usage&GPUBufferUsage.STORAGE)||!(source.usage&GPUBufferUsage.COPY_SRC)||
       !encoder||!pass?.drawIndexedIndirect||!pass?.drawIndirect||
       source.size<view.array.byteLength||source.size>maxSize)return draw.call(this,entry,info)
    const streams=entry.getVertexBuffers()
    let layout=trackedShaders.get(entry)
    if(!layout||layout.streams!==streams||layout.view!==view){
      // Compaction changes the absolute instance index. Do not alter shaders
      // which use that number to address a separate palette or animation table.
      const code=entry.getNodeBuilderState()?.vertexShader??''
      let slot=streams.indexOf(view)
      if(/@builtin\s*\(\s*instance_index\s*\)/.test(code))slot=-1
      for(const a of streams)if(a!==view&&(a.isInstancedBufferAttribute||a.isInstancedInterleavedBuffer))slot=-1
      layout={streams,view,slot};trackedShaders.set(entry,layout)
    }
    const {slot}=layout
    if(slot<0)return draw.call(this,entry,info)
    if(!geometry.boundingSphere)geometry.computeBoundingSphere()
    const bounds=geometry.boundingSphere
    if(!bounds||!Number.isFinite(bounds.radius)||bounds.radius<=0)return draw.call(this,entry,info)
    const bridge=instances.job.pass?makeBridge():instances
    const job=bridge.job
    job.pass=pass;job.entry=entry;job.view=view;job.encoder=encoder;job.source=source;job.slot=slot
    job.bound=ctx.currentSets.attributes[slot]
    job.useDepth=useDepth;job.grove=grove
    job.scale=Math.max(boundScale,geometry.userData?.woodland?1.55:1)
    job.extra=Math.max(0,object.userData?.gpuDrivenPadding??geometry.userData?.gpuDrivenPadding??0.12)
    ctx.currentPass=bridge
    try{return draw.call(this,entry,info)}finally{
      ctx.currentPass=pass
      // GPUBuffer and BufferAttribute have distinct identities. A subsequent
      // ordinary Three draw will always restore its own vertex stream.
      ctx.currentSets.attributes[slot]=job.bound
      job.entry=job.view=job.source=job.encoder=job.pass=job.bound=null
    }
  }
  function dispatch(key:GPUCommandEncoder,batch:Batch,normal:Pipelines,now:number){
    // Finish all visibility work before the original render encoder. Publish
    // residency and start mapping samples only after the combined submission.
      let commands=device.createCommandEncoder({label:'APEX race visibility'})
      let activeDepth:TrackHiZ|undefined
      const pressured=renderer.domElement?.readbackPressure===true
      if(pressured)stats.pressuredViews++
      const usesDepth=batch.depthVertices>0
      if(depth&&depthPipeline&&usesDepth&&!batch.ambiguous){
        try{
          if(depth.encode(key,commands,batch.camera,batch.scene,batch.depthVertices,now,pressured,batch.largestInstance))activeDepth=depth
        }catch(error){
          // Discard any incomplete prepass before recording the original
          // frustum-only jobs. The already encoded native draws remain valid.
          dropDepth(error)
          commands=device.createCommandEncoder({label:'APEX race frustum fallback'})
        }
      }
      if(usesDepth&&!activeDepth)stats.hizFallbacks++
      let sampledMeshlets=false
      if(meshlets&&batch.meshletDraws){
        if(meshletStatus==='ready'){
          try{sampledMeshlets=meshlets.encode(key,commands,activeDepth,now,pressured)}catch(error){
            suspendMeshlets(error)
            // An incomplete compute pass cannot be reused. Abandon only this
            // encoder and rebuild all pending indexed windows by direct copy.
            commands=device.createCommandEncoder({label:'APEX unculled terrain recovery'})
            activeDepth=undefined
            meshlets.recover(key,commands)
          }
        }else meshlets.recover(key,commands)
      }
      const pipeline=activeDepth?depthPipeline!:normal
      const sample=!pressured&&batch.draws>0&&!!readback&&!readFailed&&!pendingRead&&now-lastRead>=sampleMs
      const telemetry=(sample?1:0)|(activeDepth?.sampling?2:0)
      let multiTile=0
      if(batch.draws){
      const pass=commands.beginComputePass({label:'Track instance frustum culling'})
      pass.setPipeline(pipeline.classify)
      if(activeDepth)pass.setBindGroup(1,activeDepth.zGroup)
      for(const page of batch.pages){
        if(!page.draws)continue
        for(let i=0;i<page.draws;i++)page.u32[i*step/4+43]=telemetry
        device.queue.writeBuffer(page.params,0,page.f32.buffer,0,page.draws*step)
        let uploaded=0
        if(page.dirtyEnd){
          const first=page.dirtyFirst*wordsPerDraw,words=(page.dirtyEnd-page.dirtyFirst)*wordsPerDraw
          device.queue.writeBuffer(page.args,first*4,page.counts,first,words)
          uploaded=words*4;page.dirtyFirst=drawsPerPage;page.dirtyEnd=0
        }
        stats.argumentUploadBytes+=uploaded;stats.argumentReuseBytes+=page.draws*wordsPerDraw*4-uploaded
        for(let i=0;i<page.draws;i++){
          const groups=page.u32[i*step/4+34]
          pass.setBindGroup(0,page.active[i],dynamicOffsets,i,1)
          pass.dispatchWorkgroups(groups)
          stats.workgroups+=groups
          if(groups>1)multiTile++
        }
      }
      if(multiTile){
        pass.setPipeline(pipeline.scatter)
        for(const page of batch.pages){
          if(!page.tiles)continue
          for(let i=0;i<page.draws;i++){
            const groups=page.u32[i*step/4+34]
            if(groups<2)continue
            pass.setBindGroup(0,page.active[i],dynamicOffsets,i,1)
            const scatterGroups=Math.ceil(groups/Math.ceil(groups/maxScatterGroups))
            pass.dispatchWorkgroups(scatterGroups)
            stats.workgroups+=scatterGroups
          }
        }
      }
      pass.end()
      }
      const sampledDepth=activeDepth?.read(commands,now)??false
      let sampleBytes=0
      if(sample&&readback){
        for(const page of batch.pages){
          if(!page.draws)continue
          const bytes=page.draws*4
          commands.copyBufferToBuffer(page.args,commandBytes,readback,sampleBytes,bytes)
          sampleBytes+=bytes
        }
      }
      batch.activeDepth=activeDepth;batch.sampledDepth=sampledDepth;batch.sampledMeshlets=sampledMeshlets
      batch.sampleBytes=sampleBytes;batch.multiTile=multiTile
      return commands.finish()
  }
  function submitted(key:GPUCommandEncoder,batch:Batch,now:number){
      const {activeDepth,sampledDepth,sampledMeshlets,sampleBytes,multiTile}=batch
      if(meshlets&&batch.meshletDraws&&meshletStatus==='ready'){
        meshlets.submitted(key,sampledMeshlets,now);stats.meshletDraws+=batch.meshletDraws
      }
      if(activeDepth){
        stats.hizPasses++;stats.hizCandidates+=batch.depthCandidates
        activeDepth.submitted(sampledDepth,now)
      }
      if(subgroupPath&&batch.draws){
        if(!stats.subgroupDraws)consumed(device,'subgroups','赛道可见性掩码及有序压缩')
        stats.subgroupDraws+=batch.draws
      }
      stats.stableDraws+=batch.draws;stats.multiTileDraws+=multiTile
      stats.passes++;stats.indirectDraws+=batch.draws;stats.candidates+=batch.candidates
      stats.latestDraws=batch.draws;stats.latestCandidates=batch.candidates
      if(sampleBytes&&readback){
        const buffer=readback,{candidates,draws}=batch
        lastRead=now;pendingRead=true;stats.readbackBytes+=sampleBytes
        buffer.mapAsync(GPUMapMode.READ,0,sampleBytes).then(()=>{
          if(disposed)return
          try{
            const args=new Uint32Array(buffer.getMappedRange(0,sampleBytes))
            let visible=0
            for(let i=0;i<args.length;i++)visible+=args[i]
            stats.sampledAt=now;stats.sampledVisible=visible;stats.sampledCandidates=candidates;stats.sampledDraws=draws
          }finally{buffer.unmap()}
        }).catch(()=>{readFailed=true}).finally(()=>{pendingRead=false})
      }
  }
  function copyUnculled(key:GPUCommandEncoder,batch:Batch){
    // An encoded draw cannot be undone. If dispatch throws before submission,
    // populate those same output slices and indirect arguments from the full
    // input windows by GPU copy. The next frame resumes the native draw path.
    const encoder=device.createCommandEncoder({label:'APEX recover track instance windows'})
    if(batch.meshletDraws)meshlets?.recover(key,encoder)
    for(const page of batch.pages){
      for(let id=0;id<page.draws;id++){
        const at=id*step/4,data=page.u32,stride=data[at+32]*4,count=data[at+29]
        encoder.copyBufferToBuffer(page.sources[id],data[at+28]*stride,page.vertices,data[at+30]*4,count*stride)
        page.counts[id*wordsPerDraw+1]=count
      }
      if(page.draws)device.queue.writeBuffer(page.args,0,page.counts,0,page.draws*wordsPerDraw)
    }
    stats.recoveredDraws+=batch.draws
    return encoder.finish()
  }
  function finish(this:any,context:any,weather?:GPUCommandBuffer){
    const key=this.get(context).encoder,batch=batches.get(key),now=performance.now()
    if(now>=nextTrim){
      if(pages.length>1)retire(now-idleMs)
      nextTrim=now+Math.max(1000,Math.min(5000,idleMs/3))
    }
    if(!batch){depth?.recycle(key);meshlets?.recycle(key);return submission.finish(context,weather)}
    batches.delete(key)
    try{
      let visibility:GPUCommandBuffer|undefined,encoded=false
      if((batch.draws||batch.meshletDraws)&&pipeline){
        try{visibility=dispatch(key,batch,pipeline,now);encoded=true}
        catch(error){fail(error);visibility=copyUnculled(key,batch)}
      }
      const result=submission.finish(context,weather,visibility)
      if(encoded)submitted(key,batch,now)
      return result
    }finally{
      depth?.recycle(key)
      meshlets?.recycle(key)
      if(meshletStatus==='fallback'&&meshlets&&!meshlets.inUse())dropMeshlets()
      for(const page of batch.pages){
        page.inUse=false;page.lastUse=now;page.active.length=page.sources.length=0
      }
      batch.pages.length=0;batch.camera=batch.scene=batch.activeDepth=undefined;batch.ambiguous=false
      batch.draws=batch.candidates=batch.depthCandidates=batch.depthVertices=batch.largestInstance=batch.meshletDraws=0
      if(pool.length<3)pool.push(batch)
    }
  }
  finish[acceptsTrackCommands]=true
  function release(){
    if(disposed)return
    disposed=true;status='disposed';enabled=false
    if(backend.draw===drawRacing)backend.draw=draw
    if(backend.createAttribute===create)backend.createAttribute=createAttribute
    if(backend.finishRender===finish)backend.finishRender=finishRender
    if(renderer.dispose===destroy)renderer.dispose=dispose
    dropDepth();depthStatus='disposed'
    relief.release()
    dropMeshlets();meshletStatus='disposed'
    for(const p of pages){p.vertices.destroy();p.params.destroy();p.args.destroy()}
    readback?.destroy();pages.length=0;stats.bufferBytes=0;stats.pages=0
    installations.delete(renderer)
    if(renderer.gpuDrivenRacing===api)delete renderer.gpuDrivenRacing
  }
  function destroy(this:any,...args:any[]){release();return dispose.apply(this,args)}
  async function compile(layout:GPUPipelineLayout,subgroups:boolean,withDepth=false){
    device.pushErrorScope('validation')
    let promise:Promise<[GPUComputePipeline,GPUComputePipeline]>
    try{
      const module=device.createShaderModule({label:'APEX track instance culling',code:cullWGSL(subgroups,withDepth)})
      promise=Promise.all([
        device.createComputePipelineAsync({label:'APEX classify track instances',layout,compute:{module,entryPoint:'classify'}}),
        device.createComputePipelineAsync({label:'APEX stable track compaction',layout,compute:{module,entryPoint:'scatter'}})
      ])
    }catch(error){
      await device.popErrorScope()
      throw error
    }
    // Pop before yielding to another renderer or to an unrelated shader build.
    const [[classify,scatter],validation]=await Promise.all([promise,device.popErrorScope()])
    if(validation)throw validation
    return {classify,scatter}
  }
  async function initializeDepth(){
    let candidate:TrackHiZ|undefined
    try{
      candidate=await createTrackHiZ(renderer,reservedDepth,options.depthClipControl!==false,options.hizSampleMs??sampleMs,
        options.floatDepthBlend!==false)
      if(disposed||!pipeline||status==='fallback')return
      const zLayout=candidate.zLayout
      const layout=await trackChecked(device,()=>device.createPipelineLayout({label:'APEX track depth visibility',bindGroupLayouts:[bindings,zLayout]}))
      const compiled=await compile(layout,subgroupPath,true)
      if(disposed||!pipeline||!reservedDepth||!enabled&&failure)return
      depthPipeline=compiled;depth=candidate;candidate=undefined;depthStatus='ready'
      stats.bufferBytes+=depth.stats.bufferBytes;stats.textureBytes=depth.stats.textureBytes
      stats.peakBufferBytes=Math.max(stats.peakBufferBytes,stats.bufferBytes)
      if(meshlets)void meshlets.attachDepth(depth)
    }catch(error){if(!disposed)dropDepth(error)}finally{candidate?.release()}
  }
  async function initializeMeshlets(){
    let candidate:TrackMeshlets|undefined
    try{
      candidate=await createTrackMeshlets(renderer,reservedClusters,options.subgroups!==false&&options.subgroupSizeControl!==false,
        sampleMs,options.atomicRanges!==false)
      if(disposed||!pipeline||!reservedClusters||status==='fallback')return
      meshlets=candidate;candidate=undefined;meshletStatus='ready'
      stats.bufferBytes+=meshlets.stats.bufferBytes
      stats.peakBufferBytes=Math.max(stats.peakBufferBytes,stats.bufferBytes)
      if(depth)void meshlets.attachDepth(depth)
    }catch(error){if(!disposed)suspendMeshlets(error)}finally{candidate?.release()}
  }
  async function initialize(layout:GPUPipelineLayout){
    let value:Pipelines|undefined
    if(options.subgroups!==false&&device.features.has('subgroups')){
      // An older browser may expose subgroups but not all reduction builtins.
      // The scalar workgroup path uses the identical buffers and commands.
      try{value=await compile(layout,true);subgroupPath=true}catch{}
    }
    if(disposed)return
    value??=await compile(layout,false)
    if(disposed)return
    await requestPage(minInstances*76)
    if(!disposed&&pages.length){
      pipeline=value;status='ready'
      if(reservedDepth)void initializeDepth()
      if(reservedClusters)void initializeMeshlets()
    }
  }
  const api={stats,release,terrainRelief:()=>enabled&&budget>=2*MiB?relief.acquire():undefined,
    trim(){meshlets?.trim();return retire(Infinity)},get status(){return status},get failure(){return failure},
    get hiz(){return depth?.stats},get hizStatus(){return depthStatus},get hizFailure(){return depthFailure},
    get meshlets(){return meshlets?.stats},get meshletStatus(){return meshletStatus},get meshletFailure(){return meshletFailure},
    get subgroups(){return subgroupPath&&!!pipeline&&!disposed},
    get enabled(){return enabled&&!disposed},set enabled(v:boolean){enabled=!!v&&!disposed&&status!=='fallback'}}
  try{
    bindings=device.createBindGroupLayout({label:'APEX culling bindings',entries:[
      {binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:cullBytes}},
      {binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:'read-only-storage'}},
      {binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:'storage'}},
      {binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:'storage'}}
    ]})
    const layout=device.createPipelineLayout({label:'APEX instance visibility',bindGroupLayouts:[bindings]})
    void initialize(layout).catch(fail)
    backend.createAttribute=create;backend.draw=drawRacing;backend.finishRender=finish
    renderer.dispose=destroy
  }catch(error){fail(error)}
  renderer.gpuDrivenRacing=api
  return api
}

/** Install once per native racing renderer. WebGL and incompatible renderers are untouched. */
export function installGpuDrivenRacing(renderer:any,options:RacingOptions={}){
  const backend=renderer?.backend,device=backend?.device
  if(!renderer?.isWebGPURenderer||!backend?.isWebGPUBackend||!backend.instanceRanges||
    !device?.createComputePipelineAsync||!backend.createStorageAttribute||
    device.limits.maxStorageBuffersPerShaderStage<3||device.limits.maxComputeInvocationsPerWorkgroup<64||
    device.limits.maxComputeWorkgroupSizeX<64||!globalThis.GPUBufferUsage)return null
  const existing=installations.get(renderer)
  if(existing)return existing
  const driver=attach(renderer,options)
  installations.set(renderer,driver)
  return driver
}
