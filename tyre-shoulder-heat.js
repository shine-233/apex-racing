// Exact solution of the temperature half-difference with constant input
// during a fixed physics step. Mean tread temperature and heat supplied by
// the brake disc remain independent of this internal thermal exchange.
export function advanceShoulderSpread(spread,source,rate,dt,limit){
  const bound=Math.max(0,limit)
  if(!(dt>0&&Number.isFinite(dt)))return Math.max(-bound,Math.min(bound,spread))
  const factor=rate>0?-Math.expm1(-rate*dt)/rate:dt
  const next=spread+(source-spread*Math.max(0,rate))*factor
  return Math.max(-bound,Math.min(bound,next))
}
