import {visualWind} from './visual-race-wind.js'

// Wind history belongs to the display. Replay seeks and paused configuration
// changes must produce the same offsets as uninterrupted playback.
function raceWind(sim){
  const wind=sim?.settings?.race?sim.wind:null
  return wind?.base>0&&Number.isFinite(wind.base)&&Number.isFinite(wind.yaw)?wind:null
}

// A short weighted history of horizontal pressure, shared by the whole fleet.
// The smooth response peaks about half a second before the current frame.
export function mooringLoad(){
  const sample={},load={east:0,south:0}
  let lastTime,lastId,lastYaw,lastBase
  return (sim,time)=>{
    const wind=raceWind(sim)
    if(time===lastTime&&wind?.id===lastId&&wind?.yaw===lastYaw&&wind?.base===lastBase)return null
    lastTime=time
    lastId=wind?.id
    lastYaw=wind?.yaw
    lastBase=wind?.base
    load.east=load.south=0
    if(!wind)return load
    const taps=wind.id==='gust'?6:1
    let total=0
    for(let i=0;i<taps;i++){
      const lag=.125+.25*i,weight=lag*Math.exp(-lag/.48)
      const {x,z}=visualWind(sample,wind,time-lag)
      const pressure=weight*Math.hypot(x,z)
      load.east+=pressure*x
      load.south+=pressure*z
      total+=weight
    }
    load.east/=total
    load.south/=total
    return load
  }
}

// At each half-second of flight age a, store the mean wind weighted by
// remaining displacement time, 2/a² times integral(u * wind(now-u),0,a).
// Integrate each linearly interpolated velocity segment exactly. The jets
// have a maximum launch speed of 18.8*1.04 m/s and land within four seconds.
export const fountainSpeeds=[18.8,11.7,9.6,7.3]
export const fountainRadii=[6.3,12.6,21.2,30.3]
export const fountainInflow=ring=>.6+ring*.29
export const landingRadii=fountainSpeeds.map((speed,ring)=>fountainRadii[ring]-speed/4.905*fountainInflow(ring))
export const flightSteps=8
export function fountainMotion(angle,practice){
  const history=new Float32Array((flightSteps+1)*2),landings=new Float32Array(8)
  const sample={},cos=Math.cos(angle),sin=Math.sin(angle)
  let lastTime,lastWind,lastId,lastBase,lastYaw,lastRace
  function update(sim,time){
    const wind=raceWind(sim),race=!!sim?.settings?.race
    if(lastRace===race&&wind===lastWind&&wind?.id===lastId&&wind?.base===lastBase&&wind?.yaw===lastYaw&&
      (wind?.id!=='gust'||time===lastTime))return
    lastTime=time;lastWind=wind;lastRace=race
    lastId=wind?.id;lastBase=wind?.base;lastYaw=wind?.yaw
    let oldX=0,oldZ=0,sumX=0,sumZ=0
    for(let i=0;i<=flightSteps;i++){
      const flow=wind?visualWind(sample,wind,time-.5*i):null
      const x=flow?.x??(race?0:practice.east),z=flow?.z??(race?0:practice.south)
      if(i){
        // Scale out the common half-second interval squared.
        sumX+=(i-2/3)*oldX+(i-1/3)*x
        sumZ+=(i-2/3)*oldZ+(i-1/3)*z
      }
      history[2*i]=i?sumX/(i*i):x
      history[2*i+1]=i?sumZ/(i*i):z
      oldX=x;oldZ=z
    }
    for(let i=0;i<fountainSpeeds.length;i++){
      const age=fountainSpeeds[i]/4.905,index=Math.floor(2*age),mix=2*age-index
      const x=history[2*index]*(1-mix)+history[2*index+2]*mix
      const z=history[2*index+1]*(1-mix)+history[2*index+3]*mix
      const scale=.11*age*age
      landings[2*i]=(x*cos-z*sin)*scale
      landings[2*i+1]=(x*sin+z*cos)*scale
    }
  }
  update(null,0)
  return {history,landings,update}
}
