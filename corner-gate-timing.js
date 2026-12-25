import {appendTimeTrace} from './corner-time-trace.js'

// Times are in simulation seconds. Each discontinuity gets a new identifier,
// even when the whole interruption happens between adjacent distance gates.
export function startGateLap(run,count,consecutive){
  run.priorTiming=consecutive?run.timing:null
  run.timing={time:new Float64Array(count),span:new Uint32Array(count),serial:1}
}
export function interruptGates(run){
  if(run.timing&&run.station!==undefined)run.timing.serial++
  run.station=undefined
}
export function recordGate(run,index,time){
  const timing=run.timing
  if(!timing||timing.span[index]||!Number.isFinite(time)||time<0)return
  timing.time[index]=time;timing.span[index]=timing.serial
}

// Only inside gates count. The first lies on or after the first high-load
// sample, and the last on or before the last measured sample. This avoids
// attributing a preceding braking zone to a short corner.
export function measureGates(run,segment,station,spacing){
  const {timing,priorTiming}=run
  segment.startStation??=station
  segment.endStation=station
  if(!timing||!priorTiming||segment.timingInvalid)return
  if(run.progress<run.furthest){segment.timingInvalid=true;segment.interval=null;return}
  const first=Math.ceil(segment.startStation/spacing),last=Math.floor(station/spacing)
  if(last===segment.lastGate||last<=first)return
  const from=segment.lastGate??first
  segment.lastGate=last
  // A step can cross multiple gates. Validate every new gate before
  // appending any of them. Holes must not disappear inside a long step.
  for(let i=from;i<=last;i++){
    if(!timing.span[first]||!priorTiming.span[first]||timing.span[i]!==timing.serial||
       timing.span[first]!==timing.serial||priorTiming.span[i]!==priorTiming.span[first]||
       (i>first&&(!(timing.time[i]>timing.time[i-1])||!(priorTiming.time[i]>priorTiming.time[i-1])))){
      segment.timingInvalid=true;segment.interval=null;return
    }
  }
  if(!segment.interval)appendTimeTrace(segment,first*spacing,0,spacing,0)
  const result=segment.interval??={}
  result.start=first*spacing;result.end=last*spacing
  for(let i=from+1;i<=last;i++){
    const current=timing.time[i]-timing.time[first],previous=priorTiming.time[i]-priorTiming.time[first]
    appendTimeTrace(segment,i*spacing,current-previous,spacing,Math.round(current*1000)-Math.round(previous*1000))
    result.current=current;result.previous=previous
  }
}
export function describeGateTime(interval){
  if(!interval)return ''
  const {start,end,current,previous}=interval
  const before=Math.round(previous*1000),after=Math.round(current*1000)
  const diff=after-before
  const change=diff===0?'用时相同':(diff<0?'快 ':'慢 ')+(Math.abs(diff)/1000).toFixed(3)+' s'
  return '同段 '+start+'–'+end+' m　上一圈 '+(before/1000).toFixed(3)+' s　此圈 '+(after/1000).toFixed(3)+' s（'+change+'）'
}
