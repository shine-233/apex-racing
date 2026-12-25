// Formula rain lamps use a fixed signal cycle so every render path can agree
// on the same on/off window, even when a replay clock crosses zero.
export const formulaRainLampPeriod = .5
export const formulaRainLampWindow = .18

function wetTyrePresent(wheels){
  for(let i=0;i<4;i++)if(wheels?.[i]?.wetTyre)return true
  return false
}

function pulsePhase(clock){
  if(!Number.isFinite(clock))return -1
  const start=Math.floor(clock/formulaRainLampPeriod)*formulaRainLampPeriod
  // Compare to the absolute switch time so 1.18 does not round back into
  // the light window when subtracting the beginning of the cycle.
  const phase=clock-start
  return clock>=start+formulaRainLampWindow?Math.max(phase,formulaRainLampWindow):phase
}

export function formulaRainLampPhase(driver,sim=driver){
  return driver?.car?.type==='F'&&wetTyrePresent(driver.wheels)?pulsePhase(sim?.clock):-1
}

export function wetTyreFlash(wheels,clock){
  const phase=pulsePhase(clock)
  return phase>=0&&phase<formulaRainLampWindow&&wetTyrePresent(wheels)
}

export function formulaRainLampActive(driver,sim=driver){
  return driver?.car?.type==='F'&&wetTyreFlash(driver.wheels,sim?.clock)
}

// Eighteen central LEDs and nine on either wing. A two-slot rig splits
// the centre equally between the wings. Rivals share one combined spot.
// Normalize against the installed groups so damage reduces total output.
export function rainLampOutput(tail,left,right,side,position){
  const [port,centre,starboard]=tail.lamps
  const l=port.w>0?1:0,c=centre.w>0?2:0,r=starboard.w>0?1:0
  const split=side!==0&&(l||r)
  if(!split&&side>0)return 0
  const lp=side>0?0:l*left*tail.exposure.x
  const rp=side<0?0:r*right*tail.exposure.z
  const cp=c*(left+right)*.5*tail.exposure.y*(split?.5:1)
  const power=lp+rp+cp
  if(!(power>0))return 0
  if(position)position.set(
    (port.x*lp+centre.x*cp+starboard.x*rp)/power,
    (port.y*lp+centre.y*cp+starboard.y*rp)/power,
    (port.z*lp+centre.z*cp+starboard.z*rp)/power)
  return power/(l+c+r)
}
