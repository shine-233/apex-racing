// Tread work and external cooling act continuously with coefficients held
// fixed for this step. Apply the disc's signed transfer as a shared heat
// source so the disc and tyre use the same exchange power for the step.
export function advanceTyreTemperature(temperature,ambient,power,conductance,dt,fromDisc=0){
  if(!(dt>0&&Number.isFinite(dt)))return temperature
  const capacity=10400
  const base=Number.isFinite(ambient)?ambient:0
  const initial=Number.isFinite(temperature)?temperature:base
  const rate=Math.max(0,Number.isFinite(conductance)?conductance:0)
  const interval=rate*dt/capacity
  const weight=interval>0?-Math.expm1(-interval)/interval:1
  const net=(Number.isFinite(power)?power:0)+(Number.isFinite(fromDisc)?fromDisc:0)-rate*(initial-base)
  const next=initial+net*weight*dt/capacity
  return Math.max(base,Math.min(158,next))
}

// Solve dG/dt = (target(t) - G)/tau with a linear target through the step.
// The series avoids subtracting two nearly equal numbers for short steps.
function followRamp(gas,start,end,interval){
  const response=-Math.expm1(-interval)
  const ramp=interval<1e-3?interval*(.5-interval*(1/6-interval*(1/24-interval/120))):1-response/interval
  return gas+(start-gas)*response+(end-start)*ramp
}

export function advanceTyreGasTemperature(gas,ambient,tread0,tread1,disc0,disc1,dt,tau){
  if(!(dt>0&&Number.isFinite(dt)))return gas
  const baseAmbient=Number.isFinite(ambient)?ambient:0
  const initial=Number.isFinite(gas)?gas:baseAmbient
  const timeConstant=Number.isFinite(tau)&&tau>0?tau:39
  const interval=dt/timeConstant
  const tyreStart=Number.isFinite(tread0)?tread0:baseAmbient
  const tyreEnd=Number.isFinite(tread1)?tread1:tyreStart
  const rotorStart=Number.isFinite(disc0)?disc0:tyreStart
  const rotorEnd=Number.isFinite(disc1)?disc1:rotorStart
  const delta0=rotorStart-tyreStart,delta1=rotorEnd-tyreEnd
  const base=baseAmbient+.56*(tyreStart-baseAmbient),rise=.56*(tyreEnd-tyreStart)
  const start=base+.018*Math.max(0,delta0),end=base+rise+.018*Math.max(0,delta1)
  // The hot rim contribution only applies on the hotter side of a crossing.
  if(delta0*delta1<0){
    const part=delta0/(delta0-delta1),middle=base+rise*part
    const first=followRamp(initial,start,middle,interval*part)
    return followRamp(first,middle,end,interval*(1-part))
  }
  return followRamp(initial,start,end,interval)
}
