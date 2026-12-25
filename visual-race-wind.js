import {windVector} from './race-wind.js'

// Display clocks can run at a lower frequency or sample the recent past.
// Keep these lookups separate from the current physics step's cached wind.
export function visualWind(sample,wind,clock){
  if(!wind)return null
  if(sample.id!==wind.id||sample.base!==wind.base||sample.yaw!==wind.yaw){
    sample.id=wind.id;sample.base=wind.base;sample.yaw=wind.yaw;sample.at=NaN
  }
  return windVector(sample,clock)
}

// The response curve is a visual estimate for the existing grass and
// canopy shaders. Limit the bend of an exposed blade in a strong gust.
export function plantWind(sample,sim,practiceWind,practiceStrength,limit){
  if(!sim?.settings?.race){
    const {east,south}=practiceWind
    const scale=practiceStrength/(Math.hypot(east,south)||1)
    sample.east=east*scale;sample.south=south*scale
    return sample
  }
  const flow=visualWind(sample,sim.wind,sim.clock??0)
  if(!flow){sample.east=sample.south=0;return sample}
  const speed=Math.hypot(flow.x,flow.z)
  const strength=limit/Math.hypot(5.4,speed)
  sample.east=flow.x*strength;sample.south=flow.z*strength
  return sample
}

export function updatePlantWind(state,sample,sim,wet,practiceWind){
  const {east,south}=plantWind(sample,sim,practiceWind,wet?.14:.085,wet?.17:.15)
  state.z=east;state.w=south
}
