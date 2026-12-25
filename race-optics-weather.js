function unit(value){
  return Number.isFinite(value)?Math.min(1,Math.max(0,value)):0
}

// The cockpit rain field is only current for the frame that produced it.
export function opticsWetness(sim){
  const field=sim?.glassRainClock===sim?.clock?sim?.glassRainField:null
  return Math.max(unit(field?.mean),unit(sim?.wiperWet))
}

export function opticsWiperPhase(sim){return unit(sim?.wiperPhase)}

export function opticsLowLight(settings,sim){
  return !!(sim?.night||sim?.lowLight||settings?.night||settings?.lowLight)
}
