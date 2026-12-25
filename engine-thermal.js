import {radiatorAirSpeed} from './race-cooling-air.js'

const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value))
const smooth=value=>value*value*(3-2*value)

export function advanceEngineCooling(sim,dt,load){
  const {car,settings,setup}=sim
  if(settings?.engineThermalSimulation!==true||!car.cyl)return 1
  const ambient=setup.roadTemperature??25
  const state=sim.engineThermal??={temperature:Math.max(87,ambient),powerScale:1,fan:0}
  if(!Number.isFinite(dt)||dt<=0)return state.powerScale

  const density=clamp(setup.densityRatio??1,0.3,1.3)
  const airSpeed=radiatorAirSpeed(sim)*Math.sqrt(1-0.28*clamp(sim.draft??0))
  const roadAir=0.00019*airSpeed*density
  const capacity=0.42 // kJ/K per rated kW
  const engineRunning=!sim.fuel?.stalled
  for(let remaining=dt;remaining>0;){
    const step=Math.min(remaining,0.1)
    remaining-=step
    const temperature=state.temperature
    const thermostat=smooth(clamp((temperature-82)/10))
    const fan=smooth(clamp((temperature-92)/12))
    const powerScale=1-0.62*smooth(clamp((temperature-108)/21))
    const heat=engineRunning?0.014+0.30*clamp(load)*powerScale:0
    const cooling=0.00021+thermostat*(0.00086+0.00184*fan*density+roadAir)
    const delta=temperature-ambient
    const response=-Math.expm1(-cooling*step/capacity)
    state.temperature=temperature+(heat/cooling-delta)*response
  }
  state.powerScale=1-0.62*smooth(clamp((state.temperature-108)/21))
  state.fan=smooth(clamp((state.temperature-92)/12))
  return state.powerScale
}
