// Stations come from the numbered bends in monza.js.  The public spectator
// plan locates the blocks, while row counts and dimensions are estimates.
// Local X is across the road and Z points towards approaching cars.
export function suzukaSites(track){
  if(track.id!=='JP')return []
  const t=Object.fromEntries(track.landmarks.map(turn=>[turn.turn,turn]))
  const sites=[]
  const stand=(label,station,side,span,rows,blocks,extra=4.8)=>{
    sites.push({id:'suzuka-'+label,label,station,side,span,rows,blocks,depth:2.5+rows*.85,extra,type:'stand',range:840})
  }
  stand('C',t[3].entry-65,-1,78,10,5)
  stand('D',t[5].distance-9,-1,44,8,3,8.5)
  stand('D2',t[6].distance+25,-1,42,8,3)
  stand('E',t[7].entry+16,1,65,10,4)
  stand('I',t[11].exit+34,1,44,8,3)
  stand('M',t[14].distance+5,1,44,6,3,7)
  stand('R',t[18].distance-9,-1,53,9,4,6.5)
  for(const [label,station,side] of [['T5',t[5].distance+22,1],['T11',t[11].exit+33,-1]]){
    sites.push({id:'suzuka-'+label+'-screen',station,side,depth:2.8,span:10.4,extra:3.4,type:'screen',range:750})
  }
  sites.push({id:'suzuka-hairpin-workshops',station:t[10].exit+27,side:1,depth:11,span:34,extra:13,type:'workshop',range:900})
  return sites
}

export function reserveSuzukaSites(track,zones){
  for(const site of suzukaSites(track))zones.push([site.station,site.side,Math.ceil(site.span/2)+6,Math.ceil(site.depth+site.extra+8)])
}
