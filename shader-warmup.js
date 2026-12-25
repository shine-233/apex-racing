import {Group,WebGLRenderTarget} from 'three'
import {damageDrawables,damageShadowPreviews} from './crumple.js'
import {readOptics} from './race-optics-controls.js'

// Repeated roadside objects share a material and shader layout. Three accepts
// a separate compilation group and still gathers all lights from targetScene.
// Only borrow leaf references so parentage and object transforms stay intact.
function visitLayouts(scene,visit,native=false,skip=null){
  const layouts=new Map()
  function emit(object){
    // Three visits descendants separately. Flatten only the selected GL
    // layouts so child lights and nested drawables never enter twice.
    visit(!native&&object.children.length?Object.create(object,{children:{value:[]}}):object)
  }
  function collect(object){
    if(!(object.isMesh||object.isPoints||object.isLine||object.isSprite))return
    if(skip?.(object))return
    const {geometry,material}=object
    if(!material)return
    if(object.isBatchedMesh||object.isSkinnedMesh||
      object.morphTexture||Object.keys(geometry.morphAttributes).length||Array.isArray(material)){
      emit(object)
      return
    }
    const {color,tangent,uv}=geometry.attributes
    // The five flags index one bit per layout in a 32-bit material mask.
    const layout=(object.isInstancedMesh?1:0)|(object.instanceColor?2:0)|
      (color?.itemSize===4?4:0)|(tangent?8:0)|(object.isPoints&&uv?16:0)
    // Native pipelines also specialize on vertex formats and shadow receivers.
    // Separate these without building a format string for every GL object.
    let variants=layouts
    if(native){
      if(object.isInstancedMesh&&object.count===0)return
      variants=layouts.get(material)
      if(!variants){variants=new Map();layouts.set(material,variants)}
    }
    // A shared non-caster must not displace the only sample for the light
    // camera. Casters and receivers also have different material branches.
    const key=native?object.type+'/'+object.receiveShadow+'/'+object.castShadow+'/'+(color?.itemSize??0)+'/'+!!uv:material
    const mask=variants.get(key)??0,bit=1<<layout
    if(mask&bit)return
    variants.set(key,mask|bit)
    emit(object)
  }
  // The showroom never animates the crew. Their actual driving programs
  // use different lights and fog and are still collected on the road.
  if(native||scene.userData.mirror)scene.traverseVisible(collect)
  else scene.traverse(collect)
}

// Cockpit rain is tied to the weather chosen before the race. Don't skip
// other invisible meshes: a driver can switch views or damage a panel.
const wetGlass=new Set(['windshield-droplets','windshield-spray','historic-visor-droplets','mirror-droplets'])
function glLayouts(scene,extra,skip){
  const drawables=new Group()
  // Start the long panel and paint compiles before the simpler batches.
  // These are detached preview meshes. Borrow them without reparenting.
  if(extra)for(const mesh of extra.children)if(!skip?.(mesh))drawables.children.push(mesh)
  visitLayouts(scene,object=>drawables.children.push(object),false,skip)
  return drawables
}

function followsPlayer(object,player){
  for(let source=object.damageSource??object;source;source=source.parent)if(source===player)return true
  return false
}

// Three r170 compileAsync projects through the last render's frustum, often
// the garage, a PMREM face or a mirror. Include one sample per visible layout
// without forcing every off-camera road tile to upload its geometry.
function compileNative(renderer,scene,camera,options){
  const culled=[]
  try{
    visitLayouts(scene,object=>{
      if(!object.frustumCulled)return
      object.frustumCulled=false
      culled.push(object)
    },true)
    return renderer.compileWorld(scene,camera,options)
  }finally{
    // compileWorld queues pipeline promises synchronously before returning.
    for(const object of culled)object.frustumCulled=true
  }
}

// The cockpit mirrors, probe faces and first shadow map can occupy the GPU
// long after render() returns. Poll without blocking input or the event loop.
export async function finishWarmFrame(renderer,timeout=250){
  if(renderer.isWebGPURenderer)return renderer.finishWarmFrame()
  const gl=renderer.getContext(),programs=renderer.info.programs
  if(gl.isContextLost())return false
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  const deadline=performance.now()+timeout
  try{
    gl.flush()
    do{
      await new Promise(resolve=>setTimeout(resolve,4))
      if(gl.isContextLost()||renderer.info.programs!==programs)return false
      if(!fence||gl.clientWaitSync(fence,0,0)!==gl.TIMEOUT_EXPIRED)break
    }while(performance.now()<deadline)
    return true
  }finally{
    if(fence&&renderer.info.programs===programs&&!gl.isContextLost())gl.deleteSync(fence)
  }
}

// Three r170 gathers visible lights but traverses all drawables in compile(),
// including scenery outside the initial frustum and dormant spray and skid marks.
export function compileWorld(renderer,scene,camera,screen,mirror=null,damage=false,player=null,settings=null,scale=1){
  const sun=scene.userData.sun??scene.children.find(light=>light.isDirectionalLight&&light.shadow)
  if(sun)sun.castShadow=renderer.shadowMap.enabled
  // Post-processing draws the dry road only into a linear target. Its final
  // fullscreen triangle owns the display transform. Keep the cabin, showroom,
  // wet mask and unsupported WebGL adapters on their original paths.
  let linearMain=false
  if(screen&&player&&scene.userData.sun&&settings?.raceOptics){
    const optics=readOptics(settings)
    if(optics.mode!=='off'){
      linearMain=renderer.isWebGPURenderer
        ?optics.aa!=='msaa'||scale<.9
        :renderer.extensions.has('EXT_color_buffer_float')
      if(linearMain)screen=false
    }
  }
  if(renderer.isWebGPURenderer){
    return withIncidentSignals(scene,()=>withEmptyBatches(scene,()=>compileNative(renderer,scene,camera,{screen,mirror,damage,player,linearMain})))
  }
  const extra=damage?damageDrawables(scene):null
  const dryCabin=!player&&!scene.userData.mirror&&settings?.wet===false
  let drawables=glLayouts(scene,extra,dryCabin?object=>wetGlass.has(object.name):null)
  if(screen)renderer.compile(drawables,camera,scene)
  if(!mirror&&!scene.userData.sun)return
  // Three's WebGL compile traverses even invisible meshes. Exclude the car
  // only when this second pass is exclusively for mirrors and paint probes.
  // Filter BEFORE layout selection so a shared rival material stays warm.
  if(screen&&player&&!mirror){
    drawables=glLayouts(scene,extra,object=>followsPlayer(object,player))
  }
  // The showroom reflector hides itself while capturing the reflected car.
  if(mirror&&scene.userData.mirror){
    const index=drawables.children.findIndex(object=>object.id===scene.userData.mirror.id)
    if(index>=0)drawables.children.splice(index,1)
  }

  // The road, paint probe and rear-view mirrors all use the same linear output
  // variant. A 1px target selects it without allocating a second full-size buffer.
  const target=mirror??new WebGLRenderTarget(1,1,{depthBuffer:false})
  const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
  try{
    renderer.setRenderTarget(target)
    renderer.compile(drawables,camera,scene)
  }finally{
    renderer.setRenderTarget(previous,face,level)
    if(!mirror)target.dispose()
  }
}

// The rear cameras and paint probe both hide the driver's car. Only do
// this when the main view has its own multisampled pipeline. Wet mirrors
// and screen-space effects can use the same linear target as that view.
export function warmLinearView({player,extra,mirror,hdr,optics,linearMain},draw){
  // Natural's dry main image has the same RGB-only HDR format as the
  // mirrors. Warm that format WITH the driver's car and panels. A wet
  // SSR pass (no hdr here) still needs RGBA for road coverage in alpha.
  if(optics==='natural'&&player&&!mirror&&(linearMain||hdr))return draw(true)
  if(!player||mirror||!(hdr?.samples>1)||optics&&optics!=='off')return draw(false)
  const visible=player.visible,hidden=[]
  player.visible=false
  try{
    if(extra)for(const panel of extra.children){
      if(!panel.visible)continue
      if(followsPlayer(panel,player)){hidden.push(panel);panel.visible=false}
    }
    return draw(true)
  }finally{
    for(const panel of hidden)panel.visible=true
    player.visible=visible
  }
}

// A stationary grid has no tyre marks or spray. Submit those empty batches
// through the driving cameras to upload their attributes, index and tread
// texture before the first launch. Zero vertices/instances emit no pixels.
function withEmptyBatches(scene,draw){
  const empty=[]
  for(const mesh of scene.children){
    if(!mesh.isMesh||mesh.visible||mesh.frustumCulled)continue
    const geometry=mesh.geometry
    if(geometry.drawRange.count===0||geometry.isInstancedBufferGeometry&&geometry.instanceCount===0){
      empty.push(mesh)
    }
  }
  try{
    for(const mesh of empty)mesh.visible=true
    return draw()
  }finally{
    for(const mesh of empty)mesh.visible=false
  }
}

// The first flag also activates dormant trackside batches. Use their live
// layouts for pipeline compilation and the subsequent buffer upload.
function withIncidentSignals(scene,draw){
  const warm=scene.userData.warmIncidentSignals
  return warm?warm(draw):draw()
}

export function warmRoad(renderer,scene,draw){
  if(renderer.isWebGPURenderer)return withIncidentSignals(scene,draw)
  return withEmptyBatches(scene,()=>warmShadows(renderer,scene,draw))
}

// Three creates shadow materials inside its depth pass, outside compile().
// Let one caster per layout reach that pass under the loading cover.
export function warmShadows(renderer,scene,draw){
  if(renderer.isWebGPURenderer)return draw()
  const sun=scene.userData.sun
  if(!renderer.shadowMap.enabled||!sun)return draw()
  const variants=new Map()
  function collect(object){
    if(!object.castShadow||!object.isMesh)return
    // Empty roadside batches can bind their programs without emitting pixels.
    if(!object.visible&&!(object.isInstancedMesh&&object.count===0&&object.parent===scene))return
    for(let parent=object.parent;parent&&parent!==scene;parent=parent.parent)if(!parent.visible)return
    const add=material=>{
      if(!material?.visible)return
      const key=[object.customDepthMaterial?.customProgramCacheKey(),object.isInstancedMesh,
        !!object.instanceColor,object.isSkinnedMesh,object.geometry.morphAttributes.position?.length,
        material.shadowSide??material.side,material.map?.channel,material.alphaMap?.channel,
        material.alphaTest>0,material.displacementMap?.channel].join('/')
      const prior=variants.get(key)
      if(!prior||prior.frustumCulled&&!object.frustumCulled)variants.set(key,object)
    }
    if(Array.isArray(object.material))object.material.forEach(add)
    else add(object.material)
  }
  scene.traverse(collect)
  // compile() alone misses the shadow pass's lighting and output state.
  // Reuse one zero-draw panel per layout across the entire starting grid.
  const previews=damageShadowPreviews(scene),borrowed=[]
  if(previews)for(const mesh of previews)if(mesh.customDepthMaterial)collect(mesh)
  const casters=new Set(variants.values()),hidden=[],culled=[]
  const direct=renderer.renderBufferDirect
  try{
    for(const object of casters){
      if(previews&&object.parent?.children===previews){
        borrowed.push(object)
        scene.children.push(object)
      }
      if(!object.visible){hidden.push(object);object.visible=true}
      if(object.frustumCulled){culled.push(object);object.frustumCulled=false}
    }
    // r170 selects the program before testing drawRange. These zero-count
    // previews are here solely for the depth pass (which supplies null as
    // world). Don't recompile their paint in every mirror and probe face.
    if(borrowed.length&&direct)renderer.renderBufferDirect=function(camera,world,geometry,material,object,group){
      if(world&&geometry.drawRange.count===0&&object.parent?.children===previews)return
      return direct.call(this,camera,world,geometry,material,object,group)
    }
    sun.shadow.needsUpdate=true
    return draw()
  }finally{
    if(borrowed.length&&direct)renderer.renderBufferDirect=direct
    for(const object of borrowed){
      const index=scene.children.indexOf(object)
      if(index>=0)scene.children.splice(index,1)
    }
    for(const object of hidden)object.visible=false
    for(const object of culled)object.frustumCulled=true
    sun.shadow.needsUpdate=true
  }
}

// Program objects are unique to their WebGL context. Weak membership survives
// a garage/race switch without retaining disposed programs after recovery.
const linkedPrograms=new WeakSet()
export async function finishShaders(renderer){
  if(renderer.isWebGPURenderer)return renderer.finishShaders()
  // compileAsync polls only material.currentProgram. Here the same material
  // may have several output, geometry and side variants queued simultaneously.
  const gl=renderer.getContext(),programs=renderer.info.programs
  const pending=programs.filter(program=>program.program&&!linkedPrograms.has(program))
  if(gl.isContextLost())return false
  // On ANGLE even the first COMPLETION_STATUS_KHR query can stall behind
  // thousands of queued GL commands. Wait for the command stream first.
  if(pending.length&&gl.fenceSync){
    if(!await finishWarmFrame(renderer,10000))return false
  }else gl.flush()
  let retry=4
  while(pending.length){
    if(gl.isContextLost()||renderer.info.programs!==programs)return false
    const started=performance.now()
    const count=pending.length
    let cursor=0
    while(cursor<count){
      const program=pending[cursor++]
      if(!program.program)continue
      // Wet-road and damage variants can take well over ten seconds to link.
      // Reading uniforms early forces a synchronous driver wait on the UI thread.
      if(!program.isReady())pending.push(program)
      else{
        if(gl.isContextLost())return false
        // Cache the link result, uniforms and attributes before first visibility.
        program.getUniforms()
        linkedPrograms.add(program)
      }
      if(performance.now()-started>=6)break
    }
    pending.splice(0,cursor)
    if(pending.length){
      // A large ANGLE job can stay pending for seconds. Back off only
      // after polling the entire queue without a single completed link.
      retry=cursor===count&&pending.length===count?Math.min(48,retry*2):4
      await new Promise(resolve=>setTimeout(resolve,retry))
    }
  }
  return !gl.isContextLost()
}
