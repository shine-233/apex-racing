// Track the effective brake and accelerator that actually reached the vehicle.
// Small thresholds and dwell times reject sensor noise and single-frame drops.
const level=v=>Number.isFinite(v)&&v>=0&&v<=1?v:undefined
const pct=value=>Math.round(value*100)+'%'
const distance=value=>Math.floor(value)+' m'
const hold=0.05
function sustained(channel,value,station,dt){
  if(!value){channel.time=0;return false}
  if(!channel.time)channel.start=station
  channel.time+=dt
  return channel.time+1e-9>=hold
}
function resetPhase(){return {time:0,start:0}}
export function beginPedals(){
  return {braking:resetPhase(),release:resetPhase(),off:resetPhase(),drive:resetPhase(),
    duration:0,brakingTime:0,coastTime:0,assistTime:0,peakBrake:0,brakeSeen:false,offSeen:false}
}
export function samplePedals(state,sim,station,dt,service=sim.brake){
  const brake=level(service),throttle=level(sim.throttle)
  if(brake===undefined||throttle===undefined||sim.handTravel>.03){
    state.brakeSeen=state.offSeen=false
    state.braking.time=state.release.time=state.off.time=state.drive.time=0
    return
  }
  state.duration+=dt
  state.peakBrake=Math.max(state.peakBrake,brake)
  if(brake>=.08)state.brakingTime+=dt
  if(brake<.05&&throttle<.05)state.coastTime+=dt
  if(sim.assistBrake>=.05&&sim.assistBrake>=brake)state.assistTime+=dt
  if(sustained(state.braking,brake>=.08,station,dt))state.brakeSeen=true
  if(sustained(state.release,state.brakeSeen&&brake<.05,station,dt)){
    state.releaseStation??=state.release.start
    state.brakeSeen=false
  }
  if(sustained(state.off,throttle<.08,station,dt))state.offSeen=true
  if(sustained(state.drive,state.offSeen&&throttle>=.2&&brake<.05,station,dt)){
    state.driveStation??=state.drive.start
    state.offSeen=false
  }
}
export function pedalSummary(state){
  if(!state||state.duration+1e-9<.15)return null
  const {duration,brakingTime,coastTime,assistTime,peakBrake,releaseStation,driveStation}=state
  return {duration,brakingTime,coastTime,assistTime,peakBrake,releaseStation,driveStation}
}
export function describePedals(summary){
  if(!summary)return ''
  const {brakingTime,coastTime,assistTime,peakBrake,releaseStation,driveStation}=summary
  const parts=[]
  if(brakingTime+1e-9>=hold)parts.push('带刹 '+brakingTime.toFixed(2)+' s（最高 '+pct(peakBrake)+'）')
  if(assistTime+1e-9>=hold)parts.push('辅助制动介入 '+assistTime.toFixed(2)+' s')
  if(releaseStation!==undefined)parts.push('首次松刹 '+distance(releaseStation))
  if(coastTime+1e-9>=hold)parts.push('滑行 '+coastTime.toFixed(2)+' s')
  if(driveStation!==undefined)parts.push('首次重新给油 '+distance(driveStation))
  return parts.join('　')
}
