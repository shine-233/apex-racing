import {earlySlowEntry,slowEntry,slowBrakeDue,slowSectorExpired} from './slow-zone-approach.js'

// Haptics have their own latch, independent of HUD rendering and frame rate.
// The steady limit needs only one reminder while a driver remains over speed.
export function slowZoneCue(sim,holding=false){
  if(!sim.started||sim.finished||sim.gridHeld||sim.wrongWay?.active||sim.reversing||!(sim.speed*3.6>80))return ''
  if(typeof sim.slowZoneDistance!=='function'||!Number.isFinite(sim.speed)||!Number.isFinite(sim.progress))return ''
  const posted=sim.slowZoneDistance(sim.progress,true)===0
  if(!posted&&['green','blue','chequered'].includes(sim.trackSignal))return ''
  const distance=posted?slowEntry(sim):earlySlowEntry(sim)
  if(distance===0)return '慢行区超速'
  if(slowBrakeDue(sim,distance,holding))return '慢行区制动提示'
  return ''
}

export function sampleSlowZoneCue(sim,state,now){
  if(!sim.slowZoneDistance&&!state.slowNotice)return
  if(state.slowNotice&&(state.slowPath!==sim.path||state.slowClock>sim.clock||state.slowReset!==sim.resetSerial)){
    state.slowNotice='';state.slowUntil=0
  }
  const cue=slowZoneCue(sim,state.slowNotice==='慢行区制动提示')
  if(!cue){
    if(state.slowNotice){
      state.slowUntil=0
      // Small speed fluctuations at the limit should not repeat the buzz.
      const inactive=typeof sim.slowZoneDistance!=='function'||!sim.started||sim.finished||sim.gridHeld||sim.reversing||sim.wrongWay?.active
      const invalid=!Number.isFinite(sim.speed)||!Number.isFinite(sim.progress)
      if(inactive||invalid||sim.speed*3.6<77||sim.slowZoneDistance(sim.progress,true)!==0||slowSectorExpired(sim,sim.slowZoneDistance(sim.progress))){
        state.slowNotice='';state.slowPath=null
      }
    }
    return
  }
  state.slowClock=sim.clock;state.slowReset=sim.resetSerial;state.slowPath=sim.path
  if(cue===state.slowNotice)return
  state.slowNotice=cue
  state.slowUntil=now+220
}

export function takeSlowZoneCue(state,now,strength){
  if(!(now<state.slowUntil&&strength>0))return null
  const source=state.slowNotice
  const over=source==='慢行区超速'
  const cueUntil=state.slowUntil
  state.slowUntil=0
  state.selectedLevel=1
  state.nextPulse=now+(over?105:72)
  return {source,slowNotice:true,cueUntil,strong:strength*(over ? .44 : .12),weak:strength*(over ? .16 : .37),duration:over?70:39}
}
