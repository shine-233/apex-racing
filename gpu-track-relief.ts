import {DataTexture,LinearFilter,RepeatWrapping} from 'three'
import {trackChecked} from './gpu-track-hiz.ts'

// The source survey and collision surface stay in metres. Build the smaller
// relief between survey samples as one seamless, renderer-owned height field.
// A second pass derives tangent slopes and a horizon integral from the same
// heights. Zero alpha is the neutral state while the async pipeline compiles.
const code=`
@group(0) @binding(0) var<storage,read_write> heights:array<f32>;
@group(0) @binding(1) var field:texture_storage_2d<rgba8unorm,write>;
override side:u32=256u;
fn hash(point:vec2u,period:u32)->f32{
  let p=point%vec2u(period);
  var q=p.x*0x923887abu+p.y*0x99eb1cabu+0x6c8e9cf5u;
  q=(q^(q>>16u))*0x7feb352du;
  q=(q^(q>>15u))*0x846ca68bu;
  return f32(q^(q>>16u))*(1./4294967296.);
}
fn noise(uv:vec2f,period:u32)->f32{
  let p=fract(uv)*f32(period);
  let cell=vec2u(p);
  let f=fract(p);
  let a=f*f*(3.-2.*f);
  let low=mix(hash(cell,period),hash(cell+vec2u(1,0),period),a.x);
  let high=mix(hash(cell+vec2u(0,1),period),hash(cell+vec2u(1,1),period),a.x);
  return mix(low,high,a.y);
}
@compute @workgroup_size(8,8)
fn generate(@builtin(global_invocation_id) id:vec3u){
  let uv=(vec2f(id.xy)+.5)/f32(side);
  let warp=vec2f(noise(uv,4u),noise(uv.yx,8u))-.5;
  let p=uv+.038*warp;
  let ridge=1.-abs(2.*noise(p,16u)-1.);
  let humus=pow(noise(p,32u),2.)*.009+noise(p,64u)*.0035;
  let grains=pow(noise(p,128u),4.)*.0032;
  heights[id.y*side+id.x]=.036*noise(p,8u)+.017*ridge*ridge+humus+grains;
}
fn heightAt(p:vec2i)->f32{
  let q=vec2u(p+vec2i(i32(side)))%vec2u(side);
  return heights[q.y*side+q.x];
}
@compute @workgroup_size(8,8)
fn horizon(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let h=heightAt(p);
  let texelsPerMetre=f32(side)/6.4;
  let hPositiveX=heightAt(p+vec2i(1,0));
  let hNegativeX=heightAt(p-vec2i(1,0));
  let hPositiveY=heightAt(p+vec2i(0,1));
  let hNegativeY=heightAt(p-vec2i(0,1));
  let dx=hPositiveX-hNegativeX;
  let dz=hPositiveY-hNegativeY;
  let normal=normalize(vec3f(-dx,2./texelsPerMetre,-dz));
  // Traverse eight local horizon rays, doubling stride beyond the first
  // two samples. Integrate the greatest elevation seen along each ray.
  var shade=0.;
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      if(x==0&&y==0){continue;}
      let step=vec2i(x,y);
      // Cardinal rays reuse the neighbouring heights sampled for the normal.
      var first:f32;
      if(y==0){
        first=select(hNegativeX,hPositiveX,x>0);
      }else if(x==0){
        first=select(hNegativeY,hPositiveY,y>0);
      }else{
        first=heightAt(p+step);
      }
      var slope=max(0.,first-h);
      for(var k=2;k<=16;k*=2){
        slope=max(slope,(heightAt(p+k*step)-h)/f32(k));
      }
      slope*=texelsPerMetre/length(vec2f(step));
      shade+=slope*inverseSqrt(1.+slope*slope);
    }
  }
  textureStore(field,p,vec4f(.5+.5*normal.xz,h/.07,1.-shade*.125));
}`

export function createTrackRelief(renderer:any){
  const {backend}=renderer,device:GPUDevice=backend.device
  const stats={status:'waiting',failure:'',texels:0,bytes:0,materials:0,submissions:0}
  let map:DataTexture|undefined,disposed=false
  const side=256
  async function populate(texture:GPUTexture){
    let scratch:GPUBuffer|undefined
    try{
      const pipelines=await trackChecked(device,()=>{
        const module=device.createShaderModule({label:'APEX ground height and horizon',code})
        return Promise.all(['generate','horizon'].map(entryPoint=>device.createComputePipelineAsync({
          label:'APEX ground '+entryPoint,layout:'auto',compute:{module,entryPoint,constants:{side}}
        })))
      })
      if(disposed)return
      await trackChecked(device,()=>{
        scratch=device.createBuffer({label:'APEX soil elevations in metres',size:side*side*4,usage:GPUBufferUsage.STORAGE})
        const encoder=device.createCommandEncoder({label:'APEX relief generation'})
        for(const [index,pipeline] of pipelines.entries()){
          const entries:GPUBindGroupEntry[]=[{binding:0,resource:{buffer:scratch}}]
          if(index)entries.push({binding:1,resource:texture.createView()})
          const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries})
          const pass=encoder.beginComputePass()
          pass.setPipeline(pipeline);pass.setBindGroup(0,group)
          pass.dispatchWorkgroups(side/8,side/8);pass.end()
        }
        device.queue.submit([encoder.finish()])
      })
      if(disposed)return
      stats.texels=side*side;stats.status='ready';stats.submissions++
    }catch(error:any){
      if(!disposed){stats.status='fallback';stats.failure=String(error?.message??error)}
    }finally{scratch?.destroy()}
  }
  function acquire(){
    if(disposed||stats.status==='fallback')return
    if(!map){
      if(!renderer._textures?.updateTexture||device.limits.maxComputeWorkgroupSizeY<8||
        !device.limits.maxStorageTexturesPerShaderStage||device.limits.maxStorageBufferBindingSize<side*side*4)return
      try{
        map=new DataTexture(null,side,side)
        map.name='APEX ground relief, normal and horizon'
        map.wrapS=map.wrapT=RepeatWrapping
        map.minFilter=map.magFilter=LinearFilter
        map.generateMipmaps=false
        Object.assign(map,{isStorageTexture:true})
        renderer._textures.updateTexture(map)
        const resource=backend.get(map).texture
        if(!resource)throw Error('地表高度纹理不可用')
        stats.status='compiling';stats.bytes=side*side*4
        void populate(resource)
      }catch(error:any){
        map?.dispose();map=undefined;stats.status='fallback';stats.failure=String(error?.message??error)
        return
      }
    }
    stats.materials++
    return map
  }
  return {stats,acquire,release(){disposed=true;map?.dispose();map=undefined;stats.bytes=0;stats.status='disposed'}}
}
