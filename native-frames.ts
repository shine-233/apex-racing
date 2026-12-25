// A queue belongs to one race on one device. Late callbacks may settle
// its counters, but must never affect a replacement race or renderer.
interface FrameStats {
  submitted:number,completed:number,skipped:number,queueDepth:number,physicsSteps:number
}
interface FrameDevice {queue:{onSubmittedWorkDone():Promise<void>}}
interface FrameTimer {begin():void,end():void}
interface Quality {frame(now:number):void,drawn(now:number):void}

export function createNativeFrames<Input>(canvas:{frameStats?:FrameStats},device:FrameDevice,
  adaptive:Quality,passTimer:FrameTimer|undefined,drawRace:(elapsed:number,input:Input)=>void,
  presented:()=>void,onFailure:(error:unknown)=>void){
  const stats={submitted:0,completed:0,skipped:0,queueDepth:0,physicsSteps:0}
  let deferred=0
  function completed(){
    stats.queueDepth--
    stats.completed++
    if(canvas.frameStats===stats)presented()
  }
  function failed(error:unknown){
    stats.queueDepth--
    if(canvas.frameStats===stats)onFailure(error)
  }
  canvas.frameStats=stats
  return {stats,draw(elapsed:number,input:Input){
    // Only presentation is bounded. Input, audio and 120 Hz physics continue.
    if(stats.queueDepth>=2){
      stats.skipped++
      deferred+=elapsed
      return
    }
    adaptive.frame(performance.now())
    passTimer?.begin()
    try{drawRace(Math.min(.15,deferred+elapsed),input)}finally{passTimer?.end();adaptive.drawn(performance.now())}
    deferred=0
    stats.submitted++
    stats.queueDepth++
    device.queue.onSubmittedWorkDone().then(completed,failed)
  }}
}
