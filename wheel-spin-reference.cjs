const assert=require('node:assert/strict')

// Independent free-wheel energy balance. Integrate the viscous loss with
// three-point Gauss quadrature up to the stop, then subtract it from the
// measured change in kinetic energy. No production spin helpers are used.
module.exports=function checkFreeWheel(wheel,initial,dt,force){
  const inertia=(wheel.staticLoad/9.81*0.046+6)*wheel.radius**2
  const decay=0.12,alpha=force*wheel.radius/inertia,speed=Math.abs(initial)
  const active=alpha>0?Math.min(dt,Math.log1p(speed*decay/alpha)/decay):dt
  const omega=t=>speed*Math.exp(-decay*t)+alpha*Math.expm1(-decay*t)/decay
  const mid=active/2,offset=mid*Math.sqrt(3/5)
  const a=omega(mid-offset),b=omega(mid),c=omega(mid+offset)
  const angle=active*(5*a+8*b+5*c)/18
  const drag=inertia*decay*active*(5*a*a+8*b*b+5*c*c)/18
  const loss=0.5*inertia*(speed**2-wheel.rotationRate**2)
  assert(Math.abs(wheel.rotationRate-Math.sign(initial)*omega(active))<1e-8)
  assert(Math.abs(wheel.airborneTurn-Math.sign(initial)*angle)<1e-8)
  assert(Math.abs(loss-drag-wheel.brakeHeat*dt)<1e-8)
  assert(Math.abs(force*wheel.radius*angle-wheel.brakeHeat*dt)<1e-8)
  assert(!wheel.recoveryForce)
}
