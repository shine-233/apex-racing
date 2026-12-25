// Body axes follow raceAir. Longitudinal wind is positive from behind,
// lateral wind positive toward the driver's right. No reference to wheel
// spin belongs in the ground-relative velocity of a hub.
export function windy(air){
  return !!air&&Number.isFinite(air.along)&&Number.isFinite(air.across)&&(air.along!==0||air.across!==0)
}

// Radiator openings mostly face forwards. Project the air onto the duct
// axis, admitting a reduced fraction of lateral and reverse flow. Reversing
// at zero wind retains the game's original reverse cooling calibration.
export function radiatorAirSpeed(sim){
  const speed=sim.speed,air=sim.windLoad
  const still=Math.abs(speed)
  if(!windy(air))return still
  const flow=speed-air.along
  // Only wind entering from behind beyond the reversing vehicle's own
  // baseline is attenuated. In particular, the limit as speed approaches
  // zero from either side must match the stationary grid calculation.
  const longitudinal=flow+.65*Math.max(0,Math.min(0,speed)-flow)
  return Math.hypot(longitudinal,.24*air.across)
}

// Use the same local hub motion for the ground and air calculations.
// The AI integrates velocity along the road, while the player supplies
// chassis components directly. Heading changes are shared across four hubs.
let lastHeading=NaN,headingCosine=1,headingSine=0
export function wheelTravelSpeed(sim,wheel,air=null){
  const relative=windy(air)
  if(!relative&&!sim.lat&&!sim.sideSpeed&&!sim.yawRate)return sim.speed?Math.abs(sim.speed):wheel.rollingSpeed
  const yawRate=sim.yawRate??0
  let forward=sim.speed??wheel.rollingSpeed,sideways=sim.lat??0
  if(sim.sideSpeed!==undefined){
    const heading=Number.isFinite(sim.heading)?sim.heading:0
    if(!Object.is(lastHeading,heading)){
      lastHeading=heading
      headingCosine=Math.cos(heading)
      headingSine=Math.sin(heading)
    }
    const alongRoad=forward
    forward=alongRoad*headingCosine+sim.sideSpeed*headingSine
    sideways=sim.sideSpeed*headingCosine-alongRoad*headingSine
  }
  const along=forward-yawRate*(wheel.offset??0)-(relative?air.along:0)
  const across=sideways+yawRate*(wheel.arm??0)-(relative?air.across:0)
  return across===0?Math.abs(along):Math.hypot(along,across)
}

// Preserve the original tyre convection force at zero wind and under
// cover. Only the wind-induced increment uses the full hub vector.
export function tyreAirSpeed(sim,wheel,hubSpeed,travelAir){
  if(travelAir===undefined){
    if(!windy(sim.windLoad))return wheel.rollingSpeed
    travelAir=wheelTravelSpeed(sim,wheel,sim.windLoad)
    hubSpeed=wheelTravelSpeed(sim,wheel)
  }
  return Math.max(0,wheel.rollingSpeed+(travelAir-hubSpeed))
}
