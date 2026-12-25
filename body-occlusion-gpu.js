import {consumed} from './gpu-features.ts'
// The worker computes integer voxel addresses and the complete sampling table
// once, so the GPU follows exactly the same steps through the occupancy grid.
const groupSize=64,stepsPerRay=24
const shader=/* wgsl */ `
struct Ray {
  direction: vec3f,
  count: u32,
  steps: array<i32, ${stepsPerRay}>,
  weights: array<f32, ${stepsPerRay}>,
}
@group(0) @binding(0) var<storage, read> grid: array<u32>;
@group(0) @binding(1) var<storage, read> vertices: array<vec2u>;
@group(0) @binding(2) var<storage, read> rays: array<Ray>;
@group(0) @binding(3) var<storage, read_write> outputShades: array<u32>;
var<workgroup> shades: array<u32, ${groupSize}>;

fn shade(vertex: vec2u) -> u32 {
  let origin = i32(vertex.x);
  // normalKey contains signed bytes in XYZ order, most significant first.
  let key = bitcast<i32>(vertex.y);
  let normal = vec3f(f32(extractBits(key, 16u, 8u)),
                     f32(extractBits(key, 8u, 8u)),
                     f32(extractBits(key, 0u, 8u)));
  var blocked = 0.0;
  var weight = 0.0;
  let directions = arrayLength(&rays);
  for (var ray = 0u; ray < directions; ray++) {
    let cosine = dot(normal, rays[ray].direction);
    if (cosine <= 0.0) { continue; }
    weight += cosine;
    let count = rays[ray].count;
    for (var stepIndex = 0u; stepIndex < count; stepIndex++) {
      let address = u32(origin + rays[ray].steps[stepIndex]);
      if ((grid[address >> 5u] & (1u << (address & 31u))) != 0u) {
        blocked += cosine * rays[ray].weights[stepIndex];
        break;
      }
    }
  }
  if (weight == 0.0) { return 0u; }
  return min(255u, u32(255.0 * blocked / weight + 0.5));
}

@compute @workgroup_size(${groupSize})
fn trace(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) lane: u32,
         @builtin(num_workgroups) groups: vec3u) {
  let count = arrayLength(&vertices);
  let index = id.x + id.y * groups.x * ${groupSize}u;
  if (index < count) { shades[lane] = shade(vertices[index]); }
  // All lanes, including the partial tail group, must reach the barrier.
  workgroupBarrier();
  if (index < count && (lane & 3u) == 0u) {
    outputShades[index >> 2u] = shades[lane] | (shades[lane + 1u] << 8u)
      | (shades[lane + 2u] << 16u) | (shades[lane + 3u] << 24u);
  }
}
`

function packRays(rays,half){
  const stride=4+stepsPerRay+(half?stepsPerRay/2:stepsPerRay)
  const table=new Float32Array(rays.length*stride),words=new Int32Array(table.buffer)
  // Only compress falloff, never grid addresses, normals or the accumulator.
  const packed=new Uint16Array(table.buffer),scalar=new Float32Array(1),bits=new Uint32Array(scalar.buffer)
  for(let i=0;i<rays.length;i++){
    const {east,vertical,north,steps,weights}=rays[i],offset=i*stride
    if(steps.length>stepsPerRay)throw Error('Body AO ray exceeds shader capacity')
    table[offset]=east
    table[offset+1]=vertical
    table[offset+2]=north
    words[offset+3]=steps.length
    words.set(steps,offset+4)
    // The CPU table also includes a trailing zero for misses.
    const base=offset+4+stepsPerRay
    if(half){
      for(let j=0;j<steps.length;j++){
        scalar[0]=weights[j]
        const f=bits[0]
        packed[base*2+j]=f===0?0:((f+0xfff+((f>>>13)&1))>>>13)-0x1c000
      }
    }else for(let j=0;j<steps.length;j++)table[base+j]=weights[j]
  }
  return table
}

const pipelines=new WeakMap()
function pipelineFor(device){
  let pending=pipelines.get(device)
  if(!pending){
    async function compile(half){
      const code=half?'enable f16;\n'+shader.replace('weights: array<f32','weights: array<f16').replace('cosine * rays[ray].weights[stepIndex]','cosine * f32(rays[ray].weights[stepIndex])'):shader
      const module=device.createShaderModule({label:'Body AO rays',code})
      const pipeline=await device.createComputePipelineAsync({label:'Body AO',layout:'auto',compute:{module,entryPoint:'trace'}})
      return {pipeline,half}
    }
    pending=device.features?.has('shader-f16')?compile(true).catch(()=>compile(false)):compile(false)
    pipelines.set(device,pending)
    pending.catch(()=>pipelines.delete(device))
  }
  return pending
}

// Called while the worker assembles the occupancy grid. The bake waits on the
// same promise if compilation is still running when its data arrives.
export async function warmBodyGPU(device){
  if(!device)return
  try{await pipelineFor(device)}
  catch{ /* A failed speculative compile can be retried by the actual bake. */ }
}

// A bake borrows five separate leases. Reuse only idle, unmapped buffers on
// this device. The shader gets each lease's actual binding range below.
const scratchPools=new WeakMap(),MiB=1024**2,maxIdleBytes=16*MiB,maxIdleBuffer=8*MiB,idleMs=8000
function clearScratch(pool){
  if(pool.timer!==null)clearTimeout(pool.timer)
  pool.timer=null
  for(const entry of pool.idle)entry.buffer.destroy()
  pool.idle.length=0;pool.idleBytes=0
}
function scratchFor(device){
  let pool=scratchPools.get(device)
  if(!pool){
    pool={idle:[],idleBytes:0,timer:null,closed:false,created:0,reused:0}
    scratchPools.set(device,pool)
    const close=()=>{pool.closed=true;clearScratch(pool)}
    device.lost.then(close,close)
  }
  return pool
}
function takeScratch(device,pool,size,usage,label){
  let match=-1
  for(let i=0;i<pool.idle.length;i++){
    const entry=pool.idle[i]
    if(entry.label===label&&entry.buffer.size>=size&&(match<0||entry.buffer.size<pool.idle[match].buffer.size))match=i
  }
  if(match>=0){
    const [entry]=pool.idle.splice(match,1)
    pool.idleBytes-=entry.buffer.size;pool.reused++
    if(!pool.idle.length&&pool.timer!==null){clearTimeout(pool.timer);pool.timer=null}
    return {label,size,buffer:entry.buffer}
  }
  // Round small allocations up lightly so nearby car sizes share a lease.
  const granularity=size<=65536?256:65536
  const capacity=size<=maxIdleBuffer?Math.min(device.limits.maxBufferSize,Math.ceil(size/granularity)*granularity):size
  const buffer=device.createBuffer({size:capacity,usage,label})
  pool.created++
  return {label,size,buffer}
}
function returnScratch(pool,entry){
  const size=entry.buffer.size
  if(pool.closed||size>maxIdleBuffer){entry.buffer.destroy();return}
  // Leave room for a second bake, and retire older leases across roles when
  // the device's idle budget would otherwise be exceeded.
  const peers=pool.idle.filter(previous=>previous.label===entry.label)
  if(peers.length>=2){
    const [old]=pool.idle.splice(pool.idle.indexOf(peers[0]),1)
    pool.idleBytes-=old.buffer.size;old.buffer.destroy()
  }
  while(pool.idleBytes+size>maxIdleBytes){
    const old=pool.idle.shift()
    pool.idleBytes-=old.buffer.size;old.buffer.destroy()
  }
  pool.idle.push(entry);pool.idleBytes+=size
  if(pool.timer!==null)clearTimeout(pool.timer)
  pool.timer=setTimeout(()=>clearScratch(pool),idleMs)
}

export function bodyGpuScratchStats(device){
  const pool=scratchPools.get(device)
  return {created:pool?.created??0,reused:pool?.reused??0,idle:pool?.idle.length??0,idleBytes:pool?.idleBytes??0}
}

export async function shadeBodyGPU(device,{grid,vertices,rays},signal){
  const count=vertices.length/2
  if(!count)return new Uint8Array(0)
  signal?.throwIfAborted()
  // Split only oversized meshes. Balancing rows leaves at most rows - 1
  // unused groups even one vertex beyond the single-row hardware limit.
  const limit=device.limits.maxComputeWorkgroupsPerDimension
  const groups=Math.ceil(count/groupSize),rows=Math.ceil(groups/limit)
  if(rows>limit)throw RangeError('Body AO exceeds the 2D dispatch limit')
  const columns=Math.ceil(groups/rows)
  const {pipeline,half}=await pipelineFor(device)
  signal?.throwIfAborted()
  const pool=scratchFor(device),leases=[]
  function allocate(size,usage,label){
    const entry=takeScratch(device,pool,size,usage,label)
    leases.push(entry)
    return entry
  }
  function upload(data,label){
    const entry=allocate(data.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,label)
    device.queue.writeBuffer(entry.buffer,0,data)
    return entry
  }
  function discard(){
    for(const entry of leases)entry.buffer.destroy()
    leases.length=0
  }
  const size=Math.ceil(count/4)*4
  signal?.addEventListener('abort',discard,{once:true})
  try{
    let readback,mapping,errors
    // Pop synchronously: multiple bakes may share the device and its scope stack.
    device.pushErrorScope('out-of-memory')
    device.pushErrorScope('validation')
    try{
      const voxels=upload(grid,'Body AO occupancy')
      const samples=upload(vertices,'Body AO vertices')
      const table=upload(packRays(rays,half),'Body AO directions')
      const output=allocate(size,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC,'Body AO shades')
      readback=allocate(size,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ,'Body AO readback').buffer
      const group=device.createBindGroup({
        layout:pipeline.getBindGroupLayout(0),
        entries:[voxels,samples,table,output].map(({buffer,size},binding)=>({binding,resource:{buffer,size}}))
      })
      const encoder=device.createCommandEncoder({label:'Body AO bake'})
      const pass=encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0,group)
      pass.dispatchWorkgroups(columns,rows)
      pass.end()
      encoder.copyBufferToBuffer(output.buffer,0,readback,0,size)
      device.queue.submit([encoder.finish()])
      mapping=readback.mapAsync(GPUMapMode.READ,0,size)
    }finally{
      errors=await Promise.allSettled([device.popErrorScope(),device.popErrorScope(),mapping])
    }
    const [validation,memory,map]=errors
    if(memory.status==='fulfilled'&&memory.value)clearScratch(pool)
    for(const scope of [validation,memory,map]){
      if(scope.status==='rejected')throw scope.reason
      if(scope.value)throw scope.value
    }
    if(half)consumed(device,'shader-f16','车身光线衰减表')
    signal?.throwIfAborted()
    const result=new Uint8Array(readback.getMappedRange(0,size),0,count).slice()
    readback.unmap()
    for(const entry of leases)returnScratch(pool,entry)
    leases.length=0
    return result
  }finally{
    signal?.removeEventListener('abort',discard)
    discard()
  }
}
