export const quayStart=1880,quayEnd=2950

// Estimate wind-induced heel and trim for a moored hull. The downwind
// gunwale drops. Lengthwise restoring stiffness exceeds athwartship stiffness.
// A broad beam and a large hull reduce the response. Return world slopes
// directly into the same uniform used by fittings, wash and reflections.
export function mooredSlope(tilt,offset,hull,load,roll,pitch,height){
  const {sin,cos,beam,bow,floor}=hull
  const response=.000044*3.7/beam
  roll-=response*(load.east*cos-load.south*sin)
  pitch-=response*.23*(load.east*sin+load.south*cos)
  roll=Math.max(-.01,Math.min(.01,roll))
  pitch=Math.max(-.003,Math.min(.003,pitch))
  const limit=Math.min(1,Math.max(0,height-floor)/Math.max(.00001,Math.abs(roll)*beam+Math.abs(pitch)*bow))
  tilt[offset]=limit*(roll*cos+pitch*sin)
  tilt[offset+1]=limit*(pitch*cos-roll*sin)
}
export const marinaStart=3500,marinaEnd=4493,flyerEnd=4585,marinaWall=32.05
export const yasStart=3690,yasEnd=4240,yasWall=38

function smooth(start,end,value){
  const fraction=Math.max(0,Math.min(1,(value-start)/(end-start)))
  return fraction*fraction*(3-2*fraction)
}

export function marinaBay(east,south){
  return smooth(-1180,-985,east)*smooth(-79,-37,-east)*smooth(-39,53,south)*smooth(-598,-565,-south)
}

export function yasBasin(east,south){
  return smooth(-890,-829,east)*smooth(248,431,south)*smooth(63,187,-east)
}

export const harborBanks={
  MC:{first:quayStart,last:quayEnd,sides:[-1]},
  SG:{first:marinaStart,last:flyerEnd,leftEnd:marinaEnd,sides:[-1,1],span:marinaWall,water:marinaBay},
  AE:{first:yasStart,last:yasEnd,sides:[1],span:yasWall,water:yasBasin}
}

export function quaySpan(distance){
  return 4.4+2.1*smooth(2120,2350,distance)
}

export const harborFlow=`
  vec2 drift=sin(samplePos*vec2(.28,.65)+waveTime*vec2(.14,-.31));
  vec2 localFlow=samplePos+.38*drift.yx;
  float wavePhase=dot(localFlow,vec2(2.17,4.13))+waveTime*1.1;
  float crest=dot(localFlow,vec2(.74,-.81))-waveTime*.92;`

export function quayWave(east,south,time){
  const across=east+.38*Math.sin(south*.65-time*.31)
  const along=south+.38*Math.sin(east*.28+time*.14)
  const surge=Math.sin(across*2.17+along*4.13+time*1.1)
  const swell=Math.sin(across*.74-along*.81-time*.92+surge*.62)
  return .034*surge+.066*swell
}
