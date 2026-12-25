// At low frame rates a physics update can pass the release time before
// the marshal signs are refreshed. Respect the clock on the matching
// sector only. Legacy feeds have no deadlines and keep their old meaning.
export const expired=(zone,clock)=>Number.isFinite(zone.until)&&clock>=zone.until
export function slowSectorExpired(sim,metres=0){
  const zones=sim.slowZoneDistance?.zones,length=sim.path?.track?.length
  if(!zones||!(length>0)||!Number.isFinite(sim.progress)||!Number.isFinite(sim.clock))return false
  if(!zones.length)return true
  if(!Number.isFinite(metres)||metres<0)return false
  const target=((sim.progress+metres)%length+length)%length
  for(const zone of zones){
    const gap=Math.abs(zone.start-target)
    if(metres>0?Math.min(gap,length-gap)<1e-5:target>=zone.start&&target<zone.stop)return expired(zone,sim.clock)
  }
  return false
}

export function measuredSlowSector(sim){
  if(sim.finished||sim.slowZoneDistance===null)return false
  return typeof sim.slowZoneDistance==='function'?
    sim.slowZoneDistance(sim.progress)===0&&!slowSectorExpired(sim):sim.trackSignal==='slow80'
}

export function liveSlowSignal(sim,signal){
  if(signal!=='nextSlow'&&signal!=='slow80')return signal
  if(sim.slowZoneDistance===null)return ''
  if(!sim.slowZoneDistance?.zones)return signal
  const gap=signal==='nextSlow'&&typeof sim.slowZoneDistance==='function'?sim.slowZoneDistance(sim.progress):0
  return slowSectorExpired(sim,gap)?'':signal
}
