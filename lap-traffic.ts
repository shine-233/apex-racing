export interface RaceRivalSource {distance:number,side:number,finished?:boolean}
interface TrafficState {time:number,distances:Float32Array,sides:Float32Array,finished:number}
export interface ReplayRival {index:number,distance:number,side:number,finished:boolean}
export interface ReplayTraffic {frames:TrafficState[],size:number}

export function recordReplayTraffic(size:number){
  const frames:TrafficState[]=[]
  // Keep a bounded review field when the live race grid is larger. Rival
  // slots are stable for a lap, so each frame records the same first slots.
  const traffic:ReplayTraffic={frames,size:Math.max(0,Math.min(9,Math.floor(size)))}
  function add(time:number,rivals:readonly RaceRivalSource[],last=false){
    if(!Number.isFinite(time)||time<0||rivals.length<traffic.size||frames.length>=6002)return
    const prior=frames.at(-1)?.time??-1
    if(time<=prior||!last&&time-prior<.2-1e-6)return
    const distances=new Float32Array(traffic.size),sides=new Float32Array(traffic.size)
    let finished=0
    for(let i=0;i<traffic.size;i++){
      const rival=rivals[i]
      distances[i]=Number.isFinite(rival.distance)?rival.distance:Number.NaN;sides[i]=Number.isFinite(rival.side)?rival.side:Number.NaN
      if(rival.finished)finished|=1<<i
    }
    frames.push({time,distances,sides,finished})
  }
  return {add,traffic}
}

export function replayTrafficAt(traffic:ReplayTraffic,time:number){
  const {frames,size}=traffic
  if(!frames.length||!Number.isFinite(time)||time<frames[0].time||time>frames.at(-1)!.time)return []
  let a=0,b=frames.length-1
  while(b-a>1){const mid=(a+b)>>>1;if(frames[mid].time<=time)a=mid;else b=mid}
  const first=frames[a],last=frames[b],dt=last.time-first.time
  const sample=time===first.time?first:time===last.time?last:undefined
  if(!sample&&(!(dt>0)||dt>.6))return []
  const ratio=sample?0:(time-first.time)/dt
  const result:ReplayRival[]=[]
  for(let i=0;i<size;i++){
    // An exact observation is independent of the adjacent frame. Interpolation
    // requires both observations for this driver, even if others have data.
    const source=sample??frames[a]
    const d=source.distances[i],s=source.sides[i]
    if(!Number.isFinite(d)||!Number.isFinite(s))continue
    const finished=!!(source.finished&1<<i)
    if(sample){result.push({index:i,distance:d,side:s,finished});continue}
    const e=last.distances[i],r=last.sides[i]
    if(!Number.isFinite(e)||!Number.isFinite(r))continue
    result.push({index:i,distance:d+(e-d)*ratio,side:s+(r-s)*ratio,finished})
  }
  return result
}
