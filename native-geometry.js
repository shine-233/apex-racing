import {BufferAttribute,InstancedBufferAttribute,InstancedInterleavedBuffer,InterleavedBufferAttribute,DynamicDrawUsage,StaticDrawUsage} from 'three'
import {AttributeType} from 'three/src/renderers/common/Constants.js'
import {hashArray} from 'three/src/nodes/core/NodeUtils.js'

// Preserve the packed CPU data used by collision, damage and WebGL. WebGPU
// requires 4-byte strides, and r170 widens an unnormalized Uint16 in place.
function expandAttribute(source,forceFloat=false){
  const {itemSize,count,array,normalized}=source
  // Normalized RGB and XYZ can use the native x4 format. WGSL consumes
  // the first three lanes and the CPU geometry stays tightly packed.
  const padded=!forceFloat&&normalized&&itemSize===3&&array.BYTES_PER_ELEMENT<4&&!source.isFloat16BufferAttribute
  const width=padded?4:itemSize
  const floating=forceFloat||normalized||source.isFloat16BufferAttribute
  const signed=array instanceof Int8Array||array instanceof Int16Array||array instanceof Int32Array
  const Storage=padded?array.constructor:floating?Float32Array:signed?Int32Array:Uint32Array
  const data=new Storage(count*width)
  const owner=source.data??source
  const instanced=owner.isInstancedBufferAttribute||owner.isInstancedInterleavedBuffer
  const Attribute=instanced?InstancedBufferAttribute:BufferAttribute
  const attribute=new Attribute(data,width,padded,owner.meshPerAttribute)
  attribute.name=source.name
  attribute.setUsage(owner.usage)
  const stride=owner.stride??itemSize,offset=source.offset??0
  const scale=normalized?(signed?2**(array.BYTES_PER_ELEMENT*8-1)-1:2**(array.BYTES_PER_ELEMENT*8)-1):1
  let version=-1
  function sync(){
    if(version===owner.version&&owner.usage!==DynamicDrawUsage)return
    version=owner.version
    if(padded){
      const input=source.array
      for(let i=0,j=offset;i<data.length;i+=4,j+=stride){
        data[i]=input[j]
        data[i+1]=input[j+1]
        data[i+2]=input[j+2]
      }
    }else if(source.isFloat16BufferAttribute){
      for(let i=0;i<count;i++){
        data[i*itemSize]=source.getX(i)
        if(itemSize>1)data[i*itemSize+1]=source.getY(i)
        if(itemSize>2)data[i*itemSize+2]=source.getZ(i)
        if(itemSize>3)data[i*itemSize+3]=source.getW(i)
      }
    }else if(!normalized&&stride===itemSize&&offset===0)data.set(source.array)
    else{
      let cursor=0
      for(let i=0;i<count;i++)for(let j=0;j<itemSize;j++){
        const value=source.array[i*stride+offset+j]
        data[cursor++]=normalized?Math.max(-1,value/scale):value
      }
    }
    attribute.needsUpdate=true
  }
  return {attribute,sync}
}

function needsExpansion(attribute){
  const bytes=attribute.array.BYTES_PER_ELEMENT
  if(bytes===4)return attribute.normalized&&!(attribute.array instanceof Float32Array)
  if(!attribute.normalized&&bytes===2)return true
  return (attribute.itemSize*bytes)%4!==0||!!attribute.data&&attribute.data.stride*bytes%4!==0
}

// r170 widens every Uint16 index in place and treats byte offsets as typed
// element counts. Keep the original index width and upload aligned byte spans.
function installBufferUploads(renderer){
  const {backend,_geometries:geometries}=renderer
  const {device}=backend
  const createIndex=backend.createIndexAttribute
  backend.createIndexAttribute=function(attribute){
    const {array}=attribute
    if(!(array instanceof Uint16Array))return createIndex.call(this,attribute)
    const data=this.get(attribute)
    if(data.buffer)return
    const buffer=device.createBuffer({label:attribute.name,size:Math.ceil(array.byteLength/4)*4,
      usage:GPUBufferUsage.INDEX|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST,mappedAtCreation:true})
    new Uint16Array(buffer.getMappedRange()).set(array)
    buffer.unmap()
    data.buffer=buffer
    attribute.clearUpdateRanges()
  }
  const tail=new Uint8Array(4)
  function upload(buffer,array,first,end){
    const start=Math.floor(first/4)*4,stop=Math.ceil(end/4)*4
    const aligned=Math.min(stop,Math.floor(array.byteLength/4)*4)
    if(aligned>start)device.queue.writeBuffer(buffer,start,array.buffer,array.byteOffset+start,aligned-start)
    if(stop>aligned&&aligned<array.byteLength){
      tail.fill(0)
      tail.set(new Uint8Array(array.buffer,array.byteOffset+aligned,array.byteLength-aligned))
      device.queue.writeBuffer(buffer,aligned,tail)
    }
  }
  backend.updateAttribute=function(attribute){
    const owner=attribute.data??attribute
    const {array,updateRanges}=owner,bytes=array.BYTES_PER_ELEMENT
    const {buffer}=this.get(owner)
    if(!updateRanges.length)return upload(buffer,array,0,array.byteLength)
    if(updateRanges.length>1)updateRanges.sort((a,b)=>a.start-b.start)
    let start=updateRanges[0].start*bytes,end=start
    for(const range of updateRanges){
      if(!range.count)continue
      const first=range.start*bytes
      if(first>end+16){
        if(end>start)upload(buffer,array,start,end)
        start=first
      }
      end=Math.max(end,first+range.count*bytes)
    }
    if(end>start)upload(buffer,array,start,end)
    owner.clearUpdateRanges()
  }
  // Many attributes can point at the same interleaved buffer. Track versions
  // and lifetime by its owner so disposing one view never leaves a stale GPU handle.
  const attributes=geometries.attributes
  const update=attributes.update,remove=attributes.delete
  attributes.update=function(attribute,type){return update.call(this,attribute.data??attribute,type)}
  attributes.delete=function(attribute){
    const owner=attribute.data??attribute
    geometries.attributeCall.delete(attribute)
    geometries.attributeCall.delete(owner)
    return remove.call(this,owner)
  }
}

// Three r170 compares vec4.w to offset + 4 (the next uniform's first
// component). Equal neighbours could silently suppress a change to w,
// including switching on the drive irradiance field next to intensity=1.
// Keep the normal dirty check, but only ever read the four owned lanes.
function updateVector4(uniform){
  const offset=uniform.offset,value=uniform.getValue(),previous=this.values
  if(previous[offset]===value.x&&previous[offset+1]===value.y&&
     previous[offset+2]===value.z&&previous[offset+3]===value.w)return false
  const target=this.buffer
  target[offset]=previous[offset]=value.x
  target[offset+1]=previous[offset+1]=value.y
  target[offset+2]=previous[offset+2]=value.z
  target[offset+3]=previous[offset+3]=value.w
  return true
}

// D3D12 can allocate a separate heap block even for a small object UBO.
// Keep each binding's exact range but pack equal-size slots into 64 KiB
// pages. A CPU mirror lets us submit dirty ranges once before each pass.
function installObjectUniforms(backend){
  const {device,bindingUtils}=backend
  const alignment=device.limits.minUniformBufferOffsetAlignment
  const available=new Map(),dirty=new Set()
  const pageBytes=65536
  function reserve(size){
    const stride=Math.ceil(size/alignment)*alignment
    let pages=available.get(stride)
    if(!pages)available.set(stride,pages=new Set())
    let page=pages.values().next().value
    if(!page){
      const buffer=device.createBuffer({label:'object uniforms',size:pageBytes,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
      const sizes=new Uint16Array(Math.floor(pageBytes/stride))
      page={buffer,bytes:new Uint8Array(pageBytes),pages,free:[],next:0,used:0,stride,sizes,first:sizes.length,last:-1}
      pages.add(page)
    }
    const offset=page.free.pop()??page.next
    if(offset===page.next)page.next+=stride
    else{
      // A zero-valued group may skip its first update in r170.
      page.bytes.fill(0,offset,offset+size)
      mark(page,offset,size)
    }
    if(!page.free.length&&page.next+stride>pageBytes)pages.delete(page)
    page.used++
    return {page,offset,size}
  }
  function mark(page,offset,size){
    const slot=offset/page.stride
    page.sizes[slot]=size
    if(page.last<0)dirty.add(page)
    page.first=Math.min(page.first,slot)
    page.last=Math.max(page.last,slot)
  }
  // Reuse Three's texture, sampler and storage bindings. Only the final
  // descriptor needs object uniform offsets before it reaches the device.
  const create=bindingUtils.createBindGroup,descriptor=Object.create(bindingUtils)
  descriptor.backend=Object.create(backend)
  descriptor.backend.device={
    createBuffer:options=>device.createBuffer(options),
    importExternalTexture:options=>device.importExternalTexture(options),
    createBindGroup:options=>options
  }
  bindingUtils.createBindGroup=function(group,layout){
    for(const binding of group.bindings)if(binding.isNodeUniformsGroup)binding.updateVector4=updateVector4
    if(group.name!=='object'||group.bindings[0].groupNode.shared)return create.call(this,group,layout)
    for(const binding of group.bindings){
      if(!binding.isUniformBuffer)continue
      const data=backend.get(binding)
      if(data.buffer)continue
      const size=binding.byteLength
      if(!size||size>4096)continue
      data.slot=reserve(size)
      data.buffer=data.slot.page.buffer
    }
    const options=create.call(descriptor,group,layout)
    for(const entry of options.entries){
      const binding=group.bindings[entry.binding]
      if(!binding.isUniformBuffer)continue
      const slot=backend.get(binding).slot
      if(slot){
        entry.resource.offset=slot.offset
        entry.resource.size=slot.size
      }
    }
    return device.createBindGroup(options)
  }
  const update=bindingUtils.updateBinding
  bindingUtils.updateBinding=function(binding){
    const slot=backend.get(binding).slot
    if(!slot)return update.call(this,binding)
    const {page,offset,size}=slot,source=binding.buffer
    // UniformsGroup updates the same backing array in place on each draw.
    const bytes=slot.bytes
    if(!bytes||bytes.buffer!==source.buffer||bytes.byteOffset!==source.byteOffset||bytes.byteLength!==source.byteLength){
      slot.bytes=new Uint8Array(source.buffer,source.byteOffset,source.byteLength)
    }
    page.bytes.set(slot.bytes,offset)
    mark(page,offset,size)
  }
  const finish=backend.finishRender
  backend.finishRender=function(context){
    for(const page of dirty){
      // Cameras often touch only a few distant slots on the same page.
      // Coalesce adjacent writes without uploading long untouched gaps.
      const {buffer,bytes,sizes,stride,first,last}=page
      let start=first*stride,end=start
      for(let i=first;i<=last;i++){
        if(!sizes[i])continue
        const offset=i*stride
        if(offset-end>768){
          device.queue.writeBuffer(buffer,start,bytes,start,end-start)
          start=offset
        }
        end=offset+sizes[i]
        sizes[i]=0
      }
      device.queue.writeBuffer(buffer,start,bytes,start,end-start)
      page.first=sizes.length
      page.last=-1
    }
    dirty.clear()
    return finish.call(this,context)
  }
  return data=>{
    if(!data.slot)return data.buffer.destroy()
    const {page,offset}=data.slot
    if(--page.used===0){
      dirty.delete(page)
      page.pages.delete(page)
      page.buffer.destroy()
    }else{
      page.free.push(offset)
      page.pages.add(page)
    }
  }
}

// The first pass can be depth-only. Track all actual vertex/index owners,
// including the expanded and interleaved buffers bound in subsequent views.
function installLifetime(renderer){
  const {backend,_geometries:geometries}=renderer
  const releaseUniform=installObjectUniforms(backend)
  const users=new WeakMap()
  const unused=new Set()
  const uniforms=[]
  function flush(){
    for(const owner of unused){
      if(!users.has(owner))geometries.attributes.delete(owner)
    }
    unused.clear()
    for(const data of uniforms)releaseUniform(data)
    uniforms.length=0
  }
  function retain(entry,owner){
    if(!owner||entry.owners.has(owner))return
    entry.owners.add(owner)
    users.set(owner,(users.get(owner)??0)+1)
  }
  geometries.initGeometry=function(entry){
    const {geometry}=entry,data=this.get(geometry)
    data.initialized=true
    data.entries=new Set()
    this.info.memory.geometries++
    const dispose=()=>{
      geometry.removeEventListener('dispose',dispose)
      for(const entry of data.entries)entry.dispose()
      this.wireframes.delete(geometry)
      this.delete(geometry)
      this.info.memory.geometries--
    }
    geometry.addEventListener('dispose',dispose)
  }
  geometries.updateAttributes=function(entry){
    const buffers=entry.getVertexBuffers()
    if(!entry.owners){
      this.get(entry.geometry).entries.add(entry)
      entry.owners=new Set()
      for(const owner of buffers)retain(entry,owner)
    }
    // All four instance columns point to one GPU buffer. In r170 the first
    // dynamic upload repeats per column, including on a brand new mesh.
    for(const owner of buffers){
      const storage=owner.isStorageBufferAttribute||owner.isStorageInstancedBufferAttribute
      this.updateAttribute(owner,storage?AttributeType.STORAGE:AttributeType.VERTEX)
    }
    const index=entry.getIndex(),indirect=entry.getIndirect()
    if(index){
      retain(entry,index)
      this.updateAttribute(index,AttributeType.INDEX)
    }
    if(indirect){
      retain(entry,indirect)
      this.updateAttribute(indirect,AttributeType.INDIRECT)
    }
  }
  function releaseOwners(entry){
    for(const owner of entry.owners){
      const count=users.get(owner)-1
      if(count)users.set(owner,count)
      else{
        users.delete(owner)
        // The previous draw may still be encoded. Wait for submission and
        // let a replacement entry reclaim an identical owner in this turn.
        if(!unused.size&&!uniforms.length)queueMicrotask(flush)
        unused.add(owner)
      }
    }
  }
  function release(entry){
    if(entry.owners){
      geometries.get(entry.geometry).entries.delete(entry)
      releaseOwners(entry)
    }
    if(!entry._bindings)return
    for(const group of entry._bindings){
      if(group.bindings[0].groupNode.shared)continue
      for(const binding of group.bindings){
        if(!binding.isUniformBuffer)continue
        const data=backend.get(binding)
        backend.delete(binding)
        if(data.buffer){
          if(!unused.size&&!uniforms.length)queueMicrotask(flush)
          uniforms.push(data)
        }
      }
    }
  }
  // An additional owner bridges the microtask gap between the two scenes.
  // Retain static vertex and index buffers only, never a render entry or UBO.
  release.hold=owners=>{
    const held={owners:new Set()}
    let remaining=48*1024*1024
    for(const owner of owners){
      if(owner.usage!==StaticDrawUsage||owner.isStorageBufferAttribute||owner.isStorageInstancedBufferAttribute)continue
      const size=owner.array?.byteLength
      if(!size||size>remaining)continue
      remaining-=size
      retain(held,owner)
    }
    return ()=>releaseOwners(held)
  }
  return release
}

// r170 generates one fixed-size matrix UBO and one shader per InstancedMesh.
// Track sections instead share the same four-column vertex layout. Only the
// builder needs the attribute path, the draw still uses the visible count.
function trackInstanceAttributes(entry,matrices){
  const {object}=entry
  let attributes
  const count=object.count
  object.count=1001 // InstanceNode's threshold for vertex attributes
  try{attributes=entry.getAttributes()}finally{object.count=count}
  const state=entry.getNodeBuilderState()
  if(!state.instanceSlots){
    const node=state.updateNodes.find(node=>node.instanceMesh===object)
    const slots=[]
    if(node){
      for(const attribute of attributes){
        if(attribute.data===node.buffer)slots.push([attribute,attribute.offset])
        else if(attribute===node.bufferColor)slots.push([attribute,-1])
      }
      // The source versions are copied below, independently for each mesh.
      state.updateNodes=state.updateNodes.filter(item=>item!==node)
    }
    state.instanceSlots=slots
  }
  for(const [attribute,offset] of state.instanceSlots){
    const index=attributes.indexOf(attribute)
    attributes[index]=offset===-1?(matrices.color??object.instanceColor):matrices.columns[offset/4]
  }
  return attributes
}

// InstanceNode uses a uniform buffer below 1001 instances. Its stock update
// uploads the full array on every draw, even when it only moves the window.
function cacheInstanceMatrix(entry,owner){
  if(owner.usage===DynamicDrawUsage||owner.count>1000)return
  for(const group of entry.getBindings()){
    for(const binding of group.bindings){
      if(!binding.isUniformBuffer||binding.isUniformsGroup||binding.buffer!==owner.array)continue
      let version=-1
      binding.update=()=>{
        if(owner.version===version)return false
        version=owner.version
        return true
      }
    }
  }
}

// Three's draw call hardcodes firstInstance=0. Bind each moving trackside
// window against the entire buffer, applying its offset once at submission.
function installInstanceWindows(backend){
  const draw=backend.draw
  const passes=new WeakMap()
  backend.ribbonRanges=true
  backend.instanceRanges=true
  backend.indexedInstanceRanges=true
  backend.draw=function(entry,info){
    const {object}=entry
    if(!object.isBatchedMesh&&!entry.geometry.indirect&&(entry.drawRange.count===0||entry.group?.count===0))return
    const tail=entry.drawRange.ribbonTail
    if(tail){
      // The second track section shares all pipeline state and bindings.
      const instances=object.isInstancedMesh?object.count:1
      if(!instances)return
      draw.call(this,entry,info)
      this.get(entry.context).currentPass.drawIndexed(tail.count,instances,tail.start)
      info.update(object,tail.count,instances)
      return
    }
    if(!object.isInstancedMesh)return draw.call(this,entry,info)
    if(object.count===0)return
    const {firstInstance=0,tailStart,tailCount}=object.layers
    const offset=(object.instanceMatrix.offset??0)/16
    // Some rows switch index ranges along the same immutable instance
    // buffer. Keep the bound pipeline and the GPU visibility bridge for
    // every segment, including the ones after a gap in the camera window.
    const ranges=object.layers.indexedRanges
    if(!offset&&!firstInstance&&!tailCount){
      const result=draw.call(this,entry,info)
      if(ranges)drawRanges(this.get(entry.context).currentPass,object,ranges,info)
      return result
    }
    const context=this.get(entry.context),pass=context.currentPass
    let window=passes.get(pass)
    if(!window){
      window={
        first:0,
        beginOcclusionQuery:pass.beginOcclusionQuery?.bind(pass),endOcclusionQuery:pass.endOcclusionQuery?.bind(pass),
        setPipeline:pass.setPipeline.bind(pass),setBindGroup:pass.setBindGroup.bind(pass),
        setIndexBuffer:pass.setIndexBuffer.bind(pass),setVertexBuffer:pass.setVertexBuffer.bind(pass),
        drawIndexed(count,instances,index,base){pass.drawIndexed(count,instances,index,base,this.first)},
        draw(count,instances,vertex){pass.draw(count,instances,vertex,this.first)}
      }
      passes.set(pass,window)
    }
    window.first=offset+firstInstance
    context.currentPass=window
    try{draw.call(this,entry,info)}finally{context.currentPass=pass}
    if(ranges)return drawRanges(pass,object,ranges,info)
    if(tailCount){
      const params=entry.getDrawParameters()
      if(!params)return
      const {vertexCount,firstVertex}=params
      if(entry.getIndex())pass.drawIndexed(vertexCount,tailCount,firstVertex,0,offset+tailStart)
      else pass.draw(vertexCount,tailCount,firstVertex,offset+tailStart)
      info.update(object,vertexCount,tailCount)
    }
  }
  function drawRanges(pass,object,ranges,info){
    const {data,length}=ranges
    for(let i=4;i<length;i+=4){
      pass.drawIndexed(data[i+3],data[i+1],data[i+2],0,data[i])
      info.update(object,data[i+3],data[i+1])
    }
  }
}

// r170 assigns each camera a LightsNode with its own id, forcing a full TSL
// build per object per mirror. The track's perspective views use the same
// light objects. Hash those inputs, retaining independent camera render lists,
// render contexts and object bindings. Camera uniforms update per renderId.
function shareTrackLighting(renderer){
  const lists=renderer._renderLists,get=lists.get
  const shared=new WeakSet()
  lists.get=function(scene,camera){
    const list=get.call(this,scene,camera)
    if(!scene.userData?.sun||!camera.isPerspectiveCamera||shared.has(list.lightsNode))return list
    const lights=list.lightsNode,original=lights.getCacheKey
    lights.getCacheKey=function(force){
      const key=[scene.id,this.version]
      for(const light of this.getLights()){
        if(!light.isLight)return original.call(this,force)
        key.push(light.id,+light.castShadow)
      }
      return hashArray(key)
    }
    shared.add(lights)
    return list
  }
}

// r170 looks up the same scene and lights for every draw. Let Three compute
// the first hash, then skip the temporary chain and its lookup for this pass.
function cacheSceneKeys(nodes){
  const views=new WeakMap()
  const {getCacheKey,callHashCache}=nodes
  const remove=callHashCache.delete
  // compileWorld invalidates a view without incrementing renderer.info.calls.
  callHashCache.delete=function(keys){
    views.get(keys[0])?.delete(keys[1])
    return remove.call(this,keys)
  }
  nodes.getCacheKey=function(scene,lights){
    if(!lights)return getCacheKey.call(this,scene,lights)
    const call=this.renderer.info.calls
    let cameras=views.get(scene)
    if(!cameras)views.set(scene,cameras=new WeakMap())
    let view=cameras.get(lights)
    if(view&&view.call===call)return view.key
    const key=getCacheKey.call(this,scene,lights)
    if(!view)cameras.set(lights,view={})
    view.call=call
    view.key=key
    return key
  }
}

// Re-evaluate on each draw because attributes can be added in place. The
// matrix and palette need up to two more bindings beyond these five.
function fitsTrackLayout(attributes){
  let count=0
  for(const name in attributes)if(++count>5)return false
  return true
}

export function installNativeGeometry(renderer){
  const {backend,_objects:objects,_nodes:nodes}=renderer
  installBufferUploads(renderer)
  installInstanceWindows(backend)
  shareTrackLighting(renderer)
  cacheSceneKeys(nodes)
  const release=installLifetime(renderer)
  const expanded=new WeakMap(),byObject=new WeakMap()
  const instances=new WeakMap(),palettes=new WeakMap()
  const matrices=new WeakMap()
  function matrixView(source,palette){
    let view=matrices.get(source)
    if(!view||view.source!==source.array||view.palette!==palette){
      // Static track props always consume their color with the transform.
      // Interleave both at full precision to bind one instance vertex buffer.
      const array=palette?new Float32Array(source.count*19):source.array
      view=new InstancedInterleavedBuffer(array,palette?19:16).setUsage(source.usage)
      view.source=source.array
      view.palette=palette
      if(palette)view.color=new InterleavedBufferAttribute(view,3,16)
      view.columns=[0,4,8,12].map(offset=>new InterleavedBufferAttribute(view,4,offset))
      matrices.set(source,view)
    }
    return view
  }
  function updateMatrix(view,source){
    if(!view.palette){
      view.version=source.version
      return
    }
    const {palette,array}=view
    if(view.matrixVersion===source.version&&view.colorVersion===palette.version)return
    for(let i=0;i<source.count;i++){
      const offset=i*19
      for(let j=0;j<16;j++)array[offset+j]=source.array[16*i+j]
      for(let j=0;j<3;j++)array[offset+16+j]=palette.array[3*i+j]
    }
    view.matrixVersion=source.version
    view.colorVersion=palette.version
    view.needsUpdate=true
  }
  let nextInstance=0
  function instanceView(source){
    if(!source?.isInterleavedBufferAttribute)return source
    const {data,itemSize}=source
    let view=instances.get(data)
    if(!view||view.array!==data.array){
      view=new InstancedBufferAttribute(data.array,itemSize,source.normalized).setUsage(data.usage)
      instances.set(data,view)
    }
    view.version=data.version
    return view
  }
  function instanceColor(source){
    const view=instanceView(source)
    if(!view||view.array instanceof Float32Array)return view
    // InstanceNode always declares a floating vec3 and drops the original
    // normalized flag. Convert packed landmark palettes before it clones them.
    let copy=palettes.get(view)
    if(!copy||copy.array!==view.array){
      copy=expandAttribute(view,true)
      copy.array=view.array
      palettes.set(view,copy)
    }
    copy.sync()
    return copy.attribute
  }
  // panelRest and position keep the same WGSL inputs when a dent splits
  // them. Only the pipeline's vertex buffer slots depend on that alias.
  const renderCacheKey=backend.getRenderCacheKey
  backend.getRenderCacheKey=function(entry){
    const key=renderCacheKey.call(this,entry)
    return entry.restAlias?key+':restAlias':key
  }
  const make=objects.createRenderObject
  objects.createRenderObject=function(...args){
    const entry=make.apply(this,args)
    const {object,geometry}=entry
    let entries=byObject.get(object)
    if(!entries)byObject.set(object,entries=new Set())
    entries.add(entry)
    const dispose=entry.onDispose
    entry.getChainArray=()=>[object,entry.material,entry.context,entry.lightsNode,geometry]
    entry.onDispose=()=>{
      if(!entries.delete(entry))return
      release(entry)
      if(entry._nodeBuilderState)dispose()
      else objects.getChainMap(args[9]).delete(entry.getChainArray())
    }
    // r170 omits the component type from both the shader and pipeline keys.
    const sources={...geometry.attributes}
    const names=Object.keys(sources).sort()
    const indexType=geometry.index?.array.constructor
    const matrixSource=object.instanceMatrix,colorSource=object.instanceColor
    const matrix=matrixSource?.array,color=colorSource?.array
    const receive=object.receiveShadow
    entry.inputsChanged=()=>{
      if(receive!==object.receiveShadow||indexType!==geometry.index?.array.constructor)return true
      if(matrixSource!==object.instanceMatrix||colorSource!==object.instanceColor)return true
      if(matrix!==object.instanceMatrix?.array||color!==object.instanceColor?.array)return true
      let count=0
      for(const name in geometry.attributes){
        if(geometry.attributes[name]!==sources[name])return true
        count++
      }
      return count!==names.length
    }
    let formats=names.map(name=>sources[name].array.constructor.name).join(',')+':'+(indexType?.name??'')
    entry.restAlias=!!sources.panelRest&&sources.panelRest===sources.position
    const trackInstances=matrix&&object.count===0
    const packed=trackInstances&&color&&matrixSource.usage!==DynamicDrawUsage&&colorSource.usage!==DynamicDrawUsage&&matrixSource.count===colorSource.count
    if(trackInstances)formats+=packed?':matrixPacked':color?':matrixRGB':':matrix'
    const layout=entry.getGeometryCacheKey()+formats
    entry.getGeometryCacheKey=()=>layout
    entry.initialCacheKey=entry.getCacheKey()
    entry.nativeKey=entry.initialCacheKey+':'+formats+':'+receive
    // InstanceNode retains both backing arrays. A mesh can replace either
    // while an earlier shadow or mirror entry still refers to its old data.
    if(trackInstances)entry.matrixView=matrixView(matrixSource,packed?colorSource:null)
    else if(matrix){
      let record=instances.get(object)
      if(!record||record.matrix!==matrix||record.color!==color){
        record={matrix,color,id:++nextInstance}
        instances.set(object,record)
      }
      entry.nativeKey+=':'+record.id
    }
    return entry
  }
  nodes.getForRenderCacheKey=entry=>entry.nativeKey
  // A probe can select a different LOD from the main camera several times
  // per frame. Keep each geometry's node graph, pipeline and bindings alive
  // until its own disposal, while still invalidating changed source inputs.
  const chain=[]
  function getEntry(object,material,scene,camera,lights,context,pass){
    const map=this.getChainMap(pass)
    chain[0]=object
    chain[1]=material
    chain[2]=context
    chain[3]=lights
    chain[4]=object.geometry
    let entry=map.get(chain)
    if(entry){
      entry.updateClipping(context.clippingContext)
      const changed=entry.version!==material.version||entry.needsUpdate
      if(entry.inputsChanged()||changed&&entry.initialCacheKey!==entry.getCacheKey()){
        entry.dispose()
        entry=null
      }else entry.version=material.version
    }
    if(!entry){
      entry=this.createRenderObject(nodes,this.geometries,renderer,object,material,scene,camera,lights,context,pass)
      map.set(entry.getChainArray(),entry)
    }
    if(!entry.inputsReady){
      const attributes=entry.matrixView?trackInstanceAttributes(entry,entry.matrixView):entry.getAttributes()
      for(let i=0;i<attributes.length;i++){
        const source=attributes[i]
        if(!needsExpansion(source))continue
        let copy=expanded.get(source)
        if(!copy)expanded.set(source,copy=expandAttribute(source))
        attributes[i]=copy.attribute
        entry.nativeCopies??=[]
        entry.nativeCopies.push(copy)
      }
      if(entry.nativeCopies||entry.matrixView)entry.vertexBuffers=Array.from(new Set(attributes.map(attribute=>attribute.data??attribute)))
      if(object.isInstancedMesh&&!entry.matrixView)cacheInstanceMatrix(entry,object.instanceMatrix)
      entry.inputsReady=true
    }
    if(entry.nativeCopies)for(const copy of entry.nativeCopies)copy.sync()
    return entry
  }
  objects.get=function(object,material,scene,camera,lights,context,pass){
    if(!object.isInstancedMesh)return getEntry.call(this,object,material,scene,camera,lights,context,pass)
    const matrix=object.instanceMatrix,color=object.instanceColor,visible=object.count
    // Build against full capacity. Keep the WebGL window intact for culling
    // and restore its offset before the draw is submitted to the encoder.
    object.instanceMatrix=instanceView(matrix)
    object.instanceColor=instanceColor(color)
    // r170 includes object.uuid in the key when count > 1. The vertex
    // layout has no count dependency and uses at most seven GPU buffers.
    const track=scene.userData?.sun&&!object.morphTexture&&fitsTrackLayout(object.geometry.attributes)
    object.count=track?0:matrix.count
    try{
      const entry=getEntry.call(this,object,material,scene,camera,lights,context,pass)
      if(entry.matrixView)updateMatrix(entry.matrixView,object.instanceMatrix)
      else if((matrix.isInterleavedBufferAttribute||object.instanceColor!==color)&&!entry.windowBound){
        for(const node of entry._nodeBuilderState.updateNodes){
          if(node.instanceMesh===object)node.instanceMesh={instanceMatrix:object.instanceMatrix,instanceColor:object.instanceColor}
        }
        entry.windowBound=true
      }
      return entry
    }finally{
      object.instanceMatrix=matrix
      object.instanceColor=color
      object.count=visible
    }
  }
  function releaseGeometry(object){
    const entries=byObject.get(object)
    if(entries)for(const entry of entries)entry.dispose()
  }
  let dropHeld,deadline
  releaseGeometry.finish=()=>{
    if(!dropHeld)return
    clearTimeout(deadline)
    releaseGeometry.player=null
    dropHeld()
    dropHeld=null
  }
  releaseGeometry.hold=player=>{
    // Restart skips the garage draw. Its second handoff sees no entries
    // yet, so keep the original owners and the original expiry deadline.
    if(player===releaseGeometry.player)return
    releaseGeometry.finish()
    const owners=new Set()
    player.traverse(object=>{
      const entries=byObject.get(object)
      if(entries)for(const entry of entries)if(entry.owners)for(const owner of entry.owners)owners.add(owner)
    })
    if(!owners.size)return
    releaseGeometry.player=player
    dropHeld=release.hold(owners)
    // A failed launch or backgrounded tab may never present its first view.
    deadline=setTimeout(releaseGeometry.finish,5000)
  }
  return releaseGeometry
}
