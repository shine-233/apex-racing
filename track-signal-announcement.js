import {displayedTrackSignal} from './race-caution.js'
import {earlySlowEntry,slowBrakeWarning,slowEntry,slowZoneExit} from './slow-zone-approach.js'

const signalLabels={nextSlow:'前方慢行区　准备减速',slow80:'慢行区　限速 80 km/h',doubleYellow:'双黄旗　减速，准备停车',yellow:'黄旗　减速，禁止超车',fullCourse:'全场黄旗　减速，禁止超车',green:'绿旗　赛道恢复畅通',blue:'蓝旗　留意接近的快车',chequered:'方格旗　冲线'}

export function trackSignalMessages(sim,signal,wrongWay=false,finalLap=false){
  let state=displayedTrackSignal(sim,signal)
  const caution=state==='yellow'||state==='doubleYellow'||state==='fullCourse'
  const posted=state==='nextSlow'||caution&&sim.slowZoneDistance?.(sim.progress,true)===0
  const distance=posted?slowEntry(sim):!wrongWay&&(caution||!state)?earlySlowEntry(sim):null
  if(state==='nextSlow'&&distance===Infinity)state=''
  if(state==='nextSlow'&&distance===0)state='slow80'
  const brake=slowBrakeWarning(sim,wrongWay?null:distance)
  const preview=caution&&(posted||brake)
  let announcement=signalLabels[state]||''
  let label=announcement
  if(state==='slow80'||(preview&&distance===0)){
    const prefix=preview?signalLabels[state]+'　｜　':''
    const over=Math.abs(sim.speed)*3.6>80
    label=announcement=prefix+(over?'慢行区超速　请降至 80 km/h':signalLabels.slow80)
    if(!wrongWay&&!over&&!preview){
      const exit=slowZoneExit(sim)
      if(exit==='finish')label=announcement='慢行区　限速至终点 80 km/h'
      else if(exit==='lap')label=announcement='慢行区　全圈限速 80 km/h'
      else if(exit>0)label+=`　剩余 ${exit<=50?Math.ceil(exit):Math.ceil(exit/10)*10} m`
    }
  }else if((posted||brake)&&!wrongWay&&distance>0&&Number.isFinite(distance)){
    const metres=distance<=50?Math.ceil(distance):Math.ceil(distance/10)*10
    const prefix=preview?signalLabels[state]+'　｜　':''
    label=prefix+`距慢行区 ${metres} m　${brake?'立即制动至':'限速'} 80 km/h`
    announcement=prefix+(brake?'前方慢行区　立即制动至 80 km/h':'前方慢行区　限速 80 km/h')
  }
  if(wrongWay){
    label=label?label+'　｜　逆向行驶':'逆向行驶　请安全掉头'
    announcement=announcement?announcement+'　｜　逆向行驶':'逆向行驶　请安全掉头'
  }
  if(!label&&finalLap)label=announcement='最后一圈'
  return {label,announcement}
}
