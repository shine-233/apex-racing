import {Matrix4,StaticDrawUsage} from 'three'
import {opaqueTrackMesh,trackChecked,hiZTest,type TrackHiZ} from './gpu-track-hiz.ts'
import {consumed} from './gpu-features.ts'
import {ribbonBlock,ribbonBounds} from './track-ribbon-index.js'

// Every visible interval retains its original triangle order and index width.
// Workgroups compact the interval in two phases. Only the bounds and per-view
// clip transforms are uploaded. The actual indices stay on the GPU.
const triangles=64,indices=triangles*3,maxClusters=512,slots=96,headerWords=24,boxWords=8
// Each endpoint occupies two u32 words. Both kernels use precisely the same
// 16 bytes per draw, followed by a padded {workgroupCountX, Y, Z} header.
const sampleStart=slots*5,firstRank=sampleStart+slots,rangeBytes=slots*16,queueBytes=rangeBytes+16
function meshletCode(depth:boolean,wave:number,outputWord:number,copyList:number,queued=false,atomicRange=false){
  const prefix=(wave?'enable subgroups; enable subgroup_size_control;':'')+(atomicRange?'enable atomic_vec2u_min_max;':'')
  const group=wave?'@subgroup_size('+wave+')':''
  return prefix+`
${depth?hiZTest:''}
struct Draw {
  clip:mat4x4f,
  span:vec4u,
  counts:vec4u,
}
struct Bounds { center:vec4f, extent:vec4f }
struct Manifest { draws:array<Draw,${slots}>, boxes:array<Bounds> }
@group(0) @binding(0) var<storage,read> manifest:Manifest;
@group(0) @binding(1) var<storage,read_write> stream:array<u32>;
@group(0) @binding(2) var<storage,read_write> commands:array<u32>;
${queued?`${atomicRange?'struct Extremes {lo:atomic<vec2u>,hi:atomic<vec2u>}':''}
struct RangeQueue {pairs:array<${atomicRange?'Extremes':'vec4u'},${slots}>,groups:atomic<u32>,y:u32,z:u32}
@group(0) @binding(3) var<storage,read_write> endpoints:RangeQueue;`:''}
var<workgroup> reuseSource:u32;
${queued&&!atomicRange?'var<workgroup> queueBase:u32;':''}
var<workgroup> bits:array<atomic<u32>,${maxClusters/32}>;
var<workgroup> offsets:array<u32,${maxClusters/32}>;
fn visible(clip:mat4x4f,box:Bounds,sampleDepth:bool)->bool{
  let mid=clip*vec4f(box.center.xyz,1.);
  let h=box.extent.xyz;
  let x=clip[0]*h.x;let y=clip[1]*h.y;let z=clip[2]*h.z;
  let r=abs(x)+abs(y)+abs(z);
  let w=mid.w+r.w+.001;
  if(any(abs(mid.xy)>vec2f(w)+r.xy)||mid.z+r.z < -.001||mid.z-r.z>w){return false;}
  ${depth?'if(obscured(mid,x,y,z,1u,sampleDepth)){return false;}':''}
  return true;
}
@compute @workgroup_size(64) ${group}
fn classify(@builtin(workgroup_id) gid:vec3u,@builtin(local_invocation_index) lane:u32){
  let draw=manifest.draws[gid.x];
  let first=draw.span.x;
  let n=draw.span.y;
  for(var pair=0u;pair<(n+63u)/64u;pair++){
    let i=pair*64u+lane;
    var live=false;
    if(i<n){live=visible(draw.clip,manifest.boxes[first+i],(draw.counts.z&2u)!=0u);}
    let bit=1u<<(lane&31u);
    ${wave?`let low=subgroupOr(select(0u,bit,live&&lane<32u));
    let high=subgroupOr(select(0u,bit,live&&lane>=32u));
    if(subgroupElect()){
      if(low!=0u){atomicOr(&bits[pair*2u],low);}
      if(high!=0u){atomicOr(&bits[pair*2u+1u],high);}
    }`:'if(live){atomicOr(&bits[i/32u],bit);}'}
  }
  workgroupBarrier();
  if(lane==0u){
    var prefix=0u;
    ${atomicRange?'':'var firstLive=n;var lastLive=0u;'}
    for(var m=0u;m<(n+31u)/32u;m++){
      offsets[m]=prefix;
      let selected=atomicLoad(&bits[m]);
      prefix+=countOneBits(selected);
      ${atomicRange?'':`if(selected!=0u){
        firstLive=min(firstLive,m*32u+firstTrailingBit(selected));
        lastLive=m*32u+firstLeadingBit(selected);
      }`}
    }
    let last=n-1u;
    let tail=(atomicLoad(&bits[last/32u])&(1u<<(last&31u)))!=0u;
    let count=prefix*${indices}u-select(0u,n*${indices}u-draw.counts.x,tail);
    let cmd=gid.x*5u;
    commands[cmd]=count;commands[cmd+1u]=1u;
    commands[cmd+2u]=(${outputWord}u+draw.span.z)*draw.span.w;commands[cmd+3u]=0u;commands[cmd+4u]=0u;
    ${atomicRange?'reuseSource=select(0u,1u,count==0u||count==draw.counts.x);':`
    // Core WebGPU can reuse a contiguous span without 64-bit atomics. The
    // lane which owns the scan already has both ends and the exact count.
    let start=draw.span.z*draw.span.w+firstLive*${indices}u;
    let contiguous=prefix>0u&&lastLive+1u-firstLive==prefix;
    if(contiguous){commands[cmd+2u]=start;}
    reuseSource=select(0u,1u,count==0u||contiguous);
    // The core path already knows both endpoints. Reserve a compact range
    // once per disjoint draw and let scatter read descriptors in queue order.
    ${queued?'if(reuseSource==0u){queueBase=atomicAdd(&endpoints.groups,prefix);}':''}`}
    if((draw.counts.z&1u)!=0u){commands[${sampleStart}u+gid.x]=count|(reuseSource<<31u);}
  }
  workgroupBarrier();
  ${queued?'if(reuseSource!=0u){return;}':''}
  for(var i=lane;i<n;i+=64u){
    let mask=atomicLoad(&bits[i/32u]);
    let bit=1u<<(i&31u);
    let prior=offsets[i/32u]+countOneBits(mask&(bit-1u));
    let live=(mask&bit)!=0u&&reuseSource==0u;
    ${queued?'if(!live){continue;}':''}
    let rank=${firstRank}u+(${queued&&!atomicRange?'queueBase':'first'}+${queued?'prior':'i'})*2u;
    let step=${indices}u/draw.span.w;
    commands[rank]=draw.span.z+i*step;
    let size=min(step,draw.counts.y-i*step);
    ${atomicRange?`// The low 32 bits carry the index endpoint paired with the
    // cluster number in the high half. Update at most once per live run.
    let index=draw.span.z*draw.span.w+i*${indices}u;
    if((mask&(bit>>1u))==0u){atomicStoreMin(&endpoints.pairs[gid.x].lo,vec2u(index,i));}
    if((mask&(bit<<1u))==0u){
      let stop=index+min(${indices}u,draw.counts.x-i*${indices}u);
      atomicStoreMax(&endpoints.pairs[gid.x].hi,vec2u(stop,i));
    }`:''}
    // Store the packed destination and length. An omitted cluster has size 0.
    commands[rank+1u]=select(0u,((draw.span.z+prior*step)<<8u)|size,live);
  }
}
@compute @workgroup_size(64)
fn scatter(@builtin(workgroup_id) gid:vec3u,@builtin(local_invocation_index) lane:u32){
  let id=${atomicRange?'commands['+copyList+'u+gid.x]':'gid.x'};
  let at=${firstRank}u+id*2u;
  let dst=commands[at+1u];
  let start=commands[at];
  for(var i=lane;i<(dst&255u);i+=64u){stream[${outputWord}u+(dst>>8u)+i]=stream[start+i];}
}`
}

// A separate dispatch observes both 64-bit winners as ordinary words. A
// contiguous visible run needs only a firstIndex edit. All other draws append
// just their surviving physical clusters to one indirect scatter queue.
function resolveCode(copyList:number){return `
struct Draw {clip:mat4x4f,span:vec4u,counts:vec4u}
struct Queue {pairs:array<vec4u,${slots}>,groups:atomic<u32>,y:u32,z:u32}
@group(0) @binding(0) var<storage,read> jobs:array<Draw>;
@group(0) @binding(2) var<storage,read_write> commands:array<u32>;
@group(0) @binding(3) var<storage,read_write> queue:Queue;
var<workgroup> base:u32;
@compute @workgroup_size(64)
fn resolve(@builtin(workgroup_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
  let cmd=id.x*5u;
  let count=commands[cmd];
  let draw=jobs[id.x];
  let range=queue.pairs[id.x];
  let n=(count+${indices-1}u)/${indices}u;
  let full=count==draw.counts.x;
  let contiguous=full||(count>0u&&range.w-range.y+1u==n&&range.z-range.x==count);
  if(lane==0u){
    if(contiguous){
      commands[cmd+2u]=select(range.x,draw.span.z*draw.span.w,full);
      if((draw.counts.z&1u)!=0u){commands[${sampleStart}u+id.x]=count|0x80000000u;}
    }
    else if(count!=0u){base=atomicAdd(&queue.groups,n);}
  }
  workgroupBarrier();
  if(!contiguous){
    for(var i=lane;i<n;i+=64u){commands[${copyList}u+base+i]=draw.span.x+i;}
  }
}`}

type Bounds={data:Float32Array,revision:number,position:any,index:any,pVersion:number,iVersion:number}
let nextRevision=0
const boundsCache=new WeakMap<object,Bounds>()
function boundsFor(entry:any,index:any){
  const {geometry}=entry,position=geometry.attributes.position
  const previous=boundsCache.get(geometry)
  if(previous&&previous.position===position&&previous.index===index&&previous.pVersion===position.version&&previous.iVersion===index.version)return previous
  // Build once per static asset revision, independently of the moving draw
  // window. A partial first/last cluster uses the union of its parent boxes.
  const points=position.array,order=index.array,length=order.length
  const data=new Float32Array(Math.ceil(length/indices)*boxWords)
  const leaves=indices===2*ribbonBlock&&geometry.index===index?ribbonBounds(geometry):undefined
  for(let i=0,start=0;start<length;start+=indices,i+=boxWords){
    if(leaves){
      // Reuse measured three-dimensional leaf boxes, including bank and
      // bridge clearance. The final cluster may have only one leaf.
      const a=start/ribbonBlock*6,b=Math.min(a+6,leaves.length-6)
      for(let axis=0;axis<3;axis++){
        data[i+axis]=Math.min(leaves[a+axis],leaves[b+axis])
        data[i+4+axis]=Math.max(leaves[a+3+axis],leaves[b+3+axis])
      }
      continue
    }
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
    const end=Math.min(start+indices,length)
    for(let s=start;s<end;s++){
      const o=order[s]*3,x=points[o],y=points[o+1],z=points[o+2]
      minX=Math.min(x,minX);minY=Math.min(y,minY);minZ=Math.min(z,minZ)
      maxX=Math.max(x,maxX);maxY=Math.max(y,maxY);maxZ=Math.max(z,maxZ)
    }
    data[i]=minX;data[i+1]=minY;data[i+2]=minZ
    data[i+4]=maxX;data[i+5]=maxY;data[i+6]=maxZ
  }
  const bounds={data,revision:++nextRevision,position,index,pVersion:position.version,iVersion:index.version}
  boundsCache.set(geometry,bounds)
  return bounds
}

export async function createTrackMeshlets(renderer:any,budget:number,waveSizes:boolean,sampleMs:number,allowRanges=true){
  const backend=renderer.backend,device:GPUDevice=backend.device
  const headerBytes=slots*headerWords*4,commandBytes=slots*20
  const queued=device.limits.maxStorageBuffersPerShaderStage>=4
  let atomicSupported=queued&&allowRanges&&device.features.has('atomic-vec2u-min-max' as GPUFeatureName)
  const rangeCost=queued?queueBytes+12:0
  const readbackBytes=sampleMs>0?slots*4+(queued?4:0):0
  const fixed=headerBytes+firstRank*4+readbackBytes+rangeCost
  const perCluster=boxWords*4+8+(atomicSupported?4:0)
  // Both views of the packed stream occupy a single INDEX/STORAGE buffer.
  // Its first half preserves the untouched source ranges for direct reuse.
  const capacity=Math.min(0xffffff*4,Math.floor(device.limits.maxStorageBufferBindingSize/8)*4,
    Math.floor((budget-fixed-slots*perCluster)/(2+perCluster/(indices*2))/4)*4)
  const clusterCount=Math.min(device.limits.maxComputeWorkgroupsPerDimension,Math.floor(capacity/(indices*2))+slots)
  const manifestBytes=headerBytes+clusterCount*boxWords*4,copyList=firstRank+clusterCount*2
  const argsBytes=copyList*4+(atomicSupported?clusterCount*4:0)
  const footprint=manifestBytes+argsBytes+capacity*2+readbackBytes+rangeCost
  if(footprint>budget||capacity<16384||clusterCount<slots)throw Error('网格分簇预算不足')
  const owned:GPUBuffer[]=[]
  let disposed=false,pending=false,readFailed=false,lastSample=-Infinity
  function release(){disposed=true;for(const b of owned)b.destroy();owned.length=0}
  function buffer(label:string,size:number,usage:GPUBufferUsageFlags){
    const b=device.createBuffer({label,size,usage});owned.push(b);return b
  }
  try{
    const writable=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST
    const {stream,manifest,args,readback}=await trackChecked(device,()=>{
      const stream=buffer('APEX original + compact track indices',capacity*2,writable|GPUBufferUsage.INDEX)
      const manifest=buffer('APEX terrain bounds',manifestBytes,writable)
      const args=buffer('APEX meshlet draws',argsBytes,writable|GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_SRC)
      const readback=readbackBytes?buffer('APEX sampled meshlets',readbackBytes,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST):undefined
      return {stream,manifest,args,readback}
    })
    function makeBindings(buffers:GPUBuffer[]){
      const layout=device.createBindGroupLayout({label:'APEX meshlet streams',entries:buffers.map((_,binding)=>({
        binding,visibility:GPUShaderStage.COMPUTE,buffer:{type:binding===0?'read-only-storage' as const:'storage' as const}
      }))})
      const resources=device.createBindGroup({layout,entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))})
      return {layout,resources}
    }
    const ordinary=await trackChecked(device,()=>makeBindings([manifest,stream,args]))
    const allocateAtomic=()=>trackChecked(device,()=>{
      const range=buffer('APEX visible cluster endpoints',queueBytes,writable|GPUBufferUsage.COPY_SRC)
      const dispatch=buffer('APEX disjoint index copy dispatch',12,GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC)
      const bindings=makeBindings([manifest,stream,args,range])
      const reset=new Uint32Array(queueBytes/4)
      for(let i=0;i<slots;i++){reset[i*4]=0xffffffff;reset[i*4+1]=0xffffffff}
      reset[rangeBytes/4+1]=reset[rangeBytes/4+2]=1
      return {...bindings,range,dispatch,reset}
    })
    let atomic:Awaited<ReturnType<typeof allocateAtomic>>|undefined
    let atomicFailure=''
    if(queued){
      const first=owned.length
      try{atomic=await allocateAtomic()}catch(error:any){
        atomicFailure=String(error?.message??error)
        for(const b of owned.splice(first))b.destroy()
      }
    }
    const compile=(wave:number,z?:TrackHiZ,wide=false)=>trackChecked(device,()=>{
      const {layout}=wide?atomic!:ordinary
      const program=device.createShaderModule({label:'APEX stable meshlet selection',code:meshletCode(!!z,wave,capacity/4,copyList,wide,wide&&atomicSupported)})
      const stages=device.createPipelineLayout({bindGroupLayouts:z?[layout,z.zLayout]:[layout]})
      return Promise.all(['classify','scatter'].map(entryPoint=>device.createComputePipelineAsync({label:'APEX meshlets '+entryPoint,
        layout:stages,compute:{module:program,entryPoint}})))
    })
    const adapter=(device as any).adapterInfo
    const waves=waveSizes&&device.features.has('subgroups')&&device.features.has('subgroup-size-control' as GPUFeatureName)
    let wave=waves?[32,64,16,8].find(n=>n>=(adapter?.subgroupMinSize??1)&&n<=(adapter?.subgroupMaxSize??64))??0:0
    let normal:GPUComputePipeline[]|undefined,atomicPrograms:GPUComputePipeline[]|undefined,resolve:GPUComputePipeline|undefined
    let zPrograms:GPUComputePipeline[]|undefined,atomicDepthPrograms:GPUComputePipeline[]|undefined,zOwner:TrackHiZ|undefined
    if(wave){try{normal=await compile(wave)}catch{wave=0}}
    const regular=normal??await compile(0)
    if(atomic){
      const layout=atomic.layout
      try{
        try{
          if(atomicSupported)resolve=await trackChecked(device,()=>device.createComputePipelineAsync({label:'APEX contiguous index windows',
            layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),
            compute:{module:device.createShaderModule({code:resolveCode(copyList)}),entryPoint:'resolve'}}))
          atomicPrograms=await compile(wave,undefined,true)
        }catch(error:any){
          if(!atomicSupported)throw error
          atomicSupported=false;resolve=undefined;atomicFailure=String(error?.message??error)
          atomicPrograms=await compile(wave,undefined,true)
        }
      }catch(error:any){
        atomicFailure=String(error?.message??error)
        for(const b of [atomic.range,atomic.dispatch]){b.destroy();owned.splice(owned.indexOf(b),1)}
        atomic=undefined;resolve=undefined
      }
    }
    // Both the immutable source half and the bounds live across submissions.
    // Track only small revision IDs, never keep a retired geometry alive.
    const resident=new Float64Array(slots),sourceVersions=new Float64Array(slots),sources:GPUBuffer[]=[],sourceStarts=new Uint32Array(slots),
      sourceOffsets=new Uint32Array(slots),sourceCounts=new Uint32Array(slots),boxStarts=new Uint32Array(slots)
    let residentCount=0
    const stats={indexCopyBytes:0,indexReuseBytes:0,boundsUploadBytes:0,boundsReuseBytes:0,bufferBytes:owned.reduce((n,b)=>n+b.size,0),capacity,clusterCount,wave,passes:0,depthPasses:0,draws:0,clusters:0,triangles:0,
      sampledTriangles:0,sampledVisible:0,sampledAt:0,capacityFallbacks:0,recovered:0,depthFailure:'',atomicRange:!!atomicPrograms&&atomicSupported,
      queuedScatter:!!atomicPrograms,sampledDirectSpans:0,sampledEmptyDraws:0,sampledVisibleClusters:0,localizedDraws:0,
      atomicFailure,atomicPasses:0,indirectDispatches:0,sampledClusters:0,sampledCopiedClusters:0,readbackBytes:0,fusedDispatches:0,indexBindingReuses:0}
    const index16=Symbol('APEX compact uint16 indices'),index32=Symbol('APEX compact uint32 indices')
    let depthRevision=0,active=0
    function detachDepth(){depthRevision++;zPrograms=undefined;atomicDepthPrograms=undefined;zOwner=undefined}
    async function attachDepth(z:TrackHiZ){
      if(disposed||device.limits.maxStorageBuffersPerShaderStage<4)return
      const revision=++depthRevision
      try{
        const result=await compile(wave,z)
        let wide:GPUComputePipeline[]|undefined
        if(atomic&&atomicPrograms&&device.limits.maxStorageBuffersPerShaderStage>=5){
          try{wide=await compile(wave,z,true)}catch(error:any){stats.atomicFailure=String(error?.message??error)}
        }
        if(!disposed&&revision===depthRevision){zPrograms=result;atomicDepthPrograms=wide;zOwner=z}
      }catch(error:any){if(!disposed&&revision===depthRevision)stats.depthFailure=String(error?.message??error)}
    }
    function createBatch(){
      const words=new Float32Array(manifestBytes/4)
      return {words,ints:new Uint32Array(words.buffer),full:new Uint32Array(slots*5),draws:0,clusters:0,bytes:0,triangles:0,wide:false,
        revisions:new Float64Array(slots),versions:new Float64Array(slots),copies:[] as GPUBuffer[],starts:new Uint32Array(slots),lengths:new Uint32Array(slots),offsets:new Uint32Array(slots)}
    }
    type Batch=ReturnType<typeof createBatch>
    const batches=new WeakMap<GPUCommandEncoder,Batch>(),pool:Batch[]=[]
    const pv=new Matrix4(),clip=new Matrix4()
    function eligible(entry:any){
      const {object,geometry,material}=entry
      if(disposed||object.isInstancedMesh||!geometry.index||geometry.index.count<indices*4||
         geometry.index.usage!==StaticDrawUsage||object.occlusionTest||
         object.frustumCulled===false||object.userData?.gpuDriven===false||geometry.userData?.gpuDriven===false||
         material.transmission>0||geometry.attributes.panelRest||geometry.attributes.skinWeight)return false
      const terrain=object.name?.startsWith('terrain-')
      const ribbons=geometry.index.count%6===0&&geometry.attributes.position?.count*3===geometry.index.count*2
      return (terrain||ribbons||object.userData?.trackMeshlets===true)&&opaqueTrackMesh(entry)
    }
    function record(entry:any,encoder:GPUCommandEncoder,pass:GPURenderPassEncoder,src:GPUBuffer,count:number,start:number,binding?:{bound:unknown}){
      const idx=entry.getIndex()
      if(!idx?.array)return false
      const unit=idx.array.BYTES_PER_ELEMENT
      if(count<indices*4||count>indices*maxClusters||count%3!==0||start<0||start%3!==0||start+count>idx.count||
        !(idx.array instanceof Uint16Array||idx.array instanceof Uint32Array)||!src||!(src.usage&GPUBufferUsage.COPY_SRC))return false
      const bytes=Math.ceil(count*unit/4)*4,offset=start*unit,n=Math.ceil(count/indices)
      if(offset%4||offset+bytes>src.size)return false
      let batch=batches.get(encoder)
      if(!batch){batch=pool.pop()??createBatch();batches.set(encoder,batch);active++}
      if(batch.draws>=slots||batch.bytes+bytes>capacity||batch.clusters+n>clusterCount){stats.capacityFallbacks++;return false}
      const {data:bounds,revision}=boundsFor(entry,idx),{camera,object}=entry
      const {ints,words,full,draws,clusters}=batch,head=draws*headerWords
      // Recycled batch storage has its own history, independent of which
      // view last reached the GPU. A camera move changes only the clip matrix.
      const reuseBounds=batch.revisions[draws]===revision&&batch.starts[draws]===offset&&
        ints[head+16]===clusters&&ints[head+20]===count
      pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      clip.multiplyMatrices(pv,object.matrixWorld).toArray(words,head)
      ints[head+16]=clusters;ints[head+17]=n;ints[head+18]=batch.bytes/4;ints[head+19]=4/unit
      ints[head+20]=count;ints[head+21]=bytes/4
      batch.revisions[draws]=0
      if(!reuseBounds)for(let i=0;i<n;i++){
        const first=start+i*indices,last=Math.min(start+count,first+indices)-1
        const a=Math.floor(first/indices)*boxWords,b=Math.floor(last/indices)*boxWords
        const out=slots*headerWords+(clusters+i)*boxWords
        for(let axis=0;axis<3;axis++){
          const lo=Math.min(bounds[a+axis],bounds[b+axis]),hi=Math.max(bounds[a+4+axis],bounds[b+4+axis])
          if(!Number.isFinite(lo+hi))return false
          words[out+axis]=(lo+hi)*.5;words[out+4+axis]=(hi-lo)*.5+.12
        }
      }
      batch.revisions[draws]=revision
      batch.versions[draws]=idx.usage===StaticDrawUsage?idx.version:NaN
      batch.copies[draws]=src;batch.starts[draws]=offset;batch.lengths[draws]=bytes;batch.offsets[draws]=batch.bytes
      full[draws*5]=count;full[draws*5+1]=1;full[draws*5+2]=batch.bytes/unit
      batch.draws++;batch.bytes+=bytes;batch.clusters+=n;batch.triangles+=count/3
      if(entry.geometry.userData.meshletAreaRatio)stats.localizedDraws++
      // Consecutive meshes and both legs of a wrapped ribbon share one
      // stream. Cache its format separately from Three's source attributes.
      const token=unit===2?index16:index32
      if(binding?.bound===token)stats.indexBindingReuses++
      else pass.setIndexBuffer(stream,unit===2?'uint16':'uint32')
      if(binding)binding.bound=token
      pass.drawIndexedIndirect(args,draws*20)
      return true
    }
    function copy(key:GPUCommandEncoder,commands:GPUCommandEncoder,original=false){
      const batch=batches.get(key)
      if(!batch?.draws)return
      // Compare at encode time: mirrors and the main view can interleave
      // their recording. Only a successfully submitted batch owns residency.
      let lo=batch.clusters,hi=0
      for(let i=0;i<batch.draws;i++){
        const head=i*headerWords,first=batch.ints[head+16],size=batch.lengths[i]
        const sameWindow=!original&&i<residentCount&&
          sourceStarts[i]===batch.starts[i]&&sourceCounts[i]===batch.ints[head+20]
        if(sameWindow&&sourceVersions[i]===batch.versions[i]&&sourceOffsets[i]===batch.offsets[i]&&sources[i]===batch.copies[i])stats.indexReuseBytes+=size
        else{
          commands.copyBufferToBuffer(batch.copies[i],batch.starts[i],stream,batch.offsets[i],size)
          stats.indexCopyBytes+=size
        }
        if(!sameWindow||resident[i]!==batch.revisions[i]||boxStarts[i]!==first){lo=Math.min(lo,first);hi=first+batch.ints[head+17]}
      }
      // A recovery copy or an abandoned encoder must never publish a cache hit.
      residentCount=0
      if(original){device.queue.writeBuffer(args,0,batch.full.buffer,0,batch.draws*20);stats.recovered+=batch.draws}
      else{
        const offset=headerBytes+lo*boxWords*4,bytes=Math.max(0,hi-lo)*boxWords*4
        if(bytes)device.queue.writeBuffer(manifest,offset,batch.words.buffer,offset,bytes)
        stats.boundsUploadBytes+=bytes;stats.boundsReuseBytes+=batch.clusters*boxWords*4-bytes
      }
      return batch
    }
    function encode(key:GPUCommandEncoder,commands:GPUCommandEncoder,z?:TrackHiZ,now=performance.now(),pressured=false){
      const batch=copy(key,commands)
      if(!batch)return false
      const withDepth=!!z&&zOwner===z&&!!zPrograms
      const wide=withDepth?atomicDepthPrograms:atomicPrograms
      const programs=wide??(withDepth?zPrograms!:regular)
      const range=wide?atomic:undefined
      const {resources}=range??ordinary
      batch.wide=!!range
      const sampling=!!readback&&!pressured&&!pending&&!readFailed&&now-lastSample>=sampleMs
      const flags=(sampling?1:0)|(withDepth&&z?.sampling?2:0)
      for(let i=0;i<batch.draws;i++)batch.ints[i*headerWords+22]=flags
      if(range){
        if(atomicSupported)device.queue.writeBuffer(range.range,0,range.reset)
        else device.queue.writeBuffer(range.range,rangeBytes,range.reset,rangeBytes/4,4)
      }
      device.queue.writeBuffer(manifest,0,batch.words.buffer,0,batch.draws*headerWords*4)
      const pass=commands.beginComputePass({label:'APEX terrain and ribbon meshlets'})
      pass.setPipeline(programs[0]);pass.setBindGroup(0,resources)
      if(withDepth)pass.setBindGroup(1,z!.zGroup)
      pass.dispatchWorkgroups(batch.draws)
      if(range){
        if(resolve){pass.setPipeline(resolve);pass.setBindGroup(0,resources);pass.dispatchWorkgroups(batch.draws)}
        else stats.fusedDispatches++
        pass.end()
        // Keep the bound storage buffer separate from the indirect dispatch
        // buffer so the two uses never conflict inside a WebGPU usage scope.
        commands.copyBufferToBuffer(range.range,rangeBytes,range.dispatch,0,12)
        const scatter=commands.beginComputePass({label:'APEX disjoint meshlet intervals'})
        scatter.setPipeline(programs[1]);scatter.setBindGroup(0,resources)
        if(withDepth)scatter.setBindGroup(1,z!.zGroup)
        scatter.dispatchWorkgroupsIndirect(range.dispatch,0);scatter.end()
      }else{
        pass.setPipeline(programs[1]);pass.dispatchWorkgroups(batch.clusters);pass.end()
      }
      if(withDepth)stats.depthPasses++
      stats.passes++;stats.draws+=batch.draws;stats.triangles+=batch.triangles;stats.clusters+=batch.clusters
      if(!sampling||!readback)return false
      commands.copyBufferToBuffer(args,commandBytes,readback,0,batch.draws*4)
      if(range)commands.copyBufferToBuffer(range.dispatch,0,readback,batch.draws*4,4)
      return true
    }
    function submitted(key:GPUCommandEncoder,sampled:boolean,now:number){
      const batch=batches.get(key)
      if(!batch?.draws)return
      sources.length=residentCount=batch.draws
      for(let i=0;i<batch.draws;i++){
        resident[i]=batch.revisions[i];sources[i]=batch.copies[i];sourceVersions[i]=batch.versions[i]
        sourceStarts[i]=batch.starts[i];sourceOffsets[i]=batch.offsets[i]
        sourceCounts[i]=batch.ints[i*headerWords+20];boxStarts[i]=batch.ints[i*headerWords+16]
      }
      if(wave&&stats.passes===1){
        consumed(device,'subgroups','赛道静态网格分簇压缩')
        consumed(device,'subgroup-size-control','可见三角簇掩码的子组宽度')
      }
      if(batch.wide){
        if(atomicSupported&&stats.atomicPasses++===0)consumed(device,'atomic-vec2u-min-max','赛道可见索引端点与非连续三角簇间接调度')
        stats.indirectDispatches++
      }
      if(!sampled||!readback)return
      const count=batch.draws,bytes=count*4+(batch.wide?4:0),total=batch.triangles,clusters=batch.clusters,wide=batch.wide
      pending=true;lastSample=now;stats.readbackBytes+=bytes
      void readback.mapAsync(GPUMapMode.READ,0,bytes).then(()=>{
        if(disposed)return
        try{
          const data=new Uint32Array(readback.getMappedRange(0,bytes))
          let visible=0,copied=0,live=0,direct=0,empty=0
          for(let i=0;i<count;i++){
            const length=data[i]&0x7fffffff,n=Math.ceil(length/indices)
            visible+=length/3;live+=n
            if(!n)empty++
            else if(data[i]>>>31)direct++
            else copied+=n
          }
          stats.sampledDirectSpans=direct;stats.sampledEmptyDraws=empty;stats.sampledVisibleClusters=live
          stats.sampledAt=now;stats.sampledVisible=visible;stats.sampledTriangles=total
          stats.sampledClusters=clusters;stats.sampledCopiedClusters=wide?data[count]:copied
        }finally{readback.unmap()}
      }).catch(()=>{readFailed=true}).finally(()=>{pending=false})
    }
    function recycle(key:GPUCommandEncoder){
      const b=batches.get(key)
      if(!b)return
      // A larger window can overwrite bounds previously stored in later
      // slots. Never reuse the tail of a shorter recycled batch.
      b.revisions.fill(0,b.draws)
      batches.delete(key);active--;b.copies.length=0;b.draws=b.bytes=b.clusters=b.triangles=0;b.wide=false
      if(pool.length<3)pool.push(b)
    }
    function trim(){
      // Do not keep the last track's source buffers or CPU manifests alive
      // while the garage is visible. Retain the reusable GPU pipelines.
      if(active)return
      sources.length=residentCount=0;pool.length=0
    }
    return {stats,eligible,record,trim,attachDepth,detachDepth,inUse:()=>active>0,canUseDepth:(z:TrackHiZ)=>z===zOwner&&!!zPrograms,
      encode,recover:(key:GPUCommandEncoder,commands:GPUCommandEncoder)=>copy(key,commands,true),submitted,recycle,release}
  }catch(error){release();throw error}
}
export type TrackMeshlets=Awaited<ReturnType<typeof createTrackMeshlets>>
