import {graphicsDevice,passTimer} from './gpu-features.ts'
import {
  WebGPURenderer, HalfFloatType, EquirectangularReflectionMapping, PMREMGenerator,
  MeshBasicNodeMaterial, PCFSoftShadowMap, ACESFilmicToneMapping, RenderTarget, LinearSRGBColorSpace, Matrix4
} from 'three/webgpu'
import {cameraPosition,positionLocal,positionWorld,reflector,screenUV,uniform,vec2,vec4} from 'three/tsl'
import * as tsl from 'three/src/nodes/TSL.js'
import {damageDrawables} from './crumple.js'
import {warmLinearView} from './shader-warmup.js'
import {rgbRadiance} from './native-radiance.js'
import {createNativeInstrument} from './instrument-webgpu.js'
import {createNativeRain} from './native-rain.js'
import {createNativeCar} from './native-car.js'
import {applyNativePaintNodes,nativePaintTier} from './native-paint-nodes.js'
import {createNativeCockpit} from './cockpit-webgpu.js'
import {createNativePavement} from './native-pavement.js'
import {nativeReflections} from './native-reflections.js'
import {installNativeGeometry} from './native-geometry.js'
import {installNativeTexture} from './native-texture.js'
import {nativeWheelProperties} from './native-wheel-properties.js'
import {installNativeSun} from './native-sun.js'
import {installVolumetricWeather} from './volumetric-weather.ts'
import {daylight,daylightPanorama,localSun} from './daylight.js'
import {acquireSkyLighting,retireSkyLighting,clearSkyLighting} from './sky-lighting-cache.js'
import {releaseContextResources,releaseShowroom,environmentSource} from './graphics-recovery.js'

// r170 visits hemisphere lighting even for plain unlit geometry, requesting
// normals that the ridge silhouettes and baked shade overlays never use.
class BasicSurface extends MeshBasicNodeMaterial{
  setupLighting(builder){
    if(!builder.geometry.hasAttribute('normal')&&!builder.object.receiveShadow&&
        !this.envMap&&!this.lightMap&&!this.aoMap)return this.setupOutgoingLight()
    return super.setupLighting(builder)
  }
}

// Keep gameplay's original material references intact. Three calls renderObject
// for each visible material group, including compile and nested shadow passes.
function bindMaterials(renderer,settings,releaseGeometry,sun){
  renderer.library.materialNodes.set('MeshBasicMaterial',BasicSurface)
  const bindings=new WeakMap()
  const renderObject=renderer.renderObject
  function bind(source,object){
    if(source.isNodeMaterial)return source
    const cached=bindings.get(source)
    const paintTier=nativePaintTier(source,settings.quality)
    if(cached?.version===source.version&&cached.paintTier===paintTier)return cached.material
    cached?.release?.()
    const params={source,object,renderer,settings,MeshBasicNodeMaterial,tsl}
    let material=object.isReflector?showroomFloor(object):source.createNativeMaterial?.(params)
      ??createNativeInstrument(params)??createNativeRain(params)??createNativeCockpit(params)
      ??createNativePavement(params)??createNativeCar(params)
    if(source.nativePaintProbe)material=source.nativePaintProbe(material,source)
    if(paintTier)applyNativePaintNodes(material,paintTier)
    if(!material||material===source){
      if(source.isShaderMaterial)throw new Error('Missing WebGPU material for '+(source.name||object.name||object.type))
      bindings.set(source,{material:source,version:source.version,paintTier})
      return source
    }
    if(material._listeners===source._listeners)delete material._listeners
    if(material.onBeforeRender===source.onBeforeRender)delete material.onBeforeRender
    if(material.customProgramCacheKey===source.customProgramCacheKey)delete material.customProgramCacheKey
    function release(){
      bindings.delete(source)
      source.removeEventListener('dispose',release)
      material.dispose()
    }
    source.addEventListener('dispose',release)
    bindings.set(source,{material,version:source.version,paintTier,release})
    return material
  }
  renderer.renderObject=function(object,scene,camera,geometry,source,group,lights,pass){
    const casting=sun.passes.has(camera)
    if(casting&&!object.castShadow)return
    const material=bind(source,object)
    if(!material.visible)return
    if(casting)return sun.draw(object,scene,camera,geometry,source,material,group,lights)
    if(Object.hasOwn(source,'onBeforeRender'))source.onBeforeRender(renderer,scene,camera,geometry,object,group)
    if(material!==source&&Object.hasOwn(material,'onBeforeRender'))material.onBeforeRender(renderer,scene,camera,geometry,object,group)
    if(object.isInstancedMesh&&object.count===0)return
    renderObject.call(renderer,object,scene,camera,geometry,material,group,lights,pass)
  }
  return function releaseBindings(scene,player){
    if(player)releaseGeometry.hold(player)
    else if(scene===releaseGeometry.player)releaseGeometry.finish()
    sun.release(scene)
    const drop=source=>{
      sun.releaseMaterial(source)
      bindings.get(source)?.release?.()
    }
    scene?.traverse(object=>{
      releaseGeometry(object)
      if(Array.isArray(object.material))object.material.forEach(drop)
      else if(object.material)drop(object.material)
    })
    if(scene?.isScene){
      renderer._renderLists.lists.weakMap.delete(scene)
      for(const contexts of Object.values(renderer._renderContexts.chainMaps))contexts.weakMap.delete(scene)
      // Drop the garage's 4x HDR attachments before staging the track. Keep
      // the texture identity so the next render can refresh its output bind group.
      if(scene.userData.mirror)renderer._frameBufferTarget?.dispose()
    }
  }
}

// Preserve the showroom's contact-dependent blur and oblique view fade.
function showroomFloor(mirror){
  const {contactExtent,tyrePatches,mirrorDisc}=mirror.material.uniforms
  const reflection=reflector({target:mirror,defaultTexture:mirror.getRenderTarget().texture})
  const base=reflection.reflector
  const target=mirror.getRenderTarget()
  base.getRenderTarget=()=>target
  base._updateResolution=()=>{}
  const update=base.updateBefore
  base.updateBefore=function(frame){
    const {renderer}=frame
    if(renderer._compilationPromises)return
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    try{return update.call(this,frame)}finally{renderer.shadowMap.autoUpdate=auto}
  }
  const point=positionLocal.xy
  const gap=point.abs().sub(uniform(contactExtent.value)).max(0).length()
  let distance=1
  for(const bounds of tyrePatches.value){
    const patch=uniform(bounds)
    const delta=point.sub(patch.xy).abs().sub(patch.zw).max(0)
    distance=delta.dot(delta).min(distance)
  }
  const blur=distance.smoothstep(0,.14).mul(.2).add(.26).add(gap.smoothstep(.03,1.65).mul(.78))
  const grazing=cameraPosition.sub(positionWorld).normalize().y.saturate().oneMinus()
  const fade=gap.smoothstep(1.65,5.8).oneMinus().mul(grazing.pow(3).mul(.07).add(.15))
  const offsets=mirrorDisc.value
  const uv=screenUV.flipX()
  let sum=reflection.mul(2)
  for(let i=0;i<24;i++){
    const offset=vec2(offsets[2*i],offsets[2*i+1]).mul(blur)
    sum=sum.add(reflection.uv(uv.add(offset)).mul(1-.5*(i+.5)/24))
  }
  const material=new MeshBasicNodeMaterial({transparent:true,depthWrite:false})
  material.fragmentNode=vec4(sum.rgb.div(sum.a.max(.02)),sum.a.mul(fade).div(20))
  return material
}

function installEnvironment(renderer,sun,releaseGeometry){
  const skies=new Map()
  // r170 prepends the sky after sorting. Draw it at far depth behind opaque
  // geometry so occluded samples skip the panoramic lookup. Surveyed ridges
  // paint over the sky without writing depth and must follow it in order.
  const updateBackground=renderer._background.update
  renderer._background.update=function(scene,list,context){
    updateBackground.call(this,scene,list,context)
    const sky=skies.get(scene)
    if(!sky?.visibleSky||scene.backgroundNode!==sky.background)return
    const mesh=this.get(scene).backgroundMesh
    const {opaque}=list
    if(!mesh||opaque[0]?.object!==mesh)return
    mesh.material.depthTest=context.depth&&context.clearDepth
    if(!mesh.material.depthTest||sun.passes.has(list.camera))return
    let count=1
    while(count<opaque.length&&!opaque[count].material.depthWrite)count++
    if(count<opaque.length)opaque.push(...opaque.splice(0,count))
  }
  // r170 rotates the background but leaves the PMREM in its original pose.
  // Match the background's inverse Euler convention for all lighting lobes.
  function rotatedSky(scene,map){
    const angles=scene.environmentRotation.clone(),matrix=new Matrix4()
    const rotation=uniform(matrix).setGroup(tsl.renderGroup).onRenderUpdate(()=>{
      const {x,y,z,order}=scene.environmentRotation
      return matrix.makeRotationFromEuler(angles.set(-x,-y,-z,order))
    })
    return tsl.Fn(builder=>{
      const ray=rotation.mul(vec4(builder.context.getUV(),0)).xyz
      return tsl.pmremTexture(map,ray,builder.context.getTextureLevel())
    },'vec3')()
  }
  renderer.configureEnvironment=(scene,force=false)=>{
    if(scene)sun.configure(scene)
    if(!scene?.environment||skies.has(scene))return
    const source=environmentSource(scene.environment)
    // The cockpit borrows the track's PMREM but has its own camera pose.
    if(source.isPMREMTexture){
      const node=rotatedSky(scene,source)
      skies.set(scene,{node,previous:scene.environmentNode})
      scene.environmentNode=node
      return
    }
    if(source.mapping!==EquirectangularReflectionMapping||!force)return
    // Both the PMREM conversion and the visible sky sample only level zero.
    // r170 forces mipmaps for environment mappings, so share the source canvas
    // through a plain 2D view and keep the scene's rotation metadata intact.
    const panorama=daylightPanorama(source)
    const visibleSky=scene.background===source?panorama:null
    const lighting=acquireSkyLighting(renderer,source)
    let target=lighting?.target
    if(!target){
      const generator=new PMREMGenerator(renderer)
      // r170 allocates both cube-UV targets before the first draw. Panorama
      // conversion and both blur passes disable depth testing and writes.
      const allocate=generator._allocateTargets
      generator._allocateTargets=function(){
        target=allocate.call(this)
        target.depthBuffer=false
        this._pingPongRenderTarget.depthBuffer=false
        return target
      }
      const previousTarget=renderer.getRenderTarget(),autoClear=renderer.autoClear
      const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
      try{
        target=generator.fromEquirectangular(panorama)
      }catch(error){
        // A failed blur skips r170's clear-state and render-target restoration.
        renderer.autoClear=autoClear
        renderer.setRenderTarget(previousTarget,face,level)
        target?.dispose()
        panorama.dispose()
        throw error
      }finally{generator.dispose()}
    }
    if(!visibleSky)panorama.dispose()
    scene.environment=target.texture
    // Sample the original panorama without converting six extra cube faces.
    // The background sphere faces inward, so derive the outgoing world ray
    // from position rather than the fragment's face-oriented normal.
    const previousBackground=scene.backgroundNode
    let background=previousBackground
    let weather
    if(visibleSky){
      const ray=tsl.backgroundRotation.mul(vec4(tsl.positionWorldDirection,0)).xyz
      background=tsl.texture(panorama,tsl.equirectUV(ray),0).rgb
      const elevation=source.userData.sunElevation
      if(elevation!=null)background=tsl.wgslFn(daylight(true))(background,ray,tsl.vec3(localSun(elevation)))
      scene.backgroundNode=background
      try{
        weather=installVolumetricWeather(renderer,scene,{
          coverage:scene.userData.weatherCoverage,
          density:scene.userData.weatherDensity,
          altitude:scene.userData.weatherAltitude,
          thickness:scene.userData.weatherThickness
        })
      }catch(error){
        scene.backgroundNode=previousBackground
        scene.environment=source
        panorama.dispose();target.dispose()
        throw error
      }
    }
    const previous=scene.environmentNode
    const node=scene.userData.sunOffset?rotatedSky(scene,target.texture):previous
    scene.environmentNode=node
    skies.set(scene,{source,target,node,previous,background,previousBackground,visibleSky,weather,lighting})
  }
  function releaseSky(scene,releaseSource=true,reuse=false){
    const sky=skies.get(scene)
    if(!sky)return
    skies.delete(scene)
    sky.weather?.dispose()
    const {source,target,node,previous}=sky
    if(scene.environmentNode===node)scene.environmentNode=previous
    // Background owns this mesh outside the scene hierarchy.
    const mesh=renderer._background.delete(scene)?.backgroundMesh
    mesh?.geometry.dispose()
    mesh?.material.dispose()
    if(!target)return
    if(scene.environment===target.texture)scene.environment=source
    if(scene.backgroundNode===sky.background)scene.backgroundNode=sky.previousBackground
    sky.visibleSky?.dispose()
    if(releaseSource)source.dispose()
    retireSkyLighting(reuse&&scene.userData?.sun?sky.lighting:null,target)
  }
  renderer.configureShowroomMirror=studio=>{
    const mirror=studio.userData.mirror
    mirror.getRenderTarget().texture.type=HalfFloatType
    // The WebGL addon's callback reaches into WebGLState. ReflectorNode owns
    // camera reflection, oblique clipping and target restoration on WebGPU.
    mirror.onBeforeRender=()=>{}
  }
  const releaseBindings=renderer.releaseScene
  renderer.releaseScene=(scene,player)=>{
    releaseSky(scene,true,true)
    releaseBindings(scene,player)
  }
  renderer.releaseShowroom=(studio,player)=>{
    releaseSky(studio,false)
    releaseBindings(studio,player)
    releaseShowroom(studio)
  }
  renderer.releaseContextResources=(...scenes)=>{
    clearSkyLighting(renderer)
    releaseGeometry.finish()
    for(const scene of scenes){
      releaseSky(scene,false)
      releaseBindings(scene)
    }
    releaseContextResources(renderer,...scenes)
  }
  return ()=>{
    clearSkyLighting(renderer)
    for(const scene of skies.keys())releaseSky(scene)
  }
}

// ACES is applied to the already resolved linear frame. Multisampling that
// fullscreen triangle again wastes two 4x attachments (253 MiB at 3840x2160).
// Keep 4x HDR scene geometry and allocate a direct canvas buffer only if a
// caller bypasses the HDR target to render a multisampled scene.
function installPresentation(renderer,releaseGeometry){
  const {backend}=renderer
  const render=renderer._renderScene
  const defaultPass=backend._getDefaultRenderPassDescriptor
  backend.colorBuffer?.destroy()
  backend.colorBuffer=backend.textureUtils.colorBuffer=null
  backend.updateSize=function(){
    this.colorBuffer?.destroy()
    this.colorBuffer=this.textureUtils.colorBuffer=null
    this.defaultRenderPassdescriptor=null
  }
  backend._getDefaultRenderPassDescriptor=function(){
    if(renderer.samples>0&&!this.colorBuffer)this.colorBuffer=this.textureUtils.getColorBuffer()
    return defaultPass.call(this)
  }
  let presentation=null
  function present(callback){
    const {samples,depth,stencil}=renderer,previous=backend.defaultRenderPassdescriptor
    backend.defaultRenderPassdescriptor=presentation
    renderer.samples=0
    renderer.depth=renderer.stencil=false
    try{return callback()}
    finally{
      presentation=backend.defaultRenderPassdescriptor
      backend.defaultRenderPassdescriptor=previous
      renderer.samples=samples
      renderer.depth=depth
      renderer.stencil=stencil
    }
  }
  renderer._renderScene=function(scene,camera,frameBuffer=true){
    // The first destination view reclaims shared buffers synchronously.
    // finish() frees any unused owners after this turn's submissions.
    if(releaseGeometry.player?.parent===scene)releaseGeometry.finish()
    const direct=scene.userData?.nativePresentation===true||!frameBuffer&&scene===this._quad
    if(direct&&!this.getRenderTarget())return present(()=>render.call(this,scene,camera,false))
    return render.call(this,scene,camera,frameBuffer)
  }
  renderer.releaseFrameBuffer=()=>renderer._frameBufferTarget?.dispose()
  return present
}

// Leaving a race releases Three's last reference to most render programs.
// Keep immutable device objects only. Both the number of GPU handles and the
// UTF-16 storage for lookup keys are bounded, independent of scene count.
function deviceCache(maxCount,maxBytes){
  const entries=new Map()
  let bytes=0
  function get(key){
    const value=entries.get(key)
    if(value){entries.delete(key);entries.set(key,value)}
    return value
  }
  function keep(key,value){
    if(key.length*2>maxBytes)return value
    if(!entries.has(key))bytes+=key.length*2
    entries.set(key,value)
    while(entries.size>maxCount||bytes>maxBytes){
      const oldest=entries.keys().next().value
      bytes-=oldest.length*2
      entries.delete(oldest)
    }
    return value
  }
  return {get,keep,clear(){entries.clear();bytes=0}}
}

function reuseRenderPrograms(backend){
  const {device,bindingUtils}=backend
  // One six-car grid, circuit and cockpit can use over 8 MiB of WGSL
  // keys. With a smaller LRU, restarting in order evicts every next hit.
  // deviceMemory is coarse system RAM, not a measure of available VRAM.
  const ram=Number(globalThis.navigator?.deviceMemory)||0
  const low=device.adapterInfo?.isFallbackAdapter||(ram>0&&ram<=4)
  const high=!low&&ram>=8
  const shaderMiB=low?6:high?16:10,programs=low?192:high?320:240
  const shaders=deviceCache(high?448:320,shaderMiB*1024*1024),bindings=deviceCache(128,256*1024)
  const layouts=deviceCache(128,32*1024),pipelines=deviceCache(programs,programs*4096)
  const ids=new WeakMap()
  let nextId=0
  function id(handle){
    let index=ids.get(handle)
    if(index===undefined)ids.set(handle,index=++nextId)
    return index
  }
  // Route only r170's descriptor builders through these factories. The real
  // GPUDevice, Three's caches and per-object bind groups remain untouched.
  const factories={
    features:device.features,
    createShaderModule(options){
      return shaders.get(options.code)??shaders.keep(options.code,device.createShaderModule(options))
    },
    createBindGroupLayout(options){
      const key=JSON.stringify(options.entries)
      return bindings.get(key)??bindings.keep(key,device.createBindGroupLayout(options))
    },
    createPipelineLayout(options){
      const key=options.bindGroupLayouts.map(id).join(',')
      return layouts.get(key)??layouts.keep(key,device.createPipelineLayout(options))
    },
    createRenderPipeline:descriptor=>descriptor
  }
  const builder=Object.create(backend)
  builder.device=factories
  const createProgram=backend.createProgram,createLayout=bindingUtils.createBindingsLayout
  backend.createProgram=function(program){
    return createProgram.call(program.stage==='compute'?this:builder,program)
  }
  const bindingBuilder=Object.create(bindingUtils)
  bindingBuilder.backend=builder
  bindingUtils.createBindingsLayout=group=>createLayout.call(bindingBuilder,group)
  // GPU objects stringify as {}. Require identical modules and the same
  // ordered pipeline layout before comparing all remaining descriptor fields,
  // including vertex strides, blend state, formats, depth and sample count.
  function key({label,layout,vertex,fragment,...state}){
    return JSON.stringify([id(layout),{...vertex,module:id(vertex.module)},
      {...fragment,module:id(fragment.module)},state])
  }
  return {builder,key,pipelines,clear(){shaders.clear();bindings.clear();layouts.clear();pipelines.clear()}}
}

function installWarmup(renderer,present,shadowPasses,settings){
  const pending=[]
  const {backend,_nodes:nodes}=renderer
  const {device,pipelineUtils}=backend
  const cache=reuseRenderPrograms(backend)
  const lost=device.lost.then(()=>false)
  const compileLimit=Math.max(2,Math.min(8,navigator.hardwareConcurrency||4))
  let compiling=0
  const waiting=[],inFlight=new Map()
  let compileId=-1
  // Shader costs vary widely. Hand a released slot directly to the oldest
  // pending pipeline so short jobs never idle behind one expensive variant.
  async function compilePipeline(descriptor,key){
    if(compiling<compileLimit)compiling++
    else await new Promise(resolve=>waiting.push(resolve))
    try{
      if(renderer.isLost())return null
      const pipeline=await device.createRenderPipelineAsync(descriptor)
      if(!renderer.isLost())cache.pipelines.keep(key,pipeline)
      return pipeline
    }finally{
      if(waiting.length)waiting.shift()()
      else compiling--
    }
  }
  // r170 wraps createRenderPipelineAsync in a resolve-only promise. Use its
  // descriptor builder, but return the device promise (including rejection).
  const build=pipelineUtils.createRenderPipeline
  const compiler=Object.create(pipelineUtils)
  compiler.backend=cache.builder
  pipelineUtils.createRenderPipeline=function(entry,promises){
    build.call(compiler,entry,null)
    const data=backend.get(entry.pipeline),descriptor=data.pipeline
    const key=cache.key(descriptor),ready=cache.pipelines.get(key)
    if(ready){data.pipeline=ready;return}
    // Only successful asynchronous compilations populate the cache. A sync
    // call can return a validation-error object and cannot confirm success.
    if(!promises){data.pipeline=device.createRenderPipeline(descriptor);return}
    data.pipeline=null
    // Geometry keys can differ only in attributes unused by a shadow or
    // damage shader. Let all equivalent entries await one driver job.
    let job=inFlight.get(key)
    if(!job){
      job=compilePipeline(descriptor,key).finally(()=>inFlight.delete(key))
      inFlight.set(key,job)
    }
    promises.push(job.then(pipeline=>{data.pipeline=pipeline}))
  }
  // Buffer ids include process-global node counters. A stage only references
  // its local binding order, so equivalent variants can share a shader module.
  function canonicalShader(code){
    if(!code.includes('NodeBuffer_'))return code
    const names=new Map()
    return code.replace(/NodeBuffer_[0-9]+/g,name=>{
      if(!names.has(name))names.set(name,'NodeBuffer_'+names.size)
      return names.get(name)
    })
  }
  // r170 shares material texture nodes and updates their UV matrix once per
  // texture per frame. After drawing A, B, A the node can still point at B's
  // matrix. Read the current texture at upload time in this renderer's UBO.
  function bindTextureMatrices(state){
    for(const group of state.bindings)for(const binding of group.bindings){
      if(!binding.isNodeUniformsGroup||binding.groupNode.shared)continue
      for(const uniform of binding.uniforms){
        if(!uniform.isMatrix3Uniform)continue
        const matrix=uniform.nodeUniform.node
        const texture=state.updateNodes.find(node=>node.isTextureNode&&node._matrixUniform?.getSelf()===matrix)
        if(texture)uniform.getValue=()=>texture.value.matrix
      }
    }
  }
  const buildState=nodes._createNodeBuilderState
  nodes._createNodeBuilderState=function(builder){
    if(builder.vertexShader)builder.vertexShader=canonicalShader(builder.vertexShader)
    if(builder.fragmentShader)builder.fragmentShader=canonicalShader(builder.fragmentShader)
    const state=buildState.call(this,builder)
    bindTextureMatrices(state)
    return state
  }
  // r170 compileAsync omits the double-pass list in its transparent call.
  const transparent=renderer._renderTransparents
  renderer._renderTransparents=function(list,doublePass,camera,scene,lights){
    if(!Array.isArray(doublePass))return transparent.call(this,list,[],doublePass,camera,scene)
    return transparent.call(this,list,doublePass,camera,scene,lights)
  }
  // r170's compile hook treats a geometry group as the pass id. Use the
  // same keys as the real draws for multi-material and double-sided meshes.
  const createPipeline=renderer._createObjectPipeline
  renderer._createObjectPipeline=function(object,material,scene,camera,lights,group,pass){
    return createPipeline.call(this,object,material,scene,camera,lights,pass)
  }
  renderer.compileWorld=(scene,camera,{screen=true,mirror,damage=false,player=null,linearMain=false}={})=>{
    const sun=scene.userData.sun??scene.children.find(light=>light.isDirectionalLight&&light.shadow)
    if(sun)sun.castShadow=renderer.shadowMap.enabled
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    const extra=damage?damageDrawables(scene,true):null
    const linear=mirror??(scene.userData.sun?new RenderTarget(1,1,{type:HalfFloatType}):null)
    // RenderContexts and pipeline keys depend on attachment formats and sample
    // count, not resolution. Avoid allocating the full HDR target during upload.
    const direct=screen&&scene.userData.nativePresentation===true
    const hdr=screen&&!direct?new RenderTarget(1,1,{type:HalfFloatType,colorSpace:LinearSRGBColorSpace,
      samples:renderer.samples,depthBuffer:renderer.depth,stencilBuffer:renderer.stencil}):null
    function compile(target,world=scene,eye=camera){
      renderer.setRenderTarget(target)
      const {nodeFrame}=nodes,renderId=nodeFrame.renderId
      const {_currentRenderContext,_currentRenderObjectFunction,_compilationPromises,_handleObjectFunction,sortObjects}=renderer
      // r170 increments renderId once for compileAsync, but leaves info.calls
      // unchanged. Isolate camera uniforms and refresh the light hash per pass.
      nodes.callHashCache.delete([world,renderer._renderLists.get(world,eye).lightsNode])
      nodeFrame.renderId=--compileId
      // r170 compileAsync consumes unsorted lists. Skip the projection and
      // bounding sphere work used exclusively to generate sort depths.
      renderer.sortObjects=false
      // Attach rejection handling now even when the caller queues many worlds.
      try{pending.push(renderer.compileAsync(world,eye).then(()=>null,error=>error))}
      finally{
        // A synchronous shader-build error turns into a rejected promise
        // before Three restores the renderer's drawing state.
        nodeFrame.renderId=renderId
        Object.assign(renderer,{_currentRenderContext,_currentRenderObjectFunction,_compilationPromises,_handleObjectFunction,sortObjects})
      }
    }
    try{
      if(extra)scene.children.push(extra)
      if(camera.coordinateSystem!==renderer.coordinateSystem){
        camera.coordinateSystem=renderer.coordinateSystem
        camera.updateProjectionMatrix()
      }
      if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld()
      if(!camera.parent&&camera.matrixWorldAutoUpdate)camera.updateMatrixWorld()
      if(direct)present(()=>compile(null))
      else if(hdr)compile(hdr)
      if(linear)warmLinearView({player,extra,mirror,hdr,linearMain,optics:settings.raceOptics?.mode},rear=>{
        // The reflector is invisible to its own camera. Compiling its 24-tap
        // floor shader here would also bind the active mirror as an input.
        const floor=mirror&&scene.userData.mirror,visible=floor?.visible
        if(floor)floor.visible=false
        try{compile(rear?rgbRadiance(renderer,linear):linear)}
        finally{if(floor)floor.visible=visible}
      })
      // Use the real depth scene and R8 attachments. The caster view includes
      // forced layout samples and damage previews only. Its entries survive
      // for the first shadow draw, with no additional depth pass submitted.
      if(sun?.castShadow&&sun.shadow.map){
        const {camera:lightView,map}=sun.shadow
        const depth=shadowPasses.castersFor?.(scene)??extra
        if(depth?.children.length){
          lightView.coordinateSystem=renderer.coordinateSystem
          lightView.updateProjectionMatrix()
          lightView.layers.mask=camera.layers.mask
          sun.shadow.updateMatrices(sun)
          shadowPasses.set(lightView,camera)
          try{compile(map,depth,lightView)}
          finally{shadowPasses.delete(lightView)}
        }
      }
    }finally{
      if(extra)scene.children.pop()
      renderer.setRenderTarget(previous,face,level)
      hdr?.dispose()
      if(!mirror)linear?.dispose()
    }
  }
  renderer.finishWarmFrame=async()=>{
    if(renderer.isLost())return false
    try{await Promise.race([device.queue.onSubmittedWorkDone(),lost])}
    catch(error){
      if(renderer.isLost())return false
      throw error
    }
    return !renderer.isLost()
  }
  renderer.finishShaders=async()=>{
    const errors=await Promise.race([Promise.all(pending.splice(0)),lost])
    if(!errors||renderer.isLost())return false
    const error=errors.find(Boolean)
    if(error)throw error
    return renderer.finishWarmFrame()
  }
  return ()=>{inFlight.clear();cache.clear()}
}

export async function createNativeRenderer({canvas,settings={},allowSoftware=false,onLost,onRestored,onRestoreFailed}){
  if(!globalThis.navigator?.gpu)throw new Error('WebGPU unavailable')
  const inventory=await graphicsDevice(allowSoftware)
  let renderer,disposeThree,releaseGeometry,releasePrograms,releaseSkies
  let disposed=false,lost=false,ready=false

  // We own the device from acquisition, including failures in the constructor.
  // Drain every installed resource even if an earlier release throws.
  function release(errors){
    if(disposed)return
    disposed=true
    function attempt(close){
      try{close()}catch(error){errors.push(error)}
    }
    if(renderer){
      attempt(()=>renderer.passTimer?.release())
      attempt(()=>releaseGeometry?.finish())
      if(releasePrograms)attempt(releasePrograms)
      if(releaseSkies)attempt(releaseSkies)
      attempt(()=>renderer._frameBufferTarget?.dispose())
      if(disposeThree)attempt(disposeThree)
      // Three r170 can schedule a frame before init resolves. Its normal
      // dispose clears requestId, unless an earlier backend release failed.
      attempt(()=>{if(renderer._animation?.requestId!=null)renderer._animation.dispose()})
    }
    attempt(()=>inventory.device.destroy())
  }
  function deviceLost(info){
    if(disposed||lost)return
    lost=renderer._isDeviceLost=true
    if(!ready)return
    const errors=[]
    let recover
    try{recover=onLost?.(info,renderer)!==false}catch(error){errors.push(error)}
    // Race culling and weather wrap dispose after startup. Run their hooks
    // first, but still retire the renderer if a hook fails before chaining.
    if(!disposed){
      try{renderer.dispose()}catch(error){errors.push(error)}
      if(!disposed)release(errors)
    }
    if(errors.length){
      onRestoreFailed?.(errors[0])
      return
    }
    if(recover&&onRestored)createNativeRenderer({canvas,settings,allowSoftware,onLost,onRestored,onRestoreFailed})
      .then(onRestored).catch(onRestoreFailed??console.error)
  }
  try{
    renderer=new WebGPURenderer({canvas,device:inventory.device,antialias:true,alpha:true,powerPreference:'high-performance'})
    renderer.gpuInventory=inventory
    // The main loop owns WebGL fallback and replaces the canvas if necessary.
    renderer._getFallback=null
    renderer.isLost=()=>lost||disposed
    renderer.onDeviceLost=deviceLost
    await renderer.init()
    disposeThree=renderer.dispose.bind(renderer)
    if(lost||!renderer.backend.isWebGPUBackend)throw new Error('WebGPU initialization failed')
    renderer.maxTextureSize=renderer.backend.device.limits.maxTextureDimension2D
    renderer.capabilities={maxTextureSize:renderer.maxTextureSize,getMaxAnisotropy:()=>renderer.getMaxAnisotropy()}
    renderer.extensions={has:name=>name==='EXT_color_buffer_float'}
    renderer.properties={get:nativeWheelProperties}
    renderer.initRenderTarget=target=>renderer._textures.updateRenderTarget(target)
    renderer.toneMapping=ACESFilmicToneMapping
    renderer.toneMappingExposure=1.09
    renderer.shadowMap.type=PCFSoftShadowMap
    renderer.shadowMap.enabled=settings.quality>.8
    renderer.shadowMap.autoUpdate=true
    renderer.nativeReflections=nativeReflections
    renderer.passTimer=passTimer(renderer)
    installNativeTexture(renderer)
    releaseGeometry=installNativeGeometry(renderer)
    const present=installPresentation(renderer,releaseGeometry)
    const sun=installNativeSun(renderer)
    renderer.releaseScene=bindMaterials(renderer,settings,releaseGeometry,sun)
    releaseSkies=installEnvironment(renderer,sun,releaseGeometry)
    releasePrograms=installWarmup(renderer,present,sun.passes,settings)
    renderer.dispose=()=>{
      const errors=[]
      release(errors)
      if(errors.length)throw errors[0]
    }
  }catch(error){
    const errors=[]
    release(errors)
    if(errors.length)console.warn('WebGPU initialization cleanup',errors[0])
    throw error
  }
  ready=true
  return renderer
}
