// A simulated inlet near the modelled Serraglio low point. The circuit's
// public diagrams identify the section, but give no surveyed inlet locations.
const surveyZone=[2967,3087]
const drainShoulder=1.16
const profiles=new WeakMap()
export const drainGrate=Object.freeze({halfWidth:.151,halfLength:.77})
const grateScales=new WeakMap()
const effects={poolNear:7,poolFar:49,poolInner:.52,poolOuter:.98,poolMM:.72,
  drainNear:1.25,drainFar:6.6,drainInner:.78,drainOuter:1.04,capture:.72}

function smoothstep(start,end,value){
  const t=Math.max(0,Math.min(1,(value-start)/(end-start)))
  return t*t*(3-2*t)
}

export function monzaDrainage(path){
  if(path?.track?.id!=='IT')return null
  if(profiles.has(path))return profiles.get(path)
  const {step,count,get,track}=path
  if(!(step>0&&count>0&&typeof get==='function'))return null
  const probe=Math.max(1,Math.round(22/step))
  const start=Math.max(probe,Math.ceil(surveyZone[0]/step-.5))
  const end=Math.min(count-probe-2,Math.floor(surveyZone[1]/step-.5))
  function edgeHeight(row,side){
    return row.y-side*((row.width??track.width)+drainShoulder)*(row.bank??0)
  }
  function level(index,side){return (edgeHeight(get(index),side)+edgeHeight(get(index+1),side))*.5}
  let site=null,bottom=Infinity
  for(let index=start;index<=end;index++){
    const row=get(index),next=get(index+1)
    const crossfall=((row.bank??0)+(next.bank??0))*.5,side=Math.sign(crossfall)
    if(Math.abs(crossfall)<.0015)continue
    const height=level(index,side)
    if(height>=bottom||level(index-probe,side)-height<.016||level(index+probe,side)-height<.016)continue
    const shoulderInset=side<0?(row.railInsetLeft??0):(row.railInsetRight??0)
    const nextInset=side<0?(next.railInsetLeft??0):(next.railInsetRight??0)
    if(Math.max(shoulderInset,nextInset)>5.52-drainShoulder-.45)continue
    bottom=height
    site={index,station:(index+.5)*step,side,shoulder:drainShoulder,source:'estimated'}
  }
  if(site)Object.freeze(site)
  profiles.set(path,site)
  return site
}

// Zandvoort's site location is estimated from the game road profile. The
// public circuit guides do not publish the survey elevations or inlet layout.
function zandvoortDrainage(path){
  if(profiles.has(path))return profiles.get(path)
  const {step,count,get,track}=path
  const marks=track.landmarks
  if(!(step>0&&count>0&&typeof get==='function'&&marks?.[7]&&marks?.[10]))return null
  const windows=[[marks[7].distance-38,marks[7].distance+32,'Masterbocht'],[marks[10].distance-30,marks[10].distance+30,'Hans Ernst I']]
  let site=null,bottom=Infinity
  const probe=Math.max(1,Math.round(25/step)),margin=1.32
  function edgeHeight(row,side){return row.y-side*((row.width??track.width)+margin)*(row.bank??0)}
  function level(index,side){return (edgeHeight(get(index),side)+edgeHeight(get(index+1),side))*.5}
  for(const [begin,finish,section] of windows){
    const start=Math.max(probe,Math.ceil(begin/step-.5)),end=Math.min(count-probe-2,Math.floor(finish/step-.5))
    for(let index=start;index<=end;index++){
      const row=get(index),next=get(index+1),crossfall=((row.bank??0)+(next.bank??0))*.5
      if(Math.abs(crossfall)<.0015)continue
      const side=Math.sign(crossfall),mask=side<0?1:2
      if((row.apronMask??0)&mask||(next.apronMask??0)&mask)continue
      const height=level(index,side)
      if(height>=bottom||level(index-probe,side)-height<.016||level(index+probe,side)-height<.016)continue
      const shoulderInset=side<0?(row.railInsetLeft??0):(row.railInsetRight??0)
      const nextInset=side<0?(next.railInsetLeft??0):(next.railInsetRight??0)
      if(Math.max(shoulderInset,nextInset)>5.52-margin-.45)continue
      bottom=height
      site={index,station:(index+.5)*step,side,shoulder:margin,source:'estimated',trackId:'NL',section}
    }
  }
  if(site)Object.freeze(site)
  profiles.set(path,site)
  return site
}

export function circuitDrainage(path){
  if(path?.track?.id==='IT')return monzaDrainage(path)
  if(path?.track?.id==='NL')return zandvoortDrainage(path)
  return null
}

// A metre on the inside shoulder spans more centreline stations than a metre
// on the outside. Use the same two endpoints as the rendered steel frame.
function shoulderScale(path,site){
  if(grateScales.has(site))return grateScales.get(site)
  const row=path.get(site.index),next=path.get(site.index+1)
  const from=site.side*((row.width??path.track.width)+site.shoulder)
  const to=site.side*((next.width??path.track.width)+site.shoulder)
  const dx=next.x+next.rx*to-row.x-row.rx*from
  const dz=next.z+next.rz*to-row.z-row.rz*from
  const scale=Math.hypot(dx,dz)/path.step||1
  grateScales.set(site,scale)
  return scale
}

// Integrate the steel footprint over a tyre patch, widening the sampling
// interval to the distance advanced per physics step for high-speed passes.
export function drainGrateShare(path,station,across,edge,width,contactLength,distance){
  const site=circuitDrainage(path)
  if(!site||across*site.side<=0||!(width>0))return 0
  const margin=Math.abs(edge-site.shoulder)
  const span=Math.min(width,2*drainGrate.halfWidth,drainGrate.halfWidth+width*.5-margin)
  if(span<=0)return 0
  const offset=station-site.station,length=path.track.length,scale=shoulderScale(path,site)
  const gap=Math.abs(offset-length*Math.round(offset/length))*scale
  const travel=Math.max(.01,contactLength??.15,Math.abs(distance??0)*scale)
  const overlap=Math.min(travel,2*drainGrate.halfLength,drainGrate.halfLength+travel*.5-gap)
  return overlap<=0?0:(span/width)*(overlap/travel)
}

function waterDepthAtSite(base,path,station,shoulder,site){
  if(!site)return base
  const length=path.track.length
  const distance=Math.abs(station-site.station-length*Math.round((station-site.station)/length))
  const edge=shoulder*site.side
  const {poolNear,poolFar,poolInner,poolOuter,poolMM,drainNear,drainFar,drainInner,drainOuter,capture}=effects
  if(distance>=poolFar||edge<=poolInner)return base
  const pool=(1-smoothstep(poolNear,poolFar,distance))*smoothstep(poolInner,poolOuter,edge)
  const drain=(1-smoothstep(drainNear,drainFar,distance))*smoothstep(drainInner,drainOuter,edge)
  return (base+poolMM*pool)*(1-capture*drain)
}

export function monzaWaterDepth(base,path,station,shoulder){
  return path?.track?.id==='IT'?waterDepthAtSite(base,path,station,shoulder,monzaDrainage(path)):base
}

export function circuitWaterDepth(base,path,station,shoulder){
  return waterDepthAtSite(base,path,station,shoulder,circuitDrainage(path))
}

function shaderCode(wgsl){
  const signature=wgsl
    ?'fn monzaWaterDepth(base:f32,station:f32,shoulder:f32,site:vec2f)->f32'
    :'float monzaWaterDepth(float base,float station,float shoulder,vec2 site)'
  const binding=wgsl?'let':'float',n=key=>effects[key].toFixed(3)
  return `${signature}{
    ${binding} distanceToOutlet=abs(station-site.x);
    ${binding} edge=shoulder*site.y;
    if(distanceToOutlet>=${n('poolFar')}||edge<=${n('poolInner')}){return base;}
    ${binding} pool=(1.-smoothstep(${n('poolNear')},${n('poolFar')},distanceToOutlet))*smoothstep(${n('poolInner')},${n('poolOuter')},edge);
    ${binding} drain=(1.-smoothstep(${n('drainNear')},${n('drainFar')},distanceToOutlet))*smoothstep(${n('drainInner')},${n('drainOuter')},edge);
    return (base+${n('poolMM')}*pool)*(1.-${n('capture')}*drain);
  }`
}

export const circuitDrainageGLSL=shaderCode(false)
export const circuitDrainageWGSL=shaderCode(true)
export const monzaDrainageGLSL=circuitDrainageGLSL
export const monzaDrainageWGSL=circuitDrainageWGSL

