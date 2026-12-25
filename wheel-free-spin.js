// Free hubs obey d|omega|/dt = -decay * |omega| - torque / inertia.
// Integrate until the first stop. Drag and braking remove energy through
// separate paths. Brake work is torque times actual angular displacement.
const decay=.12
function meanDecayCorrection(x){
  if(x<.01)return x*(.5-x*(1/6-x*(1/24-x*(1/120-x/720))))
  return 1+Math.expm1(-x)/x
}
export function airborneSpin(wheel,dt,brake,mass){
  const initial=Number.isFinite(wheel.rotationRate)?wheel.rotationRate:0
  wheel.rotorLoss=0
  wheel.airborneTurn=0
  if(!(dt>0&&Number.isFinite(dt))||!initial)return initial
  const speed=Math.abs(initial),direction=Math.sign(initial)
  const radius=wheel.radius
  const torque=brake>0&&radius>0&&mass>0&&Number.isFinite(brake*radius)&&Number.isFinite(mass*radius*radius)?brake*radius:0
  const decel=torque>0?torque/(mass*radius*radius):0
  const stop=decel>0?Math.log1p(decay*speed/decel)/decay:Infinity
  const active=Math.min(stop,dt),x=decay*active
  const correction=meanDecayCorrection(x)
  const integral=active*(speed*(1-correction)-decel/decay*correction)
  const angle=Math.max(0,Math.min(speed*active,integral))
  wheel.airborneTurn=direction*angle
  wheel.rotorLoss=torque*angle/dt
  if(stop<=dt)return 0
  // Near the stopping point a subtraction of two similar speeds loses
  // precision. Integrate backwards from rest over the tiny remaining time.
  if(stop<dt*1.1)return direction*(decel/decay)*Math.expm1(decay*(stop-dt))
  return direction*Math.max(0,speed+(speed+decel/decay)*Math.expm1(-x))
}

// A stopped hub cannot instantly follow the tread just because the normal
// force has returned. Apply a linear recovery ramp up to the first instant
// where the patch can supply the complete landing impulse. For partial
// service braking or handbrake release the correction lasts the full step.
export function landingTurn(dt,initial,final,capacity,demand,mass,handRelease,result){
  if(result){result.travel=0;result.crossed=false}
  if(!(dt>0&&mass>0&&Number.isFinite(initial)&&Number.isFinite(final)))return 0
  const change=final-initial
  const available=change>0?capacity+demand:capacity-demand
  const duration=handRelease||!(available>0)?dt:Math.min(dt,Math.abs(change)*mass/available)
  const signed=final*dt-.5*duration*change
  if(result){
    // An absolute work integral cannot cancel out the two ramps on either
    // side of zero. Integrate their areas separately, then add any coast.
    result.crossed=initial*final<0
    result.travel=result.crossed ? .5*duration*(initial*initial+final*final)/Math.abs(change)+
      Math.abs(final)*(dt-duration):Math.abs(signed)
  }
  return signed
}


// wheel.brakeHeat is power at this stage of the step. Motor recuperation
// cannot exceed friction work, commanded service braking or road opposition.
export function recoverableBrakeWork(wheel,locked,crossed,rim,rolling,service,brakeSpeed,longitudinal){
  if(locked||crossed||!(rim*rolling>0))return 0
  return Math.min(wheel.brakeHeat,service*brakeSpeed,Math.max(0,-longitudinal*wheel.signedSpeed))
}

// Signed rolling distance until standstill. For constant deceleration the
// mean moving rate is half the initial one. The nonlinear service-slip
// solver supplies the matching integration weight for a rising deficit.
export function serviceLockArc(dt,initial,rolling,remaining,mass,excess,wheel,weight=.5){
  if(wheel)wheel.preLockSeconds=0
  if(!(dt>0&&initial*rolling>0&&remaining>0&&mass>0&&excess>0))return 0
  const duration=Math.min(dt,remaining*mass/excess)
  if(wheel)wheel.preLockSeconds=duration
  return Math.sign(rolling)*Math.min(Math.abs(initial),Math.abs(rolling))*weight*duration
}

// A rolling wheel may be slowing towards lock or recovering after the
// pedal is released. Only integrate in the driving direction. A reversed
// hub is handled by the separate impact and touchdown model.
export function serviceRimMean(initial,final,rolling,fraction=1,weight=.5){
  const sign=Math.sign(rolling),speed=Math.abs(rolling)
  if(!(speed>0&&initial*sign>=0&&final*sign>=0&&initial*sign<=speed&&final*sign<=speed))return null
  return Math.abs(final)+weight*(Math.abs(initial)-Math.abs(final))*Math.max(0,Math.min(1,fraction))
}

// For the normalised response expm1(k*t)/expm1(k*T), the integrated
// weight on the starting speed is 1/(1-exp(-x)) - 1/x with x = k*T.
// Use a series near zero to avoid subtracting two large, similar terms.
export function serviceStartWeight(x){
  if(x<.05)return .5+x*(1/12-x*x*(1/720-x*x/30240))
  return -1/Math.expm1(-x)-1/x
}

// Relative wheel speed is bounded by the *current* hub speed. Carrying a
// larger deficit from a faster step makes a stopped rim keep braking after
// pedal release. The tyre force drops by 16% between rolling and full lock.
// With constant inputs the excess deceleration is affine in the deficit.
// Solve to the first boundary before exponentiating, including at low speed.
export function integrateServiceSlip(wheel,dt,speed,applied,available,mass,rolling){
  const previous=Math.min(speed,Math.max(0,wheel.brakeSlipSpeed||0))
  const slope=.16*available/speed
  const excess=applied-available+slope*previous
  const boundary=excess>0?speed:0
  const gap=boundary-previous
  let toLimit=Infinity
  if(excess){
    const scaled=slope*gap/excess
    toLimit=scaled<1e-8?gap*mass/excess:mass*Math.log1p(scaled)/slope
  }
  const active=Math.min(dt,toLimit),x=slope*active/mass
  let next=previous
  if(dt>=toLimit)next=boundary
  else if(excess){
    const gain=x<1e-6?1+x*(.5+x/6):Math.expm1(x)/x
    next=Math.min(speed,Math.max(0,previous+active*excess/mass*gain))
  }
  wheel.skidWeight=serviceStartWeight(x)
  wheel.skidFraction=dt>0?active/dt:0
  wheel.brakeSlipSpeed=next
  wheel.brakeLocked=next>=speed
  if(wheel.brakeLocked&&!wheel.airborne&&!wheel.handLocked){
    wheel.serviceArc=serviceLockArc(active,wheel.rotationRate*wheel.rollingRadius,rolling,speed-previous,mass,excess,wheel,wheel.skidWeight)
  }
  return next/speed
}
