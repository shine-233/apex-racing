import {REVISION} from 'three'

// Only pass a weather command to a renderer which knows how to submit it.
// Other backends (or unrelated wrappers installed between the two drivers)
// retain their original, independent submission order.
export const acceptsTrackCommands=Symbol('APEX track commands')

export function trackSubmit(renderer:any,finishRender:Function){
  const backend=renderer.backend,device:GPUDevice=backend.device
  const stats={joinedViews:0,savedSubmissions:0,separateViews:0}
  // r170 finishes the current encoder, submits it synchronously, then may ask
  // the texture helper to create mipmaps on the real device. Use a private
  // receiver for that one call. Never replace the device, queue or submit on
  // the live backend, where nested cameras and other renderers use them.
  const compatible=REVISION==='170'&&backend.renderer===renderer&&backend.instanceRanges&&
    typeof backend.prepareTimestampBuffer==='function'&&typeof backend.textureUtils?.generateMipmaps==='function'
  const receiver=Object.create(backend)
  const commands:GPUCommandBuffer[]=[]
  receiver.device={queue:{submit(render:GPUCommandBuffer[]){
    const count=commands.length
    for(const buffer of render)commands.push(buffer)
    device.queue.submit(commands)
    stats.joinedViews++;stats.savedSubmissions+=count
  }}}
  function finish(context:any,weather?:GPUCommandBuffer,visibility?:GPUCommandBuffer){
    if(!weather&&!visibility)return finishRender.call(backend,context)
    // Timestamp and query ownership stays entirely with the native backend.
    // An unexpected reentrant finish must not disturb the outer submission.
    if(!compatible||!context.isRenderContext||context.occlusionQueryCount||backend.trackTimestamp||commands.length){
      device.queue.submit(weather&&visibility?[weather,visibility]:[weather??visibility!])
      stats.separateViews++
      return finishRender.call(backend,context)
    }
    if(weather)commands.push(weather)
    if(visibility)commands.push(visibility)
    try{return finishRender.call(receiver,context)}finally{commands.length=0}
  }
  return {stats,finish}
}
