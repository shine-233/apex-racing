// Warn only when the loss is large enough to notice at the wheel. A separate
// recovery threshold avoids repeated warnings near the onset of derating.
export function updateEngineThermalCue(state,powerScale){
  if(!Number.isFinite(powerScale)||powerScale<0||powerScale>1){
    state.limited=false
    state.announced=false
    return ''
  }
  if(powerScale<=.9)state.limited=true
  else if(powerScale>=.99)state.limited=false
  if(Boolean(state.limited)===Boolean(state.announced))return ''
  return state.limited?'limited':'recovered'
}
