import {EquirectangularReflectionMapping,HalfFloatType,PMREMGenerator,UnsignedByteType,WebGLCubeRenderTarget} from 'three'
import {installVolumetricWeather} from './volumetric-weather.ts'
import {daylightPanorama,installDaylight} from './daylight.js'
import {acquireSkyLighting,retireSkyLighting,clearSkyLighting} from './sky-lighting-cache.js'

import {skySources as sources,environmentSource} from './sky-sources.js'
export {environmentSource}

const filters=new WeakMap(),backgrounds=new WeakMap()
const retiringSky=new WeakSet()

class ByteEnvironment extends PMREMGenerator{
  _allocateTargets(){
    const output=super._allocateTargets()
    this._pingPongRenderTarget.texture.type=output.texture.type=UnsignedByteType
    return output
  }
}

function filteredSky(renderer,source,upload,floating){
  let cache=filters.get(renderer)
  if(!cache){
    cache=new Map()
    filters.set(renderer,cache)
  }
  if(cache.has(source))return cache.get(source).texture
  const lighting=acquireSkyLighting(renderer,source,floating)
  let result=lighting?.target
  if(!result){
    const generator=floating?new PMREMGenerator(renderer):new ByteEnvironment(renderer)
    try{result=generator.fromEquirectangular(upload)}finally{generator.dispose()}
  }
  function release(){
    cache.delete(source)
    source.removeEventListener('dispose',release)
    // Raw texture disposal and context recovery must release immediately.
    retireSkyLighting(retiringSky.has(result.texture)?lighting:null,result)
  }
  source.addEventListener('dispose',release)
  cache.set(source,result)
  sources.set(result.texture,source)
  return result.texture
}

function skyBackground(renderer,source,upload){
  let cache=backgrounds.get(renderer)
  if(!cache){
    cache=new WeakMap()
    backgrounds.set(renderer,cache)
  }
  if(cache.has(source))return cache.get(source).texture
  const target=new WebGLCubeRenderTarget(source.image.height,{depthBuffer:false})
  const filter=upload.minFilter
  const previous=renderer.getRenderTarget()
  const face=renderer.getActiveCubeFace()
  const level=renderer.getActiveMipmapLevel()
  const xrEnabled=renderer.xr.enabled
  try{
    target.fromEquirectangularTexture(renderer,upload)
  }catch(error){
    renderer.xr.enabled=xrEnabled
    renderer.setRenderTarget(previous,face,level)
    if(renderer.properties.get(target).__webglFramebuffer)target.dispose()
    throw error
  }finally{
    upload.minFilter=filter
  }
  function release(){
    cache.delete(source)
    source.removeEventListener('dispose',release)
    target.dispose()
  }
  source.addEventListener('dispose',release)
  cache.set(source,target)
  sources.set(target.texture,source)
  return target.texture
}

export function releaseEnvironment(scene){
  const source=environmentSource(scene?.environment)
  if(source?.mapping!==EquirectangularReflectionMapping)return
  const map=scene.environment
  if(!source.userData?.driveSky||!scene.userData?.sun){source.dispose();return}
  retiringSky.add(map)
  try{source.dispose()}finally{retiringSky.delete(map)}
}

export function releaseShowroom(studio){
  studio.environment=environmentSource(studio.environment)
  releaseEnvironment(studio)
  studio.userData.mirror.getRenderTarget().dispose()
  for(const light of studio.children){
    if(!light.isLight||!light.shadow?.map)continue
    light.shadow.dispose()
    light.shadow.needsUpdate=true
  }
}

export function configureEnvironment(renderer,scene,precompute=false){
  if(!scene?.environment)return
  if(renderer?.isWebGLRenderer)installVolumetricWeather(renderer,scene)
  const source=environmentSource(scene.environment)
  if(source.mapping!==EquirectangularReflectionMapping)return
  const background=environmentSource(scene.background)
  const floating=renderer.extensions.has('EXT_color_buffer_float')
  const daylight=precompute&&background===source&&!(scene.backgroundBlurriness>0)&&source.userData.sunElevation!=null
  const upload=daylight?daylightPanorama(source):precompute?source.clone():source
  let owned=false
  try{
    scene.environment=floating&&!precompute?source:filteredSky(renderer,source,upload,floating)
    if(background===source){
      if(scene.backgroundBlurriness>0)scene.background=scene.environment
      else if(source.userData.sunElevation!=null)owned=installDaylight(scene,source,daylight?upload:null)
      else scene.background=skyBackground(renderer,source,upload)
    }
  }finally{
    if(precompute&&!owned)upload.dispose()
  }
}

export function configureShowroomMirror(renderer,studio){
  const target=studio.userData.mirror.getRenderTarget()
  target.texture.type=renderer.extensions.has('EXT_color_buffer_float')?HalfFloatType:UnsignedByteType
}

export function releaseContextResources(renderer,...scenes){
  clearSkyLighting(renderer)
  const released=new Set(),materials=new Set()
  function release(resource){
    if(!resource||released.has(resource))return
    released.add(resource)
    resource.dispose()
  }
  function texture(value){
    if(!value?.isTexture)return
    if(sources.has(value))release(sources.get(value))
    else if(!value.isRenderTargetTexture)release(value)
  }
  function surface(material){
    if(!material||materials.has(material))return
    materials.add(material)
    for(const value of Object.values(material))texture(value)
    const uniforms=renderer.properties.get(material).uniforms??material.uniforms
    if(uniforms)for(const entry of Object.values(uniforms)){
      const value=entry?.value
      if(Array.isArray(value))value.forEach(texture)
      else texture(value)
    }
  }
  function visit(object){
    object.userData.releaseMirrorTargets?.()
    release(object.geometry)
    if(object.isInstancedMesh){
      object.dispatchEvent({type:'dispose'})
      texture(object.morphTexture)
    }
    if(object.isLight){
      release(object.shadow?.map)
      release(object.shadow?.mapPass)
      if(object.shadow)object.shadow.needsUpdate=true
    }
    if(object.isReflector)release(object.getRenderTarget())
    if(Array.isArray(object.material))object.material.forEach(surface)
    else surface(object.material)
  }
  for(const scene of scenes){
    if(!scene)continue
    texture(scene.environment)
    texture(scene.background)
    for(const map of scene.userData?.contextTextures??[])texture(map)
    scene.traverse(visit)
  }
  const cache=filters.get(renderer)
  if(cache)for(const source of cache.keys())release(source)
}
