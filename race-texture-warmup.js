// Start optional tasks independently. A rejected worker can finish even
// after the race stops waiting for it, so attach rejection handlers now.
export function warmRaceTextures(tasks){
  return Promise.all(tasks.map(start=>{
    try{return Promise.resolve(start()).catch(()=>undefined)}
    catch{return undefined}
  }))
}

export async function waitForRaceTextures(ready,remaining){
  if(remaining<=0)return
  let timeout
  try{
    await Promise.race([ready,new Promise(resolve=>{timeout=setTimeout(resolve,remaining)})])
  }finally{clearTimeout(timeout)}
}
