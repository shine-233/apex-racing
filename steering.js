const travel={F:360,P:480,G:540,R:540,C:720,H:720,S:810,D:900,E:900,U:900,B:900,X:900}
const special={11:720,23:360,24:360,26:1044,37:756,42:720,43:720,50:360}

export function steeringTravel(car){
  return special[car.id]??travel[car.type]??900
}

// Optional measured voltages, represented as raw Gamepad axis values. The
// first three knots are 25/50/75% towards the negative end, the next three
// towards the positive end. Physical left/right inversion is independent.
export function validSteeringPoints(profile,points){
  if(!Array.isArray(points)||points.length!==6||!profile.steer||profile.steer==='-')return false
  let used=false
  for(const direction of [-1,1]){
    const end=direction<0?profile.steerLow:profile.steerHigh
    const span=(end-profile.center)*direction
    if(!(span>0))return false
    let previous=0,previousQuarter=0
    for(let quarter=1;quarter<=4;quarter++){
      const raw=quarter===4?end:points[(direction<0?0:3)+quarter-1]
      if(raw===null)continue
      if(!Number.isFinite(raw)||raw< -1||raw>1)return false
      const offset=(raw-profile.center)*direction
      // Do not amplify small ADC changes more than 4x the uncorrected gain.
      if(offset-previous+1e-10<span*(quarter-previousQuarter)/16)return false
      previous=offset;previousQuarter=quarter
      if(quarter!==4)used=true
    }
  }
  return used
}

// Forward and inverse interpolation share the very same segment boundaries.
// Reversing this map also locates exact float32 deadzone and soft-stop edges.
function interpolateAxis(profile,value,reverse){
  const low=value<(reverse?0:profile.center)
  const end=low?profile.steerLow:profile.steerHigh
  const direction=low?-1:1
  let start=profile.center,prior=0
  for(let quarter=1;quarter<=4;quarter++){
    const raw=quarter===4?end:profile.steerPoints[(low?0:3)+quarter-1]
    if(raw===null)continue
    const fraction=direction*quarter/4
    if(quarter===4||direction*(value-(reverse?fraction:raw))<=0){
      if(reverse)return start+(value-prior)/(fraction-prior)*(raw-start)
      return prior+(value-start)/(raw-start)*(fraction-prior)
    }
    start=raw;prior=fraction
  }
}
export function steeringFraction(profile,raw){
  if(profile.steerPoints)return interpolateAxis(profile,raw,false)
  const span=raw<profile.center?profile.center-profile.steerLow:profile.steerHigh-profile.center
  return (raw-profile.center)/Math.max(0.1-1e-7,span)
}
export function steeringSensor(profile,fraction){
  if(profile.steerPoints)return interpolateAxis(profile,fraction,true)
  const end=fraction<0?profile.steerLow:profile.steerHigh
  return profile.center+(end-profile.center)*Math.abs(fraction)
}

// Track the approach in corrected travel, before steering deadzone and expo.
// A new side must be established after a reversal, dropout or sampling gap.
export function trackSteeringApproach(state,offset,now){
  if(!Number.isFinite(offset)||!Number.isFinite(now)||now<state.last||now-state.last>250){
    state.direction=0;state.hold=undefined;state.last=undefined
    if(!Number.isFinite(offset)||!Number.isFinite(now))return false
  }
  state.last=now
  if(Math.abs(offset)>=0.125){
    state.direction=Math.sign(offset);state.nearest=Math.abs(offset);state.hold=undefined
    return false
  }
  if(!state.direction)return false
  const distance=state.direction*offset
  if(distance>state.nearest+0.025){state.direction=0;state.hold=undefined;return false}
  state.nearest=Math.min(state.nearest,distance)
  if(Math.abs(offset)>0.1){state.hold=undefined;return false}
  if(state.hold===undefined||Math.max(offset,state.high)-Math.min(offset,state.low)>0.025){
    state.hold=now;state.low=offset;state.high=offset
  }
  state.low=Math.min(state.low,offset);state.high=Math.max(state.high,offset)
  return now-state.hold>=500
}
// Recording, diagnostic export and replay share the same acceptance limits.
export function steeringReturnSample(profile,target,sample){
  if(![-0.75,-0.5,-0.25,0,0.25,0.5,0.75].includes(target)||!profile.steer||profile.steer==='-'||!sample)return null
  const {low,mean,high}=sample
  if(![low,mean,high].every(Number.isFinite)||low< -1||low>mean||mean>high||high>1||high-low>0.020001)return null
  const inversion=profile.steer[0]==='i'?-1:1
  const fraction=raw=>steeringFraction(profile,raw)*inversion
  const position=fraction(mean),a=fraction(low),b=fraction(high)
  const minimum=Math.min(a,b),maximum=Math.max(a,b)
  if(!Number.isFinite(position)||!Number.isFinite(minimum)||!Number.isFinite(maximum)||
      minimum<target-.100001||maximum>target+.100001||maximum-minimum>.025001)return null
  return {low,mean,high,position,minimum,maximum}
}
export function steeringReturnSummary(profile,record){
  const {target,left,right}=record??{}
  const a=steeringReturnSample(profile,target,left),b=steeringReturnSample(profile,target,right)
  if(!a||!b)return null
  const difference=Math.abs(a.position-b.position)
  const overlap=a.minimum<=b.maximum&&b.minimum<=a.maximum
  return {target,left:a,right:b,difference,overlap,degrees:profile.wheelTravel?difference*profile.wheelTravel/2:null}
}
export function describeSteeringReturn(result){
  const mark=result.target===0?'中点':(result.target<0?'左':'右')+Math.abs(result.target)*100+'% 刻度'
  const angle=result.degrees===null?'':`，按实体行程折算为 ${result.degrees.toFixed(2)}°`
  const note=result.overlap?'两次静置读数范围重叠。':'两次静置读数范围未重叠。请重复测量，核对刻度、连杆间隙和传感器固定情况。'
  return `${mark}从左、右两侧靠近的原始均值为 ${result.left.mean.toFixed(5)}、${result.right.mean.toFixed(5)}，往返差为单侧行程的 ${(100*result.difference).toFixed(2)}%${angle}。${note}`
}

// Optional smoothing for small in-corner voltage changes. Keep full lock,
// handover and assists on the original signal. Each sample can trail the
// command by at most the selected band, with no permanent positional offset.
export function dampSteering(state,target,time,band){
  const gap=time-state.time,prior=state.value,delta=target-prior
  const magnitude=Math.abs(target)
  let value=target
  if(band>0&&gap>0&&gap<=250&&prior*target>0&&magnitude>0.1&&magnitude<0.94&&Math.abs(prior)>0.1&&Math.abs(prior)<0.94){
    const ratio=Math.abs(delta)/band
    if(ratio<2){
      const tail=Math.min(1,2-ratio)
      value=target-delta*tail*Math.exp(-gap/32)
    }
  }
  state.value=value;state.time=time
  return value
}
export function dampingTrace(targets,times,band){
  const state={},trace=[]
  let adjusted=0,peak=0,sum=0,count=0
  for(const [index,target] of targets.entries()){
    const time=times[index]
    if(!Number.isFinite(target)||!Number.isFinite(time)){
      trace.push(null);state.value=state.time=undefined;continue
    }
    const value=dampSteering(state,target,time,band)
    trace.push(value)
    const error=Math.abs(value-target)
    if(error>1e-7)adjusted++
    peak=Math.max(peak,error);sum+=error*error;count++
  }
  return {trace,summary:{source:'simulation',band,samples:count,adjusted,peak,rms:count?Math.sqrt(sum/count):null}}
}
export function describeDamping(summary){
  return `转向中段抑抖范围 ${(100*summary.band).toFixed(1)}%，最近 ${summary.samples} 次有效采样中有 ${summary.adjusted} 次指令经过平滑，最大调整为单侧转角的 ${(100*summary.peak).toFixed(2)}%。轻微修正会稍晚跟上。`
}

// A held pot oscillates across the middle of a narrow interval. Ignore a
// gradual steering movement and isolated spikes. Human motion can reproduce
// the pattern, so only offer a reversible trial when the driver confirms it.
export function dampingReference(targets,times){
  const n=targets.length,spanMs=times[n-1]-times[0]
  if(n<24||times.length!==n||!(spanMs>=1500&&spanMs<=2000))return null
  let minimum=1,maximum=-1
  for(let i=0;i<n;i++){
    const target=targets[i],gap=times[i]-times[i-1]
    if(!Number.isFinite(target)||Math.abs(target)<0.25||Math.abs(target)>0.9||!Number.isFinite(times[i])||i&&!(gap>0&&gap<=150))return null
    minimum=Math.min(minimum,target);maximum=Math.max(maximum,target)
  }
  const spread=maximum-minimum
  if(spread<0.001-1e-7||spread>0.02+1e-7)return null
  const band=Math.min(0.02,Math.ceil((spread-1e-7)*1000)/1000)
  const low=minimum+0.25*spread,high=maximum-0.25*spread
  let side=0,crossings=0,first=0,last=0,early=0,late=0
  for(let i=0;i<n;i++){
    const target=targets[i]
    if(times[i]-times[0]<=spanMs/3){first+=target;early++}
    if(times[n-1]-times[i]<=spanMs/3){last+=target;late++}
    const current=target>=high?1:target<=low?-1:0
    if(!current)continue
    if(side&&side!==current)crossings++
    side=current
  }
  if(crossings<6||early<4||late<4||Math.abs(first/early-last/late)>spread*0.25)return null
  return {minimum,maximum,spread,crossings,band,samples:n,spanMs}
}
export function describeDampingReference(reference){
  return `转向指令在单侧转角的 ${(100*reference.spread).toFixed(2)}% 范围内反复变化。如果一直保持相同转角，可尝试 ${(100*reference.band).toFixed(1)}% 的中段抑抖。手部动作也会造成这种波动。`
}

export function rearSteerRatio(car,speed){
  if(!car.rearSteer)return 0
  const [low,high]=car.rearSteer
  const start=car.id===29?50:30
  const end=car.id===45?140:80
  const fraction=Math.max(0,Math.min(1,(Math.abs(speed)*3.6-start)/(end-start)))
  return low+(high-low)*fraction*fraction*(3-2*fraction)
}

export function rearTangent(car,front,ratio){
  if(!car.rearLock||!front)return front*ratio
  const limit=Math.tan(car.rearLock)
  const span=car.wheels[1][0]/(2*car.base)
  const maximum=limit*(1-span*Math.abs(front))/(1-span*limit*Math.sign(ratio))
  return Math.sign(front*ratio)*Math.min(Math.abs(front*ratio),maximum)
}

export function frontTangent(car,curve,ratio){
  const turn=curve*car.base
  const front=turn/(1-ratio)
  if(!car.rearLock||!ratio)return front
  const inner=Math.max(0,1-Math.abs(curve)*car.wheels[1][0]/2)
  const maximum=Math.tan(car.rearLock)*inner
  return Math.abs(front*ratio)<=maximum?front:turn+Math.sign(front*ratio)*maximum
}

export function steeringLock(car){
  if(car.turnRadius){
    if(car.rearLock){
      const slope=Math.tan(car.rearLock)
      const length=car.base+slope*(car.wheels[0][0]+car.wheels[1][0])/2
      const outside=(slope*length+Math.sqrt((1+slope*slope)*car.turnRadius**2-length*length))/(1+slope*slope)
      return Math.atan2(length-slope*outside,outside-car.wheels[0][0]/2)
    }
    const effectiveBase=car.base/(1-rearSteerRatio(car,0))
    const centre=Math.sqrt(car.turnRadius**2-effectiveBase**2)-car.wheels[0][0]/2
    return Math.atan2(effectiveBase,centre)
  }
  return car.type==='F'?0.513:car.type==='R'?0.621:0.57
}

export function steeringAngle(car,steer){
  const fraction=Math.max(-1,Math.min(1,steer/steeringLock(car)))
  return -fraction*steeringTravel(car)*Math.PI/360
}

// A physical wheel already has mass and damping. Bypass stick smoothing on
// request, keeping a slew limit for coarse HID reports and device handovers.
// 1,080 degrees/s is a tuning cap on *handwheel* velocity. The original road
// wheel cap remains in place even on very short ratio formula steering racks.
export function followHandwheel(current,target,dt,ratio){
  if(!Number.isFinite(current))current=0
  if(!Number.isFinite(target))return current
  if(!(Number.isFinite(dt)&&dt>0))return current
  if(!(Number.isFinite(ratio)&&ratio>0))return target
  const travel=dt*Math.min(2.65,6*Math.PI/ratio)
  const gap=target-current
  return Math.abs(gap)<=travel?target:current+Math.sign(gap)*travel
}

// Optional diagnostics integrate squared error over actual time. Sampling the
// residual at the end of each interval would undercount short corrections on
// slower displays and whenever a fast wheel reaches its target in one frame.
function integrateError(stats,error,dt,rate,gain){
  const ramp=Math.min(dt,Math.max(0,error/rate-1/gain))
  const remaining=Math.max(0,error-rate*ramp)
  stats.sum+=ramp*(error*error+error*remaining+remaining*remaining)/3
  if(dt>ramp&&Number.isFinite(gain))stats.sum+=remaining*remaining*(-Math.expm1(-2*gain*(dt-ramp)))/(2*gain)
}

export function steeringResponse(current,target,dt,rate,gainScale,stats){
  if(current*target<0){
    const returnGain=16*gainScale
    const remaining=Math.abs(target)
    const distance=Math.abs(current)
    const linear=Math.min(distance,Math.max(0,distance+remaining-rate/returnGain))
    const centerTime=linear/rate+Math.log1p((distance-linear)/remaining)/returnGain
    if(dt>=centerTime){
      if(stats)integrateError(stats,distance+remaining,centerTime,rate,returnGain)
      current=0
      dt-=centerTime
    }
  }
  const returning=Math.abs(target)<Math.abs(current)||target*current<0
  const gain=(returning?16:11)*gainScale
  const error=Math.abs(target-current)
  if(stats)integrateError(stats,error,dt,rate,gain)
  const linear=Math.max(0,error-rate/gain)
  if(linear>=rate*dt)return current+Math.sign(target-current)*rate*dt
  return target+(current-target>0?1:-1)*(error-linear)*Math.exp(-gain*(dt-linear/rate))
}

// Time from a given error to the edge of the fine-control band. Negative
// times correspond to errors already inside the band. The velocity is
// min(rate, gain * (error + max(0,error-band))). Both joins are continuous.
function stickTime(error,rate,gain,band){
  if(error<=band)return Math.log(error/band)/gain
  const cap=(rate/gain+band)/2
  return Math.max(0,error-cap)/rate+Math.log((2*Math.min(error,cap)-band)/band)/(2*gain)
}

// Preserve the stock response to a tiny movement, but increase the gain for
// deliberate commands. Integrate the two exponential regions and the rate
// limit exactly, including center crossings within one fixed physics step.
export function stickResponse(current,target,dt,rate,gainScale,lock){
  if(!Number.isFinite(current))current=0
  if(!Number.isFinite(target))return current
  if(!(Number.isFinite(dt)&&dt>0))return current
  if(!(Number.isFinite(rate)&&rate>0&&Number.isFinite(gainScale)&&gainScale>0&&Number.isFinite(lock)&&lock>0))return target
  if(current===target||dt<=0)return current
  const band=Math.min(0.02*lock,rate/(20*gainScale))
  if(!(band>0))return steeringResponse(current,target,dt,rate,gainScale)
  if(current*target<0){
    const gain=16*gainScale
    const center=stickTime(Math.abs(target-current),rate,gain,band)-stickTime(Math.abs(target),rate,gain,band)
    if(dt>=center){current=0;dt-=center}
  }
  const gain=(Math.abs(target)<Math.abs(current)||target*current<0?16:11)*gainScale
  const gap=target-current,error=Math.abs(gap)
  if(error<=band)return target-gap*Math.exp(-gain*dt)
  const cap=(rate/gain+band)/2
  if(error>=cap+rate*dt)return current+Math.sign(gap)*rate*dt
  const remaining=stickTime(error,rate,gain,band)-dt
  const distance=remaining<=0?band*Math.exp(gain*remaining):band*(1+Math.exp(2*gain*remaining))/2
  return target-Math.sign(gap)*distance
}

// The preceding physics step supplies relaxed slip in wheel coordinates.
// Gain only follows an intentional input against rear-axle breakaway.
function rampGain(value,start,width){
  const t=Math.max(0,Math.min(1,(value-start)/width))
  return t*t*(3-2*t)
}
function loadedSlip(wheels,index){
  const a=wheels[index],b=wheels[index+1]
  if(!a||!b||!(a.load>0&&b.load>0)||a.airborne||b.airborne||a.brakeLocked||b.brakeLocked||a.handLocked||b.handLocked)return NaN
  return (a.slipAngle*a.load+b.slipAngle*b.load)/(a.load+b.load)
}
export function counterSteerGain(sim,target,lock){
  const {steer,yawRate,speed,wheels}=sim
  if(!sim.started||sim.finished||sim.reversing||sim.reverseCoast||sim.handTravel>0.03||sim.impact>0||!wheels||
    !(speed>8&&lock>0&&Math.abs(target)>0.08*lock&&target*yawRate<0&&Math.abs(yawRate)>0.12&&target*(target-steer)>0))return 1
  const command=Math.abs(target)/lock,correction=Math.abs(target-steer)/lock
  if(!(correction>0.02&&Number.isFinite(speed+yawRate+command+correction)))return 1
  const rear=loadedSlip(wheels,2)*Math.sign(target)
  if(!(rear>0.075))return 1
  const imbalance=rear-Math.abs(loadedSlip(wheels,0))
  if(!(imbalance>0.015&&Number.isFinite(imbalance)))return 1
  return 1+0.30*rampGain(speed,8,12)*rampGain(Math.abs(yawRate),0.12,0.28)*
    rampGain(command,0.08,0.22)*rampGain(correction,0.02,0.12)*
    rampGain(rear,0.075,0.08)*rampGain(imbalance,0.015,0.065)
}

// Reproducible reference at rest. Compare the very same half-scale command
// after calibration. This is independent of hardware, FPS and axis sampling.
export function stickReference(car){
  const lock=steeringLock(car),target=0.5*lock,hz=120
  function reach(fast){
    let angle=0
    for(let count=1;count<=hz;count++){
      angle=fast?stickResponse(angle,target,1/hz,2.65,1,lock):steeringResponse(angle,target,1/hz,2.65,1)
      if(angle>=target*0.9)return count
    }
    return null
  }
  return {source:'simulation',speed:0,target:0.5,reached:0.9,hz,smoothSteps:reach(false),fastSteps:reach(true)}
}

export function describeStickReference(reference){
  if(!reference?.smoothSteps||!reference.fastSteps)return ''
  const ms=steps=>Math.round(1000*steps/reference.hz)
  return `静止时，转向指令从回正变为 50%，达到目标转角的 90% 预计需平滑 ${ms(reference.smoothSteps)} 毫秒、快速 ${ms(reference.fastSteps)} 毫秒。只计算游戏内转向，不含设备和显示延迟。`
}

// Replay the sampled wheel in the garage. Integrating the previous command
// over the time until the next observation avoids anticipating an input.
export function rackReplay(car,degrees,times,fast,maxGapMs=250){
  const travel=steeringTravel(car),lock=steeringLock(car)
  const ratio=travel*Math.PI/(360*lock),scale=lock*2/travel
  const trace=[],stats={sum:0}
  let angle,previous,peak=0,elapsed=0,steps=0,limited=0,seeded=false
  for(let i=0;i<degrees.length;i++){
    const target=degrees[i],gap=times[i]-times[i-1]
    if(!Number.isFinite(target)||!Number.isFinite(times[i])){
      angle=undefined
      trace.push(null)
      continue
    }
    // A duplicate timestamp holds a rack that has already moved, but a
    // re-seeded rack has not integrated any time yet and takes the latest
    // sample at that instant.
    if(angle===undefined||!(gap>=0&&gap<=maxGapMs)||gap===0&&seeded){angle=target*scale;seeded=true}
    else if(gap>0){
      seeded=false
      const error=Math.abs(angle-previous),dt=gap/1000
      peak=Math.max(peak,error/scale)
      if(fast){
        const rate=Math.min(2.65,6*Math.PI/ratio)
        integrateError(stats,error,dt,rate,Infinity)
        if(error>rate*dt+1e-12)limited++
        angle=followHandwheel(angle,previous,dt,ratio)
      }else angle=steeringResponse(angle,previous,dt,2.65,1,stats)
      elapsed+=gap
      steps++
    }
    previous=target*scale
    trace.push(angle/scale)
  }
  return {trace,rmsDegrees:elapsed?Math.sqrt(stats.sum*1000/elapsed)/scale:null,peakDegrees:elapsed?peak:null,steps,elapsedMs:elapsed,limited:fast?limited:null}
}

// Use identical samples for the garage and the standalone diagnostic tool.
// Keep only the active path for the graph. The other mode is summarized.
export function compareRackResponse(car,degrees,times,fast,maxGapMs=250){
  const smooth=rackReplay(car,degrees,times,false,maxGapMs)
  const direct=rackReplay(car,degrees,times,true,maxGapMs)
  return {model:fast?direct:smooth,comparison:{source:'simulation',smoothRmsDegrees:smooth.rmsDegrees,
    fastRmsDegrees:direct.rmsDegrees,fastLimited:direct.limited}}
}
