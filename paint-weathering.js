import {Vector4} from 'three'

// One history per race, independent of how many cameras, rigs or warm-up
// renders are using it. Materials keep copies, never a reference to the sim.
const histories=new WeakMap()
const unit=x=>Math.max(0,Math.min(1,x||0))
const vector=()=>new Vector4(0,0,0,0)
export function createPaintDeposits(){
  return {earth:vector(),dust:vector(),rubber:vector(),size:new Vector4(1.34,.95,.33,.34)}
}

// Analytic integration of pickup*(1-coverage) - wash*coverage. Both rates
// are in reciprocal seconds. Constant input gives identical results at any FPS.
function settle(channel,index,pickup,wash,dt){
  const rate=pickup+wash
  if(rate<=0)return
  const old=channel.getComponent(index)
  channel.setComponent(index,old+(pickup/rate-old)*-Math.expm1(-rate*dt))
}

// Tyre rotation can stop in a lock-up, but the contact patch still displaces
// water. Match the hub velocity used by wetGrip, including a sideways slide.
function contactSpeed(sim,wheel){
  const yaw=sim.yawRate||0
  const along=(sim.speed||0)-yaw*(wheel.offset||0)
  const across=(sim.lat||0)+yaw*(wheel.arm||0)
  return across?Math.sqrt(along*along+across*across):Math.abs(along)
}

function advance(state,sim,wet){
  const dt=sim.clock-state.clock
  if(!(dt>0))return
  state.clock=sim.clock
  const raining=sim.settings?.wet
  const rain=raining?(wet.views?unit(wet.mist?.value??wet.value):1):0
  const city=sim.path?.track?.city
  for(const wheel of sim.wheels){
    const index=(wheel.front?0:2)+(wheel.side>0?1:0)
    const load=wheel.airborne?0:unit(wheel.load/Math.max(1,wheel.staticLoad||1))
    const speed=contactSpeed(sim,wheel)
    const travel=speed*load
    if(!travel&&!rain)continue
    const loose=city?0:unit(wheel.looseShare||wheel.gravelShare||(wheel.road==='grass'?1:0))
    const soil=Math.max(loose,unit(wheel.dirt)*.63)
    const spray=raining?unit(wheel.water/1.2):0
    const wash=.037*rain+(.0037*spray+.0012*rain)*travel
    const wear=unit((wheel.tyreHeat||0)/15600)
    const pads=unit(wheel.brakeDust)
    // A wet road carries a fine mineral suspension even with clean tyres.
    // Scale the intercepted flux by tread width and the fraction thrown up
    // high enough to reach the arch. Road water and falling rain are separate
    // inputs, so shelter alone neither creates nor erases a wheel plume.
    let fines=0
    if(spray&&travel){
      const width=Math.min(1.42,Math.max(.6,(wheel.treadWidth||wheel.tyreWidth||.27)/.27))
      const lift=speed*speed/(speed*speed+169)
      fines=.00152*spray*width*lift*(1-soil)
    }
    // Mud sticks to the tread on loose ground where the paved-road water
    // model reads zero. It also resists runoff better than dilute road film.
    const pickup=soil*(.013+.009*Math.max(spray,rain*loose))+fines
    settle(state.earth,index,travel*pickup,wash*(1-.68*soil)+travel*.00023,dt)
    settle(state.dust,index,travel*(.000046+.0014*pads)*(1-.8*spray),wash*1.28+travel*.00017,dt)
    settle(state.rubber,index,travel*(.000018+.0031*wear*wear)*(1-loose)*(1-.69*spray),wash*.18+travel*.00007,dt)
  }
}

export function updateRaceFinish(rig,sim){
  if(!rig?.finish)return
  if(sim&&(!Number.isFinite(sim.clock)||!sim.wheels?.length))return
  let state,previous
  for(const surface of rig.finish){
    const finish=surface?.vehicleFinish
    const output=finish?.coating&&finish.wet?.deposits
    if(!output||output===previous)continue
    previous=output
    if(!sim){
      output.earth.setScalar(0);output.dust.setScalar(0);output.rubber.setScalar(0)
      continue
    }
    if(!state){
      state=histories.get(sim)
      if(!state||sim.clock<state.clock){
        state=createPaintDeposits()
        state.clock=sim.clock
        state.size.set((sim.car?.base||2.68)*.5,(sim.car?.width||1.9)*.5,sim.wheels[0]?.radius||.33,sim.wheels[2]?.radius||.34)
        histories.set(sim,state)
      }
      advance(state,sim,finish.wet)
    }
    // Independent paint batches (e.g. a wing with its own uniforms) still
    // need the same history. Only advance once per rig and simulation time.
    output.earth.copy(state.earth);output.dust.copy(state.dust)
    output.rubber.copy(state.rubber);output.size.copy(state.size)
  }
}
