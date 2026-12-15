import {EquirectangularReflectionMapping,HalfFloatType,PMREMGenerator,UnsignedByteType} from 'three'

const sources=new WeakMap(),filters=new WeakMap()

class ByteEnvironment extends PMREMGenerator{
  _allocateTargets(){
    const output=super._allocateTargets()
    this._pingPongRenderTarget.texture.type=output.texture.type=UnsignedByteType
    return output
  }
}

function filteredSky(renderer,source){
  let cache=filters.get(renderer)
  if(!cache){
    cache=new Map()
    filters.set(renderer,cache)
  }
  if(cache.has(source))return cache.get(source).texture
  const generator=new ByteEnvironment(renderer)
  try{
    const result=generator.fromEquirectangular(source)
    const release=()=>{
      cache.delete(source)
      source.removeEventListener('dispose',release)
      result.dispose()
    }
    source.addEventListener('dispose',release)
    cache.set(source,result)
    sources.set(result.texture,source)
    return result.texture
  }finally{
    generator.dispose()
  }
}

export function environmentSource(texture){
  return sources.get(texture)??texture
}

export function configureEnvironment(renderer,scene){
  if(!scene?.environment)return
  const source=environmentSource(scene.environment)
  if(source.mapping!==EquirectangularReflectionMapping)return
  const background=environmentSource(scene.background)
  scene.environment=renderer.extensions.has('EXT_color_buffer_float')?source:filteredSky(renderer,source)
  if(background===source)scene.background=scene.backgroundBlurriness>0?scene.environment:source
}

export function configureShowroomMirror(renderer,studio){
  const target=studio.userData.mirror.getRenderTarget()
  target.texture.type=renderer.extensions.has('EXT_color_buffer_float')?HalfFloatType:UnsignedByteType
}

export function releaseContextResources(renderer,...scenes){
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
    scene.traverse(visit)
  }
  const cache=filters.get(renderer)
  if(cache)for(const source of cache.keys())release(source)
}
