// Gamepad actuator promises may resolve at the end of the effect. These times
// describe API completion only. They cannot establish physical motor latency.
const capacity=64
const routes={'dual-rumble':'握把双马达','trigger-rumble':'扳机接口',pulse:'单马达'}
const contexts={drive:'驾驶',preview:'试振与模拟路感'}

export function recordMotorTiming(store,context,type,start,attempt,end,duration,recovered){
  if(!Object.hasOwn(routes,type)||!Object.hasOwn(contexts,context))return null
  if(![start,attempt,end,duration].every(Number.isFinite)||start<0||attempt<start||end<attempt||duration<=0)return null
  if(!recovered&&attempt!==start)return null
  const totalMs=Math.round(end-start),fallbackWaitMs=Math.round(attempt-start)
  const timing={totalMs,routeMs:totalMs-fallbackWaitMs,fallbackWaitMs}
  const group=store[context]??={}
  const ring=group[type]??={next:0,values:[]}
  ring.values[ring.next]={...timing,durationMs:Math.round(duration),recovered:!!recovered}
  ring.next=(ring.next+1)%capacity
  return timing
}

function distribution(samples,key){
  const sorted=samples.map(sample=>sample[key]).sort((a,b)=>a-b)
  const value=p=>sorted[Math.ceil(p*sorted.length)-1]
  return {medianMs:value(0.5),p95Ms:value(0.95),maximumMs:sorted.at(-1)}
}
export function motorTimingSummary(store){
  const summary={}
  for(const context of Object.keys(contexts))for(const type of Object.keys(routes)){
    const samples=store?.[context]?.[type]?.values
    if(!samples?.length)continue
    const retries=samples.filter(sample=>sample.recovered)
    const group=summary[context]??={}
    group[type]={samples:samples.length,recovered:retries.length,
      total:distribution(samples,'totalMs'),route:distribution(samples,'routeMs'),
      requested:distribution(samples,'durationMs'),fallback:retries.length?distribution(retries,'fallbackWaitMs'):null}
  }
  return summary
}

function validDistribution(values,samples,minimum){
  if(!values)return false
  const {medianMs,p95Ms,maximumMs}=values
  return [medianMs,p95Ms,maximumMs].every(value=>Number.isSafeInteger(value)&&value>=minimum&&value<=60000)&&
    medianMs<=p95Ms&&p95Ms<=maximumMs&&(samples>1||medianMs===maximumMs)&&(samples>=20||p95Ms===maximumMs)
}
function validSummary(result){
  const {samples,recovered,total,requested,route,fallback}=result??{}
  if(!Number.isInteger(samples)||samples<1||samples>capacity||!Number.isInteger(recovered)||recovered<0||recovered>samples)return false
  if(!validDistribution(total,samples,0)||!validDistribution(requested,samples,1)||!validDistribution(route,samples,0))return false
  if(recovered?!validDistribution(fallback,recovered,0):fallback!==null)return false
  if(recovered&&(fallback.maximumMs>total.maximumMs||route.maximumMs+fallback.maximumMs<total.maximumMs))return false
  return ['medianMs','p95Ms','maximumMs'].every(key=>recovered?route[key]<=total[key]:route[key]===total[key])
}

export function motorTimingLines(summary){
  const lines=[]
  for(const context of Object.keys(contexts))for(const type of Object.keys(routes)){
    const result=summary?.[context]?.[type]
    if(!validSummary(result))continue
    const {samples,recovered,total,requested,fallback}=result
    const tail=samples>=20?`，95% 在 ${total.p95Ms} 毫秒以内`:`，最长 ${total.maximumMs} 毫秒`
    const wait=recovered?`，其中 ${recovered} 次回退，回退前等待中位数 ${fallback.medianMs} 毫秒`:''
    lines.push(`${contexts[context]} · ${routes[type]}最近 ${samples} 次成功请求，设定时长中位数 ${requested.medianMs} 毫秒，接口完成耗时中位数 ${total.medianMs} 毫秒${tail}${wait}。`)
  }
  return lines
}
