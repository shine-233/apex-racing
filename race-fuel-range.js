import {rememberFuelLap} from './race-fuel-plan.js'
import {eventLaps} from './race-format.js'

// Keep consumption at fixed circuit positions, independent of the display
// refresh rate. The most recent visit replaces each segment of the last lap.
const histories=new WeakMap()
const segments=16
const minimumSamples=4
// Keep completed laps through a recovery, even if reverse motion suspends
// segment sampling. A changed vehicle, tank, circuit or clock starts a new log.
function sameEvent(state,sim){
  return state&&state.fuel===sim.fuel&&state.car===sim.car&&state.track===sim.path.track&&
    state.length===sim.path.track.length&&state.clock<=sim.clock&&state.used<=sim.fuel.used
}
function noteCrossing(sim,state,used){
  if(state.next%segments!==0)return
  const lap=state.next/segments
  if(lap>0&&lap<=eventLaps(sim)&&state.lapStart!==undefined){
    const records=state.records
    if(!records.some(item=>item.lap===lap)){
      const litres=Math.max(0,used-state.lapStart)
      records.push({lap,litres})
      rememberFuelLap(sim,litres)
    }
  }
  state.lapStart=used
}
function recentLaps(sim){
  const state=histories.get(sim)
  if(!sameEvent(state,sim)||!state.records.length)return ''
  const records=state.records
  const last=records[records.length-1],prior=records[records.length-2]
  const label='第 '+last.lap+' 圈 '+lapVolume(last.litres)
  if(!prior||prior.lap!==last.lap-1)return label
  const change=last.litres-prior.litres
  if(Math.abs(change)<.005)return label+'，与上一圈相差不足 0.01 L'
  return label+'，比上一圈'+(change<0?'少用 ':'多用 ')+lapVolume(Math.abs(change))
}
function lapVolume(value){return value>0&&value<.01?'<0.01 L':value.toFixed(2)+' L'}
function usable(sim){
  const {fuel,progress,clock}=sim
  return sim.settings?.race&&sim.started&&fuel?.enabled&&Number.isFinite(fuel.used)&&fuel.used>=0&&
    Number.isFinite(fuel.litres)&&fuel.litres>=0&&Number.isFinite(progress)&&Number.isFinite(clock)&&clock>=0&&
    Number.isFinite(sim.path?.track?.length)&&sim.path.track.length>0&&
    Number.isSafeInteger(Math.floor(progress/sim.path.track.length*segments))
}
function sameRun(state,sim){
  return sameEvent(state,sim)&&!state.suspended&&state.serial===sim.resetSerial&&
    sim.fuel.litres<=state.litres+1e-7&&sim.progress>=state.highest-2
}
export function observeRaceFuel(sim,startDistance,startUsed){
  if(!usable(sim)){histories.delete(sim);return}
  const {progress,clock,fuel}=sim,{used,litres}=fuel
  let state=histories.get(sim)
  if(sim.reversing||sim.wrongWay?.active){
    if(!sameEvent(state,sim)){histories.delete(sim);return}
    state.suspended=true;state.used=used;state.clock=clock
    return
  }
  // Drive clips the finish clock at the line while the physics step may
  // overshoot by more than a metre. Limit only the continuity comparison.
  const continuityDistance=sim.finished?Math.min(progress,eventLaps(sim)*sim.path.track.length):progress
  if(!sameRun(state,sim)||continuityDistance-state.distance>(clock-state.clock)*220+1||progress-state.distance>state.length){
    const length=sim.path.track.length,spacing=length/segments
    const records=sameEvent(state,sim)?state.records:[]
    if(!(spacing>0)){histories.delete(sim);return}
    // Recover the launch line when the first physics tick already moved
    // beyond it. Never extrapolate through a reset or a skipped segment.
    const start=!state&&clock<=.05&&Number.isFinite(startDistance)&&startDistance<=0&&
      progress>=0&&progress-startDistance<=Math.min(1+clock*220,spacing)&&
      Number.isFinite(startUsed)&&startUsed>=0&&startUsed<=used
    const marker=start?0:Math.ceil(progress/spacing)
    state={track:sim.path.track,car:sim.car,records,length,spacing,fuel,serial:sim.resetSerial,clock,used,litres,
      distance:progress,highest:progress,next:marker,anchor:null,bins:new Float64Array(segments),count:0,total:0}
    // An initial partial segment, including the distance behind the grid
    // line, is deliberately left out of the measured per-lap average.
    if(start&&progress>startDistance){
      state.anchor=startUsed+(used-startUsed)*(-startDistance)/(progress-startDistance)
      state.next=1
    }else if(marker*spacing===progress&&marker>=0){state.anchor=used;state.next++}
    if(state.anchor!==null&&(state.next-1)%segments===0)state.lapStart=state.anchor
    state.next=Math.max(0,state.next)
    histories.set(sim,state)
    return
  }
  if(progress>state.distance){
    for(let crossed=0;crossed<=segments&&state.next*state.spacing<=progress;crossed++){
      const fraction=(state.next*state.spacing-state.distance)/(progress-state.distance)
      const crossing=state.used+(used-state.used)*fraction
      if(state.anchor!==null){
        const slot=(state.next-1)%segments
        const value=Math.max(0,crossing-state.anchor)
        state.total+=value-state.bins[slot]
        state.bins[slot]=value
        state.count=Math.min(segments,state.count+1)
      }
      noteCrossing(sim,state,crossing)
      state.anchor=crossing
      state.next++
    }
  }
  state.highest=Math.max(state.highest,progress)
  state.distance=progress;state.clock=clock;state.used=used;state.litres=litres
  // Drive the reminder from simulation time. Pausing or rendering a second
  // camera must not advance its timer, and a fresh emergency takes priority.
  // The estimate and threshold need only refresh at 5 Hz. A new marker,
  // the finish or a transition to emergency fuel still updates immediately.
  const low=fuel.stalled||litres===0?3:litres<=fuel.capacity*.12?1:0
  if(!sim.finished&&low===state.low&&state.lastMarker===state.next&&clock<state.sampleAt+.2)return
  state.low=low;state.lastMarker=state.next;state.sampleAt=clock
  const estimate=raceFuelEstimate(sim)
  const risk=low===3?3:shortfall(estimate)?2:low
  if(risk!==state.risk||clock-state.alertAt>=30){
    if(risk)state.alertAt=clock
    state.risk=risk
  }
}

// Complete laps cost the sum of all bins. For a partial lap, integrate only
// the remaining parts of the circuit, including the current fraction of a bin.
function finishDemand(state,progress,laps,perLap){
  const remaining=Math.max(0,laps-progress/state.length)
  if(state.count<segments)return perLap*remaining
  const whole=Math.floor(remaining)
  let required=whole*perLap,partial=(remaining-whole)*segments
  for(let i=segments-1;i>=0&&partial>0;i--,partial--)required+=state.bins[i]*Math.min(1,partial)
  return required
}
export function raceFuelEstimate(sim){
  const state=histories.get(sim)
  if(!state||!usable(sim)||!sameRun(state,sim)||sim.reversing||sim.wrongWay?.active||
    sim.clock!==state.clock||sim.progress!==state.distance||state.count<minimumSamples||state.total<.001)return
  const perLap=state.total*segments/state.count
  const required=sim.finished?0:finishDemand(state,sim.progress,eventLaps(sim),perLap)
  const margin=sim.fuel.litres-required
  return {perLap,required,margin,samples:state.count,saveFraction:required>0?Math.max(0,-margin/required):0}
}
function volume(value){return value>0&&value<.1?'<0.1 L':value.toFixed(1)+' L'}
function shortfall(estimate){return estimate&&estimate.margin<-.1&&estimate.saveFraction>.02}
export function cabinFuelHint(sim,tank){
  const state=histories.get(sim)
  if(!tank||sim.finished||!state?.risk||!usable(sim)||!sameRun(state,sim)||state.clock!==sim.clock||sim.clock-state.alertAt>=3)return ''
  if(tank.empty)return '油箱已空'
  const estimate=raceFuelEstimate(sim)
  if(shortfall(estimate))return '预计缺油 '+volume(-estimate.margin)+' · 余程节油约 '+Math.ceil(estimate.saveFraction*100-1e-9)+'%'
  return tank.reserve?'低油量 · 剩余 '+volume(tank.litres):''
}
export function raceFuelHint(sim,tank){
  if(!tank)return ''
  const percent=!tank.empty&&tank.fraction<.01?'<1':tank.percent
  const label='燃油 '+percent+'%'
  if(tank.empty)return label+' · 油箱已空'
  const estimate=sim.finished?undefined:raceFuelEstimate(sim)
  // Avoid flickering deficit warnings for a few millilitres of variation.
  if(shortfall(estimate)){
    return label+(tank.reserve?' · 低油量':'')+' · 预计缺油 '+volume(-estimate.margin)
  }
  return label+(tank.reserve?' · 低油量':'')
}
export function raceFuelReview(sim){
  if(!usable(sim))return ''
  const {litres,used}=sim.fuel
  const items=['已用 '+volume(used),'剩余 '+volume(litres)]
  const recent=recentLaps(sim)
  if(recent)items.push(recent)
  const estimate=raceFuelEstimate(sim)
  if(estimate){
    const {perLap,required,margin,samples,saveFraction}=estimate
    if(!sim.finished||!recent)items.push((samples===segments?'滚动估算每圈用油 ':'按近期里程估算每圈用油 ')+volume(perLap))
    if(!sim.finished&&!sim.fuel.stalled){
      items.push('到终点预计还需 '+volume(required))
      if(margin<0)items.push('预计缺油 '+volume(-margin),'余程需节油约 '+Math.ceil(saveFraction*100-1e-9)+'%')
      else items.push('预计冲线剩余 '+volume(margin))
    }
  }else if(!sim.finished&&!sim.fuel.stalled)items.push('连续正向行驶约四分之一圈后可估算用油')
  return '燃油 · '+items.join(' · ')
}
