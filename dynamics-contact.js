// Dynamic tyre corrections, in the contact patch's frame. No display-frame
// clock, transient allocations or wheel-order dependency in the solver.
const saturate=x=>x<=0?0:x>=1?1:x

// Estimated, dimensionless camber stiffness per radian of wheel inclination.
// Peak cornering capacity already contains the effect of compound, load,
// pressure, temperature, water and rubber coverage. Only adjust the ability
// to generate *camber* thrust as tread support and carcass stiffness fall.
function camberStiffness(wheel,nominal){
  if(!(wheel.load>0&&wheel.capacity>0))return 0
  return nominal*(1-0.64*wheel.pressureLoss)*(1-wheel.hydro)*(1-0.78*wheel.looseShare)
}

function relaxCamber(wheel,stiffness,common,speed,dt){
  wheel.camberThrust=0
  if(!stiffness||speed<1e-4){wheel.camberDemand=0;return}
  // Positive camber points away from the vehicle. Negative camber on the
  // outside wheel in a bend therefore pushes towards the inside of the turn.
  const dynamic=stiffness*wheel.side*(wheel.camber-wheel.staticCamber)
  const target=common+dynamic
  const span=Math.max(0.06,0.8*wheel.contactLength+0.5*wheel.treadWidth)
  const mix=-Math.expm1(-dt*Math.max(12,speed/span))
  const previous=wheel.camberDemand??0
  wheel.camberDemand=previous+(target-previous)*mix
}

export function advanceCamber(setup,wheels,speed,dt){
  // The zero-slip response of a matched pair is already included in the
  // straight-line calibration. Remove only the equal and opposite preload.
  // Distribute the *net* static-angle thrust in proportion to capacity so
  // differing wheel loads, a puncture or one lifted wheel retain their pull.
  speed=Math.abs(speed)
  const rolling=speed*speed/(speed*speed+16)
  const stiffness=(setup.formula?0.91:setup.competition?0.83:0.72)*rolling
  for(let i=0;i<4;i+=2){
    const left=wheels[i],right=wheels[i+1]
    const a=camberStiffness(left,stiffness),b=camberStiffness(right,stiffness)
    const capacity=left.capacity+right.capacity
    const common=capacity>0?(b*right.capacity*right.staticCamber-a*left.capacity*left.staticCamber)/capacity:0
    relaxCamber(left,a,common,speed,dt)
    relaxCamber(right,b,common,speed,dt)
  }
}

// Water depth remains instantaneous for spray, surface rendering and brake
// cooling. Hydrodynamic support builds as a wedge forms under the footprint
// and falls as the grooves and the edges discharge it. The two response
// lengths (in metres) are estimates, not measured aquaplaning thresholds.
// No dt means a stateless spatial sample for preview/inspection callers.
export function advanceWaterLift(wheel,target,speed,wear,dt){
  wheel.hydroTarget=target
  if(dt===undefined)return target
  const previous=wheel.hydro??0
  if(!wheel.load||speed<=1)return 0
  if(!(dt>0)||previous===target)return previous
  const length=Number.isFinite(wheel.contactLength)?Math.max(0.04,wheel.contactLength):.15
  const width=Number.isFinite(wheel.treadWidth)&&wheel.treadWidth>0?wheel.treadWidth:.27
  let distance
  if(target>previous){
    distance=0.78*length+0.62*width
  }else{
    // A sliding tread renews less of the groove volume on each pass. Use
    // the last completed brake step, including partial service skids, so
    // reverse braking is symmetric and powered wheelspin cannot add lift.
    // Estimate up to one extra contact length to clear a locked patch.
    const skid=wheel.handLocked||wheel.brakeLocked?1:saturate((wheel.brakeSlipSpeed??0)/speed)
    distance=((1.35+skid)*length+1.16*width)*(1+0.63*saturate(wear)+0.42*(Number.isFinite(wheel.pressureLoss)?saturate(wheel.pressureLoss):0))
  }
  const mix=-Math.expm1(-dt*Math.max(18,speed/distance))
  const next=previous+(target-previous)*mix
  return next<1e-8&&target===0?0:next
}
