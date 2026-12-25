// A restart passes through the garage. The generated race panorama is
// immutable across that transition, and rotation/intensity are applied when
// sampling the filtered texture. Only the finished PMREM can cross scenes.
// Never retain the source upload, convolution scratch targets or scene nodes.
const waiting=new WeakMap()
const lifetime=15000,maxBytes=24*1024*1024

function matches(record,renderer,source,floating){
  return record.source===source&&record.image===source.image&&record.version===source.version&&
    record.pmrem===source.pmremVersion&&record.floating===floating&&
    record.device===renderer.backend?.device&&
    (renderer.isWebGPURenderer?!renderer.isLost?.():!renderer.getContext?.()?.isContextLost?.())
}

// Take ownership before drawing. Two live scenes always have distinct
// targets, so a cabin, reflection or retiring scene can never free a peer.
export function acquireSkyLighting(renderer,source,floating=true){
  if(!source.userData?.driveSky)return null
  const last=waiting.get(renderer)
  if(last){
    last.detach()
    if(matches(last,renderer,source,floating)&&performance.now()-last.time<lifetime)return last
    last.target.dispose()
  }
  return {renderer,source,floating,device:renderer.backend?.device,image:source.image,
    version:source.version,pmrem:source.pmremVersion,target:null}
}

export function clearSkyLighting(renderer){
  const last=waiting.get(renderer)
  if(!last)return
  last.detach()
  last.target.dispose()
}

export function retireSkyLighting(record,target){
  if(!record){target.dispose();return}
  const {renderer,source,floating}=record
  const size=target.width*target.height*(floating?8:4)
  if(!(size>0&&size<=maxBytes)||!matches(record,renderer,source,floating)){
    target.dispose();return
  }
  clearSkyLighting(renderer)
  record.time=performance.now()
  record.target=target
  const expire=()=>{if(waiting.get(renderer)===record)clearSkyLighting(renderer)}
  const timer=setTimeout(expire,lifetime)
  timer.unref?.()
  const canvas=renderer.isWebGLRenderer?renderer.domElement:null
  record.detach=()=>{
    waiting.delete(renderer)
    clearTimeout(timer)
    source.removeEventListener('dispose',expire)
    canvas?.removeEventListener?.('webglcontextlost',expire)
    record.detach=null
  }
  waiting.set(renderer,record)
  source.addEventListener('dispose',expire)
  canvas?.addEventListener?.('webglcontextlost',expire)
}
