import {eventLaps} from './race-format.js'

export function isFinalRaceLap(sim){
  return Boolean(sim?.settings?.race&&sim.started&&!sim.finished&&sim.lap===eventLaps(sim))
}

export function showFinalLapNotice(sim){
  return isFinalRaceLap(sim)&&Number.isFinite(sim.time)&&sim.time>=0&&sim.time<4
}
