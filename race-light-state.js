import {MathUtils} from 'three'
import {coveredSection} from './weather-cover.js'
import {lapOffset} from './race-local-light-pool.js'

const {clamp,smoothstep}=MathUtils

// Return flux for one intact lamp. Consumers may scale the returned level
// for display, droplets or the local light pool without changing its state.
export function headlightFlux(track,settings,driver,station,sim=driver){
  if(!driver.car||driver.car.type==='F')return 0
  const cover=track.id==='MC'?coveredSection(track,station):null
  const gap=cover?Math.abs(lapOffset(station,cover[0],track.length))-cover[1]*.5:Infinity
  const tunnel=1-smoothstep(gap,-1,28)
  const low=settings.night||settings.lowLight||sim.night||sim.lowLight||driver.night||driver.lowLight
  const manual=driver.headlights??driver.headlightIntensity??settings.headlights
  const value=Number(manual??1),strength=clamp(Number.isFinite(value)?value:1,0,1.5)
  const enabled=manual!==undefined&&manual!==null&&strength>0
  return (low?285:Math.max(tunnel*206,settings.wet?116:enabled?78:0))*strength
}
