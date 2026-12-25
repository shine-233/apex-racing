// Race-only atmospheric motion, in world metres per second. Head/tail/right
// refer to the starting straight, not to the driver's current heading.
export const raceWindOptions=[
  ['calm','静风',0,0],['head','起点逆风 20 km/h',20,Math.PI],
  ['tail','起点顺风 20 km/h',20,0],['left','起点左侧来风 25 km/h',25,Math.PI/2],
  ['right','起点右侧来风 25 km/h',25,-Math.PI/2],['gust','阵风 18–45 km/h',31.5,Math.PI/3]
]

export function normalizeRaceWind(value){
  return raceWindOptions.find(option=>option[0]===value)?.[0]??'calm'
}

export function createRaceWind(path,settings){
  if(!settings?.race||!settings.raceWind||settings.raceWind==='calm')return null
  const option=raceWindOptions.find(entry=>entry[0]===settings.raceWind)
  if(!option||!option[2])return null
  const yaw=path.get(0)?.yaw
  if(!Number.isFinite(yaw))return null
  const [id,label,kph,angle]=option
  return {id,label,base:kph/3.6,yaw:yaw+angle,at:NaN,x:0,z:0}
}

// Use the race clock for coherent gusts. All drivers see the same ambient
// velocity at a given simulation time regardless of render frame cadence.
export function windVector(wind,clock){
  if(!wind||!Number.isFinite(clock))return null
  if(wind.at===clock)return wind
  const gust=wind.id==='gust'
  const speed=wind.base+(gust?3.75*(.72*Math.sin(clock*.79)+.28*Math.sin(clock*1.97)):0)
  const direction=wind.yaw+(gust?.24*Math.sin(clock*.57):0)
  wind.x=Math.sin(direction)*speed
  wind.z=-Math.cos(direction)*speed
  wind.at=clock
  return wind
}

// Preserve the game's calibrated still-air baseline. Project the incoming
// wind along the car's axes and attenuate it under cover. The side force
// models the crosswind increment only. Existing tyre slip already accounts
// for chassis lateral velocity.
export function raceAir(output,wind,clock,yaw,speed,cover,car){
  const vector=windVector(wind,clock)
  let along=0,across=0
  if(vector&&Number.isFinite(yaw)){
    const cos=Math.cos(yaw),sin=Math.sin(yaw)
    const exposure=1-Math.max(0,Math.min(1,Number.isFinite(cover)?cover:0))
    along=(vector.x*sin-vector.z*cos)*exposure
    across=(vector.x*cos+vector.z*sin)*exposure
  }
  const flow=speed-along
  const sideArea=(car.length>0?car.length:4.5)*(car.height>0?car.height:1.4)*.66
  output.along=along
  output.across=across
  output.flow=flow
  output.sideForce=.612*sideArea*across*Math.hypot(across,.32*flow)
  // Downforce falls off as the relative air stream approaches broadside.
  const forward=Math.max(0,flow)
  const moving=Math.min(1,Math.abs(speed)/4)
  // Blend wind effects near rest to preserve hill holding and grid brakes.
  output.sideForce*=moving
  const base=.612*speed*speed
  const headPressure=.612*forward*forward/Math.sqrt(1+(across/Math.max(.5,forward))**2)
  output.pressure=speed<0?base:base+(headPressure-base)*moving
  const signed=base*Math.sign(speed)
  output.dragPressure=signed+(.612*flow*Math.hypot(flow,.45*across)-signed)*moving
  return output
}

// Advect the wake in the road frame, independent of a driver's slip angle.
// A car passing a sheltered section leaves and samples less displaced air.
// We approximate exposure along the gap by its two end samples. Compute the
// slope once per driver, outside the pairwise traffic loop.
export function wakeDrift(wind,clock,roadYaw,speed,cover){
  if(!wind||speed<=12||!Number.isFinite(roadYaw))return 0
  const vector=windVector(wind,clock)
  if(!vector)return 0
  const sin=Math.sin(roadYaw),cos=Math.cos(roadYaw)
  const exposure=1-Math.max(0,Math.min(1,Number.isFinite(cover)?cover:0))
  const across=exposure*(vector.x*cos+vector.z*sin)
  const along=exposure*(vector.x*sin-vector.z*cos)
  // Keep the near wake partly entrained. Bound the drift when overtaken by
  // a strong tailwind at low speed, where the slipstream is already weak.
  return Math.min(.36,Math.max(-.36,.68*across/Math.max(10,speed-along)))
}

export function wakeOffset(leaderDrift,followerDrift,gap,length){
  return .5*(leaderDrift+followerDrift)*Math.max(0,gap-length)
}

// Subtract the change from still-air drag only. A headwind at the car is
// not a promise of extra stopping power farther along the approach.
export function assistWindDeceleration(air,speed,area,mass,draft=0){
  if(!Number.isFinite(air?.dragPressure)||!(mass>0)||!(area>0)||!(speed>0))return 0
  const delta=air.dragPressure-.612*speed*speed
  return delta*area*(1-.28*Math.min(1,Math.max(0,draft)))/mass
}

// Keep existing calm and time-trial record keys byte-for-byte compatible.
export function raceWindRecordParts(settings){
  const id=normalizeRaceWind(settings.raceWind)
  return settings.race&&id!=='calm'?['wind-'+id]:[]
}

export function raceWindLabel(settings){
  if(!settings?.race)return ''
  return raceWindOptions.find(entry=>entry[0]===settings.raceWind)?.[1]??raceWindOptions[0][1]
}

export function mountRaceWind(parent,settings,persist){
  if(!settings.race)return
  const row=document.createElement('label'),select=document.createElement('select')
  row.className='row'
  select.id='raceWind'
  select.setAttribute('aria-label','竞速风况，方向以发车直道为准')
  for(const [id,label] of raceWindOptions)select.add(new Option(label,id))
  select.value=normalizeRaceWind(settings.raceWind)
  select.onchange=()=>{
    settings.raceWind=normalizeRaceWind(select.value)
    persist()
  }
  row.title='起点方向以发车直道为准。赛道图空白处的箭头指向下风侧，数字显示当地风速，单位为 km/h。'
  row.append('竞速风况',select)
  parent.append(row)
}

export function raceWindReadout(sim){
  const wind=sim?.wind,air=sim?.windLoad
  if(!wind)return ''
  if(!air||!Number.isFinite(air.along)||!Number.isFinite(air.across))return wind.label
  const forward=Math.round(air.along*3.6),right=Math.round(air.across*3.6)
  const parts=[]
  if(forward)parts.push((forward>0?'顺风 ':'逆风 ')+Math.abs(forward))
  if(right)parts.push((right>0?'左侧来风 ':'右侧来风 ')+Math.abs(right))
  return wind.label+' · '+(parts.length?parts.join('，')+' km/h':'当前位置无风')
}

