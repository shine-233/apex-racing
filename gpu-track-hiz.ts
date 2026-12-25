import {Matrix4,StaticDrawUsage,WebGPUCoordinateSystem} from 'three'
import {consumed} from './gpu-features.ts'

// The occluder pass uses this view's original triangle and matrix buffers.
// Only a texel covered by a single triangle at all four corners may obstruct
// a draw. A crack or an uncovered texel propagates the far plane up every mip.
function prepassCode(blended:boolean,shared:boolean){return `
struct Draw {
  clip:mat4x4f,
  streams:vec4u,
  flags:vec4u,
}
@group(0) @binding(0) var<uniform> draw:Draw;
@group(0) @binding(1) var<storage,read> data:array<u32>;
${shared?'@group(0) @binding(2) var<storage,read> terrain:array<f32>;':''}
fn vector4(i:u32)->vec4f{
  return bitcast<vec4f>(vec4u(data[i],data[i+1u],data[i+2u],data[i+3u]));
}
struct Vertex {
  @builtin(position) clip:vec4f,
  @location(0) @interpolate(linear) bary:vec3f,
  @location(1) @interpolate(linear) depth:f32,
}
@vertex fn project(@builtin(vertex_index) v:u32,@builtin(instance_index) instance:u32)->Vertex{
  var id=v;
  if(draw.flags.x==2u){
    let pair=data[draw.streams.y+v/2u];
    id=(pair>>((v&1u)*16u))&65535u;
  }else if(draw.flags.x==4u){id=data[draw.streams.y+v];}
  let i=draw.streams.x+id*3u;
  var point:vec4f;
  ${shared?`if(draw.flags.w!=0u){
    point=vec4f(terrain[i],terrain[i+1u],terrain[i+2u],1.);
  }else`:''}{
    point=vec4f(bitcast<vec3f>(vec3u(data[i],data[i+1u],data[i+2u])),1.);
  }
  if(draw.streams.w>0u){
    let start=draw.streams.z+(instance+draw.flags.z)*draw.streams.w;
    let basis=mat4x4f(vector4(start),vector4(start+4u),vector4(start+8u),vector4(start+12u));
    point=basis*point;
  }
  var result:Vertex;
  result.clip=draw.clip*point;
  result.bary[v%3u]=1.;
  result.depth=result.clip.z/result.clip.w;
  return result;
}
@fragment fn cover(input:Vertex,@builtin(front_facing) front:bool)->${blended?'@location(0)':'@builtin(frag_depth)'} f32{
  let inset=fwidth(input.bary)*.535+vec3f(.000025);
  let slope=fwidth(input.depth)*.56+.00000035;
  if((!front&&draw.flags.y==0u)||(front&&draw.flags.y==1u)){discard;}
  if(any(input.bary<inset)||input.depth<=slope||input.depth+slope>=1.){discard;}
  // The farthest corner is a safe upper bound for the underlying surface.
  return input.depth+slope;
}`}

function reduceCode(depth:boolean){
  const read=(xy:string)=>`textureLoad(source,xy+vec2i(${xy}),0)${depth?'':'.x'}`
  return `
@group(0) @binding(0) var source:${depth?'texture_depth_2d':'texture_2d<f32>'};
@group(0) @binding(1) var result:texture_storage_2d<r32float,write>;
@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(result);
  if(any(id.xy>=size)){return;}
  let xy=vec2i(id.xy*2u);
  var farthest=max(${read('0,0')},${read('1,0')});
  farthest=max(farthest,max(${read('0,1')},${read('1,1')}));
  textureStore(result,vec2i(id.xy),vec4f(farthest));
}`
}

// Shared by instance and indexed triangle-cluster culling. Cull only when
// every texel touched by the padded projection lies strictly in front of it.
export const hiZTest=`
@group(1) @binding(0) var pyramid:texture_2d<f32>;
@group(1) @binding(1) var<storage,read_write> occluded:array<atomic<u32>>;
fn obscured(origin:vec4f,x:vec4f,y:vec4f,z:vec4f,kind:u32,sampleCounts:bool)->bool{
  let front=origin.w-abs(x.w)-abs(y.w)-abs(z.w);
  if(front<3.){return false;}
  var lo=vec3f(1.);var hi=vec3f(-1.);
  for(var i=0u;i<8u;i++){
    let c=origin+select(-x,x,(i&1u)!=0u)+select(-y,y,(i&2u)!=0u)+select(-z,z,(i&4u)!=0u);
    let p=c.xyz/c.w;
    lo=min(lo,p);hi=max(hi,p);
  }
  if(lo.z<=0.||hi.z>=1.||any(lo.xy<=vec2f(-1.))||any(hi.xy>=vec2f(1.))){return false;}
  let resolution=vec2f(textureDimensions(pyramid));
  let lower=(vec2f(lo.x,-hi.y)*.5+.5)*resolution-.33;
  let upper=(vec2f(hi.x,-lo.y)*.5+.5)*resolution+.33;
  if(any(lower<vec2f(0.))||any(upper>=resolution)){return false;}
  let extent=upper-lower;
  let lod=min(i32(textureNumLevels(pyramid))-1,i32(ceil(log2(max(1.,max(extent.x,extent.y)*.5)))));
  let scale=exp2(-f32(lod));
  let first=vec2i(lower*scale);
  let last=min(vec2i(upper*scale),vec2i(textureDimensions(pyramid,lod))-1);
  for(var row=first.y;row<=last.y;row++){
    for(var col=first.x;col<=last.x;col++){
      if(textureLoad(pyramid,vec2i(col,row),lod).x+.0000012>=lo.z){return false;}
    }
  }
  if(sampleCounts){atomicAdd(&occluded[kind],1u);}
  return true;
}`

export async function trackChecked<T>(device:GPUDevice,create:()=>T|Promise<T>):Promise<T>{
  device.pushErrorScope('out-of-memory');device.pushErrorScope('validation')
  let promise:Promise<T>
  try{promise=Promise.resolve(create())}catch(error){promise=Promise.reject(error)}
  const [result,invalid,oom]=await Promise.all([promise,device.popErrorScope(),device.popErrorScope()])
  if(invalid||oom)throw invalid??oom
  return result
}

export function opaqueTrackMesh(entry:any){
  const {object,geometry,material,camera,context,scene}=entry
  const pos=geometry?.attributes?.position
  return scene?.userData?.sun&&object?.isMesh&&!object.isBatchedMesh&&!object.isSkinnedMesh&&
    !object.morphTargetInfluences&&!object.morphTexture&&!object.isSprite&&!object.isPoints&&!entry.bundle&&
    !geometry.isInstancedBufferGeometry&&!geometry.indirect&&!geometry.userData?.gpuDrivenDisabled&&
    !material.transparent&&material.depthWrite&&material.depthTest&&!material.wireframe&&!material.displacementMap&&
    !material.alphaTest&&!material.alphaHash&&!material.alphaToCoverage&&!material.alphaMap&&!material.polygonOffset&&
    !material.stencilWrite&&!material.clippingPlanes?.length&&!material.isShadowNodeMaterial&&
    (!material.positionNode||material.venueStaticPosition===true)&&!material.vertexNode&&!material.depthNode&&!material.opacityNode&&
    pos?.array instanceof Float32Array&&!pos.isInterleavedBufferAttribute&&pos.itemSize===3&&pos.usage===StaticDrawUsage&&
    !scene.overrideMaterial&&camera?.isPerspectiveCamera&&!camera.isArrayCamera&&camera.coordinateSystem===WebGPUCoordinateSystem&&
    context?.depth&&!context.scissor&&context.width>=480&&context.height>=240
}

type Layer={camera:any,scene:any,pv:Matrix4,words:Float32Array,ints:Uint32Array,used:number,draws:number,triangles:number,
  copies:Map<GPUBuffer,number>,sources:GPUBuffer[],owners:any[],offsets:Uint32Array,
  args:Uint32Array,invalid:boolean,ground?:GPUBuffer,groundDraws:number,firstDirect:number}

export async function createTrackHiZ(renderer:any,budget:number,depthControl:boolean,sampleMs:number,allowFloatBlend=true){
  const backend=renderer.backend,device:GPUDevice=backend.device
  const shared=((device.limits as any).maxStorageBuffersInVertexStage??2)>=2
  const small=budget<1350*1024,width=small?256:512,height=width/2
  // The query selects ceil(log2(extent / 2)). Its coarsest possible mip
  // spans two columns, so every reduction still has two complete rows.
  const levels=Math.log2(width)-1,jobs=small?48:112
  const step=Math.ceil(96/device.limits.minUniformBufferOffsetAlignment)*device.limits.minUniformBufferOffsetAlignment
  const textureBytes=width*height*4+(width*height*4-8)/3
  const footprint=textureBytes+(step+16)*jobs+8+(sampleMs>0?8:0)
  const scratchBytes=Math.floor((budget-footprint)/4)*4
  if(scratchBytes<65536)throw Error('赛道可见性显存不足')
  const owned:(GPUTexture|GPUBuffer)[]=[]
  function resource<T extends GPUTexture|GPUBuffer>(item:T){owned.push(item);return item}
  let disposed=false,reading=false,lastRead=-Infinity,readFailed=false,sampling=false
  function release(){disposed=true;for(const item of owned)item.destroy();owned.length=0}
  try{
    const {atlas,scratch,uniforms,drawArgs,rejected,sample,depthLayout,zLayout}=await trackChecked(device,()=>{
      const atlas=resource(device.createTexture({label:'APEX farthest depth pyramid',size:[width/2,height/2],mipLevelCount:levels,
        format:'r32float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}))
      const scratch=resource(device.createBuffer({label:'APEX track triangle streams',size:scratchBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.STORAGE}))
      const uniforms=resource(device.createBuffer({label:'APEX occluder transforms',size:step*jobs,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM}))
      const drawArgs=resource(device.createBuffer({label:'APEX occluder windows',size:16*jobs,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.INDIRECT}))
      const rejected=resource(device.createBuffer({label:'APEX fully occluded draws',size:8,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST}))
      const sample=sampleMs>0?resource(device.createBuffer({label:'APEX occlusion sample',size:8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})):undefined
      const depthLayout=device.createBindGroupLayout({entries:[
        {binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:96}},
        {binding:1,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage'}},
        ...(shared?[{binding:2,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage' as const}}]:[])
      ]})
      const zLayout=device.createBindGroupLayout({entries:[
        {binding:0,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:'unfilterable-float'}},
        {binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:'storage'}}
      ]})
      return {atlas,scratch,uniforms,drawArgs,rejected,sample,depthLayout,zLayout}
    })
    // MIN over covered fragments gives the nearest conservative surface in
    // each texel. MAX over 2x2 texels then gives the farthest possible blocker.
    // With an R32F source, all mip levels use a single compute pipeline.
    async function buildDepth(blended:boolean,unclippedDepth:boolean){
      const pipeline=await trackChecked(device,()=>{
        const module=device.createShaderModule({code:prepassCode(blended,shared),label:'APEX inner coverage depth'})
        const minimum:GPUBlendComponent={operation:'min',srcFactor:'one',dstFactor:'one'}
        return device.createRenderPipelineAsync({label:blended?'APEX nearest track surface':'APEX track depth prepass',
          layout:device.createPipelineLayout({bindGroupLayouts:[depthLayout]}),vertex:{module,entryPoint:'project'},
          fragment:{module,entryPoint:'cover',targets:blended?[{format:'r32float',blend:{color:minimum,alpha:minimum}}]:[]},
          primitive:{topology:'triangle-list',cullMode:'none',unclippedDepth},
          depthStencil:blended?undefined:{format:'depth32float',depthCompare:'less',depthWriteEnabled:true}})
      })
      let texture:GPUTexture|undefined
      try{
        const depthView=await trackChecked(device,()=>{
          texture=device.createTexture({label:'APEX conservative track depth',size:[width,height],format:blended?'r32float':'depth32float',
            usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
          return texture.createView()
        })
        resource(texture!)
        return {pipeline,depthView,blended,unclipped:unclippedDepth}
      }catch(error){texture?.destroy();throw error}
    }
    const useClip=depthControl&&device.features.has('depth-clip-control')
    let raster:Awaited<ReturnType<typeof buildDepth>>|undefined,blendFailure=''
    if(allowFloatBlend&&device.features.has('float32-blendable' as GPUFeatureName)){
      try{raster=await buildDepth(true,useClip)}catch(error:any){blendFailure=String(error?.message??error)}
    }
    if(!raster&&useClip){try{raster=await buildDepth(false,true)}catch{}}
    const {pipeline:depthPipeline,depthView,unclipped,blended}=raster??await buildDepth(false,false)
    const reduce=await trackChecked(device,()=>Promise.all((blended?[false]:[true,false]).map(async isDepth=>{
      const layout=device.createBindGroupLayout({entries:[
        {binding:0,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:isDepth?'depth':'unfilterable-float'}},
        {binding:1,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:'write-only',format:'r32float'}}
      ]})
      const module=device.createShaderModule({label:'APEX max depth',code:reduceCode(isDepth)})
      const pipeline=await device.createComputePipelineAsync({layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),compute:{module,entryPoint:'reduce'}})
      return {layout,pipeline}
    })))
    const groundGroups=new WeakMap<GPUBuffer,GPUBindGroup>()
    function bindGround(buffer:GPUBuffer){
      let group=groundGroups.get(buffer)
      if(!group){
        const entries:GPUBindGroupEntry[]=[{binding:0,resource:{buffer:uniforms,size:96}},{binding:1,resource:{buffer:scratch}}]
        if(shared)entries.push({binding:2,resource:{buffer}})
        group=device.createBindGroup({layout:depthLayout,entries});groundGroups.set(buffer,group)
      }
      return group
    }
    const {streamGroup,zGroup,mips}=await trackChecked(device,()=>{
      const streamGroup=bindGround(scratch)
      const zGroup=device.createBindGroup({layout:zLayout,entries:[{binding:0,resource:atlas.createView()},{binding:1,resource:{buffer:rejected}}]})
      const views=Array.from({length:levels},(_,level)=>atlas.createView({baseMipLevel:level,mipLevelCount:1}))
      const mips=views.map((view,i)=>device.createBindGroup({layout:reduce[Math.min(i,reduce.length-1)].layout,entries:[
        {binding:0,resource:i?views[i-1]:depthView},{binding:1,resource:view}
      ]}))
      return {streamGroup,zGroup,mips}
    })
    const renderPass:GPURenderPassDescriptor={label:'APEX static track occlusion',
      colorAttachments:blended?[{view:depthView,loadOp:'clear',clearValue:[1,0,0,1],storeOp:'store'}]:[],
      depthStencilAttachment:blended?undefined:{view:depthView,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}}
    const stats={width,height,levels,passes:0,triangles:0,occluderDraws:0,sampledInstances:0,sampledClusters:0,sampledAt:0,
      bufferBytes:owned.reduce((n,b)=>n+('size' in b?Number(b.size):0),0),textureBytes,unclipped,
      bundlePasses:0,bundleDraws:0,bundleFailure:'',sharedGroundDraws:0,sharedGroundBytes:0,
      floatBlend:blended,blendFailure,blendedPasses:0,skippedLightViews:0,copyBytes:0,reuseBytes:0,readbackBytes:0,
      skippedLowYieldViews:0,skippedPressureViews:0,sampledCost:0,sampledSavingsLimit:0}
    // A low-yield sample can only disable an optimization. Never reuse an
    // old depth image to hide objects after a turn, camera cut or hill crest.
    // The camera is weakly held and a scene change starts with a fresh probe.
    type Yield={scene:number,until:number,effective:boolean}
    const feedback=new WeakMap<object,Yield>()
    let sampleView:Yield|undefined,sampleCost=0,maxInstanceVertices=0
    let previousCall=-1,previousCamera=-1,previousScene=-1,previousVote=true
    function wantsView(camera:any,scene:any){
      const call=renderer.info?.calls
      if(call!==undefined&&call===previousCall&&camera.id===previousCamera&&scene.id===previousScene)return previousVote
      previousCall=call;previousCamera=camera.id;previousScene=scene.id
      const saved=feedback.get(camera),view=saved?.scene===scene.id?saved:undefined
      if(renderer.domElement?.renderPressure===true&&!view?.effective){
        stats.skippedPressureViews++;return previousVote=false
      }
      if(view?.until&&performance.now()<view.until){stats.skippedLowYieldViews++;return previousVote=false}
      return previousVote=true
    }
    const layers=new WeakMap<GPUCommandEncoder,Layer>(),pool:Layer[]=[]
    // A bundle owns no scene assets. The same 8-draw block can reference
    // different terrain and instance windows each submission via drawArgs.
    // Only execute whole blocks to avoid redundant validation for dead slots.
    const block=8,bundles:GPURenderBundle[]=[]
    if(device.createRenderBundleEncoder){
      try{
        await trackChecked(device,()=>{
          for(let first=0;first+block<=jobs;first+=block){
            const bundle=device.createRenderBundleEncoder({label:'APEX track occlusion block',
              colorFormats:blended?['r32float']:[],depthStencilFormat:blended?undefined:'depth32float'})
            bundle.setPipeline(depthPipeline)
            for(let i=first;i<first+block;i++){
              bundle.setBindGroup(0,streamGroup,[i*step]);bundle.drawIndirect(drawArgs,i*16)
            }
            bundles.push(bundle.finish())
          }
        })
      }catch(error:any){bundles.length=0;stats.bundleFailure=String(error?.message??error)}
    }
    const blocks=bundles.map((_,i)=>bundles.slice(0,i+1))
    const pv=new Matrix4(),clip=new Matrix4()
    const dynamicOffsets=Uint32Array.from({length:jobs},(_,i)=>i*step)
    // A recycled layer describes one CPU view. Scratch residency instead
    // follows queue submission order, including interleaved mirror cameras.
    const resident=new WeakMap<GPUBuffer,{offset:number,version:number,epoch:number}>()
    let epoch=0,submittedEpoch=0
    function space(layer:Layer,buffer?:GPUBuffer|null){
      if(!buffer||layer.copies.has(buffer))return 0
      return buffer.usage&GPUBufferUsage.COPY_SRC?buffer.size:Infinity
    }
    function pack(layer:Layer,buffer:GPUBuffer|null,owner:any){
      if(!buffer)return 0
      let slot=layer.copies.get(buffer)
      if(slot===undefined){
        slot=layer.sources.length
        layer.copies.set(buffer,slot);layer.sources.push(buffer)
        layer.offsets[slot]=layer.used;layer.used+=buffer.size
        layer.owners[slot]=owner
      }
      return layer.offsets[slot]/4
    }
    function collect(entry:any,encoder?:GPUCommandEncoder){
      const {object,geometry,material,camera,scene}=entry
      // Never use alpha cutouts, painted decals, waving cloth or arbitrary
      // vehicle shaders as occluders. The blockers must really write Z.
      const terrain=object.name==='terrain-tile'||object.name==='terrain-cutting'||object.name==='terrain-embankment'
      const structure=object.isInstancedMesh&&!!entry.matrixView&&(geometry.type==='BoxGeometry'||geometry.type==='PlaneGeometry')
      if(!terrain&&!structure&&!object.userData?.trackOccluder)return
      encoder??=backend.get(entry.context).encoder
      if(!encoder)return
      let layer=layers.get(encoder)
      if(layer&&(layer.invalid||layer.draws>=jobs||layer.triangles>=(small?40000:120000)))return
      if(!opaqueTrackMesh(entry)||material.transmission>0||material.fragmentNode||entry.drawRange?.ribbonTail)return
      if((material.depthFunc!==3&&material.depthFunc!==2)||object.userData?.gpuDriven===false||geometry.userData?.gpuDriven===false)return
      if(object.isInstancedMesh&&(!entry.matrixView||!object.count||object.instanceMatrix.usage!==StaticDrawUsage))return
      if(!entry.drawRange?.count||entry.group?.count===0)return
      const params=entry.getDrawParameters()
      if(!params||params.vertexCount<3||params.firstVertex%3!==0)return
      const count=Math.floor(params.vertexCount/3)*3,n=object.isInstancedMesh?object.count:1
      const first=object.isInstancedMesh?(object.instanceMatrix.offset??0)/16+(object.layers.firstInstance??0):0
      if(n<=0||!Number.isInteger(first)||first<0||object.isInstancedMesh&&first+n>entry.matrixView.count)return
      const index=entry.getIndex(),position=geometry.attributes.position
      const indices=index?backend.get(index).buffer:null,vertices=backend.get(position).buffer
      const matrices=object.isInstancedMesh?backend.get(entry.matrixView).buffer:null
      if(!vertices||index&&(!indices||!(index.array instanceof Uint16Array||index.array instanceof Uint32Array))||object.isInstancedMesh&&!matrices)return
      pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      if(!layer){
        layer=pool.pop()
        if(!layer){
          const words=new Float32Array(step*jobs/4)
          layer={camera,scene,pv:new Matrix4(),words,ints:new Uint32Array(words.buffer),used:0,draws:0,triangles:0,
            copies:new Map(),sources:[],owners:[],offsets:new Uint32Array(jobs*3),
            args:new Uint32Array(jobs*4),invalid:false,groundDraws:0,firstDirect:jobs}
        }
        layer.camera=camera;layer.scene=scene;layer.pv.copy(pv)
        layers.set(encoder,layer)
      }
      if(layer.camera!==camera||layer.scene!==scene||!layer.pv.equals(pv)){layer.invalid=true;return}
      if(layer.draws>=jobs||layer.triangles+count*n/3>(small?40000:120000))return
      const direct=shared&&position.trackGroundPositions&&(vertices.usage&GPUBufferUsage.STORAGE)!==0&&
        (!layer.ground||layer.ground===vertices)
      const positionStream=direct?null:vertices
      const needed=space(layer,positionStream)+space(layer,indices)+space(layer,matrices)
      if(layer.used+needed>scratchBytes)return
      const id=layer.draws++,word=id*step/4
      clip.multiplyMatrices(pv,object.matrixWorld).toArray(layer.words,word)
      layer.ints[word+16]=pack(layer,positionStream,position)
      layer.ints[word+17]=pack(layer,indices,index)
      layer.ints[word+18]=pack(layer,matrices,entry.matrixView)
      layer.ints[word+19]=matrices?entry.matrixView.stride:0
      layer.ints[word+20]=index?.array.BYTES_PER_ELEMENT??0
      layer.ints[word+21]=material.side===2?2:material.side^(object.matrixWorld.determinant()<0?1:0)
      layer.ints[word+22]=first
      layer.ints[word+23]=direct?1:0
      if(direct){layer.ground=vertices;if(!layer.groundDraws++)layer.firstDirect=id}
      layer.args[id*4]=count;layer.args[id*4+1]=n;layer.args[id*4+2]=params.firstVertex
      layer.triangles+=count*n/3
    }
    function recycle(encoder:GPUCommandEncoder){
      const layer=layers.get(encoder)
      if(!layer)return
      layers.delete(encoder);layer.copies.clear();layer.used=layer.draws=layer.triangles=0;layer.invalid=false
      layer.camera=layer.scene=null
      layer.ground=undefined;layer.groundDraws=0;layer.firstDirect=jobs;layer.sources.length=layer.owners.length=0
      if(pool.length<3)pool.push(layer)
    }
    function encode(encoder:GPUCommandEncoder,commands:GPUCommandEncoder,camera:any,scene:any,
      candidateVertices=Infinity,now=performance.now(),pressured=false,largestInstance=Infinity){
      const layer=layers.get(encoder)
      if(!layer||!layer.draws||layer.invalid||layer.camera!==camera||layer.scene!==scene||
        !layer.pv.equals(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)))return false
      // Even perfect occlusion cannot pay back a larger vertex prepass.
      // Small secondary views also have a fixed raster + reduction cost.
      const cost=layer.triangles*3+width*height/4
      if(candidateVertices<=cost){stats.skippedLightViews++;return false}
      sampling=!!sample&&!pressured&&!reading&&!readFailed&&now-lastRead>=sampleMs
      if(sampling){
        sampleView=feedback.get(camera)
        if(!sampleView||sampleView.scene!==scene.id){
          sampleView={scene:scene.id,until:0,effective:false};feedback.set(camera,sampleView)
        }
        sampleCost=cost;maxInstanceVertices=largestInstance
        commands.clearBuffer(rejected)
      }
      const previous=submittedEpoch
      submittedEpoch=0;epoch++
      for(let i=0;i<layer.sources.length;i++){
        const src=layer.sources[i],offset=layer.offsets[i],owner=layer.owners[i]
        // A nested view can update an owner after collect. Dynamic streams
        // can upload again even when their declared version did not change.
        const version=owner?.usage===StaticDrawUsage?owner.version:NaN
        const saved=resident.get(src)
        if(saved&&saved.epoch===previous&&saved.offset===offset&&saved.version===version)stats.reuseBytes+=src.size
        else{
          commands.copyBufferToBuffer(src,0,scratch,offset,src.size)
          stats.copyBytes+=src.size
        }
        if(saved){saved.epoch=epoch;saved.offset=offset;saved.version=version}
        else resident.set(src,{epoch,offset,version})
      }
      device.queue.writeBuffer(uniforms,0,layer.words.buffer,0,layer.draws*step)
      // Bundles deliberately hold no track-specific buffers. Draw any
      // shared-pool windows directly, reusing their bind group by identity.
      if(layer.ground){
        stats.sharedGroundBytes+=layer.ground.size;stats.sharedGroundDraws+=layer.groundDraws
      }
      const group=layer.ground?bindGround(layer.ground):streamGroup
      const groups=Math.min(blocks.length,Math.floor(Math.min(layer.firstDirect,layer.draws)/block)),packed=groups*block
      if(packed)device.queue.writeBuffer(drawArgs,0,layer.args.buffer,0,packed*16)
      const pass=commands.beginRenderPass(renderPass)
      if(packed){pass.executeBundles(blocks[groups-1]);stats.bundlePasses++;stats.bundleDraws+=packed}
      if(packed<layer.draws)pass.setPipeline(depthPipeline)
      for(let i=packed;i<layer.draws;i++){
        pass.setBindGroup(0,group,dynamicOffsets,i,1);pass.draw(layer.args[i*4],layer.args[i*4+1],layer.args[i*4+2])
      }
      pass.end()
      const down=commands.beginComputePass({label:'APEX conservative max-depth mip chain'})
      for(let i=0;i<levels;i++){
        if(i<reduce.length)down.setPipeline(reduce[i].pipeline)
        down.setBindGroup(0,mips[i]);down.dispatchWorkgroups(Math.ceil(width/(16<<i)),Math.ceil(height/(16<<i)))
      }
      down.end()
      stats.passes++;stats.triangles+=layer.triangles;stats.occluderDraws+=layer.draws
      return true
    }
    function read(commands:GPUCommandEncoder,_now:number){
      if(!sampling||!sample)return false
      commands.copyBufferToBuffer(rejected,0,sample,0,8);return true
    }
    function submitted(copied:boolean,now:number){
      submittedEpoch=epoch;sampling=false
      if(unclipped&&stats.passes===1)consumed(device,'depth-clip-control','赛道遮挡预通道逐像素深度边界')
      if(blended&&++stats.blendedPasses===1)consumed(device,'float32-blendable','赛道遮挡预通道 R32F 最小深度混合')
      if(!copied||!sample)return
      const view=sampleView,cost=sampleCost,largest=maxInstanceVertices
      reading=true;lastRead=now;stats.readbackBytes+=8
      void sample.mapAsync(GPUMapMode.READ).then(()=>{
        if(disposed)return
        try{
          const counts=new Uint32Array(sample.getMappedRange())
          stats.sampledInstances=counts[0];stats.sampledClusters=counts[1];stats.sampledAt=now
          // Bound the saved work generously, using the largest eligible
          // instance and a full 64 triangles even for a partial last cluster.
          // Reuse the existing two counters and avoid extra GPU atomics.
          if(view&&Number.isFinite(largest)){
            const limit=counts[0]*largest+counts[1]*192
            stats.sampledCost=cost;stats.sampledSavingsLimit=limit
            view.effective=limit>=cost
            view.until=limit<cost*.5?now+Math.min(4000,Math.max(1200,sampleMs*2)):0
          }
        }finally{sample.unmap()}
      }).catch(()=>{readFailed=true}).finally(()=>{reading=false})
    }
    return {stats,zLayout,zGroup,wantsView,collect,encode,read,submitted,recycle,release,get sampling(){return sampling}}
  }catch(error){release();throw error}
}
export type TrackHiZ=Awaited<ReturnType<typeof createTrackHiZ>>
