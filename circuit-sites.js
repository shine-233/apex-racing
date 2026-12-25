import {reserveSuzukaSites} from './suzuka-sites.js'

// Station along the centreline, side, footprint, yaw, optional extra offset
// and visibility radius. Side zero is a bridge with its own supports.
export function circuitSites(track){
  const turns=track.landmarks
  if(track.id==='PT')return [
    ['torre-vip',turns.find(turn=>turn.name==='Torre VIP').distance,-1,47.8,47.8,0,12.9,1340]
  ]
  if(track.id==='JP')return [
    ['s-curves-deck',turns[2].exit-10,1,6.34,6.54,0],
    ['degner-medical',turns[7].entry-56,-1,6.27,8.74,0],
    ['hairpin-tower',turns[10].distance+15,1,5.2,5.17,0],
    ['spoon-billboard',turns[12].exit+39,1,12.85,2.85,.35],
    ['130r-shelter',turns[14].exit-33,1,5.77,14.62,0],
    ['casio-panel',turns[15].exit+7,-1,6.58,1.73,.27],
    ['park-observation-tower',turns[4].distance+126,-1,4.9,4.9,0,12,965],
    ['amusement-coaster',391,-1,69,92,0,59,1220]
  ]
  if(track.id==='GB'){
    const mark=name=>turns.find(turn=>turn.name===name)
    const copse=mark('Copse'),stowe=mark('Stowe')
    return [
      ['airfield-hangar-0',stowe.entry-463,1,33.4,48.5,.035,68,1240],
      ['airfield-hangar-1',stowe.entry-403,1,33.4,48.5,.035,64,1240],
      ['hangar-bridge',stowe.entry-328,0,58,5.87,0,0,900],
      ['stowe-grandstand',stowe.entry+24,1,14.8,31.5,.04,4,980],
      ['copse-marshals',copse.distance+33,-1,7.4,8.8,.1,0,620],
      ['becketts-tower',mark('Becketts II').exit+37,1,5.2,5.2,0,0,720],
      ...Array.from({length:4},(_,i)=>['escapade-'+i,copse.exit+65+i*41.8,-1,18.9,38.3,.024,18+i%2*3,940]),
      ...Array.from({length:3},(_,i)=>['national-pits-'+i,copse.entry-355+i*52.5,1,18.6,51.9,0,12,920])
    ]
  }
  if(track.id==='BE'){
    const mark=name=>turns.find(turn=>turn.name===name)
    const at=(name,delta=0)=>mark(name).distance+delta
    return [
      ['eau-rouge-terrace',at('Eau Rouge',-38),-1,12.6,27.5,.08,3,920],
      ['les-combes-platform',at('Les Combes I',-42),1,16.8,35.2,.03,8,900],
      ['bruxelles-control',at('Bruxelles',20),-1,8.4,12.5,.12,2,760],
      ['pouhon-gallery',at('Pouhon I',-42),1,17.5,31.5,.04,8,860],
      ['fagnes-marshals',at('Fagnes I',38),-1,7.1,9.2,.08,0,650],
      ['stavelot-grandstand',at('Stavelot',-35),1,19.4,43.5,.025,11,920],
      ['bus-stop-bridge',at('Bus Stop I',20),0,46,10.6,0,0,900]
    ]
  }
  if(track.id==='CN'){
    const mark=name=>turns.find(turn=>turn.name===name)
    const at=(name,delta=0)=>mark(name).distance+delta
    return [
      ['shanghai-t1-tower',at('螺旋弯入口',-38),-1,10.2,13.5,.12,5,790],
      ['shanghai-t6-deck',at('高速左弯',-34),1,15.8,28,.04,7,820],
      ['shanghai-t11-marshals',at('慢速左弯',28),-1,7.1,9.4,.08,0,650],
      ['shanghai-backstraight-screen',at('大直道入口',420),1,13.2,25,.02,9,850],
      ['shanghai-t14-grandstand',at('末段发夹',-52),-1,21.5,46,.02,13,960],
      ['shanghai-pit-tower',at('终点弯',-64),1,12.2,19,.03,4,880]
    ]
  }
  if(track.id==='ZA'){
    const mark=name=>turns.find(turn=>turn.name===name)
    const at=(name,delta=0)=>mark(name).distance+delta
    return [
      ['kyalami-sunset-grandstand',at('Sunset',-35),1,18.2,43,.025,7,920],
      ['kyalami-crowthorne-tower',at('Crowthorne',35),-1,7.4,9.6,.08,0,700],
      ['kyalami-leukop-platform',at('Leukop',-40),1,16.4,31,.04,8,860],
      ['kyalami-paddock-bridge',at('Jukskei',30),0,43,10.6,0,0,900]
    ]
  }
  if(track.id!=='DE2')return []
  const station=new Map(turns.map(({name,distance})=>[name,distance]))
  const at=name=>station.get(name)
  const straight=fraction=>at('Galgenkopf')+(at('Antoniusbuche')-at('Galgenkopf'))*fraction
  return [
    ['flugplatz-windsock',at('Flugplatz')+50,1,2.05,2,0],
    ['schwedenkreuz',at('Schwedenkreuz')+28,1,2.9,2.2,.12,0,760],
    ['aremberg-bridge',at('Aremberg')+110,0,77.3,11.4,0,0,810],
    ['breidscheid-inn',at('Breidscheid')-48,-1,11.7,15.8,.14,3],
    ['breidscheid-house',at('Breidscheid')-23,-1,9.67,12.12,.22,7],
    ['adenau-workshop',at('Breidscheid')+41,1,10.3,16.84,.09,2],
    ['brunnchen-camp',at('Brünnchen')-36,-1,12.4,19.4,.05],
    ['brunnchen-terrace',at('Brünnchen')+8,-1,9.5,18.6,0],
    ['pflanzgarten-deck',at('Pflanzgarten I')+35,-1,6.25,11.95,0],
    ['dottinger-halle',straight(.68),-1,15.8,29.7,.02,5.5,960],
    ['dottinger-mast',straight(.69),-1,6.9,6.9,0,9,1450]
  ]
}

export function reserveCircuitSites(track,zones){
  if(track.id==='JP')reserveSuzukaSites(track,zones)
  for(const [name,station,side,width,depth,turn,extra=0] of circuitSites(track)){
    // Outlying buildings use the terrain tree index instead of blocking the
    // intervening strip of grass, service roads and spectator facilities.
    if(name==='amusement-coaster'||name.startsWith('airfield-hangar-'))continue
    const span=depth*Math.cos(turn)+width*Math.abs(Math.sin(turn))
    const across=width*Math.cos(turn)+depth*Math.abs(Math.sin(turn))
    zones.push([station,side,Math.ceil(span*.5)+6,Math.ceil(across*(side?1:.5)+extra+9)])
  }
}
