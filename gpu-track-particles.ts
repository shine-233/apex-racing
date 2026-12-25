import {trackSprayProgram} from './native-rain.js'
import {consumed} from './gpu-features.ts'
import {acceptsTrackCommands} from './gpu-track-submit.ts'

// One 8 KiB bitonic tile covers every spray budget. Rain and road impacts
// can use two more tiles. Merge their sorted runs by exact binary ranks.
const recordBytes=144,frameWords=112
const gridSide=16,gridCells=gridSide*gridSide
const streamsByKind={spray:['origin','speed','timing','tint','radiant','surface'],rain:['shower'],splash:[]}
type Kind=keyof typeof streamsByKind
const sizes=[4,4,4,4,1,3]
const capacityFor=(kind:Kind,wet:boolean)=>kind==='spray'?1024:kind==='splash'?2304:wet?3072:1024
const installs=new WeakMap<object,ReturnType<typeof attach>>()
interface Options {clipDistances?:boolean;dualSource?:boolean;minInstances?:number;sampleMs?:number;idleMs?:number}
type Target={color:GPUTextureFormat,depth:GPUTextureFormat,samples:number,mask:boolean}

// Match the WeatherTable used by the normal Three material. A single uniform
// allocation carries the view, car poses, deforming shells and real lamps.
function weather(fields:any,names:string[]){
  let offset=0
  const columns=names.map(name=>{
    const values=fields[name].value,first=values[0],start=offset
    const width=first.isVector4?4:first.isVector3?3:first.isVector2?2:1
    offset+=values.length
    // Only vehicle rows below carCount can be reached by the shader. This
    // keeps a solo lap inexpensive with room for all nine nearby rivals.
    const shared=['roofline','edges','roadBounds','windscreen','screenCamber'].includes(name)
    return {name,width,start,count:values.length,rows:shared?0:values.length/fields.vehicles.value.length}
  })
  const helpers=columns.map(({name,width,start})=>
    `fn ${name}(i:i32)->${width===1?'f32':'vec'+width+'f'}{return frame.table[${start}+i].${'xyzw'.slice(0,width)};}`).join('\n')
  const data=new Float32Array(frameWords+offset*4)
  function write(camera:any,fields:any,count:number){
    camera.matrixWorldInverse.toArray(data,0);camera.projectionMatrix.toArray(data,16)
    fields.worldToChassis.value.toArray(data,32)
    const world=camera.matrixWorld.elements
    data[48]=world[12];data[49]=world[13];data[50]=world[14];data[51]=fields.carCount.value
    fields.carSize.value.toArray(data,52);data[55]=Number(fields.mountedView.value)
    fields.openFront.value.toArray(data,56);fields.openRear.value.toArray(data,60)
    fields.entrance.value.toArray(data,64);fields.exitPlane.value.toArray(data,68)
    fields.cameraSpeed.value.toArray(data,72);fields.angularVelocity.value.toArray(data,76)
    fields.sunlight.value.toArray(data,80);fields.ambientSpray.value.toArray(data,84)
    data[88]=fields.clock.value;data[89]=count
    data[91]=Math.ceil(count/1024)
    data[99]=Number(fields.carCount.value>1&&count>=256)
    // Spray has deckLimits from the atmosphere too, but no rainfall cell.
    if(fields.roadLimits){
      fields.deckLimits.value.toArray(data,92);fields.roadLimits.value.toArray(data,94)
      fields.splashViewport?.value.toArray(data,96);data[98]=fields.splashScale.value
      fields.drift.value.toArray(data,100);fields.variation.value.toArray(data,104)
      fields.cameraCell.value.toArray(data,108);data[111]=fields.nearFade.value
    }
    for(const column of columns){
      const values=fields[column.name].value
      const length=column.rows?column.rows*data[51]:column.count
      for(let i=0;i<length;i++){
        const at=frameWords+(column.start+i)*4
        if(column.width===1)data[at]=values[i]
        else values[i].toArray(data,at)
      }
    }
    return data
  }
  const code=`
struct Frame {
  view:mat4x4f, projection:mat4x4f, chassis:mat4x4f,
  camera:vec4f, size:vec4f, front:vec4f, rear:vec4f,
  entrance:vec4f, exitPlane:vec4f, velocity:vec4f, turn:vec4f,
  sun:vec4f, ambient:vec4f, clock:vec4f, road:vec4f, impact:vec4f,
  drift:vec4f, variation:vec4f, cell:vec4f, table:array<vec4f,${offset}>,
}
struct Billboard {
  clip:vec4f, shade:vec4f, profile:vec4f, shape:vec4f, tyre:vec4f,
  chassis:vec4f, screenAxes:vec4f, localAxes:vec4f, extinction:vec4f,
}
@group(0) @binding(0) var<uniform> frame:Frame;
${helpers}
`
  return {code,write,bytes:data.byteLength}
}

function computeCode(common:string,physics:string,kind:Kind,capacity:number){
  const shared=`vec2f(0.),frame.view,frame.projection,frame.camera.xyz,frame.camera.w,
    frame.size.xyz,frame.front,frame.rear,frame.entrance,frame.exitPlane,frame.velocity.xyz,frame.turn.xyz`
  const evaluate=kind==='rain'?`let vertex=rainVertex(${shared},frame.road.xy,frame.road.zw,showers[id],
    frame.drift.xyz,frame.variation.xy,frame.cell.xyz,frame.cell.w,frame.chassis);`:
    kind==='splash'?`let vertex=splashVertex(${shared},frame.road.xy,frame.road.zw,id,frame.clock.x,
    frame.impact.z,frame.impact.xy);`:`let base=id*3u;
  let floorData=vec3f(surfaces[base],surfaces[base+1u],surfaces[base+2u]);
  let vertex=sprayVertex(${shared},frame.clock.x,frame.chassis,frame.size.w,frame.sun.xyz,frame.ambient.xyz,
    origins[id],velocities[id],timings[id],tints[id],radiance[id],floorData);`
  const bindings=kind==='rain'?'@group(0) @binding(1) var<storage,read> showers:array<vec4f>;':kind==='splash'?'':`
@group(0) @binding(1) var<storage,read> origins:array<vec4f>;
@group(0) @binding(2) var<storage,read> velocities:array<vec4f>;
@group(0) @binding(3) var<storage,read> timings:array<vec4f>;
@group(0) @binding(4) var<storage,read> tints:array<vec4f>;
@group(0) @binding(5) var<storage,read> radiance:array<f32>;
@group(0) @binding(6) var<storage,read> surfaces:array<f32>;`
  return common+bindings+`
@group(0) @binding(7) var<storage,read_write> particles:array<Billboard>;
@group(0) @binding(8) var<storage,read_write> indices:array<u32>;
var<private> preparedOffset:vec4f;
var<private> preparedLocal:vec4f;
const SCRATCH=${capacity+4}u;
const TOTALS=${capacity*3+4}u;
const GRID=TOTALS+3u;
const SIDE=${gridSide}u;
const CELL=6.;
// Reuse the particle ordering buffer's tail. The low mask contains collision
// candidates and the high mask includes lamps whose influence reaches a cell.
// Edge cells never clamp distant spray into a cell with an unrelated mask.
@compute @workgroup_size(64)
fn binCars(@builtin(global_invocation_id) gid:vec3u){
  let cell=vec2u(gid.x%SIDE,gid.x/SIDE);
  let local=(vec2f(cell)+.5-f32(SIDE)*.5)*CELL;
  let radiusSquared=dot(frame.size.xy,frame.size.xy)+1.;
  var mask=0u;
  for(var i=0;i<i32(frame.camera.w);i++){
    let delta=(vehicles(i).xy-frame.camera.xz)-local;
    let gap=max(abs(delta)-vec2f(.5*CELL+.015),vec2f(0.));
    let d2=dot(gap,gap);
    if(d2<=radiusSquared){mask|=1u<<u32(i);}
    if(d2<=max(radiusSquared,124.)){mask|=1u<<(u32(i)+16u);}
  }
  indices[GRID+gid.x]=mask;
}
fn nearbyCars(point:vec2f,lit:bool,count:i32)->u32{
  let cell=vec2i(floor((point-frame.camera.xz)/CELL+f32(SIDE)*.5));
  if(frame.impact.w<.5||any(cell<vec2i(0))||any(cell>=vec2i(i32(SIDE)))){return (1u<<u32(count))-1u;}
  let mask=indices[GRID+u32(cell.y)*SIDE+u32(cell.x)];
  return select(mask&65535u,mask>>16u,lit);
}
${physics}
@compute @workgroup_size(64)
fn simulate(@builtin(global_invocation_id) gid:vec3u){
  let id=gid.x;
  if(id>=u32(frame.clock.y)){return;}
  preparedLocal=vec4f(1.,0.,0.,1.);
  ${evaluate}
  indices[4u+id]=0u;
  if(vertex.shade.a<=.0001 || vertex.clip.w<=0.){return;}
  ${kind==='spray'?`let pigment=tints[id].rgb;
  let dust=smoothstep(.05,.34,pigment.r-pigment.b)*(1.-vertex.shape.x);
  let spectral=mix(vec3f(1.),vec3f(.80,1.04,1.30),dust);
  let hot=select(0.,1.,radiance[id]>0.);`:'let spectral=vec3f(1.);let hot=0.;'}
  particles[id]=Billboard(vertex.clip,vertex.shade,vertex.profile,vertex.shape,vertex.tyre,
    vertex.chassis,preparedOffset,preparedLocal,vec4f(spectral,hot));
  // Positive perspective depths preserve order under bitcast. Zero is dead.
  indices[4u+id]=bitcast<u32>(vertex.clip.w);
}
var<workgroup> keys:array<vec2u,1024>;
var<workgroup> alive:atomic<u32>;
var<workgroup> visibleCount:u32;
@compute @workgroup_size(64)
fn orderParticles(@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) groupId:vec3u){
  let first=groupId.x*1024u;
  let end=min(first+1024u,u32(frame.clock.y));
  // Each lane tests at most 16 slots. Reserve space once per live lane,
  // then sort the compact prefix. Workgroup memory starts at zero, so the
  // unused tail already compares behind every positive perspective depth.
  var live=0u;
  for(var id=first+lane;id<end;id+=64u){
    if(indices[4u+id]!=0u){live|=1u<<((id-first)/64u);}
  }
  if(live!=0u){
    var dest=atomicAdd(&alive,countOneBits(live));
    while(live!=0u){
      let id=first+lane+firstTrailingBit(live)*64u;
      keys[dest]=vec2u(indices[4u+id],id);
      dest++;live&=live-1u;
    }
  }
  workgroupBarrier();
  storageBarrier();
  if(lane==0u){visibleCount=atomicLoad(&alive);}
  let count=workgroupUniformLoad(&visibleCount);
  let n=1u<<(32u-countLeadingZeros(max(1u,count)-1u));
  // Far to near, then original stream slot. No hardware-dependent atomic
  // append order for overlapping smoke, steam and refracting mist.
  for(var span=2u;span<=n;span*=2u){
    for(var gap=span/2u;gap>0u;gap/=2u){
      for(var pair=lane;pair<n/2u;pair+=64u){
        let left=(pair/gap)*(gap*2u)+pair%gap;
        let right=left+gap;
        let a=keys[left];let b=keys[right];
        let later=a.x<b.x || (a.x==b.x && a.y>b.y);
        if(later==((left & span)==0u)){keys[left]=b;keys[right]=a;}
      }
      workgroupBarrier();
    }
  }
  if(frame.clock.w>1.){
    if(lane==0u){indices[TOTALS+groupId.x]=count;}
    for(var i=lane;i<count;i+=64u){
      let pos=SCRATCH+2u*(first+i);
      indices[pos]=keys[i].x;indices[pos+1u]=keys[i].y;
    }
    return;
  }
  if(lane==0u){indices[0]=4u;indices[1]=count;indices[2]=0u;indices[3]=0u;}
  for(var i=lane;i<count;i+=64u){indices[4u+i]=keys[i].y;}
}
@compute @workgroup_size(64)
fn mergeRuns(@builtin(global_invocation_id) gid:vec3u){
  let slot=gid.x;
  let groups=u32(frame.clock.w);
  let tile=slot/1024u;
  if(slot==0u){
    var total=0u;
    for(var i=0u;i<groups;i++){total+=indices[TOTALS+i];}
    indices[0]=4u;indices[1]=total;indices[2]=0u;indices[3]=0u;
  }
  if(slot>=u32(frame.clock.y)||slot%1024u>=indices[TOTALS+tile]){return;}
  let addr=SCRATCH+slot*2u;
  let depth=indices[addr];let id=indices[addr+1u];
  var rank=slot%1024u;
  for(var i=0u;i<groups;i++){
    if(i==tile){continue;}
    var a=0u;var b=indices[TOTALS+i];
    while(a<b){
      let mid=(a+b)/2u;
      let other=SCRATCH+2u*(1024u*i+mid);
      let value=indices[other];
      if(value>depth||(value==depth&&indices[other+1u]<id)){a=mid+1u;}else{b=mid;}
    }
    rank+=a;
  }
  indices[4u+rank]=id;
}`
}

function renderCode(common:string,appearance:string,glass:boolean,clip:boolean,dual:boolean,kind:Kind){
  const glassArgs=glass?',v.chassis,frame.size.xyz':''
  const shade=kind==='splash'?'splashFragment(v.shade,v.profile)':kind==='rain'?
    'rainFragment(v.shade,v.profile,v.shape'+glassArgs+')':'sprayFragment(v.shade,v.profile,v.shape,v.tyre'+glassArgs+')'
  const transform=kind==='rain'?`
  let shift=(vec4f(offset,0.,0.)*frame.view).xyz;
  let world=p.tyre.xyz+shift;
  result.shape.x+=dot(offset,p.shape.zw);
  if(p.profile.z<=1.16){
    result.profile.z=deckDistance(world.xz,frame.entrance,frame.exitPlane,frame.road.xy);
    if(frame.road.x>0.){result.profile.w=world.y-frame.road.y;}
  }
  if(p.chassis.w>.5){result.chassis+=frame.chassis*vec4f(shift,0.);}
  ${clip?'result.distances[0]=result.shape.x-.015;':''}`:kind==='splash'?'':`
  result.shape.z+=dot(offset,p.profile.xy);
  if(p.shape.w>0. || p.chassis.w>.5){
    let worldOffset=vec4f(offset,0.,0.)*frame.view;
    let relative=(frame.chassis*vec4f(worldOffset.xyz,0.)).xyz;
    result.tyre+=vec4f(relative.x,-relative.x,-relative.z,relative.y)*p.shape.w;
    result.chassis+=vec4f(relative,0.);
  }
  ${clip?'result.distances[0]=result.shape.z;':''}`
  return (clip?'enable clip_distances;\n':'')+(dual?'enable dual_source_blending;\n':'')+common+appearance+`
@group(0) @binding(1) var<storage,read> particles:array<Billboard>;
struct Varyings {
  @builtin(position) position:vec4f,
  @location(0) shade:vec4f, @location(1) profile:vec4f, @location(2) shape:vec4f,
  @location(3) tyre:vec4f, @location(4) chassis:vec4f, @location(5) extinction:vec4f,
}
struct OutputVertex {
  @builtin(position) position:vec4f,
  @location(0) shade:vec4f, @location(1) profile:vec4f, @location(2) shape:vec4f,
  @location(3) tyre:vec4f, @location(4) chassis:vec4f, @location(5) extinction:vec4f,
  ${clip?'@builtin(clip_distances) distances:array<f32,1>,':''}
}
@vertex fn projectParticle(@builtin(vertex_index) v:u32,@location(0) id:u32)->OutputVertex{
  let p=particles[id];
  let corner=vec2f(f32(v&1u),f32(v>>1u))*2.-1.;
  let offset=p.screenAxes.xy*corner.x+p.screenAxes.zw*corner.y;
  let local=p.localAxes.xy*corner.x+p.localAxes.zw*corner.y;
  var result:OutputVertex;
  result.position=p.clip+${kind==='splash'?'':'frame.projection*'}vec4f(offset,0.,0.);
  result.shade=p.shade;result.extinction=p.extinction;
  result.profile=vec4f(local,p.profile.zw);
  result.shape=p.shape;
  result.tyre=p.tyre;result.chassis=p.chassis;
  ${transform}
  return result;
}
${dual?`struct OpticalOutput {
  @location(0) @blend_src(0) light:vec4f,
  @location(0) @blend_src(1) attenuation:vec4f,
}`:''}
@fragment fn shadeParticle(v:Varyings)->${dual?'OpticalOutput':'@location(0) vec4f'}{
  let paint=${shade};
  let opacity=clamp(paint.a,0.,1.);
  let heat=v.extinction.w;
  let coverage=opacity*(1.-.92*heat);
  ${dual?`// Dust absorbs blue more strongly. Hot sparks emit while barely
  // attenuating the road behind them. Water keeps neutral transmittance.
  let loss=vec3f(1.)-pow(vec3f(max(.00001,1.-coverage)),v.extinction.xyz);
  let light=paint.rgb*mix(loss,vec3f(opacity),heat);
  return OpticalOutput(vec4f(light,coverage),vec4f(loss,coverage));`:
  'return vec4f(paint.rgb*opacity,coverage);'}
}`
}

async function checked<T>(device:GPUDevice,create:()=>T|Promise<T>):Promise<T>{
  device.pushErrorScope('out-of-memory');device.pushErrorScope('validation')
  let result:Promise<T>
  try{result=Promise.resolve(create())}catch(error){result=Promise.reject(error)}
  // Never leave a scope around Three's unrelated asynchronous shader builds.
  const [value,invalid,oom]=await Promise.all([result,device.popErrorScope(),device.popErrorScope()])
  if(invalid||oom)throw invalid??oom
  return value
}

function createDropletProfiles(device:GPUDevice){
  const size=64, levels=7
  const texture=device.createTexture({label:'APEX filtered spray profiles',size:[size,size,2],
    format:'r8unorm',mipLevelCount:levels,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  try{
    const smooth=(lo:number,hi:number,v:number)=>{
      const t=Math.min(1,Math.max(0,(v-lo)/(hi-lo)))
      return t*t*(3-2*t)
    }
    for(let layer=0;layer<2;layer++){
      let pixels=new Float32Array(size*size)
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const u=(x+.5)*2/size-1,v=(y+.5)*2/size-1
        pixels[y*size+x]=layer===0?1-smooth(.42,.78,Math.hypot(u*1.68,v*1.02)):
          (1-smooth(.08,.31,Math.min(Math.hypot(Math.abs(u)-.48,Math.abs(v)-.31),Math.hypot(u-.08,v-.61))))*
          (1-smooth(.84,1,Math.hypot(u,v)))
      }
      for(let mipLevel=0,n=size;mipLevel<levels;mipLevel++,n>>=1){
        const data=Uint8Array.from(pixels,v=>Math.round(v*255))
        device.queue.writeTexture({texture,mipLevel,origin:[0,0,layer]},data,{bytesPerRow:n},[n,n,1])
        if(n===1)break
        const half=n>>1,next=new Float32Array(half*half)
        for(let y=0;y<half;y++)for(let x=0;x<half;x++){
          const k=2*(y*n+x)
          next[y*half+x]=(pixels[k]+pixels[k+1]+pixels[k+n]+pixels[k+n+1])*.25
        }
        pixels=next
      }
    }
    return {texture,view:texture.createView({dimension:'2d-array'}),
      sampler:device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'})}
  }catch(error){texture.destroy();throw error}
}

type Family={ready:ReturnType<typeof createFamily>,refs:number}
// The wet mask, reflection and rear camera can use different color targets.
// Only the last render pipeline and its bundle depend on that target. Share
// the 3–4 kernels, uniform table, input bindings, and sorting storage.
async function build(device:GPUDevice,source:any,target:Target,options:Options,getProfiles:()=>Promise<ReturnType<typeof createDropletProfiles>>,
    families=new Map<string,Family>(),key='standalone'){
  let family=families.get(key)
  if(!family){
    family={ready:createFamily(device,source,options,getProfiles),refs:0}
    families.set(key,family)
  }
  const shared=family
  shared.refs++
  let live=true
  function release(){
    if(!live)return false
    live=false
    if(--shared.refs)return false
    families.delete(key)
    void shared.ready.then(group=>group.release(),()=>{})
    return true
  }
  try{
    const group=await shared.ready
    return {...await group.bind(target),release}
  }catch(error){release();throw error}
}

async function createFamily(device:GPUDevice,source:any,options:Options,getProfiles:()=>Promise<ReturnType<typeof createDropletProfiles>>){
  const kind:Kind=source.rainEffect,inputs=streamsByKind[kind]
  const program=trackSprayProgram(source.defines,kind,kind==='spray'?'red':'')
  const capacity=capacityFor(kind,program.wet)
  const frame=weather(source.uniforms,program.tables)
  const profiles=kind==='spray'?await getProfiles():undefined
  const C=GPUShaderStage.COMPUTE,V=GPUShaderStage.VERTEX,F=GPUShaderStage.FRAGMENT
  const buffers:GPUBuffer[]=[]
  function buffer(size:number,usage:GPUBufferUsageFlags,label:string){
    const result=device.createBuffer({label,size,usage});buffers.push(result);return result
  }
  function release(){for(const b of buffers)b.destroy();buffers.length=0}
  try{
    const base=await checked(device,()=>{
      const data=buffer(frame.bytes,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST,'APEX wheel spray weather')
      const billboards=buffer(capacity*recordBytes,GPUBufferUsage.STORAGE,'APEX airborne spray and sparks')
      const order=buffer((capacity*3+7+gridCells)*4,GPUBufferUsage.STORAGE|GPUBufferUsage.INDIRECT|GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_SRC,'APEX sorted particles, draw and vehicle grid')
      const computeLayout=device.createBindGroupLayout({entries:[
        {binding:0,visibility:C,buffer:{type:'uniform'}},
        ...inputs.map((_,i)=>({binding:i+1,visibility:C,buffer:{type:'read-only-storage' as const}})),
        {binding:7,visibility:C,buffer:{type:'storage'}},{binding:8,visibility:C,buffer:{type:'storage'}}
      ]})
      const rendering=device.createBindGroupLayout({entries:[
        {binding:0,visibility:V|F,buffer:{type:'uniform'}},{binding:1,visibility:V,buffer:{type:'read-only-storage'}},
        ...(profiles?[{binding:2,visibility:F,texture:{viewDimension:'2d-array' as const}},
          {binding:3,visibility:F,sampler:{type:'filtering' as const}}]:[])
      ]})
      const drawGroup=device.createBindGroup({layout:rendering,entries:[
        {binding:0,resource:{buffer:data}},{binding:1,resource:{buffer:billboards}},
        ...(profiles?[{binding:2,resource:profiles.view},{binding:3,resource:profiles.sampler}]:[])
      ]})
      return {data,billboards,order,computeLayout,drawGroup,
        physics:device.createPipelineLayout({bindGroupLayouts:[computeLayout]}),
        raster:device.createPipelineLayout({bindGroupLayouts:[rendering]})}
    })
    const {data,billboards,order,computeLayout,drawGroup,physics,raster}=base
    const programs=checked(device,()=>{
      const module=device.createShaderModule({label:'APEX particle simulation',code:computeCode(frame.code,program.compute,kind,capacity)})
      const entries=['binCars','simulate','orderParticles']
      if(capacity>1024)entries.push('mergeRuns')
      return Promise.all(entries.map(entryPoint=>device.createComputePipelineAsync({
        label:'APEX '+entryPoint,layout:physics,compute:{module,entryPoint}
      })))
    })
    // Physics and render pipelines compile independently. Observe a failed
    // job now even if attachment creation later fails before reaching it.
    void programs.catch(()=>{})
    const modules=new Map<number,GPUShaderModule>()
    let previous:GPUBuffer[]=[]
    let computeGroup:GPUBindGroup|undefined
    const prior=new Uint32Array(frame.bytes/4)
    let initialized=false
    function dispatch(bundle:GPURenderBundle,pipelines:GPUComputePipeline[],camera:any,fields:any,streams:GPUBuffer[],count:number,pass:GPURenderPassEncoder,encoder:GPUCommandEncoder){
      if(!computeGroup||previous.length!==streams.length||streams.some((b,i)=>b!==previous[i])){
        computeGroup=device.createBindGroup({layout:computeLayout,entries:[
          {binding:0,resource:{buffer:data}},...streams.map((buffer,i)=>({binding:i+1,resource:{buffer}})),
          {binding:7,resource:{buffer:billboards}},{binding:8,resource:{buffer:order}}
        ]})
        previous=streams
      }
      const values=frame.write(camera,fields,count)
      const words=new Uint32Array(values.buffer)
      let end=words.length
      // Reuse the previous uniform payload when a material submits the same
      // camera and weather state again. Most frames only change a short prefix
      // while the vehicle and road tables remain stable.
      if(initialized)while(end>0&&words[end-1]===prior[end-1])end--
      if(end){prior.set(words.subarray(0,end));device.queue.writeBuffer(data,0,prior,0,end)}
      initialized=true
      const [binCars,simulate,sort,merge]=pipelines
      const compute=encoder.beginComputePass({label:'APEX advance airborne particles'})
      compute.setBindGroup(0,computeGroup)
      if(values[99]){compute.setPipeline(binCars);compute.dispatchWorkgroups(gridCells/64)}
      compute.setPipeline(simulate);compute.dispatchWorkgroups(Math.ceil(count/64))
      compute.setPipeline(sort);compute.dispatchWorkgroups(Math.ceil(count/1024))
      if(count>1024){compute.setPipeline(merge);compute.dispatchWorkgroups(Math.ceil(count/64))}
      compute.end()
      pass.executeBundles([bundle])
      return {grid:!!values[99],bytes:end*4,saved:frame.bytes-end*4}
    }
    function releaseStreams(){previous=[];computeGroup=undefined}
    // Each view submits its command buffer before the following view can
    // rewrite this family's data. Busy guards against nested submissions.
    const state={busy:false,bytes:buffers.reduce((sum,b)=>sum+b.size,0)}
    async function bind(target:Target){
      function graphics(clip:boolean,dual:boolean){
        return checked(device,()=>{
          const flags=Number(clip)+Number(dual)*2
          let module=modules.get(flags)
          if(!module){
            module=device.createShaderModule({label:'APEX particle optics',code:renderCode(frame.code,program.render,program.glass,clip,dual,kind)})
            modules.set(flags,module)
          }
          const blend:GPUBlendState={color:{srcFactor:'one',dstFactor:dual?'one-minus-src1':'one-minus-src-alpha'},
            alpha:target.mask?{srcFactor:'zero',dstFactor:'one'}:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}
          return device.createRenderPipelineAsync({label:'APEX depth-tested tyre spray',layout:raster,
            vertex:{module,entryPoint:'projectParticle',buffers:[{arrayStride:4,stepMode:'instance',
              attributes:[{shaderLocation:0,offset:0,format:'uint32'}]}]},
            fragment:{module,entryPoint:'shadeParticle',targets:[{format:target.color,blend}]},
            primitive:{topology:'triangle-strip',cullMode:'none'},multisample:{count:target.samples},
            depthStencil:{format:target.depth,depthCompare:'less-equal',depthWriteEnabled:false}})
        })
      }
      let clip=kind!=='splash'&&options.clipDistances!==false&&device.features.has('clip-distances' as GPUFeatureName)
      let dual=kind==='spray'&&options.dualSource!==false&&device.features.has('dual-source-blending' as GPUFeatureName)
      let pipeline:GPURenderPipeline|undefined
      if(dual){try{pipeline=await graphics(clip,true)}catch{dual=false}}
      if(!pipeline&&clip){try{pipeline=await graphics(true,false)}catch{clip=false}}
      pipeline??=await graphics(false,false)
      const renderPipeline=pipeline
      const bundle=await checked(device,()=>{
        const encoder=device.createRenderBundleEncoder({label:'APEX reusable spray draw',colorFormats:[target.color],
          depthStencilFormat:target.depth,sampleCount:target.samples})
        encoder.setPipeline(renderPipeline);encoder.setBindGroup(0,drawGroup)
        encoder.setVertexBuffer(0,order,16);encoder.drawIndirect(order,0)
        return encoder.finish({label:'APEX sorted airborne particles'})
      })
      const pipelines=await programs
      function run(camera:any,fields:any,streams:GPUBuffer[],count:number,pass:GPURenderPassEncoder,encoder:GPUCommandEncoder){
        return dispatch(bundle,pipelines,camera,fields,streams,count,pass,encoder)
      }
      return {run,releaseStreams,clip,dual,kind,order,state,lastUse:performance.now()}
    }
    return {bind,release,state}
  }catch(error){release();throw error}
}

type Variant=Awaited<ReturnType<typeof build>>
function attach(renderer:any,options:Options){
  const backend=renderer.backend,device:GPUDevice=backend.device,utils=backend.utils
  const {draw,finishRender,createAttribute}=backend,dispose=renderer.dispose
  const variants=new Map<string,Variant|null>()
  const families=new Map<string,Family>()
  const active=new Map<Variant['state'],number>()
  let profilePromise:Promise<ReturnType<typeof createDropletProfiles>>|undefined
  function getProfiles(){return profilePromise??=checked(device,()=>createDropletProfiles(device))}
  type Flight={commands:GPUCommandEncoder,held:Variant[],counts:number[]}
  const pending=new WeakMap<object,Flight>()
  const sampleMs=options.sampleMs??1300,idleMs=options.idleMs??25000
  let staging:GPUBuffer|undefined,reading=false,readFailed=false,lastSample=-Infinity,nextTrim=0
  const sampleSize=3*4
  if(sampleMs>0){
    void checked(device,()=>device.createBuffer({size:sampleSize,label:'APEX weather visibility sample',
      usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})).then(buffer=>{
      if(disposed)buffer.destroy();else{staging=buffer;stats.bufferBytes+=buffer.size}
    }).catch(()=>{readFailed=true})
  }
  const stats={bundles:0,draws:0,candidates:0,indirectDraws:0,depthTestedDraws:0,dualSourceDraws:0,
    clipDistanceDraws:0,fallbackDraws:0,bufferBytes:0,compilationFailures:0,
    sprayDraws:0,rainDraws:0,splashDraws:0,mergedDraws:0,computeSubmissions:0,retiredBundles:0,
    gridDispatches:0,gridParticles:0,uniformBytes:0,skippedUniformBytes:0,
    sampledCandidates:0,sampledVisible:0,sampledAt:0,visibility:{spray:0,rain:0,splash:0}}
  let disposed=false,enabled=true,status='waiting',failure=''
  function create(this:any,attribute:any){
    if(attribute.trackParticleStream&&attribute.array instanceof Float32Array)return this.createStorageAttribute(attribute)
    return createAttribute.call(this,attribute)
  }
  function prepare(source:any,target:Target){
    const flags=source.defines
    const family=[source.rainEffect,source.uniforms.vehicles.value.length,+!!flags.WET_SPRAY,+!!flags.RAIN_GLASS,+!!flags.RIVAL_SPRAY].join('/')
    const key=[family,target.color,target.depth,target.samples,+target.mask].join('/')
    if(!variants.has(key)){
      variants.set(key,null)
      if(!stats.bundles)status='compiling'
      void build(device,source,target,options,getProfiles,families,family).then(variant=>{
        if(disposed){variant.release();return}
        const refs=active.get(variant.state)??0
        if(!refs)stats.bufferBytes+=variant.state.bytes
        active.set(variant.state,refs+1)
        variants.set(key,variant);stats.bundles++;status='ready'
      }).catch(error=>{
        if(disposed)return
        stats.compilationFailures++;failure=String(error?.message??error)
        if(!stats.bundles)status='fallback'
      })
    }
    return variants.get(key)
  }
  function render(this:any,entry:any,info:any){
    const source=entry.object?.material
    const kind:Kind=source?.rainEffect
    if(!enabled||disposed||!kind||!Object.hasOwn(streamsByKind,kind)||!entry.geometry?.isInstancedBufferGeometry||
      !entry.camera?.isPerspectiveCamera||entry.camera.isArrayCamera||!entry.context.depth||entry.bundle||
      entry.context.textures?.length>1||entry.object.occlusionTest||entry.scene?.overrideMaterial)return draw.call(this,entry,info)
    const inputs=streamsByKind[kind],capacity=capacityFor(kind,!!source.defines.WET_SPRAY)
    const context=entry.context,state=this.get(context),pass=state.currentPass
    const count=entry.geometry.instanceCount
    if(!pass?.executeBundles||!state.encoder||!Number.isInteger(count)||count<1||count>capacity||
      state.occlusionQuerySet!==undefined)return draw.call(this,entry,info)
    let variant:Variant|null|undefined
    try{
      const target={color:utils.getCurrentColorFormat(context),depth:utils.getCurrentDepthStencilFormat(context),
        samples:utils.getSampleCountRenderContext(context),mask:!!context.textures?.[0]?.userData?.wetRoadMask}
      if(target.color&&target.depth)variant=prepare(source,target)
      if(variant&&!variant.state.busy&&count>=(options.minInstances??1)){
        const streams:GPUBuffer[]=[]
        for(let i=0;i<inputs.length;i++){
          const attribute=entry.geometry.attributes[inputs[i]],buffer=attribute&&this.get(attribute).buffer
          if(!buffer||!(buffer.usage&GPUBufferUsage.STORAGE)||buffer.size<count*sizes[i]*4||
            attribute.itemSize!==sizes[i])break
          streams.push(buffer)
        }
        if(streams.length===inputs.length){
          // One compute encoder per Three render submission. The sorted draw
          // remains at its exact point in the original transparent object list.
          let flight=pending.get(state.encoder)
          if(!flight){
            flight={commands:device.createCommandEncoder({label:'APEX airborne weather'}),held:[],counts:[]}
            pending.set(state.encoder,flight)
          }
          const upload=variant.run(entry.camera,source.uniforms,streams,count,pass,flight.commands)
          if(upload.grid){stats.gridDispatches++;stats.gridParticles+=count}
          stats.uniformBytes+=upload.bytes;stats.skippedUniformBytes+=upload.saved
          // executeBundles clears all inherited pipeline and resource state.
          state.currentSets={attributes:{},bindingGroups:[],pipeline:null,index:null}
          variant.state.busy=true
          flight.held.push(variant);flight.counts.push(count)
          stats.draws++;stats.candidates+=count;stats.indirectDraws++;stats.depthTestedDraws++
          if(kind==='rain')stats.rainDraws++
          else if(kind==='splash')stats.splashDraws++
          else stats.sprayDraws++
          if(count>1024)stats.mergedDraws++
          if(variant.dual&&stats.dualSourceDraws++===0)consumed(device,'dual-source-blending','扬尘分色消光与火花自发光')
          if(variant.clip&&stats.clipDistanceDraws++===0)consumed(device,'clip-distances','轮胎水雾和烟尘地面裁剪')
          info.update(entry.object,6,count)
          return
        }
      }
    }catch(error){failure=String((error as any)?.message??error);status='fallback';enabled=false}
    stats.fallbackDraws++
    return draw.call(this,entry,info)
  }
  function submit(context:any,flight:Flight,now:number){
    const {commands,held,counts}=flight
    // Defer optional telemetry while the rendering queue is backed up.
    // Particle simulation and the indirect draw still submit every frame.
    const sample=staging&&!reading&&!readFailed&&held.length&&held.length<=3&&now-lastSample>=sampleMs&&
      renderer.domElement?.readbackPressure!==true?staging:undefined
    if(sample)for(let i=0;i<held.length;i++)commands.copyBufferToBuffer(held[i].order,4,sample,i*4,4)
    // The racing driver can prepend this command to visibility and rendering.
    // Start mapping only after the original render pass has been submitted.
    const buffer=commands.finish()
    let result
    if(finishRender[acceptsTrackCommands])result=finishRender.call(backend,context,buffer)
    else{device.queue.submit([buffer]);result=finishRender.call(backend,context)}
    stats.computeSubmissions++
    if(!sample)return result
    reading=true;lastSample=now
    void sample.mapAsync(GPUMapMode.READ).then(()=>{
      if(disposed)return
      try{
        const values=new Uint32Array(sample.getMappedRange())
        const visibility={spray:0,rain:0,splash:0}
        let visible=0
        for(let i=0;i<held.length;i++){visibility[held[i].kind]+=values[i];visible+=values[i]}
        stats.visibility=visibility;stats.sampledVisible=visible;stats.sampledAt=now
        stats.sampledCandidates=counts.reduce((a,b)=>a+b,0)
      }finally{sample.unmap()}
    }).catch(()=>{readFailed=true}).finally(()=>{reading=false})
    return result
  }
  function retire(before:number){
    let bytes=0
    for(const [key,variant] of variants){
      if(!variant||variant.state.busy||variant.lastUse>before)continue
      const refs=(active.get(variant.state)??1)-1
      if(refs)active.set(variant.state,refs)
      else{active.delete(variant.state);bytes+=variant.state.bytes}
      variant.release();variants.delete(key)
      stats.bundles--;stats.retiredBundles++
    }
    stats.bufferBytes-=bytes
    if(!stats.bundles&&status==='ready')status='waiting'
    return bytes
  }
  function finish(this:any,context:any){
    const key=this.get(context).encoder,flight=pending.get(key),now=performance.now()
    if(now>=nextTrim){retire(now-idleMs);nextTrim=now+5000}
    try{
      return flight?submit(context,flight,now):finishRender.call(this,context)
    }finally{
      if(flight){
        for(const variant of flight.held){variant.state.busy=false;variant.lastUse=now}
        pending.delete(key)
      }
    }
  }
  function release(){
    if(disposed)return
    disposed=true;enabled=false;status='disposed'
    if(backend.draw===render)backend.draw=draw
    if(backend.finishRender===finish)backend.finishRender=finishRender
    if(backend.createAttribute===create)backend.createAttribute=createAttribute
    if(renderer.dispose===destroy)renderer.dispose=dispose
    for(const variant of variants.values())variant?.release()
    if(profilePromise)void profilePromise.then(profiles=>profiles.texture.destroy()).catch(()=>{})
    staging?.destroy();variants.clear();active.clear();stats.bufferBytes=0;stats.bundles=0;installs.delete(renderer)
    if(renderer.gpuTrackParticles===api)delete renderer.gpuTrackParticles
  }
  function destroy(this:any,...args:any[]){release();return dispose.apply(this,args)}
  // Source buffers belong to the outgoing race scene. Its input bind groups
  // can go away independently of the compiled weather variants and profiles.
  function releaseStreams(){for(const variant of variants.values())if(variant&&!variant.state.busy)variant.releaseStreams()}
  const api={stats,release,releaseStreams,trim:()=>retire(Infinity),get status(){return status},get failure(){return failure},
    get enabled(){return enabled&&!disposed},set enabled(v:boolean){enabled=!!v&&!disposed}}
  backend.createAttribute=create;backend.draw=render;backend.finishRender=finish;renderer.dispose=destroy
  renderer.gpuTrackParticles=api
  return api
}

/** Install after native geometry and racing instancing. WebGL and unsupported
 * devices retain the original rain material and the same particle emissions. */
export function installGpuTrackParticles(renderer:any,options:Options={}){
  const backend=renderer?.backend,device=backend?.device
  if(!renderer?.isWebGPURenderer||!backend?.isWebGPUBackend||!backend.createStorageAttribute||
    !device?.createRenderBundleEncoder||!device.createComputePipelineAsync||!device.createRenderPipelineAsync||
    device.limits.maxStorageBuffersPerShaderStage<8||device.limits.maxComputeWorkgroupStorageSize<8200||
    device.limits.maxComputeInvocationsPerWorkgroup<64||device.limits.maxComputeWorkgroupSizeX<64)return null
  const existing=installs.get(renderer)
  if(existing)return existing
  const driver=attach(renderer,options)
  installs.set(renderer,driver)
  return driver
}
