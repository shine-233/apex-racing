export async function finishRendererStartup(renderer,{warm,fallback}){
  if(!renderer.isWebGPURenderer){await warm(renderer);return}
  let failure
  try{
    if(!renderer.isLost()&&await warm(renderer)&&!renderer.isLost())return
    failure=new Error('WebGPU 设备在首帧完成前丢失')
  }catch(error){
    failure=error
  }
  // A failed compatibility renderer should surface its own error.
  const compatibility=await fallback(renderer,failure)
  await warm(compatibility)
}
