// Deterministic fixed-step battery cooling. The hot-pack coefficient is
// piecewise in temperature, so freeze it over short internal slices and use
// the exact response of the resulting linear reservoir.

export function advanceEnergyTemperature(temperature,source,baseRate,hotRate,capacity,dt,scale=1){
  if(!(dt>0&&Number.isFinite(dt)))return temperature
  const initial=Number.isFinite(temperature)?temperature:26
  const heat=Number.isFinite(source)?source:0
  const base=Math.max(0,Number.isFinite(baseRate)?baseRate:0)
  const hot=Math.max(0,Number.isFinite(hotRate)?hotRate:0)
  const thermalCapacity=Math.max(1,Number.isFinite(capacity)?capacity:1)
  const coolingScale=Math.max(0,Number.isFinite(scale)?scale:1)
  let value=initial,remaining=dt
  while(remaining>0){
    const step=Math.min(remaining,1/240)
    const conductance=coolingScale*(base+hot*Math.min(1,Math.max(0,(value-40)/5)))
    const interval=conductance*step/thermalCapacity
    const response=interval>1e-12?-Math.expm1(-interval):interval
    const equilibrium=conductance>1e-12?26+heat/conductance:value+heat*step/thermalCapacity
    value+=(equilibrium-value)*response
    remaining-=step
  }
  return Number.isFinite(value)?value:initial
}

