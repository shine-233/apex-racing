import {AdaptiveQuality} from './adaptive-quality.ts'
import {createHdPack,type HdProgress} from './hd-pack.ts'
import {fitSunBias} from './sun-shadow.js'
import type {DirectionalLight} from 'three'

interface Preferences {quality:number,adaptive:boolean,reflectionScale:number,reducedCabin?:boolean}
export function delivery(redraw:()=>void){
  const hud=document.getElementById('pack')!
  function show(s:HdProgress,bytesOnly=false){
    const status=document.getElementById('hdStatus'), retry=document.getElementById('hdRetry')
    const size=s.totalBytes?' · '+(s.bytes/1048576).toFixed(1)+' / '+(s.totalBytes/1048576).toFixed(1)+' MB':''
    const formats=s.codecs.length?' · '+s.codecs.join(' · '):''
    const fallback=s.fallbacks?' · '+s.fallbacks+' 项改用备用高清模型':''
    const count=s.total?s.loaded+'/'+s.total:''
    const failed=s.failed?' · '+s.failed+' 项加载失败，使用对应的内置模型':''
    const deferred=s.deferred?' · '+s.deferred+' 项待车辆修复或回车库后应用':''
    const info={offline:'离线版 · 已内置基础模型',idle:'当前选择使用内置模型',loading:'高清模型加载中',ready:'高清模型已载入',unavailable:'高清清单不可用 · 使用内置模型',partial:'高清模型加载结果'}[s.state]
    if(!bytesOnly){
      hud.dataset.state=s.state
      hud.dataset.loaded=String(s.loaded);hud.dataset.total=String(s.total)
      hud.textContent=s.state==='loading'?'HD　'+(count||'加载中'):
        s.state==='ready'||s.state==='partial'?'HD　'+count:s.state==='offline'?'离线版':'内置模型'
      hud.dataset.codecs=s.codecs.join(',');hud.dataset.fallbacks=String(s.fallbacks)
    }
    hud.title=info+(count?' · 已载入 '+count:'')+failed+deferred+size+formats+fallback
    if(status)status.textContent=hud.title
    if(retry&&!bytesOnly){
      retry.hidden=!s.catalogAction
      retry.textContent=s.catalogAction==='refresh'?'刷新高清清单':'重试高清资源'
    }
  }
  let previous:HdProgress|undefined
  const hd=createHdPack(s=>{
    // Download chunks don't change the scene. A dirty showroom or paused
    // photo otherwise renders all its passes again for every network packet.
    const last=previous
    previous=s
    const sameScene=s.revision!==undefined&&last?.revision===s.revision
    const bytesOnly=last?.state==='loading'&&s.state==='loading'&&
      last.loaded===s.loaded&&last.total===s.total&&last.failed===s.failed&&last.deferred===s.deferred&&
      last.fallbacks===s.fallbacks&&last.totalBytes===s.totalBytes&&last.catalogAction===s.catalogAction&&
      last.codecs.length===s.codecs.length&&last.codecs.every((codec,index)=>codec===s.codecs[index])
    if(bytesOnly){
      if(Math.round(last.bytes*10/1048576)!==Math.round(s.bytes*10/1048576))show(s,true)
      if(s.revision!==undefined&&!sameScene)redraw()
      return
    }
    show(s)
    // A retry, a failed fallback or an updated catalogue can change every
    // line of the HUD while leaving the paused scene completely unchanged.
    if(!sameScene)redraw()
  })
  return {...hd,options(){show(hd.status());document.getElementById('hdRetry')!.onclick=hd.retry}}
}

type RaceCanvas=HTMLCanvasElement&{
  frameStats?:{skipped:number}
  readbackPressure?:boolean
  renderPressure?:boolean
  qualityStats?:()=>ReturnType<RaceQuality['snapshot']>
}

// Borrow the native renderer's once-per-second timestamp sample. WebGL
// and devices without timestamp-query use the submission clock alone.
interface PassTiming {samples:number,lastMs:number,lastAt:number,failure?:string}

// Keep the sampling loop allocation-free. Percentiles and structured data
// are computed only when a profiler asks the race canvas for qualityStats().
class RaceFrameTimes{
  private values=new Float32Array(512)
  private count=0
  skipped=0
  idleSkips=0
  switches=0
  bufferChanges=0
  shadowChanges=0
  reset(){this.count=this.skipped=this.idleSkips=this.switches=this.bufferChanges=this.shadowChanges=0}
  record(ms:number,skipped:number){
    this.values[this.count++%this.values.length]=ms
    this.skipped+=skipped
  }
  snapshot(){
    const times=this.values.slice(0,Math.min(this.count,this.values.length)).sort()
    const percentile=(p:number)=>times[Math.ceil(times.length*p)-1]??0
    return {intervals:this.count,samples:times.length,skipped:this.skipped,idleSkips:this.idleSkips,
      p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:percentile(1),
      switches:this.switches,bufferChanges:this.bufferChanges,shadowChanges:this.shadowChanges}
  }
}

// Only submitted frames count. WebGPU may skip render submissions while the
// simulation keeps stepping, so counting animation callbacks would inflate FPS.
export class RaceQuality {
  private plan=new AdaptiveQuality()
  private previous=-1
  private canvas?:RaceCanvas
  private skipped=0
  private timer?:PassTiming
  private ignoreSamples=0
  private drawStart=-1
  private lastDraw=0
  private stillSince=-1
  private nextIdleDraw=-1
  private readonly times=new RaceFrameTimes()
  private enabled=true
  private appliedPixel=1
  private appliedDetail=1
  private reducedCabin=false
  private shadowSize=2048
  private sun?:DirectionalLight
  private world?:{detailScale:number}
  private full=false
  private grace=0
  private settling=0
  get pixel(){return this.full?1:this.plan.pixelScale}
  get effects(){return this.full?1:this.plan.effectsScale}
  constructor(private preferences:Preferences, private assets:ReturnType<typeof delivery>, private resize:()=>void){
    Object.defineProperty(preferences,'reflectionScale',{value:1,writable:true,configurable:true,enumerable:false})
    Object.defineProperty(preferences,'reducedCabin',{value:false,writable:true,configurable:true,enumerable:false})
  }
  attach(sun:DirectionalLight,world:{detailScale:number},timer?:PassTiming){
    if(this.sun)this.reset()
    this.sun=sun;this.world=world
    this.timer=timer;this.discardMeasurements()
    this.shadowSize=sun.shadow.mapSize.x;this.grace=5;this.settling=0
    this.enabled=!!this.preferences.adaptive
    this.times.reset()
    // The native renderer can replace the original canvas during startup.
    this.canvas=typeof document==='undefined'?undefined:(document.getElementById('render') as RaceCanvas|null)??undefined
    if(this.canvas){
      this.canvas.readbackPressure=false
      this.canvas.renderPressure=false
      this.canvas.qualityStats=()=>this.snapshot()
    }
  }
  // Device recovery replaces the native timer without rebuilding the
  // race world. Keep the current tier, reject completions from the old GPU.
  useTimer(timer?:PassTiming){
    if(timer===this.timer)return
    this.interrupt();this.timer=timer;this.discardMeasurements()
    this.grace=5
  }
  private passMs(now:number){
    const timer=this.timer
    if(!timer||timer.failure||timer.samples<=this.ignoreSamples||!Number.isFinite(timer.lastMs)||timer.lastMs<=0)return 0
    const age=now-timer.lastAt
    return age>=0&&age<1500?timer.lastMs:0
  }
  private discardMeasurements(){
    this.drawStart=-1;this.lastDraw=0
    this.ignoreSamples=this.timer?.samples??0
  }
  snapshot(){
    return {...this.times.snapshot(),adaptive:this.enabled,photo:this.full,
      level:this.full?0:this.plan.qualityLevel,reason:this.plan.lastChange,queuePressure:this.plan.queuePressure,
      renderPressure:this.plan.renderPressure,drawMs:this.plan.drawMs||null,passMs:this.passMs(performance.now())||null,
      pixelScale:this.pixel,effectsScale:this.effects,width:this.canvas?.width,height:this.canvas?.height,
      shadowSize:this.preferences.quality>.8?this.sun?.shadow.mapSize.x:0,
      detailScale:this.appliedDetail,reflectionScale:this.preferences.reflectionScale,reducedCabin:this.preferences.reducedCabin}
  }
  reset(){
    if(this.canvas){delete this.canvas.qualityStats;delete this.canvas.readbackPressure;delete this.canvas.renderPressure}
    this.canvas=undefined;this.previous=-1;this.world=undefined;this.sun=undefined;this.full=false
    this.timer=undefined;this.skipped=0;this.discardMeasurements()
    this.stillSince=this.nextIdleDraw=-1
    if(this.appliedDetail!==1)this.assets.detail(1)
    this.appliedPixel=this.appliedDetail=this.preferences.reflectionScale=1
    this.reducedCabin=this.preferences.reducedCabin=false
    this.plan.reset()
  }
  interrupt(){
    this.stillSince=this.nextIdleDraw=-1
    this.breakSampling()
  }
  private breakSampling(){
    if(this.previous<0)return
    this.previous=-1;this.plan.interrupt();this.discardMeasurements()
    if(this.canvas){this.canvas.readbackPressure=false;this.canvas.renderPressure=false}
  }
  // Called after controls and fixed-step driving, before either renderer.
  // Only the dry, untouched grid may sleep. A quiet redraw keeps pending
  // scene changes visible without teaching the controller an 8 Hz cadence.
  idle(now:number,eligible:boolean):boolean{
    if(!eligible||!this.sun||this.full||!Number.isFinite(now)||now<0||now<this.stillSince){
      if(this.nextIdleDraw>=0)this.breakSampling()
      this.stillSince=this.nextIdleDraw=-1
      return false
    }
    if(this.stillSince<0)this.stillSince=now
    if(now-this.stillSince<1500)return false
    if(now<this.nextIdleDraw){this.times.idleSkips++;return true}
    this.breakSampling()
    this.nextIdleDraw=now+125
    return false
  }
  photo(full:boolean){
    if(this.full===full)return
    this.interrupt();this.full=full
    // The automatic density limit differs in photo mode even at tier zero.
    if(this.sun)this.apply(true)
  }
  frame(now:number){
    if(this.full||!this.sun)return
    const draw=this.lastDraw
    this.drawStart=-1;this.lastDraw=0
    const enabled=!!this.preferences.adaptive
    if(enabled!==this.enabled){
      this.enabled=enabled;this.interrupt();this.plan.reset()
      this.times.reset()
    }
    if(!enabled){
      // Restore immediately, including stale shadow height. Continue timing
      // the manual preset for comparisons without changing any tiers.
      const size=this.sun.shadow.mapSize
      if(this.appliedPixel!==1||this.preferences.reflectionScale!==1||this.world?.detailScale!==1||
        (this.preferences.quality>.8&&(size.x!==this.shadowSize||size.y!==this.shadowSize)))this.apply()
    }
    if(!Number.isFinite(now)||now<0||now<this.previous||this.canvas?.ownerDocument?.hidden){this.interrupt();return}
    // A suspended tab may resume before its pause callback runs. Never pair
    // a pre-suspension draw or native timing with the first resumed frame.
    if(this.previous>=0&&now-this.previous>2000)this.interrupt()
    const skipped=this.canvas?.frameStats?.skipped??0
    const missed=Math.max(0,skipped-this.skipped)
    this.skipped=skipped
    const delta=now-this.previous,first=this.previous<0;this.previous=now
    if(first)this.discardMeasurements()
    if(this.grace>0)this.grace--
    else if(!first&&delta>0){
      this.times.record(delta,missed)
      // Keep reallocations in the profiler. Reject both in-flight timings
      // at the previous resolution, including asynchronous pass samples.
      if(this.settling>0){this.settling--;this.discardMeasurements()}
      else if(this.plan.sample(delta,missed>0,enabled,draw,this.passMs(now),this.canvas?this.canvas.width*this.canvas.height:0)){
        this.times.switches++
        this.apply()
        this.discardMeasurements()
        if(this.timer)this.settling=2
      }
    }
    if(this.canvas){
      if(this.canvas.readbackPressure!==this.plan.queuePressure)this.canvas.readbackPressure=this.plan.queuePressure
      if(this.canvas.renderPressure!==this.plan.renderPressure)this.canvas.renderPressure=this.plan.renderPressure
    }
    // The WebGL animation timestamp can precede physics and input work.
    // Begin after any resize so the paired draw only measures submission.
    this.drawStart=performance.now()
  }
  drawn(now:number){
    const start=this.drawStart
    if(start<0)return
    this.drawStart=-1
    if(Number.isFinite(now)&&now>=start)this.lastDraw=now-start
  }
  private apply(photoChanged=false){
    const detail=this.full?1:this.plan.detailScale
    if(this.appliedDetail!==detail){this.assets.detail(detail);this.appliedDetail=detail}
    if(this.world&&this.world.detailScale!==detail)this.world.detailScale=detail
    this.preferences.reflectionScale=this.full?1:this.plan.reflectionScale
    // A shared rear camera and the low-cost windscreen avoid extra scene
    // passes and a full-frame copy. Delay reallocation through partial recovery.
    if(!this.full)this.reducedCabin=this.preferences.quality>=1.5&&this.plan.qualityLevel>=(this.reducedCabin?3:5)
    this.preferences.reducedCabin=!this.full&&this.reducedCabin
    const shadow=this.sun?.shadow
    if(shadow && this.preferences.quality>.8){
      // Keep one small map alive in the last tier. Native node pipelines bind
      // the depth texture at compile time, disabling shadows would leave stale data.
      const size=Math.min(this.shadowSize,Math.max(256,Math.round(this.shadowSize*(this.full?1:this.plan.shadowScale))))
      if(size!==shadow.mapSize.x||size!==shadow.mapSize.y){
        // Each renderer resizes its own target before the next shadow pass.
        shadow.mapSize.set(size,size);fitSunBias(shadow);shadow.needsUpdate=true
        this.times.shadowChanges++
      }
    }
    if(photoChanged||this.appliedPixel!==this.pixel){
      this.appliedPixel=this.pixel
      const width=this.canvas?.width,height=this.canvas?.height
      this.resize()
      if(width!==this.canvas?.width||height!==this.canvas?.height){
        this.times.bufferChanges++
        this.settling=2
      }
    }
  }
}
