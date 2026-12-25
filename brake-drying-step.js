// Periodic fixed-step overlap for a brake disc wiper or cold-drying cycle.
// The previous implementation only counted one cycle, which lost drying time
// when a reset or a catch-up physics step crossed more than one period.

export function dryingCycleOverlap(start,dt,period,duration){
  if(!(dt>0&&Number.isFinite(dt))||!(period>0&&Number.isFinite(period))||!(duration>0))return 0
  const active=Math.min(period,Math.max(0,duration))
  const cycles=Math.floor(dt/period)
  const remainder=dt-cycles*period
  const origin=Number.isFinite(start)?start:0
  const position=((origin%period)+period)%period
  const end=position+remainder
  const tail=Math.max(0,Math.min(end,period)-Math.max(position,period-active))
  // A remainder shorter than one period can still touch both pulses when
  // it starts partway through this pulse and ends inside the next one.
  const next=Math.max(0,end-period-(period-active))
  return cycles*active+tail+next
}

export function advanceDryingCycle(start,dt,period){
  if(!(dt>0&&Number.isFinite(dt))||!(period>0&&Number.isFinite(period)))return 0
  const origin=Number.isFinite(start)?start:0
  return ((origin+dt)%period+period)%period
}

