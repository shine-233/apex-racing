import * as T from 'three'
import {maxRoofs} from './weather-roofs.ts'

// The r170 TSL store node addresses only 2D images. Share Three's allocation
// with WGSL compute so the draw can sample a true, linearly filtered 3D field.
const code=`
struct Obstacle {
  center:vec4f, // x,z,base,top
  frame:vec4f,  // unit lateral vector, lateral and longitudinal half lengths
}
struct Lamp {
  source:vec4f,
  axis:vec4f,
}
struct WeatherColumn {
  bounds:vec2f,
  lamps:u32,
  roof:f32,
}
struct Atmosphere {
  extent:vec4f,
  local:vec4f,
  state:vec4f,
  counts:vec4f,
  obstacles:array<Obstacle,64>,
  lamps:array<Lamp,12>,
  solar:vec4f, // xyz climbs one layer along the sun, w is the high-coverage threshold
  cover:vec4f, // roof count and local rainfall
  roofs:array<Obstacle,${maxRoofs}>, // x,z,underside,grade and projected footprint
}
@group(0) @binding(0) var<uniform> env:Atmosphere;
@group(0) @binding(1) var field:texture_storage_3d<rgba8unorm,write>;
@group(0) @binding(2) var<storage,read_write> heights:array<WeatherColumn>;

fn randomCell(cell:vec3u,period:vec3u)->f32{
  let i=cell%period;
  var x=(i.x*0x8da6b343u)^(i.y*0xd8163841u)^(i.z*0xcb1ab31fu);
  x=(x^(x>>16u))*0x7feb352du;
  x=(x^(x>>15u))*0x846ca68bu;
  return f32(x^(x>>16u))/4294967296.0;
}
fn periodic(p:vec3f,n:vec3u)->f32{
  let c=fract(p)*vec3f(n);
  let i=vec3u(c);
  let f=fract(c);
  let w=f*f*(3.0-2.0*f);
  let a=mix(randomCell(i,n),randomCell(i+vec3u(1,0,0),n),w.x);
  let b=mix(randomCell(i+vec3u(0,1,0),n),randomCell(i+vec3u(1,1,0),n),w.x);
  let d=mix(randomCell(i+vec3u(0,0,1),n),randomCell(i+vec3u(1,0,1),n),w.x);
  let e=mix(randomCell(i+vec3u(0,1,1),n),randomCell(i+vec3u(1,1,1),n),w.x);
  return mix(mix(a,b,w.y),mix(d,e,w.y),w.z);
}
@compute @workgroup_size(4,4,4)
fn clouds(@builtin(global_invocation_id) id:vec3u){
  let dims=vec3u(env.extent.xyz);
  if(any(id>=dims)){return;}
  // Duplicate the outer texel to filter the active subvolume periodically.
  let p=vec3f(id)/vec3f(dims-vec3u(1u));
  let broad=periodic(p,vec3u(6,3,6));
  let detail=periodic(p+vec3f(.11,.21,.43),vec3u(14,6,14));
  let fine=periodic(p+vec3f(.39,.12,.26),vec3u(32,10,32));
  let low=smoothstep(.00,.10,p.y)*(1.0-smoothstep(.34,.57,p.y));
  let high=smoothstep(.49,.66,p.y)*(1.0-smoothstep(.79,1.0,p.y));
  let density=broad*.62+detail*.27+fine*.11;
  // Combine the two layers by extinction (0.006/0.017 for ice). This frees
  // a second pair of channels for the other end of the rain/fog interval.
  // Both states share the identical turbulence and solar ray samples.
  let cut=vec2f(env.state.x,env.solar.w);
  let bank=smoothstep(cut,cut+.25,vec2f(density))*low;
  let veil=smoothstep(cut+.025,cut+.32,vec2f(detail*.52+broad*.33+fine*.15))*high;
  let water=bank+.352941*veil;
  var shade=vec2f(1.0);
  if(max(water.x,water.y)>.001){
    var depth=vec2f(0.0);
    for(var i=0;i<3;i++){
      let climb=.085+.19*f32(i);
      let q=p+env.solar.xyz*climb;
      if(q.y>=1.0){break;}
      let vapor=periodic(q,vec3u(6,3,6))*.70+periodic(q+vec3f(.11,.21,.43),vec3u(14,6,14))*.30;
      let lower=1.0-smoothstep(.34,.57,q.y);
      let upper=smoothstep(.49,.66,q.y)*(1.0-smoothstep(.79,1.0,q.y));
      depth+=smoothstep(cut,cut+.25,vec2f(vapor))*(lower+.4*upper);
    }
    // Integrate a longer slant path at low solar elevations. Multiple
    // scattering leaves a small diffuse floor inside opaque billows.
    let slant=sqrt(1.+84.4*dot(env.solar.xz,env.solar.xz));
    let extinction=clamp(.52*slant,.48,2.25);
    shade=clamp(.10+.77*exp(-depth*extinction)+.13*p.y+.13*(fine-.5),vec2f(.09),vec2f(1.));
  }
  // Premultiply solar visibility before trilinear filtering. Empty cells
  // must not brighten a dense shadow bordering a hole in the volume.
  textureStore(field,vec3i(id),vec4f(water,water*shade));
}
fn worldPoint(id:vec2u)->vec2f{
  return env.local.xz+((vec2f(id)+.5)/env.extent.w-.5)*env.local.w;
}
// One lane per obstacle. Use the support of an 8x8 square on each local
// obstacle axis to obtain a conservative list shared by all 64 columns.
var<workgroup> candidates:array<atomic<u32>,2>;
@compute @workgroup_size(8,8,1)
fn relief(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32,
  @builtin(workgroup_id) tile:vec3u){
  let width=u32(env.extent.w);
  let cell=env.local.w/env.extent.w;
  let pad=cell*.55;
  if(lane<u32(env.counts.x)){
    let obj=env.obstacles[lane];
    let center=env.local.xz+(vec2f(tile.xy)*8.+4.-env.extent.w*.5)*cell;
    let axis=obj.frame.xy;
    let delta=center-obj.center.xy;
    let uv=abs(vec2f(dot(delta,axis),dot(delta,vec2f(-axis.y,axis.x))));
    let support=3.5*cell*(abs(axis.x)+abs(axis.y))+pad+.01;
    if(all(uv<=obj.frame.zw+support)){
      atomicOr(&candidates[lane>>5u],1u<<(lane&31u));
    }
  }
  workgroupBarrier();
  if(any(id.xy>=vec2u(width))){return;}
  let point=worldPoint(id.xy);
  var bounds=vec2f(1e5,-1e5);
  for(var word=0u;word<2u;word++){
    var bits=atomicLoad(&candidates[word]);
    while(bits!=0u){
      let k=word*32u+firstTrailingBit(bits);
      bits&=bits-1u;
      let obj=env.obstacles[k];
      let delta=point-obj.center.xy;
      let axis=obj.frame.xy;
      let uv=abs(vec2f(dot(delta,axis),dot(delta,vec2f(-axis.y,axis.x))));
      if(all(uv<=obj.frame.zw+pad)){
        bounds=vec2f(min(bounds.x,obj.center.z),max(bounds.y,obj.center.w));
      }
    }
  }
  // The horizontal distance to a headlamp axis is independent of height.
  // Reject entire columns once here instead of testing every lamp in up to
  // 24 voxels. Enclose the complete height range to allow for track grades,
  // dipped beams and body pitch, including damaged or displaced lamps.
  var beams=0u;
  for(var i=0u;i<u32(env.counts.y);i++){
    let lamp=env.lamps[i];
    let delta=point-lamp.source.xz;
    let base=env.local.y-env.counts.w*.25-lamp.source.y;
    let along=dot(delta,lamp.axis.xz)+base*lamp.axis.y;
    let top=along+env.counts.w*lamp.axis.y;
    let extent=max(along,top);
    if(extent<.249||min(along,top)>39.001){continue;}
    let lateral=abs(dot(delta,vec2f(lamp.axis.z,-lamp.axis.x)));
    if(lateral<=.38*min(39.,extent)+.381){beams|=1u<<i;}
  }
  var roof=-1e5;
  for(var i=0u;i<u32(env.cover.x);i++){
    let slab=env.roofs[i];
    let delta=point-slab.center.xy;
    let axis=slab.frame.xy;
    let along=dot(delta,vec2f(axis.y,-axis.x));
    let uv=abs(vec2f(dot(delta,axis),along));
    if(all(uv<=slab.frame.zw)){
      roof=max(roof,slab.center.z+slab.center.w*along);
    }
  }
  heights[id.y*width+id.x]=WeatherColumn(bounds,beams,roof);
}
fn blockedColumn(cell:vec2u,width:u32,y:f32)->bool{
  let span=heights[cell.y*width+cell.x].bounds;
  return y>span.x&&y<span.y;
}
fn blocked(p:vec3f)->bool{
  let uv=(p.xz-env.local.xz)/env.local.w+.5;
  if(any(uv<vec2f(0.0))||any(uv>=vec2f(1.0))){return false;}
  let cell=vec2u(uv*env.extent.w);
  return blockedColumn(cell,u32(env.extent.w),p.y);
}
fn lampEnergy(lamp:Lamp,p:vec3f)->f32{
  let beam=p-lamp.source.xyz;
  let axial=dot(beam,lamp.axis.xyz);
  if(axial<.25||axial>39.0){return 0.0;}
  let lateral=dot(beam.xz,vec2f(lamp.axis.z,-lamp.axis.x));
  let radial=length(vec2f(lateral,2.35*(beam.y-axial*lamp.axis.y)));
  let cone=1.0-smoothstep(.16*axial+.14,.38*axial+.38,radial);
  if(cone<=.001){return 0.0;}
  // Start outside the lamp owner's bumper. Cells expand by half a voxel.
  let steps=clamp(i32(ceil(axial*env.extent.w/env.local.w)),2,40);
  for(var j=2;j<steps;j++){
    if(blocked(lamp.source.xyz+beam*f32(j)/f32(steps))){return 0.0;}
  }
  return lamp.source.w*cone*(1.0-smoothstep(21.0,39.0,axial))/(1.0+.012*axial*axial);
}
@compute @workgroup_size(4,4,4)
fn mist(@builtin(global_invocation_id) id:vec3u){
  let dims=vec3u(u32(env.extent.w),u32(env.counts.z),u32(env.extent.w));
  if(any(id>=dims)){return;}
  let xz=worldPoint(id.xz);
  let y=env.local.y+((f32(id.y)+.5)/env.counts.z-.25)*env.counts.w;
  if(blockedColumn(id.xz,dims.x,y)){
    textureStore(field,vec3i(id),vec4f(0.0,0.0,1.0,1.0));
    return;
  }
  let terrain=env.local.y+dot(xz-env.local.xz,env.state.zw);
  let h=y-terrain;
  let profile=exp(-max(0.0,h)*.235)*smoothstep(-.8,.3,h);
  var light=0.0;
  if(h>-.25&&h<6.0){
    let p=vec3f(xz.x,y,xz.y);
    var activeLamps=heights[id.z*dims.x+id.x].lamps;
    while(activeLamps!=0u){
      let i=firstTrailingBit(activeLamps);
      light+=lampEnergy(env.lamps[i],p);
      activeLamps&=activeLamps-1u;
    }
  }
  // Keep dry haze and wheel spray in sheltered columns. Only the additional
  // rain is suppressed, and the volume still scatters local headlamp light.
  let roof=heights[id.z*dims.x+id.x].roof;
  let outside=smoothstep(roof-.35,roof+.35,y);
  let mistLevel=max(0.,env.state.y-.49*env.cover.y*(1.-outside));
  textureStore(field,vec3i(id),vec4f(profile*mistLevel,light*.35,0.0,.38+.62*outside));
}
`

export const maxCloud=[96,32,96],maxMist=[112,24,112],solarOffset=16+(64+12)*8
export const roofOffset=solarOffset+4

// r170's render program cache cannot see these compute passes. Their WGSL
// and resource layouts are fixed for all tracks and adaptive resolutions.
// Cache only immutable device objects. Each race owns its buffers and views.
const programs=new WeakMap<object,{module:any,pipelines:Map<string,any>}>()
function weatherPipeline(device:any,entryPoint:string){
  let shared=programs.get(device)
  if(!shared){
    const module=device.createShaderModule({label:'Weather · density advection',code})
    shared={module,pipelines:new Map()}
    programs.set(device,shared)
  }
  let pipeline=shared.pipelines.get(entryPoint)
  if(!pipeline){
    pipeline=device.createComputePipeline({label:'Weather · '+entryPoint,layout:'auto',compute:{module:shared.module,entryPoint}})
    shared.pipelines.set(entryPoint,pipeline)
  }
  return pipeline
}

export function densityFields(renderer:any,withMist=true,quality=1){
  const backend=renderer.backend,device=backend.device
  // The user preset bounds every adaptive level for this race. Reserve its
  // largest grid, without reallocating textures as the adaptive scale moves.
  const cloudSize=quality>.84?maxCloud:quality>.62?[72,24,72]:[48,16,48]
  const mistSize=quality>.84?maxMist:quality>.62?[80,16,80]:[56,12,56]
  const usage=(globalThis as any).GPUBufferUsage
  const data=new Float32Array(roofOffset+4+maxRoofs*8)
  const previous=new Float32Array(data.length)
  const volumes:T.Data3DTexture[]=[]
  let buffer:any,heights:any,ready=false,disposed=false
  function dispose(){
    if(disposed)return
    disposed=true
    for(const volume of volumes)volume.dispose()
    buffer?.destroy();heights?.destroy()
  }
  function allocate(name:string,dims:number[]){
    const volume=new T.Data3DTexture(null,dims[0],dims[1],dims[2])
    volumes.push(volume)
    volume.name=name
    volume.minFilter=volume.magFilter=T.LinearFilter
    volume.generateMipmaps=false
    Object.assign(volume,{isStorageTexture:true})
    renderer._textures.updateTexture(volume)
    return volume
  }
  function kernel(entryPoint:string,volume?:T.Data3DTexture){
    const pipeline=weatherPipeline(device,entryPoint)
    const entries:any[]=[{binding:0,resource:{buffer}}]
    if(volume)entries.push({binding:1,resource:backend.get(volume).texture.createView({dimension:'3d'})})
    if(entryPoint!=='clouds')entries.push({binding:2,resource:{buffer:heights}})
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries})
    return (encoder:any,x:number,y:number,z:number)=>{
      const pass=encoder.beginComputePass({label:'Weather · '+entryPoint})
      pass.setPipeline(pipeline);pass.setBindGroup(0,group)
      pass.dispatchWorkgroups(x,y,z);pass.end()
    }
  }
  try{
    const cloud=allocate('Weather · cloud water',cloudSize)
    const mist=withMist?allocate('Weather · track aerosol',mistSize):null
    buffer=device.createBuffer({label:'Weather · obstacles and lights',size:data.byteLength,usage:usage.UNIFORM|usage.COPY_DST})
    if(mist)heights=device.createBuffer({label:'Weather · columns and light masks',size:mistSize[0]*mistSize[2]*16,usage:usage.STORAGE})
    const clouds=kernel('clouds',cloud),relief=mist?kernel('relief'):null,aerosol=mist?kernel('mist',mist):null
    function dispatch(updateCloud:boolean){
      if(disposed)return
      // The advection clock lives in the draw uniforms. Parked cars can reuse
      // the computed volume while the cloud and mist patterns keep moving.
      if(ready&&!updateCloud){
        if(!mist)return
        let i=0
        while(i<data.length&&data[i]===previous[i])i++
        if(i===data.length)return
      }
      device.queue.writeBuffer(buffer,0,data)
      const encoder=device.createCommandEncoder({label:'Weather · refresh density'})
      if(updateCloud||!ready)clouds(encoder,data[0]/4,data[1]/4,data[2]/4)
      relief?.(encoder,data[3]/8,data[3]/8,1)
      aerosol?.(encoder,data[3]/4,data[14]/4,data[3]/4)
      device.queue.submit([encoder.finish()])
      previous.set(data);ready=true
    }
    return {cloud,mist,cloudSize,mistSize,data,dispatch,dispose}
  }catch(error){dispose();throw error}
}

