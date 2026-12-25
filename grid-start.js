export const gridSignalColumns=5
const lampInterval=.65
const minimumHold=.45
const maximumHold=1.85
const epsilon=1e-9
const gridStarts=new WeakMap()
const launchLimit=15
const firstMotion=1/3.6,sixty=60/3.6,hundred=100/3.6
const brakeHeld=.12

export function gridLampCount(sim){
  return gridStarts.get(sim)?.lit??0
}

// Expose only elapsed red-light time. Engine preparation must never reveal
// the sampled release time, nor advance the race clock while stationary.
export function gridElapsed(sim){
  // The start stays registered after lights out for the launch record, but
  // the pre-grid clock ends at release.
  const grid=gridStarts.get(sim)
  return grid&&!grid.released?grid.elapsed:0
}

export function gridLaunchSummary(sim){
  const launch=gridLaunchRecord(sim)
  if(!launch)return ''
  const reaction=launch.kind==='held'?'灯灭时已预踩油门':launch.kind==='response'?
    '灯灭后 '+launch.seconds.toFixed(3)+' 秒首次踩下油门':launch.kind==='interrupted'?
    '油门反应计时中断':'灯灭后 5 秒内未踩下油门'
  const parts=[reaction]
  if(launch.brakeRelease!==undefined)parts.push('灯灭后 '+launch.brakeRelease.toFixed(3)+' 秒松刹车')
  if(launch.to1!==undefined)parts.push('灯灭至 1 km/h 用时 '+launch.to1.toFixed(3)+' 秒')
  if(launch.to60!==undefined)parts.push('灯灭至 60 km/h 用时 '+launch.to60.toFixed(3)+' 秒')
  if(launch.to100!==undefined)parts.push('灯灭至 100 km/h 用时 '+launch.to100.toFixed(3)+' 秒')
  if(launch.spin60!==undefined&&(launch.spin60>=.005||launch.tc60>=.005)){
    parts.push('前 60 km/h 内空转 '+launch.spin60.toFixed(2)+' 秒，牵引力控制介入 '+launch.tc60.toFixed(2)+' 秒')
  }
  return parts.join(' · ')
}

export function gridLaunchRecord(sim){
  const launch=gridStarts.get(sim)?.launch
  if(!launch?.kind)return null
  const record={kind:launch.kind,seconds:launch.seconds}
  for(const key of ['brakeRelease','to1','to60','to100','upshift','upshiftSpeed']){
    if(launch[key]!==undefined)record[key]=launch[key]
  }
  if(launch.to60!==undefined&&launch.gripKnown){record.spin60=launch.spin60;record.tc60=launch.tc60}
  return record
}

// Count time, not wheel-seconds. The absolute floor prevents small wheel
// speed differences at rest from turning into large slip percentages.
function observeGrip(launch,wheels,dt){
  if(!launch.gripKnown)return
  if(wheels?.length!==4){launch.gripKnown=false;return}
  let spin=false,tc=false
  for(let i=0;i<4;i++){
    const wheel=wheels[i]
    if(!Number.isFinite(wheel?.load)){launch.gripKnown=false;return}
    if(wheel.airborne||wheel.load<=0)continue
    const {rimSpeed,hubSpeed,shaftForce,tc:limited}=wheel
    if(!Number.isFinite(rimSpeed)||!Number.isFinite(hubSpeed)||!Number.isFinite(shaftForce)||typeof limited!=='boolean'){
      launch.gripKnown=false
      return
    }
    if(limited&&shaftForce>0)tc=true
    if(shaftForce>0&&rimSpeed-hubSpeed>Math.max(1.5,Math.abs(hubSpeed)*.15))spin=true
  }
  if(spin)launch.spin60+=dt
  if(tc)launch.tc60+=dt
}

// The last lamp has a variable hold. Sample once when the driver arms the
// grid so pause and render cadence cannot alter the chosen release time.
export function gridReleaseAt(sample){
  const fraction=Number.isFinite(sample)?Math.max(0,Math.min(1,sample)):.5
  return (gridSignalColumns-1)*lampInterval+minimumHold+(maximumHold-minimumHold)*fraction
}

// The race and red lights share the fixed-step clock. Loading, tab loss and
// pause consume no countdown time. Time trials still call Drive.tick directly.
export class GridStart {
  constructor(sim,signal=()=>{},random=Math.random){
    this.sim=sim
    this.signal=signal
    this.random=random
    this.elapsed=0
    this.lit=0
    this.releaseAt=Infinity
    this.released=this.armed=false
    gridStarts.set(sim,this)
    const document=globalThis.document,hud=document?.getElementById('hud')
    if(!hud)return
    this.root=document.createElement('div')
    this.root.id='gridStart'
    this.root.setAttribute('role','group')
    this.root.setAttribute('aria-label','等待发车')
    this.lamps=Array.from({length:gridSignalColumns},()=>{
      const lamp=document.createElement('i')
      lamp.setAttribute('aria-hidden','true')
      return this.root.appendChild(lamp)
    })
    this.announcement=document.createElement('div')
    this.announcement.setAttribute('aria-live','assertive')
    this.announcement.setAttribute('aria-atomic','true')
    this.announcement.setAttribute('style','position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0')
    hud.append(this.root,this.announcement)
  }
  step(input,dt){
    const sim=this.sim
    if(!(dt>0)||!Number.isFinite(dt))return this.released
    if(this.released){this.driveStep(input,dt);return true}
    if(!this.armed&&(input.throttle>.08||input.brake>.08)){
      this.armed=true
      this.releaseAt=gridReleaseAt(this.random())
      if(this.announcement)this.announcement.textContent='发车红灯亮起，等待灯灭'
    }
    if(this.armed&&this.elapsed+epsilon>=this.releaseAt){
      sim.releaseGrid()
      this.released=true
      this.launch={elapsed:0,kind:input.throttle>.08?'held':'',serial:sim.resetSerial,
        waitingForBrake:Number.isFinite(input.brake)&&input.brake>brakeHeld,
        gripKnown:true,spin60:0,tc60:0,
        measuring:Number.isFinite(sim.speed)&&Math.abs(sim.speed)<.1}
      this.clearLamps()
      if(this.announcement)this.announcement.textContent='红灯已灭，起步'
      if(sim.settings.sound)this.signal(true)
      this.driveStep(input,dt)
      return true
    }
    sim.holdGrid(dt,input,this.armed)
    if(!this.armed)return false
    const visible=Math.min(gridSignalColumns,1+Math.floor((this.elapsed+epsilon)/lampInterval))
    if(visible>this.lit){
      for(let i=this.lit;i<visible;i++)this.lamps?.[i].classList.add('lit')
      this.lit=visible
      this.root?.setAttribute('aria-label',visible===gridSignalColumns?'发车红灯全亮，等待灯灭':'发车红灯 '+visible+' / '+gridSignalColumns)
      if(visible===gridSignalColumns&&this.announcement)this.announcement.textContent='五盏发车红灯全亮，等待灯灭'
      if(sim.settings.sound)this.signal(false,visible)
    }
    this.elapsed+=dt
    return false
  }
  observeLaunch(input,dt){
    const launch=this.launch
    if(!launch||launch.kind||!(dt>0)||!Number.isFinite(dt))return
    if(launch.elapsed>=5-epsilon){launch.kind='missed';return}
    if(input.throttle>.08){launch.kind='response';launch.seconds=launch.elapsed;return}
  }
  driveStep(input,dt){
    const {sim,launch}=this
    if(!launch||launch.kind&&!launch.measuring){sim.tick(dt,input);return}
    // A throttle press after resetting the car belongs to the recovery.
    // Keep any reaction or milestones already measured on the initial run.
    const interrupted=launch.serial!==sim.resetSerial||sim.reversing||sim.finished||sim.speed<-.5
    if(interrupted){
      if(!launch.kind)launch.kind='interrupted'
      launch.measuring=false
      sim.tick(dt,input)
      return
    }
    this.observeLaunch(input,dt)
    const start=launch.elapsed,before=sim.speed,gear=sim.gear
    sim.tick(dt,input)
    launch.elapsed+=dt
    if(!launch.kind&&launch.elapsed>=5-epsilon)launch.kind='missed'
    if(!launch.kind&&(launch.serial!==sim.resetSerial||sim.reversing||sim.finished||sim.speed<-.5))launch.kind='interrupted'
    if(!launch.measuring)return
    // Measure forward chassis speed, independent of driven-wheel spin. A
    // recovery, reverse manoeuvre or later straight is not a grid launch.
    const after=sim.speed
    if(launch.serial!==sim.resetSerial||sim.reversing||!Number.isFinite(before)||
       !Number.isFinite(after)||Math.min(before,after)<-.5||sim.finished){
      launch.measuring=false
      return
    }
    // Pedal input is sampled at the beginning of the step. Only a brake
    // held at lights out can produce a release observation. A later press
    // into turn one is unrelated to starting reaction.
    if(launch.waitingForBrake){
      if(!Number.isFinite(input.brake)||input.brake<0)launch.waitingForBrake=false
      else if(input.brake<=brakeHeld){launch.brakeRelease=start;launch.waitingForBrake=false}
    }
    const underSixty=launch.to60===undefined
    if(after>before){
      // Estimate threshold crossings within the fixed step. Keep the time
      // from lights out, including driver reaction and clutch engagement.
      if(launch.to1===undefined&&before<firstMotion&&after>=firstMotion){
        const time=start+dt*(firstMotion-before)/(after-before)
        if(time<=launchLimit+epsilon)launch.to1=time
      }
      if(launch.to60===undefined&&before<sixty&&after>=sixty){
        const time=start+dt*(sixty-before)/(after-before)
        if(time<=launchLimit+epsilon)launch.to60=time
      }
      if(before<hundred&&after>=hundred){
        const time=start+dt*(hundred-before)/(after-before)
        if(time<=launchLimit+epsilon)launch.to100=time
      }
    }
    // Use the observed forward-gear change, independent of rejected
    // paddle requests and unstepped CVT ratios. Do not infer an earlier
    // shift if 100 km/h was already crossed inside this step.
    if(launch.upshift===undefined&&!sim.setup?.variator&&Number.isSafeInteger(gear)&&gear>0&&
       Number.isSafeInteger(sim.gear)&&sim.gear>gear&&after>=firstMotion&&
       launch.elapsed<=Math.min(launchLimit,launch.to100??launchLimit)+epsilon){
      launch.upshift=launch.elapsed
      launch.upshiftSpeed=after*3.6
    }
    if(underSixty)observeGrip(launch,sim.wheels,Math.min(dt,(launch.to60??launch.elapsed)-start))
    if(launch.to100!==undefined||launch.elapsed>=launchLimit-epsilon||launch.kind==='missed')launch.measuring=false
  }
  clearLamps(){
    this.lit=0
    this.root?.remove()
    this.root=null
    this.lamps=null
  }
  dispose(){
    if(gridStarts.get(this.sim)===this)gridStarts.delete(this.sim)
    this.clearLamps()
    this.announcement?.remove();this.announcement=null
  }
}
