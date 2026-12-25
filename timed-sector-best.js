// Complete, valid laps are supplied by the current timing profile only.
export function recordSectorBest(prior,{number,time,segments}){
  if(!Number.isSafeInteger(number)||number<2||!Number.isFinite(time)||time<=0||
    !Array.isArray(segments)||segments.length!==3||
    ![0,1,2].every(i=>Number.isFinite(segments[i])&&segments[i]>0)||
    (prior&&number<=prior.last))return prior
  const sum=segments[0]+segments[1]+segments[2]
  if(Math.abs(sum-time)>Math.max(1e-7,time*1e-10))return prior
  const sectors=segments.map((seconds,index)=>{
    const saved=prior?.sectors[index]
    return saved&&saved.seconds<=seconds?saved:{number,seconds}
  })
  const best=prior&&prior.best.time<=time?prior.best:{number,time}
  return {last:number,count:(prior?.count??0)+1,sectors,best}
}

export function sectorBestSummary(group){
  if(!group||group.count<2)return
  const time=group.sectors.reduce((sum,{seconds})=>sum+seconds,0)
  return {time,gain:Math.max(0,group.best.time-time),best:group.best,sectors:group.sectors,count:group.count}
}
