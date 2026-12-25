// r170 copies a flipped canvas through another full-size attachment and two
// render passes. The queue can flip external sources during the upload itself.
export function installNativeTexture(renderer){
  const {backend,_textures:textures}=renderer
  const {textureUtils}=backend
  // r170 submits a separate command buffer per cube face. All six faces are
  // ready before generation, so encode their existing filter passes together.
  const generate=textureUtils.generateMipmaps,cubePasses=new WeakMap()
  textureUtils.generateMipmaps=function(texture){
    if(!texture.isCubeTexture)return generate.call(this,texture)
    const {texture:gpu,textureDescriptorGPU:descriptor}=backend.get(texture)
    if(descriptor.mipLevelCount<=1)return
    const utils=this._getPassUtils()
    let faces=cubePasses.get(gpu)
    if(!faces){
      faces=Array.from({length:6},(_,face)=>utils._mipmapCreateBundles(gpu,descriptor,face))
      cubePasses.set(gpu,faces)
    }
    const encoder=backend.device.createCommandEncoder()
    for(const passes of faces)utils._mipmapRunBundles(encoder,passes)
    backend.device.queue.submit([encoder.finish()])
  }
  // r170 generates every allocated mip after each render. Omit levels
  // beyond the highest explicit LOD sampled by the reflection shader.
  const getMipLevels=textures.getMipLevels
  textures.getMipLevels=function(texture,width,height){
    const levels=getMipLevels.call(this,texture,width,height)
    const limit=texture.userData.maxMipLevel
    return texture.isRenderTargetTexture&&Number.isInteger(limit)&&limit>=0?Math.min(levels,limit+1):levels
  }
  textureUtils._copyImageToTexture=function(image,texture,descriptor,layer,flipY){
    backend.device.queue.copyExternalImageToTexture(
      {source:image,flipY},
      {texture,mipLevel:0,origin:{x:0,y:0,z:layer}},
      {width:image.width,height:image.height,depthOrArrayLayers:1}
    )
  }

  // The texture and its render target both own dispose listeners in r170.
  // The target bypasses the texture's listener, leaving it live across every
  // resize. Retain just this renderer's callback so other owners are untouched.
  const update=textures.updateTexture,destroy=textures._destroyTexture
  textures.updateTexture=function(texture,options){
    if(!texture.isRenderTargetTexture&&!texture.isDepthTexture)return update.call(this,texture,options)
    const data=this.get(texture)
    if(data.initialized)return update.call(this,texture,options)
    update.call(this,texture,options)
    data.releaseAttachment=texture._listeners.dispose.at(-1)
  }
  textures._destroyTexture=function(texture){
    if(!this.has(texture))return
    const data=this.get(texture)
    if(!data.initialized)return
    const release=data.releaseAttachment
    if(release&&texture.hasEventListener('dispose',release)){
      // The ordinary texture.dispose() path removes itself before destruction.
      // Invoke it once for target disposal too, including the memory counter.
      release()
      return
    }
    destroy.call(this,texture)
  }

  // The stock target listener only captures the first depth level it sees.
  const updateTarget=textures.updateRenderTarget
  textures.updateRenderTarget=function(target,level=0){
    updateTarget.call(this,target,level)
    if(!level||target.depthTexture)return
    const data=this.get(target)
    if(data.releaseLevels)return
    data.releaseLevels=()=>{
      target.removeEventListener('dispose',data.releaseLevels)
      for(const depth of Object.values(data.depthTextureMips))this._destroyTexture(depth)
    }
    target.addEventListener('dispose',data.releaseLevels)
  }
}
