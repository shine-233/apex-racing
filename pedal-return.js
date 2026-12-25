// Compare two approaches to the same mechanical mark. Pressing and releasing
// are expressed in corrected travel, so an inverted sensor works identically.
// Never persist these observations as calibration values.
const percent=fraction=>(100*fraction).toFixed(2)+'%'
const gapLimit=250
const holdMs=500
const tolerance=.025

const inputNames={brake:'刹车',throttle:'油门',hand:'手刹'}

// Store mapped sensor values. The replay derives travel and overlap again
// from the exported calibration, never from the prior displayed percentages.
function observation(range,target,sample,fraction){
  const {mean,low,high}=sample??{}
  if(![mean,low,high].every(Number.isFinite)||low<0||low>mean||mean>high||high>1||high-low>.020001)return null
  const a=fraction(low,range),b=fraction(high,range),position=fraction(mean,range)
  const minimum=Math.min(a,b),maximum=Math.max(a,b)
  if(![minimum,maximum,position].every(Number.isFinite)||minimum<target-.100001||maximum>target+.100001||maximum-minimum>tolerance+1e-9)return null
  return {low,mean,high,position,minimum,maximum}
}
export function readPedalReturn(range,record,fraction){
  const {field,target}=record??{}
  if(typeof field!=='string'||!Object.hasOwn(inputNames,field)||![.25,.5,.75].includes(target)||!range)return null
  const press=observation(range,target,record.press,fraction),release=observation(range,target,record.release,fraction)
  if(!press||!release)return null
  const overlap=press.minimum<=release.maximum&&release.minimum<=press.maximum
  return {field,target,press,release,overlap,difference:Math.abs(press.position-release.position)}
}
export function describePedalReturn({field,target,press,release,overlap,difference}){
  return inputNames[field]+' '+target*100+'% 刻度，踩下和松开的映射均值分别为 '+press.mean.toFixed(5)+'、'+release.mean.toFixed(5)+
    '，修正行程分别为 '+percent(press.position)+'、'+percent(release.position)+
    '。往返差占总行程的 '+percent(difference)+'。'+
    (overlap?'两次读数范围重叠。':'两次读数范围未重叠。请重复测量，核对实体刻度、连杆和传感器。')
}

export function pedalReturnSession(fraction){
  let channel,range,mark,press,release,last,direction,closest,hold,lo,hi
  function disarm(){last=direction=closest=hold=lo=hi=undefined}
  function clear(){press=release=undefined;disarm()}
  function sample(field,profile,target,reading,now){
    if(field!==channel||profile!==range||target!==mark){
      clear();channel=field;range=profile;mark=target
    }
    const raw=reading?.value
    if(!profile||![.25,.5,.75].includes(mark)||!Number.isFinite(raw)||raw<0||raw>1||!Number.isFinite(now)){
      disarm();return {prompt:'请先完成端点校准，并等待输入恢复。'}
    }
    if(now<last||now-last>gapLimit)disarm()
    last=now
    const offset=fraction(raw,range)-target
    if(!Number.isFinite(offset)){disarm();return {prompt:'传感器行程无效。'}}
    if(Math.abs(offset)>=.125){
      direction=Math.sign(offset);closest=Math.abs(offset);hold=undefined
    }
    if(direction){
      const distance=direction*offset
      if(distance>closest+tolerance+1e-9)disarm()
      else closest=Math.min(distance,closest)
    }
    if(!direction)return {prompt:'请先离开所选刻度至少 12.5% 行程。'}
    const side=direction<0?'press':'release',label=direction<0?'踩下':'松开'
    if(Math.abs(offset)>.100001){hold=undefined;return {prompt:'请慢慢'+label+'到所选实体刻度。'}}
    if(hold===undefined||Math.max(hi,offset)-Math.min(lo,offset)>tolerance+1e-9){
      hold=now;lo=hi=offset
    }
    lo=Math.min(lo,offset);hi=Math.max(hi,offset)
    const waiting={prompt:'正在测量'+label+'方向，请保持刻度稳定半秒。'}
    if(now-hold<holdMs)return waiting
    if(!Number.isFinite(reading.low)||!Number.isFinite(reading.high)||reading.low>reading.high)return waiting
    const point=observation(range,target,{mean:reading.mean,low:Math.min(reading.low,raw),high:Math.max(reading.high,raw)},fraction)
    if(!point)return waiting
    return {side,label,prompt:'可记录'+label+'方向的读数。',point}
  }
  function pair(){
    return press&&release?{field:channel,target:mark,press,release}:null
  }
  function summary(){
    if(!press&&!release)return ''
    if(!press||!release){
      const point=press||release
      return '已记录'+(press?'踩下':'松开')+'方向的映射均值 '+point.mean.toFixed(5)+'。请从另一侧回到同一刻度。'
    }
    return describePedalReturn(readPedalReturn(range,pair(),fraction))
  }
  return {
    clear,disarm,summary,pair,
    update(field,profile,target,reading,now,record=false){
      const attempt=sample(field,profile,target,reading,now)
      if(record&&attempt.point){
        if(attempt.side==='press')press=attempt.point
        else release=attempt.point
        disarm()
        return {prompt:'请重新离开刻度再靠近。',saved:true}
      }
      return attempt
    }
  }
}