const levels=[
  {pixel:1,  shadow:1,   reflection:1,  detail:1},
  {pixel:.9, shadow:.75, reflection:.85,detail:.95},
  {pixel:.8, shadow:.5,  reflection:.7, detail:.85},
  {pixel:.7, shadow:.5,  reflection:.58,detail:.75},
  {pixel:.6, shadow:.25, reflection:.48,detail:.65},
  {pixel:.5, shadow:0,   reflection:.4, detail:.52},
  {pixel:.4, shadow:0,   reflection:.35,detail:.4}
] as const

const recoveryMs=4000
const thirtyHzMs=1000/30

// The drawing buffer is already scaled by DPI, the selected preset and
// the active tier. Work back to the actual pixel budget in either orientation.
// Never demand a larger buffer than the user selected on small screens.
function readableTier(pixels:number,scale:number,urgent:boolean){
  if(!(pixels>0))return levels.length-1
  const floor=Math.min(.8,scale*Math.sqrt(640*360/pixels))*(urgent?.75:1)
  let last=levels.length-1
  // Tolerate the integer rounding of both canvas dimensions.
  while(last>0&&levels[last]!.pixel+.002<floor)last--
  return last
}

export class AdaptiveQuality{
  private level=0
  private pixelLevel=0
  private sceneLevel=0
  private frames=0
  private elapsedMs=0
  private peakMs=0
  private drawSamples=0
  private drawTotal=0
  private drawPeak=0
  private drawMean=0
  private drawTrial=0
  private thirtyHzFrames=0
  private lateFrames=0
  private skippedIntervals=0
  private pressure=false
  private clearQueueMs=0
  private overloadedWindows=0
  private clearRenderMs=0
  private previousTrialMs=0
  private flatTrials=0
  private reason='initial'
  private hitchWindows=0
  private hitchReduced=false
  private sawFasterCadence=false
  private slowMs=0
  private stableMs=0
  private fastMs=0
  private probationMs=0
  private retryMs=recoveryMs

  get pixelScale():number{return levels[this.pixelLevel]!.pixel}
  get effectsScale():number{return levels[this.level]!.pixel}
  get shadowScale():number{return levels[this.sceneLevel]!.shadow}
  get reflectionScale():number{return levels[this.level]!.reflection}
  get detailScale():number{return levels[this.sceneLevel]!.detail}
  get qualityLevel():number{return this.level}
  get levelCount():number{return levels.length}
  get queuePressure():boolean{return this.pressure}
  get renderPressure():boolean{return this.overloadedWindows===2}
  get drawMs():number{return this.drawMean}
  get lastChange():string{return this.reason}

  snapshot():{level:number;levels:number;pixelScale:number;shadowScale:number;reflectionScale:number;detailScale:number}{
    return {level:this.level,levels:levels.length,pixelScale:this.pixelScale,shadowScale:this.shadowScale,reflectionScale:this.reflectionScale,detailScale:this.detailScale}
  }

  setLevel(level:number):boolean{
    if(!Number.isFinite(level))return false
    const next=Math.max(0,Math.min(levels.length-1,Math.round(level)))
    if(next===this.level&&next===this.pixelLevel&&next===this.sceneLevel)return false
    this.level=this.pixelLevel=this.sceneLevel=next
    this.interrupt()
    this.probationMs=next>0?2500:0
    this.retryMs=recoveryMs
    this.reason='manual'
    return true
  }

  private clearWindow():void{
    this.frames=0
    this.elapsedMs=0
    this.peakMs=0
    this.drawSamples=this.drawTotal=this.drawPeak=0
    this.thirtyHzFrames=0
    this.lateFrames=0
    this.skippedIntervals=0
  }

  interrupt():void{
    this.clearWindow()
    this.hitchWindows=0
    this.hitchReduced=false
    this.sawFasterCadence=false
    this.slowMs=0
    this.stableMs=0
    this.fastMs=0
    this.pressure=false
    this.clearQueueMs=0
    this.overloadedWindows=this.clearRenderMs=0
    this.drawMean=this.drawTrial=0
    this.previousTrialMs=0
    this.flatTrials=0
  }

  reset():void{
    this.interrupt()
    this.level=this.pixelLevel=this.sceneLevel=0
    this.probationMs=0
    this.retryMs=recoveryMs
    this.reason='initial'
  }

  // One vote per submitted interval, regardless of how many animation
  // callbacks were skipped. A single shader compile must not imply a full queue.
  sample(frameMs:number,skipped=false,adaptive=true,drawMs=0,passMs=0,pixels=0):boolean{
    if(!Number.isFinite(frameMs)||frameMs<=0)return false
    const interval=Math.min(500,frameMs)
    this.frames++
    this.elapsedMs+=interval
    this.peakMs=Math.max(this.peakMs,interval)
    if(Number.isFinite(drawMs)&&drawMs>0){
      // JS submission can include driver waits. Match it to the interval
      // it consumed, and trim its largest value just like the frame clock.
      const draw=Math.min(drawMs,interval)
      this.drawSamples++
      this.drawTotal+=draw
      this.drawPeak=Math.max(this.drawPeak,draw)
    }
    if(Math.abs(interval-thirtyHzMs)<=2)this.thirtyHzFrames++
    if(interval>=25)this.lateFrames++
    if(skipped)this.skippedIntervals++

    const duration=this.elapsedMs-this.peakMs
    if(this.frames<3||duration<350)return false
    const average=duration/(this.frames-1)
    this.drawMean=this.drawSamples>=this.frames*.8?(this.drawTotal-this.drawPeak)/(this.drawSamples-1):0
    const gpu=Number.isFinite(passMs)&&passMs>0?passMs:0
    const queued=this.skippedIntervals>=Math.max(2,this.frames*.25)
    if(queued){this.pressure=true;this.clearQueueMs=0}
    else if(this.pressure){
      // Keep optional GPU readbacks quiet until two clean windows have
      // elapsed. The tier decision uses fresh evidence, not this hold time.
      this.clearQueueMs=this.skippedIntervals>this.frames*.1?0:this.clearQueueMs+Math.min(duration,350)
      if(this.clearQueueMs>=700)this.pressure=false
    }
    if(!adaptive){this.overloadedWindows=this.clearRenderMs=0;this.clearWindow();return false}
    const gpuBound=queued||gpu>=Math.max(17.5,average*.55)
    const drawBound=!gpuBound&&this.drawMean>=Math.max(15,average*.62)
    const cappedAtThirty=!gpuBound&&!drawBound&&this.thirtyHzFrames>=this.frames*.8&&Math.abs(average-thirtyHzMs)<=1.5
    // Keep the trimmed mean for isolated loading hitches, but remember
    // each of the last four windows with a severe peak, even at 30 Hz.
    const uneven=average<20&&this.lateFrames>=Math.max(3,this.frames*.15)
    const hitch=this.peakMs>=Math.max(64,average*2.2)||uneven
    this.hitchWindows=((this.hitchWindows<<1)|Number(hitch))&15
    let peaks=0
    for(let mask=this.hitchWindows;mask;mask>>=1)peaks+=mask&1
    const recurring=peaks>=3
    // A recurring CPU stall might not respond to graphics settings. Try
    // only one tier until a clean run, and leave sustained slow FPS to
    // the normal multi-tier controller.
    if(!this.hitchWindows)this.hitchReduced=false
    const stable=average<=18||(cappedAtThirty&&!this.sawFasterCadence)
    if(average<24)this.sawFasterCadence=true
    if(cappedAtThirty||queued&&average>=26)this.sawFasterCadence=false
    this.clearWindow()

    if(this.probationMs>0){
      this.probationMs=Math.max(0,this.probationMs-duration)
      if(!this.probationMs)this.retryMs=recoveryMs
    }
    // A GPU already skipping callbacks to deliver ~60 fps has little
    // headroom for a larger framebuffer. At higher rates try a normal step.
    const largerPixel=levels[Math.max(0,this.level-1)]!.pixel
    const headroom=(!queued||average<14)&&gpu*Math.max(1,largerPixel/this.pixelScale)**2<=17.5
    // A single long compile should never invalidate optional passes. Latch
    // pressure across a tier switch until a sustained run of clean frames.
    if((queued&&average>=14)||(!stable&&average>=20)){
      this.overloadedWindows=Math.min(2,this.overloadedWindows+1)
      this.clearRenderMs=0
    }else if(!this.renderPressure)this.overloadedWindows=0
    else{
      this.clearRenderMs=stable&&headroom&&!hitch?this.clearRenderMs+duration:0
      if(this.clearRenderMs>=2100)this.overloadedWindows=this.clearRenderMs=0
    }
    this.stableMs=stable&&headroom&&peaks<=1&&this.level>0?this.stableMs+duration:0
    // When a heavy scene clears on a fast display, bypass one intermediate
    // set of render targets only if four seconds of clean samples have enough
    // headroom even after scaling cost by the proposed pixel area.
    const larger=levels[this.level-2]
    const fast=this.stableMs>0&&!queued&&larger&&Math.max(average,gpu)*Math.max(1,larger.pixel/this.pixelScale)**2<=14
    this.fastMs=fast?this.fastMs+duration:0
    // Two unsuccessful small reductions cost 36% of the original pixels.
    // If cadence still hasn't moved, avoid shrinking the remaining scene
    // into the ground for a CPU-bound workload or a display rate cap.
    // Stronger overload and observed GPU backlog always bypass this guard.
    const trial=!gpuBound&&average>=20&&average<26
    if(gpuBound||stable||average>=26||Math.abs(average-this.previousTrialMs)>=1.25){
      this.flatTrials=0;this.previousTrialMs=0
    }
    // WebGL may block on the driver. First try reducing pixel cost, then
    // preserve the road if the measured submission time barely improved.
    // A fresh, cheap WebGPU pass is independent evidence. A queue backlog
    // always takes precedence, even at the lowest scenery tier.
    if(!drawBound)this.drawTrial=0
    const cheapPass=gpu>0&&gpu<average*.4
    const protect=drawBound&&(cheapPass||!this.drawTrial||this.drawMean>=this.drawTrial*.85)
    const last=levels.length-1
    const urgent=average>=50&&(gpuBound||average>=85)
    const readable=readableTier(pixels,this.pixelScale,urgent)
    const pixelLimit=Math.max(this.pixelLevel,Math.min(readable,protect?(cheapPass?1:2):last))
    const canReduce=this.level<last||this.pixelLevel<pixelLimit
    this.slowMs=canReduce&&!stable&&average>=20?this.slowMs+duration:0
    const sustained=this.slowMs>0&&(average>=26||this.slowMs>=700)
    if(sustained||(canReduce&&recurring&&!this.hitchReduced)){
      if(sustained&&trial){
        if(this.flatTrials>=2){this.slowMs=0;return false}
        if(!this.flatTrials)this.previousTrialMs=average
        this.flatTrials++
      }
      const steps=!sustained?1:average>=150?5:average>=70?3:average>=38?2:1
      // If the main view has a large pixel budget and submission is cheap,
      // first trim its effects and reflection buffers. Hold distant shadows,
      // vegetation and HD detail one step longer. Emergency tiers still
      // reclaim everything, and a downgrade can never expand scene resources.
      const largeView=pixels>=1600*900*this.pixelScale**2
      const keepScene=sustained&&this.drawMean>0&&this.drawMean<average*.4&&(gpuBound||largeView)
      this.level=Math.min(last,this.level+steps)
      this.pixelLevel=Math.min(pixelLimit,this.pixelLevel+steps)
      this.sceneLevel=keepScene&&this.level<last?Math.max(this.sceneLevel,this.level-1):this.level
      this.drawTrial=drawBound?this.drawMean:0
      this.reason=queued?'queue':!sustained?'hitches':gpuBound?'gpu':drawBound?'draw':'slow'
      if(this.hitchWindows)this.hitchReduced=true
      this.slowMs=0
      this.retryMs=this.probationMs?Math.min(32000,this.retryMs*2):recoveryMs
      this.probationMs=0
      return true
    }
    if(this.stableMs<this.retryMs)return false
    this.level-=this.retryMs===recoveryMs&&this.fastMs>=recoveryMs?2:1
    this.pixelLevel=Math.min(this.pixelLevel,this.level)
    this.sceneLevel=Math.min(this.sceneLevel,this.level)
    this.reason='recovery'
    this.stableMs=this.fastMs=0
    this.probationMs=2500
    return true
  }
}
