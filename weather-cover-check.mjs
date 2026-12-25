import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {cars,route,tracks} from './catalog.js'
import {chassis,footprint,recordWaterTrail} from './tyres.js'
import {coveredSection,deckPlanes,displacedWater,rainfallWind,rainShelter,releaseWater,sampledWash,sampleSpray,shelter,sprayWash,waterFilm,windscreenRain} from './weather-cover.js'

const winds=[[2.215,.7],[-2.215,-.7],[0,0],[0,4],[0,-4]]
const flat={track:{id:'IT',length:5793,width:8},step:3,get:index=>({x:0,y:0,z:-index*3,rx:1,rz:0,yaw:0})}
const spans=[[6.175,6.885,1.54],[8.93,9.21,1.75]]

function reference(distance,band){
  const slope=-rainfallWind.south/(6.5+2.31*band)
  let gap=Infinity
  for(const [low,high,half] of spans){
    const start=(low-1)*slope,end=(high-1)*slope
    gap=Math.min(gap,Math.abs(distance-.5*(start+end))-half-.5*Math.abs(start-end))
  }
  const cover=Math.min(1,Math.max(0,(.85-gap)/1.7))
  return cover*cover*(3-2*cover)
}

function compareBands(){
  const station=coveredSection(flat.track,1611)[0]
  let error=0,single=0,peak=0,samples=0
  for(const [east,south] of winds){
    Object.assign(rainfallWind,{east,south})
    for(let tick=-160;tick<=160;tick++){
      const distance=tick*.05
      let mean=0
      for(let band=0;band<128;band++)mean+=reference(distance,band/127)/128
      const difference=Math.abs(rainShelter(flat,station+distance,0,1)-mean)
      error+=difference;peak=Math.max(peak,difference);samples++
      single+=Math.abs(reference(distance,.5)-mean)
    }
  }
  assert.ok(error<single*.15&&peak<.02,JSON.stringify({error,single,peak}))
  console.log('128-band Monza reference',{samples,mean:error/samples,single:single/samples,peak})
}

function tunnelWalls(){
  const path={...flat,track:{id:'MC',length:3300,width:8}}
  Object.assign(rainfallWind,{east:5,south:0})
  assert.equal(rainShelter(path,1692,-11,1.55),1)
  assert.equal(rainShelter(path,1695,-11,1.55),0)
  assert.equal(rainShelter(path,1695,-11.6,1.55),15/16)
  rainfallWind.east=-5
  assert.equal(rainShelter(path,1695,11,1.55),1)
  assert.equal(rainShelter(path,1695,-11,1.55),1)
  rainfallWind.east=5
  assert.equal(rainShelter(path,1695,-11,1.55),0)
}

function compareCurved(){
  const source=readFileSync(new URL('./weather-cover.js',import.meta.url),'utf8')
  const bundle=buildSync({stdin:{contents:source+`\nexport function referenceRun(path,station,wind,points){
    Object.assign(rainfallWind,wind)
    const track=path.track,frame=rainFrame(path,coveredSection(track,station))
    const deck=frame.layers??frame.rainTunnel
    for(let index=-1;index<128;index++){
      const slope=rainSlope(index<0?.5:index/127)
      for(const sample of points){
        const {x,y,z}=trackPosition(frame.path,sample.at,sample.side,frame.point)
        const cover=bandCover(track,deck,frame.point,x,y+sample.height,z,slope)
        if(index<0)sample.single=cover
        else sample.mean+=cover/128
      }
    }
  }
  export function ingressRun(path,station,side,wind,level){
    Object.assign(rainfallWind,wind)
    const frame=rainFrame(path,coveredSection(path.track,station)),deck=level?frame.walls:frame.tunnelSpray
    const point=trackPosition(path,station,side,{}),{x,z}=point,y=point.y+(level||0),height=deck.maximum-y
    const rays=wallRainBands(frame,x,y,z,deck)
    const refined=rays?rays.open/128:1
    let reference=0,basic=0
    for(let index=0;index<128;index++){
      const slope=rainSlope(index/127)
      if(!panelScreened(deck,x,y,z,x-height*slope.east,deck.maximum,z-height*slope.south))reference+=1/128
    }
    for(let index=0;index<32;index++){
      const slope=rainSlope((index*4+1.5)/127)
      if(!panelScreened(deck,x,y,z,x-height*slope.east,deck.maximum,z-height*slope.south))basic+=1/32
    }
    return {reference,basic,refined}
  }
  export function rainFanRun(){
    const frame={}
    let checked=0,discarded=0,partial=0
    for(const angle of [-2.1,-.49,.4,1.96])for(const grade of [-.19,0,.13]){
      const rx=Math.cos(angle),rz=Math.sin(angle)
      const crossing={x:4,z:2,rx,rz,grade}
      const panel=tunnelBlock(crossing,0,0,3.6,1,6.2,.93,grade)
      for(const cross of [-8,-3,0,5,8])for(const along of [-3,0,3]){
        rainfallWind.east=cross*rx+along*rz;rainfallWind.south=cross*rz-along*rx
        for(let tick=-16;tick<=16;tick++){
          const level=.35+(tick+16)%7*.46,height=panel.maximum-level
          const distance=tick*.14
          const east=4+cross*.32*rx+distance*rz,south=2+cross*.32*rz-distance*rx
          const rays=wallRainBands(frame,east,level,south,panel)
          const {dx,dz}=frame.wallRays
          const excluded=!rainFanIntersects(panel,east,level,south,height,dx[0],dz[0],dx[127],dz[127])
          let open=0
          for(let index=0;index<128;index++){
            const covered=wallCrossing(panel,east,level,south,east+height*dx[index],panel.maximum,south+height*dz[index])
            if(!covered)open++
            if(covered!==!!(rays&&(!rays.open||rays.blocked[index])))throw Error('Incorrect tunnel fan masking')
          }
          if(excluded){
            if(open!==128)throw Error('Incorrect tunnel fan rejection')
            discarded++
          }
          if(open>0&&open<128)partial++
          checked++
        }
      }
    }
    return {checked,discarded,partial}
  }
  export function combinedRain(path,station,side,level,wind){
    Object.assign(rainfallWind,wind)
    const frame=rainFrame(path,coveredSection(path.track,station)),walls=frame.walls,deck=frame.rainTunnel
    const point=trackPosition(path,station,side,{}),{x,z}=point,y=point.y+level,height=walls.maximum-y
    const rays=wallRainBands(frame,x,y,z)
    if(!rays?.open)return
    const cache=frame.projection??=rainProjection()
    const shadow=cache.center.shadow??=rainShadow(deck,cache.center)
    point.x=x+shadow.east*y;point.z=z+shadow.south*y
    const distance=roofDistance(shadow,point,true)
    if(distance>=1||distance<=-4)return
    const rise=(point.edgeHeight??(deck.minimum+deck.maximum)*.5)-y
    let reference=0,basic=0
    for(let index=0;index<128;index++){
      const slope=rainSlope(index/127)
      const blocked=panelScreened(walls,x,y,z,x-height*slope.east,walls.maximum,z-height*slope.south)
      reference+=(blocked?1:shiftedCover(path.track,shadow,point,x,y,z,rise,slope.east,slope.south))/128
    }
    for(let index=0;index<32;index++){
      const slope=rainSlope((index*4+1.5)/127)
      const blocked=panelScreened(walls,x,y,z,x-height*slope.east,walls.maximum,z-height*slope.south)
      basic+=(blocked?1:shiftedCover(path.track,shadow,point,x,y,z,rise,slope.east,slope.south))/32
    }
    return {reference,basic,refined:rainShelter(path,station,side,level)}
  }
  export function visibilityRun(path,station,side,start=side,wind=0,reference=false,summary){
    Object.assign(rainfallWind,{east:wind,south:0})
    const frame=rainFrame(path,coveredSection(path.track,station)),deck=frame.tunnelSpray
    const source=trackPosition(frame.path,station,side,{}),target=trackPosition(frame.path,station,0,{})
    const points=[target.x,target.z,target.y+1.75]
    const origin=trackPosition(frame.path,station,start,{}),age=.4,duration=.8,flight=age*(1-.41*age/duration)
    const windScale=.67*age**2/duration
    const drift=windScale*windExposure(portalDistance(frame.entrance,frame.exit,source.x,source.z))
    const wake={east:source.x+wind*drift,level:source.y+1.75,south:source.z,windScale,wind:drift,
      startX:origin.x,height:origin.y+1.75,startZ:origin.z,rateX:(source.x-origin.x)/flight,
      lift:(source.y-origin.y)/flight,rateZ:(source.z-origin.z)/flight,flight}
    const cloud={deck,entrance:frame.entrance,exit:frame.exit}
    if(summary){
      const samples=[]
      for(const hand of [-1,1])for(const level of [.75,1.2,1.75]){
        const point=trackPosition(frame.path,station,hand*.7,{})
        samples.push(point.x,point.z,point.y+level)
      }
      cloud.screenPose={points:samples}
      screenBounds(cloud.screenPose)
    }
    const mask=plumeMask(cloud,wake,source,.65,duration)
    if(summary){
      const samples=cloud.screenPose.points
      const bypass=wake.clearScreen
      if(bypass)summary.clear++
      for(let slot=0;slot<6;slot++){
        const visible=plumeVisibility(deck,wake,samples,slot,source,.65,mask)
        const direct={...wake}
        const precise=plumeMask({...cloud,screenPose:null},direct,source,.65,duration)
        if(visible!==plumeVisibility(deck,direct,samples,slot,source,.65,precise))summary.errors++
        summary.count++
      }
      return
    }
    if(reference){
      let visible=0
      const bands=reference
      for(let index=1-bands;index<bands;index++){
        const offset=.65*index/bands
        const launch=trackPosition(frame.path,station,start+offset,{})
        const finish=trackPosition(frame.path,station,side+offset,{})
        if(mistBlocked(deck,frame.entrance,frame.exit,launch.x,launch.y+1.75,launch.z,wake.rateX,wake.lift,wake.rateZ,flight,duration))continue
        const shift=windScale*windExposure(portalDistance(frame.entrance,frame.exit,finish.x,finish.z))
        if(!panelScreened(deck,finish.x+wind*shift,finish.y+1.75,finish.z,target.x,target.y+1.75,target.z))visible+=bands-Math.abs(index)
      }
      return visible/(bands*bands)
    }
    return plumeVisibility(deck,wake,points,0,source,.65,mask)
  }`,resolveDir:fileURLToPath(new URL('.',import.meta.url))},write:false,bundle:true,platform:'node',format:'cjs'})
  const module={exports:{}}
  Function('module',bundle.outputFiles[0].text)(module)
  const fan=module.exports.rainFanRun()
  assert.ok(fan.discarded>0&&fan.partial>0)
  console.log('Rain fan vs individual rays',fan)
  for(const id of ['FR','MC']){
    const path=route(tracks.find(track=>track.id===id))
    const station=id==='FR'?759:1695,portals=id==='FR'?[759]:[1575,1815]
    let samples=0,error=0,single=0,peak=0,above=0,aboveSingle=0
    for(const [east,south] of [[2.215,.7],[-3,-4],[3,4]]){
      Object.assign(rainfallWind,{east,south})
      const points=[]
      for(const portal of portals)for(const side of [-3,0,3])for(const height of [.2,1,2.2,3.4])for(let tick=-160;tick<=160;tick++){
        points.push({at:portal+.1*tick,side,height,mean:0})
      }
      module.exports.referenceRun(path,station,rainfallWind,points)
      for(const sample of points){
        const difference=Math.abs(rainShelter(path,sample.at,sample.side,sample.height)-sample.mean)
        error+=difference;peak=Math.max(peak,difference);samples++
        single+=Math.abs(sample.single-sample.mean)
        if(sample.height>2){above+=difference;aboveSingle+=Math.abs(sample.single-sample.mean)}
      }
    }
    console.log(id,'128-band geometry',{samples,mean:error/samples,single:single/samples,peak,highMean:above/(samples/2),highSingle:aboveSingle/(samples/2)})
    assert.ok(error<single*.65&&peak<.08,`${id} rain projection`)
    assert.ok(above<aboveSingle*.7,`${id} high elevation projection`)
  }
  const path=route(tracks.find(track=>track.id==='MC')),sample=module.exports.visibilityRun
  let maximumVisibilityStep=0,totalError=0,coarseError=0,checks=0
  for(const wind of [-3,0,3]){
    assert.equal(sample(path,1695,-11,-11,wind),1)
    assert.equal(sample(path,1695,-8,-11,wind),1)
    assert.equal(sample(path,1692,-8,-11,wind),0)
    assert.equal(sample(path,1695,8,11,wind),0)
    for(const [station,hand] of [[1692,-1],[1695,1]]){
      const visibility=[]
      for(let tick=0;tick<=60;tick++){
        const side=(8+tick*.05)*hand
        visibility.push(sample(path,station,side,side,wind))
        const reference=sample(path,station,side,side,wind,128)
        totalError+=Math.abs(visibility.at(-1)-reference)
        coarseError+=Math.abs(sample(path,station,side,side,wind,8)-reference)
        checks++
      }
      assert.equal(visibility[0],1)
      assert.equal(visibility.at(-1),0)
      assert.ok(visibility.some(value=>value>0&&value<1),`Tunnel spray has no partial side-wall visibility at ${station} m`)
      for(let index=1;index<visibility.length;index++){
        const step=visibility[index-1]-visibility[index]
        maximumVisibilityStep=Math.max(maximumVisibilityStep,step)
        assert.ok(step>=0&&step<=.08,`Tunnel spray visibility step ${step} at ${station} m`)
      }
    }
  }
  assert.ok(totalError<coarseError*.85)
  console.log('Tunnel spray visibility over 5 cm',{maximumVisibilityStep,mean:totalError/checks,coarse:coarseError/checks,checks})
  let partial=0
  for(const portal of [1575,1815])for(const wind of [-5,5])for(const hand of [-1,1]){
    for(let tick=-16;tick<=16;tick++){
      const station=portal+tick*.25,side=hand*(path.get(Math.round(station/path.step)).width+4.1)
      const visible=sample(path,station,side,side,wind)
      const reference=sample(path,station,side,side,wind,128)
      assert.ok(Math.abs(visible-reference)<.01,'Tunnel entrance spray differs from 255-ray reference')
      if(visible>0&&visible<1)partial++
    }
  }
  assert.ok(partial>0)
  let slowPeak=0
  for(const [station,hand] of [[1692,-1],[1695,1]])for(const wind of [-3,0,3]){
    let previous=1
    for(let tick=0;tick<=300;tick++){
      const side=(8+tick*.01)*hand
      const current=sample(path,station,side,side,wind)
      slowPeak=Math.max(slowPeak,Math.abs(current-previous))
      previous=current
    }
  }
  assert.ok(slowPeak<.025)
  console.log('Tunnel spray visibility over 1 cm',{slowPeak})
  const summary={count:0,clear:0,errors:0}
  for(const station of [1575,1692,1695,1815])for(const wind of [-5,0,5])for(let side=-11;side<=11;side++){
    sample(path,station,side,side,wind,false,summary)
  }
  assert.ok(summary.clear>0&&summary.clear<summary.count/6&&summary.errors===0,JSON.stringify(summary))
  console.log('Tunnel screen bounds',summary)
  let refinedError=0,basicError=0,ingressCount=0
  for(const station of [1585,1665,1695,1785]){
    const {rx,rz}=path.get(Math.round(station/path.step))
    for(const cross of [4,5,6,7])for(const along of [-1.2,0,1.2]){
      const wind={east:rx*cross+rz*along,south:rz*cross-rx*along}
      for(let tick=0;tick<=120;tick++){
        const {reference,basic,refined}=module.exports.ingressRun(path,station,-8+tick*.05,wind)
        refinedError+=Math.abs(reference-refined)
        basicError+=Math.abs(reference-basic)
        ingressCount++
      }
    }
  }
  console.log('Tunnel ingress vs 128 rays',{ingressCount,refined:refinedError/ingressCount,basic:basicError/ingressCount})
  assert.ok(refinedError<basicError*.05)
  let glassSamples=0,glassError=0,initialError=0
  for(const height of [1,1.25,1.55,1.75,2])for(const east of [6,7,8])for(const south of [-1.2,0,1.2]){
    const test={...flat,track:{id:'MC',length:3300,width:8}}
    Object.assign(rainfallWind,{east,south})
    for(let tick=0;tick<=180;tick++){
      const station=1695+tick/60
      const {reference,basic}=module.exports.ingressRun(test,station,-11.5,rainfallWind,height)
      if(reference===0||reference===1)continue
      const observed=1-rainShelter(test,station,-11.5,height)
      glassError+=Math.abs(observed-reference)
      initialError+=Math.abs(basic-reference)
      glassSamples++
    }
  }
  console.log('Open tunnel side at windscreen height',{glassSamples,glassError,initialError})
  assert.ok(glassSamples>50&&glassError<initialError*.3)
  const edgeTrack={...flat,track:{id:'MC',length:3300,width:8}}
  let clearEdges=0,blockedEdges=0
  for(const east of [6,7,8])for(const south of [-1.3,.65,1.3]){
    Object.assign(rainfallWind,{east,south})
    const corner=1698-.575-(south>0?1.69:.51)*south/(east+Math.sign(-south)*.315)
    for(let tick=-15;tick<=900;tick++){
      const station=tick<0?corner-tick/100000:1697+tick/1000
      const {reference,basic}=module.exports.ingressRun(edgeTrack,station,-11.5,rainfallWind,1.55)
      if(reference===basic||basic!==0&&basic!==1)continue
      const observed=1-rainShelter(edgeTrack,station,-11.5,1.55)
      assert.equal(observed,reference,JSON.stringify({station,east,south,basic,observed,reference}))
      if(basic===0)blockedEdges++
      else clearEdges++
    }
  }
  console.log('Tunnel edge-only rain bands',{clearEdges,blockedEdges})
  assert.ok(clearEdges>0&&blockedEdges>0)
  let mixedCount=0,mixedError=0,mixedBasic=0
  for(const east of [2,3,4,5])for(const south of [-1.5,0,1.5]){
    const test={...flat,track:{id:'MC',length:3300,width:8}}
    for(const level of [1,1.5,2])for(const side of [-11,-10,-9,-8,-7])for(let tick=0;tick<=60;tick++){
      const result=module.exports.combinedRain(test,1695+tick*.05,side,level,{east,south})
      if(!result)continue
      mixedCount++
      mixedError+=Math.abs(result.refined-result.reference)
      mixedBasic+=Math.abs(result.basic-result.reference)
    }
  }
  console.log('Mixed tunnel roof and pillar cover',{mixedCount,mean:mixedError/mixedCount,previous:mixedBasic/mixedCount})
  assert.ok(mixedCount>50&&mixedError<mixedBasic*.2)
}

function place(driver,progress,clock){
  const {path}=driver,phase=progress/path.step,index=Math.floor(phase),part=phase-index
  const start=path.get(index),end=path.get(index+1)
  const interpolate=key=>start[key]+(end[key]-start[key])*part
  Object.assign(driver,{progress,clock,x:interpolate('x'),y:interpolate('y'),z:interpolate('z'),
    yaw:Math.atan2(interpolate('rz'),interpolate('rx')),road:start})
}

const screen=(side,level)=>[side*(.68-.11*level),.65+.46*level,-.95+.51*level]

function stationaryRain(){
  for(const [id,station] of [['FR',764],['MC',1575]]){
    const path=route(tracks.find(track=>track.id===id))
    const driver={car:cars[33],path,side:0,started:true,speed:0}
    place(driver,station,1)
    const height=driver.y
    const wind={east:driver.road.rz*4,south:-driver.road.rx*4}
    Object.assign(rainfallWind,wind)
    const roof=rainShelter(path,station,0,1)
    for(const invalid of [NaN,Infinity,-Infinity]){
      assert.equal(rainShelter(path,station,0,invalid),0)
      assert.equal(rainShelter(path,station,invalid,1),0)
      assert.equal(rainShelter(path,invalid,0,1),0)
    }
    assert.equal(rainShelter(path,station,0,32),0)
    assert.equal(rainShelter(path,station,0,1),roof)
    const forward=windscreenRain(driver,screen).mean
    Object.assign(rainfallWind,{east:-wind.east,south:-wind.south})
    const reversed=windscreenRain(driver,screen).mean
    assert.ok(Math.abs(forward-reversed)>.1,`${id} changed wind at rest`)
    Object.assign(rainfallWind,wind)
    driver.y=height+32
    assert.equal(windscreenRain(driver,screen).mean,1)
    driver.y=height
    assert.equal(windscreenRain(driver,screen).mean,forward)
    driver.resetSerial=1
    assert.equal(windscreenRain(driver,screen).mean,forward)
  }
}

function gustCrossing(){
  const station=coveredSection(flat.track,1611)[0]
  const crossing=(prior,south)=>{
    const driver={car:cars[33],path:flat,side:0,started:true,speed:100}
    Object.assign(rainfallWind,{east:0,south:prior})
    place(driver,station-5,1)
    windscreenRain(driver,screen)
    rainfallWind.south=south
    place(driver,station+5,1.1)
    const exposure=windscreenRain(driver,screen).mean
    assert.equal(windscreenRain(driver,screen).mean,exposure)
    rainfallWind.south=south+.5
    const gust=windscreenRain(driver,screen).mean
    assert.ok(gust>.4&&gust<.85)
    rainfallWind.south=south
    assert.equal(windscreenRain(driver,screen).mean,exposure)
    driver.resetSerial=1
    assert.equal(windscreenRain(driver,screen).mean,1)
    return exposure
  }
  for(const wind of [-1,0,1]){
    const steady=crossing(wind,wind)
    assert.ok(steady>.5&&steady<.8)
    assert.equal(crossing(wind+.001,wind),steady)
    assert.equal(crossing(-wind,wind),steady)
  }
}

function tunnelApertures(){
  const path={...flat,track:{id:'MC',length:3300,width:8}}
  const pane=()=>[0,1.542,0]
  Object.assign(rainfallWind,{east:5,south:0})
  let maximum=0,count=0
  for(const distance of [6,12])for(const direction of [-1,1])for(let tick=-10;tick<=10;tick++){
    const offset=tick*.01
    const driver={car:cars[33],path,side:-11,started:true,speed:100*direction}
    const start=1689+offset
    place(driver,start,1)
    driver.x=driver.side
    assert.equal(windscreenRain(driver,pane).mean,1)
    place(driver,start+direction*distance,1+distance/100)
    driver.x=driver.side
    const exposure=windscreenRain(driver,pane).mean
    const error=Math.abs(exposure-(1-1.15/6))
    assert.ok(error<.003,`Pillar exposure ${exposure} at ${distance} m`)
    maximum=Math.max(maximum,error);count++
    assert.equal(windscreenRain(driver,pane).mean,exposure)
    driver.clock+=1/60
    driver.speed=0
    assert.equal(windscreenRain(driver,pane).mean,1)
  }
  console.log('Swept tunnel pillar exposure',{maximum,count})
}

function tunnelGusts(){
  const path={...flat,track:{id:'MC',length:3300,width:8}}
  const pane=(side,level)=>[side*.53,1.24+.65*level,-.47+.32*level]
  const series=(wind,prior,repeat,direction)=>{
    const driver={car:cars[33],path,side:-11,started:true,speed:60*direction}
    const fields=[]
    for(let frame=0;frame<=8;frame++){
      place(driver,1692+direction*frame*.84,1+frame*.014)
      driver.x=driver.side
      Object.assign(rainfallWind,{east:frame?wind:prior,south:1.4})
      if(frame&&repeat){
        rainfallWind.east=-wind
        windscreenRain(driver,pane)
        rainfallWind.east=wind
      }
      const field=windscreenRain(driver,pane)
      if(frame)fields.push([field.mean,field.peak,...field.levels])
      assert.equal(windscreenRain(driver,pane),field)
    }
    return fields
  }
  for(const wind of [5,7])for(const direction of [-1,1]){
    const steady=series(wind,wind,false,direction)
    assert.deepEqual(series(wind,-wind,false,direction),steady)
    assert.deepEqual(series(wind,wind,true,direction),steady)
  }
}

function rotatingTunnelPane(){
  const path={...flat,track:{id:'MC',length:3300,width:8}}
  Object.assign(rainfallWind,{east:5,south:0})
  let count=0,maximum=0
  for(const hand of [-1,1])for(const sign of [-1,1])for(const center of [0,Math.PI]){
    const pane=()=>[hand,1.542,0]
    const driver={car:cars[33],path,started:true,speed:0,yawRate:sign*2,side:-11-hand*Math.cos(center)}
    for(const offset of [-.06,-.03,0,.03,.06]){
      const station=1698-.575+offset
      place(driver,station,1)
      driver.x=driver.side;driver.yaw=center-sign*.1
      windscreenRain(driver,pane)
      driver.clock+=.1
      driver.yaw=Math.atan2(Math.sin(center+sign*.1),Math.cos(center+sign*.1))
      const exposure=windscreenRain(driver,pane).mean
      const reference=.5-Math.asin(offset)/.2
      const error=Math.abs(exposure-reference)
      maximum=Math.max(maximum,error);count++
      assert.ok(error<.0021,JSON.stringify({offset,sign,hand,center,exposure,reference}))
    }
  }
  console.log('Turning in place next to pillar',{count,maximum})
}

function tiltedTunnelPane(){
  const path={...flat,track:{id:'MC',length:3300,width:8}},pane=()=>[0,1.55,0]
  let count=0,maximum=0
  for(const motion of ['pitch','roll','grade','bank'])for(const sign of [-1,1]){
    const turned=motion==='roll'||motion==='bank',yaw=turned?Math.PI*.5:0
    Object.assign(rainfallWind,{east:5,south:0})
    for(const offset of [-.04,-.02,0,.02,.04]){
      const driver={car:cars[33],path,started:true,speed:0,side:-11}
      const position=(clock,angle)=>{
        place(driver,1698-.575+offset,clock)
        driver.x=driver.side;driver.yaw=yaw
        if(motion==='grade'||motion==='bank')Object.assign(driver.road,{rx:Math.cos(yaw),rz:Math.sin(yaw),[motion]:angle})
        else driver[motion]=angle
      }
      position(1,-sign*.05)
      windscreenRain(driver,pane)
      position(1.1,sign*.05)
      const actual=windscreenRain(driver,pane).mean
      const expected=.5-offset/.155
      const difference=Math.abs(expected-actual)
      assert.ok(difference<.003,JSON.stringify({motion,sign,offset,expected,actual}))
      maximum=Math.max(maximum,difference);count++
    }
  }
  console.log('Pitch, roll and gradient at pillar',{count,maximum})
}

function waterFilmBoundary(path){
  const track=path?.track??{id:'MC',length:3300,width:8}
  Object.assign(rainfallWind,{east:2.215,south:.7})
  if(path)rainShelter(path,1815,0,1)
  let previousFilm=0,previousSky=0,maximumStep=0,maximumSkyStep=0,difference=0
  for(let index=0;index<=300;index++){
    const station=1810+index*.1
    const film=waterFilm(track,station,0,45),sky=1-shelter(track,station)
    assert.ok(film>=previousFilm-1e-9&&film<=1,`Water film at ${station} m`)
    assert.ok(sky>=previousSky-1e-9&&sky<=1,`Static exposure at ${station} m`)
    if(!path&&(station<=1811||station>=1816)){
      assert.equal(sky,station<=1811?0:1)
    }
    if(index===0||index===300)assert.equal(sky,index===0?0:1)
    if(sky===0||sky===1)assert.equal(film,sky)
    else assert.ok(film>0&&film<1)
    maximumStep=Math.max(maximumStep,film-previousFilm)
    maximumSkyStep=Math.max(maximumSkyStep,sky-previousSky)
    difference=Math.max(difference,Math.abs(film-sky))
    previousFilm=film;previousSky=sky
  }
  assert.ok(maximumStep<.04,`Tunnel water film step ${maximumStep}`)
  assert.ok(maximumSkyStep<.04,`Tunnel sky step ${maximumSkyStep}`)
  assert.ok(difference>0&&maximumStep<maximumSkyStep)
  console.log(path?'Monaco route at 45 m/s':'Flat tunnel at 45 m/s',{maximumStep,maximumSkyStep,difference})
}

function tunnelIngress(){
  const path=route(tracks.find(track=>track.id==='MC')),station=1695
  const point=path.get(Math.round(station/path.step)),wind=cross=>({east:point.rx*cross,south:point.rz*cross})
  const film=(at,across)=>waterFilm(path,at,across,45)
  Object.assign(rainfallWind,wind(0))
  const calm=film(station,-5)
  Object.assign(rainfallWind,wind(-7))
  const outward=film(station,-5)
  Object.assign(rainfallWind,wind(7))
  const inward=film(station,-5),inside=film(station,-3),pillar=film(1692,-5),entrance=film(1580,-5)
  assert.equal(calm,0)
  assert.equal(outward,0)
  assert.ok(inward>0&&inward<=.25&&inside===0)
  assert.equal(pillar,0)
  assert.equal(entrance,0)
  assert.ok(film(1581,-5)>0&&film(1581,-5)<inward)
  for(const side of [-5,-4,-3])assert.equal(film(station+path.track.length,side),film(station,side))
  let maximum=0
  for(const cross of [0,3,5,7]){
    Object.assign(rainfallWind,wind(cross))
    let previous=film(station,-8)
    for(let tick=1;tick<=120;tick++){
      const current=film(station,-8+tick*.05)
      maximum=Math.max(maximum,Math.abs(current-previous))
      previous=current
    }
  }
  assert.ok(maximum<.04,`Tunnel film changed by ${maximum} over 5 cm`)
  console.log('Monaco tunnel wind ingress',{outward,inward,inside,pillar,entrance,maximum})
}

function waterFilmTrails(){
  const track={id:'MC',length:3300,width:8}
  const cases=[
    {speed:0,east:0,south:0},
    {speed:45,east:5,south:0},
    {speed:100,east:-5,south:0},
    {speed:100,east:0,south:5},
    {speed:100,east:0,south:-5}
  ]
  for(const {speed,east,south} of cases){
    Object.assign(rainfallWind,{east,south})
    let prior=waterFilm(track,1810,-3,speed)
    assert.ok(prior>=0&&prior<=1)
    for(let sample=1;sample<=120;sample++){
      const exposure=waterFilm(track,1810+sample*.25,-3,speed)
      assert.ok(exposure>=prior-1e-9,`Nonmonotonic water film at ${speed} m/s, ${east}/${south} wind`)
      assert.ok(Number.isFinite(exposure)&&exposure<=1)
      prior=exposure
    }
    assert.ok(prior>.999)
  }
  for(const invalid of [NaN,Infinity,-Infinity])assert.equal(waterFilm(track,1815,-3,invalid),1)
}

function directionalFilm(){
  for(const yaw of [0,Math.PI*.5]){
    const rx=Math.cos(yaw),rz=Math.sin(yaw)
    for(const id of ['IT','MC']){
      const path={...flat,track:{...flat.track,id},get:index=>({x:index*3*rz,y:0,z:-index*3*rx,rx,rz,yaw})}
      const station=id==='IT'?coveredSection(path.track,1611)[0]+1.75:1813.75
      function sample(along,across){
        Object.assign(rainfallWind,{east:along*rz+across*rx,south:-along*rx+across*rz})
        const film=waterFilm(path,station,0,45)
        assert.equal(waterFilm(path.track,station,0,-45),film)
        return {film,sky:1-rainShelter(path,station)}
      }
      const tail=sample(2,0),head=sample(-2,0),cross=sample(0,2)
      assert.ok(tail.sky<cross.sky&&cross.sky<head.sky,`${id} sky at ${yaw}`)
      assert.ok(tail.film<cross.film&&cross.film<head.film,`${id} film at ${yaw}`)
      assert.deepEqual(sample(2,0),tail)
    }
  }
}

function reverseSpray(){
  function launch(direction,slip){
    const speed=direction*25
    const wheel={load:3000,staticLoad:3000,water:1,hydro:0,hubSpeed:speed,rimSpeed:speed*slip,radius:.3}
    releaseWater(wheel,0,speed,true,false)
    wheel.water=0
    releaseWater(wheel,.012,speed,true,true)
    return displacedWater(wheel,undefined,.012,speed)
  }
  assert.equal(launch(-1,0),0)
  for(const slip of [.25,.5,1])assert.equal(launch(1,slip),launch(-1,slip))
  assert.ok(launch(-1,.25)<launch(-1,.5)&&launch(-1,.5)<launch(-1,1))
}

function recordedWater(){
  const car=cars[33],pace=45,age=.2,lead=age*pace+car.length*.5
  const crossing=(station,depths,current,launch=pace,loaded=true,skip=false,profile={},wear=true)=>{
    const trail={index:0,count:0,data:new Float64Array(16)}
    const wheel={front:true,offset:0,arm:0,staticLoad:3000,hydro:0,radius:.33,waterTrail:trail,...profile}
    for(const [index,water] of depths.entries()){
      const phase=(index/(depths.length-1)-.5)*.04,clock=1-age+phase
      const at=station+phase*pace
      if(Array.isArray(profile))Object.assign(wheel,profile[index])
      Object.assign(wheel,{water,waterStation:at,load:loaded?3000:0})
      trail.index=(index+3)%4;trail.count++
      trail.data.set([at,0,water>0&&loaded?1:0,clock],trail.index*4)
      if(!skip||index!==1)releaseWater(wheel,clock,launch,wear,index>0,wheel.recordedHeading)
    }
    Object.assign(wheel,{water:current,waterStation:station+age*pace,load:3000,rollingRadius:.4,contactLength:.25,wear:.99})
    const rival={distance:station+age*pace,side:0,speed:pace,wheels:[wheel],road:{...flat.get(0),z:-station-age*pace}}
    const driver={car,path:flat,side:0,started:true,speed:pace,settings:{wet:true},rivals:[rival]}
    place(driver,rival.distance-lead,1)
    return sprayWash(driver).right
  }
  Object.assign(rainfallWind,{east:0,south:0})
  const open=crossing(100,[1,1],0),bridge=crossing(1611,[1,1],0)
  assert.ok(open>bridge&&bridge>0)
  assert.equal(crossing(100,[1,1],2),open)
  assert.equal(crossing(100,[0,0],2),0)
  assert.equal(crossing(100,[1,1],2,12),0)
  assert.equal(crossing(100,[1,1],2,pace,false),0)
  assert.ok(Math.abs(crossing(100,[.5,1.5],0)-open)<1e-12)
  assert.ok(Math.abs(crossing(100,[.5,1,1.5],2,pace,true,true)-open)<1e-12)
  assert.equal(crossing(100,[1,0,1],2,pace,true,true),0)
  assert.ok(Math.abs((bridge/open)**2-waterFilm(flat,1611,0,pace))<1e-12)
  assert.ok(Math.abs(crossing(1611+flat.track.length,[1,1],0)-bridge)<1e-11)
  assert.ok(Math.abs(crossing(flat.track.length-.5,[1,1],0)-open)<1e-11)
  const profile={rollingRadius:.298,contactLength:.17,wear:.4,innerWear:.8,outerWear:.2,shoulderBias:.5}
  for(const wear of [true,false]){
    const sample=crossing(1611,[1,1,1],2,pace,true,true,profile,wear)
    assert.ok(Math.abs((sample/open)**2-waterFilm(flat,1611,0,pace,profile,wear))<1e-7)
  }
  const before={rollingRadius:.34,contactLength:.07,wear:.1}
  const after={rollingRadius:.32,contactLength:.18,wear:.16}
  const change=crossing(1611,[1,1,1],2,pace,true,true,[before,{},after])
  const midpoint={rollingRadius:2/(1/(.34*(1-.68*.1))+1/(.32*(1-.68*.16))),contactLength:.125}
  assert.ok(Math.abs((change/open)**2-waterFilm(flat,1611,0,pace,midpoint))<1e-7)
  const shoulder={rollingRadius:.31,treadWidth:.27,contactLength:.195,wear:.45,innerWear:.7,outerWear:.2,shoulderBias:-.35,side:1}
  for(const sign of [-1,1]){
    const history=[{...shoulder,steer:.08*sign},{slipAngle:-.18*sign},{slipAngle:-.28*sign}]
    const regular=crossing(1612.5,[1,1,1],0,pace,true,false,history)
    const sparse=crossing(1612.5,[1,1,1],0,pace,true,true,history)
    const expected=waterFilm(flat,1612.5,0,pace,{...shoulder,steer:.18*sign})
    assert.ok(Math.abs((sparse/open)**2-expected)<1e-7)
    assert.ok(Math.abs(regular-sparse)<1e-8)
    for(const start of [.14,Math.PI-.06]){
      const first=start*sign,second=(start+.22-(start>3?2*Math.PI:0))*sign
      const observed=[{...shoulder,steer:.08*sign,recordedHeading:first},{slipAngle:.5*sign,recordedHeading:second}]
      const actual=crossing(1612.5,[1,1],0,pace,true,false,observed)
      const midpoint=waterFilm(flat,1612.5,0,pace,{...shoulder,steer:(start+.11)*sign})
      assert.ok(Math.abs((actual/open)**2-midpoint)<1e-7)
    }
  }
  console.log('Historical spray',{open,bridge})
}

function tyreFilm(){
  const sample=(wheel,wear=true,station=1611,speed=45)=>waterFilm(flat,station,0,speed,wheel,wear)
  const baseline=sample()
  assert.equal(sample({}),baseline)
  assert.equal(sample({rollingRadius:NaN,radius:-1,contactLength:Infinity,wear:NaN}),baseline)
  assert.equal(sample({radius:.33,rollingRadius:0}),baseline)
  assert.ok(sample({radius:.38,rollingRadius:.27})<baseline&&sample({radius:.38})>baseline)
  const biased={wear:.5,innerWear:.8,outerWear:.2,shoulderBias:.75}
  assert.ok(sample(biased)<sample({...biased,shoulderBias:-.75}))
  assert.equal(sample(biased,false),baseline)
  let count=0,minimum=1,maximum=0
  for(const car of cars){
    const {wheels}=chassis(car,true,'IT')
    for(const wheel of wheels){
      const fresh=sample(wheel)
      minimum=Math.min(minimum,fresh);maximum=Math.max(maximum,fresh)
      for(const loss of [0,.45,.8]){
        wheel.leakRate=loss
        wheel.lostCharge=loss*wheel.startPressureKPa/(wheel.gasTemp+273.15)
        footprint(wheel)
        wheel.wear=.55;wheel.innerWear=.8;wheel.outerWear=.3;wheel.shoulderBias=.4
        for(const enabled of [false,true]){
          const factor=enabled?1-.68*.65:1
          const decay=1/(2*Math.PI*1.13*wheel.rollingRadius*factor)+2.4/45
          const longitudinal=wheel.contactLength*Math.cos(wheel.steer)/Math.sqrt(12)
          const transverse=.84*wheel.treadWidth*Math.sin(wheel.steer)/Math.sqrt(12)
          const near=Math.abs(longitudinal+transverse),far=Math.abs(longitudinal-transverse)
          const expected=(Math.exp(-decay*(2.6-near))+Math.exp(-decay*(2.6-far)))*.5
          const film=sample(wheel,enabled)
          assert.ok(Math.abs(film-expected)<1e-10,`${car.id} wheel ${wheel.corner}, ${loss}, ${film} vs ${expected}`)
          assert.equal(sample(wheel,enabled,1611,-45),film)
          assert.equal(sample(wheel,enabled,100),1)
          count++
        }
      }
    }
  }
  assert.ok(maximum>minimum)
  const tunnel={...flat,track:{id:'MC',length:3300,width:8}}
  const reading=length=>waterFilm(tunnel,1815,0,45,{contactLength:length})
  const wide=reading(.22),narrow=reading(.08)
  assert.ok(wide<narrow&&narrow<reading(0))
  console.log('Tyre-specific film',{count,minimum,maximum})
}

function patchReference(){
  let maximum=0,total=0,pointError=0,count=0
  for(const id of ['IT','MC','FR','SG']){
    const path=route(tracks.find(track=>track.id===id))
    const station={IT:1611,MC:1695,FR:759}[id]??path.track.landmarks[0].entry-68
    const [center,width]=coveredSection(path.track,station)
    for(const direction of [-1,1]){
      Object.assign(rainfallWind,{east:direction*3.5,south:direction*1.6})
      for(const length of [.06,.22]){
        const tyre={rollingRadius:.315,contactLength:length,wear:.48}
        const point={...tyre,contactLength:0}
        for(let index=-30;index<=30;index++){
          const position=center+direction*(width*.5+index*.1),speed=direction*48
          let reference=0
          for(let slot=0;slot<64;slot++){
            const along=length*((slot+.5)/64-.5)
            reference+=waterFilm(path,position+along,1.2,speed,point)/64
          }
          const sample=waterFilm(path,position,1.2,speed,tyre)
          const error=Math.abs(sample-reference)
          maximum=Math.max(maximum,error)
          total+=error
          pointError+=Math.abs(waterFilm(path,position,1.2,speed,point)-reference)
          count++
        }
      }
    }
  }
  console.log('Contact patch vs 64 points',{count,maximum,mean:total/count,centerOnly:pointError/count})
  assert.ok(maximum<.004&&total<pointError*.25)
}

function shoulderFilm(){
  Object.assign(rainfallWind,{east:0,south:0})
  const station=1612.5
  let count=0,maximum=0
  const selected=[cars[1],cars[33],cars[35],cars[36],cars.find(car=>car.id===46)]
  for(const car of selected)for(const wheel of chassis(car,true,'IT').wheels){
    for(const loss of [0,.8]){
      wheel.leakRate=loss
      wheel.lostCharge=loss*wheel.startPressureKPa/(wheel.gasTemp+273.15)
      footprint(wheel)
      Object.assign(wheel,{wear:.5,innerWear:.85,outerWear:.15,shoulderBias:-.4})
      for(const heading of [-.4,-.12,.12,.4]){
        wheel.steer=wheel.staticToe+heading*.6
        const angle=heading+wheel.staticToe
        const sample=waterFilm(flat,station,0,45,wheel,true,heading*.4)
        const mirrored=waterFilm(flat,station,0,-45,{...wheel,side:-wheel.side,steer:-angle},true)
        assert.ok(Math.abs(sample-mirrored)<1e-12)
        const narrow={...wheel,treadWidth:0,contactLength:0,steer:0}
        let wet=0,total=0
        for(const shoulder of [-1,1]){
          const inner=shoulder!==wheel.side
          const weight=(inner?.6:1.4)*(1-.68*(inner?.85:.15))
          const lateral=shoulder*.84*wheel.treadWidth/Math.sqrt(12)
          for(let step=0;step<32;step++){
            const along=wheel.contactLength*((step+.5)/32-.5)
            const point=station+along*Math.cos(angle)-lateral*Math.sin(angle)
            wet+=waterFilm(flat,point,0,45,narrow)*weight
            total+=weight
          }
        }
        maximum=Math.max(maximum,Math.abs(sample-wet/total))
        count++
      }
    }
  }
  assert.ok(maximum<.0001)
  console.log('Rotated wet shoulders',{count,maximum})
}

function longFrameDrainage(){
  const simulate=(start,end,steps,measured,worn)=>{
    const wheel={load:3000,staticLoad:3000,water:.1,wear:0,radius:.34,rollingRadius:.319}
    let retained
    for(let index=0;index<=steps;index++){
      const phase=index/steps,clock=.15*phase
      wheel.rotationRate=start+phase*(end-start)
      if(worn)wheel.wear=(1-1/(1+phase*.6))/.68
      if(measured)wheel.spin=clock*(start+wheel.rotationRate)*.5
      retained=releaseWater(wheel,clock,Math.abs(wheel.rotationRate)*wheel.rollingRadius,true,index>0)
      wheel.water=0
    }
    return retained
  }
  let count=0,maximum=0
  for(const start of [-140,0,110])for(const end of [-80,0,165])for(const measured of [false,true])for(const worn of [false,true]){
    const reference=simulate(start,end,18,measured,worn)
    const single=simulate(start,end,1,measured,worn)
    maximum=Math.max(maximum,Math.abs(reference-single))
    assert.ok(Math.abs(reference-single)<1e-9,JSON.stringify({start,end,measured,worn,reference,single}))
    count++
  }
  console.log('150 ms drainage vs 120 Hz',{count,maximum})
}

function filmCrossings(){
  let samples=0,maximum=0
  for(const id of ['IT','MC','FR','SG','BE','CA','JP']){
    const path=route(tracks.find(track=>track.id===id))
    const station={IT:1611,MC:1695,FR:759,BE:1387,CA:1740,JP:2610}[id]??path.track.landmarks[0].entry-68
    if(id==='JP'){
      assert.ok(waterFilm(path,2610,0,45)<.1)
      assert.equal(waterFilm(path,4691,0,45),1)
    }
    const [center,width]=coveredSection(path.track,station)
    for(const direction of [-1,1])for(const pace of [0,45,95]){
      const at=center+direction*width*.5
      let previous=waterFilm(path,at-8*direction,0,pace)
      for(let tick=-79;tick<=80;tick++){
        const point=at+tick*direction*.1
        const film=waterFilm(path,point,0,pace)
        assert.ok(film>=0&&film<=1)
        assert.equal(film,waterFilm(path,point,0,-pace))
        assert.ok(Math.abs(film-waterFilm(path,point+path.track.length,0,pace))<1e-9)
        maximum=Math.max(maximum,Math.abs(film-previous))
        previous=film
        samples++
      }
      assert.equal(previous,1)
    }
  }
  assert.ok(maximum<.12,`Film discontinuity ${maximum}`)
  console.log('Bidirectional film',{samples,maximum})
}

function sprayGust(){
  Object.assign(rainfallWind,{east:2.215,south:.7})
  const driver={car:cars[33],path:flat,side:0,started:true,speed:25,settings:{wet:true},rivals:[{wheels:[]}]}
  const geometry={attributes:{timing:{version:0}},instanceCount:0}
  place(driver,100,1)
  sampleSpray(driver,geometry,[],1)
  assert.ok(sampledWash(driver))
  rainfallWind.east*=-1
  rainfallWind.south*=-1
  assert.equal(sampledWash(driver),null)
  sampleSpray(driver,geometry,[],1)
  assert.ok(sampledWash(driver))
}

function followingSpray(){
  const driver={car:cars[33],path:flat,side:0,started:true,speed:25,lat:0,yawRate:0,settings:{wet:true}}
  const wheels=Array.from({length:4},(_,slot)=>({load:3600,staticLoad:3600,water:1.5,hydro:0,front:slot<2,offset:slot%2 ? .78:-.78}))
  const rival={distance:112,side:0,speed:45,wheels,road:{...flat.get(0),z:-112}}
  driver.rivals=[rival]
  place(driver,100,1)
  Object.assign(rainfallWind,{east:0,south:0})
  const slow=sprayWash(driver)
  assert.ok(slow.left>0&&slow.left===slow.right)
  driver.speed=45
  const fast=sprayWash(driver)
  assert.ok(fast.left>slow.left)
  driver.yawRate=.92
  const turning=sprayWash(driver)
  assert.ok(turning.left>fast.left&&turning.right<fast.right)
  driver.yawRate=-.92
  assert.equal(sprayWash(driver).left,turning.right)
  driver.yawRate=0
  driver.pitch=.06
  const pitched=sprayWash(driver)
  assert.ok(pitched.left>0&&pitched.left!==fast.left)
  driver.pitch=0
  driver.roll=.09
  const rolled=sprayWash(driver)
  assert.ok(rolled.left>0&&rolled.right>0&&rolled.left!==rolled.right)
  driver.roll=-.09
  assert.equal(sprayWash(driver).right,rolled.left)
  driver.roll=0
  assert.deepEqual(sprayWash(driver),fast)
  rainfallWind.east=4
  const starboard=sprayWash(driver)
  rainfallWind.east=-4
  const port=sprayWash(driver)
  assert.ok(starboard.right>starboard.left&&starboard.right===port.left&&starboard.left===port.right)
  rainfallWind.east=0
  rainfallWind.south=4
  const headwind=sprayWash(driver)
  rainfallWind.south=-4
  const tailwind=sprayWash(driver)
  assert.ok(headwind.left>fast.left&&fast.left>tailwind.left)
  driver.resetSerial=1
  assert.equal(sprayWash(driver).left,0)
  console.log('Following spray',{slow:slow.left,fast:fast.left,turning:turning.left,headwind:headwind.left,tailwind:tailwind.left})
}

function zeroTimeSprayReset(){
  const car=cars[33],pace=45,lead=car.length*.7
  const arrival=(lead-car.length*.5)/pace,rise=Math.min(.12,car.length/pace)
  const read=reaction=>{
    const driver={car,path:flat,started:true,settings:{wet:true},speed:25,side:0,
      rivals:[{speed:pace,distance:100+lead,side:0,reaction,wheels:Array.from({length:4},(_,slot)=>({
        load:3600,staticLoad:3600,water:1.5,hydro:0,front:slot<2,offset:slot%2?.78:-.78})),road:{...flat.get(0),z:-100-lead}}]}
    place(driver,100,arrival+rise*.5)
    return sprayWash(driver)
  }
  const reset=read(0),continuous=read(undefined)
  for(const key of Object.keys(reset))assert.ok(reset[key]>0&&Math.abs(2*reset[key]-continuous[key])<1e-12)
}

function passingSpray(){
  const driver={car:cars[33],path:flat,side:0,started:true,speed:20,settings:{wet:true}}
  const waterTrail={count:2,index:1,data:[100,.82,1,.78,101,.82,1,.8]}
  const rival={distance:102,side:2,speed:50,wheels:[{front:true,waterTrail}],road:{...flat.get(0),z:-102}}
  driver.rivals=[rival]
  place(driver,100,1)
  Object.assign(rainfallWind,{east:0,south:0})
  const slow=sprayWash(driver)
  assert.ok(slow.right>0&&slow.right>slow.left)
  driver.speed=45
  const fast=sprayWash(driver)
  assert.ok(fast.right>slow.right)
  rainfallWind.east=6
  const away=sprayWash(driver)
  rainfallWind.east=-6
  const toward=sprayWash(driver)
  assert.ok(away.right<fast.right&&toward.right>away.right)
  for(const east of [-6,0,6]){
    rainfallWind.east=east
    const front=(side,repeat=false)=>{
      const segment=[100,side,1,.78,101,side,1,.8]
      const trail={count:2,index:1,data:segment}
      if(repeat){
        trail.data=segment.concat(segment)
        trail.history=[{count:2,index:3}]
      }
      return {front:true,waterTrail:trail}
    }
    const field=(...wheels)=>sprayWash({...driver,rivals:[{...rival,wheels}]})
    const inner=front(.08),outer=front(1.42)
    const left=field(inner),right=field(outer),both=field(inner,outer),other=field(outer,inner)
    assert.deepEqual(field(front(.08,true)),left)
    for(const key of Object.keys(left)){
      const combined=left[key]+(1-left[key])*right[key]
      assert.ok(Math.abs(both[key]-combined)<1e-12&&Math.abs(other[key]-combined)<1e-12)
    }
    assert.ok(both.right>Math.max(left.right,right.right))
    let previous=0
    for(let tick=0;tick<=100;tick++){
      const gap=driver.car.length*(tick*.005-.5)
      const passing={...rival,distance:100+gap,road:{...rival.road,z:-100-gap}}
      const current=sprayWash({...driver,rivals:[passing]}).right
      assert.ok(current>=previous-1e-12&&current-previous<.015,`Rearward wash changed by ${current-previous}`)
      previous=current
    }
    assert.ok(previous>0)
  }
}

function interruptedPassingSpray(){
  Object.assign(rainfallWind,{east:0,south:0})
  for(const speed of [0,-7]){
    const wheel={front:true,offset:-.75,load:3200,staticLoad:3200,water:1.5,hydro:0,radius:.33}
    const rival={speed,distance:101,side:1.8,wheels:[wheel],road:{...flat.get(0),z:-101}}
    const driver={car:cars[33],path:flat,started:true,settings:{wet:true},speed:0,side:0,rivals:[rival]}
    for(const [station,clock] of [[100,.78],[101,.8]]){
      wheel.waterStation=station
      recordWaterTrail(wheel,station,1.05,50,clock)
      releaseWater(wheel,clock,50,true,station>100)
    }
    recordWaterTrail(wheel,101,1.05,speed,.82)
    wheel.load=wheel.water=0
    place(driver,100,1)
    const first=sprayWash(driver)
    assert.ok(first.right>0&&first.right>first.left)
    place(driver,100,1.5)
    const fading=sprayWash(driver)
    assert.ok(fading.right>0&&fading.right<first.right)
    place(driver,100,1.67)
    assert.ok(Object.values(sprayWash(driver)).every(value=>value===0))
  }
}

function interruptedFollowingSpray(){
  const car=cars[33],station=102,lead=24,pace=50
  const sample=(radius,speed,elapsed,wind)=>{
    const path={...flat,get:index=>{
      const yaw=(index*3-station)/radius,rx=Math.cos(yaw),rz=Math.sin(yaw)
      return {x:radius*(1-rx),y:0,z:-station-radius*rz,rx,rz,yaw}
    }}
    const wheel={front:true,load:3200,staticLoad:3200,water:1.5,hydro:0,radius:.33}
    const target=station+car.length*.5
    for(const shift of [-.5,.5]){
      wheel.waterStation=target+shift
      const clock=1-(lead-.5*car.length-shift)/pace
      recordWaterTrail(wheel,wheel.waterStation,0,pace,clock)
      releaseWater(wheel,clock,pace,true,shift>0)
    }
    if(speed<=0)recordWaterTrail(wheel,station+lead,0,speed,1)
    wheel.load=wheel.water=0
    const rival={speed,distance:station+lead,side:0,wheels:[wheel],road:path.get((station+lead)/3),
      airDamageDrag:245,damage:{total:.7,front:0,rear:.5,left:.5,right:0}}
    const driver={car,path,started:true,settings:{wet:true},speed:25,side:0,rivals:[rival]}
    place(driver,station,1+elapsed)
    Object.assign(rainfallWind,{east:wind,south:0})
    return sprayWash(driver)
  }
  for(const radius of [-14,14,35,150])for(const wind of [-2,0,2]){
    const original=sample(radius,pace,0,wind)
    assert.ok(original.left+original.right>0)
    for(const speed of [0,-7]){
      const stopped=sample(radius,speed,0,wind),fading=sample(radius,speed,.29,wind)
      assert.deepEqual(stopped,original)
      assert.ok(fading.left+fading.right>0&&fading.left+fading.right<original.left+original.right)
      assert.ok(Object.values(sample(radius,speed,.48,wind)).every(value=>value===0))
    }
  }
}

function steeredPassingSpray(){
  const sample=(hand,angle,wind,bank)=>{
    const path={...flat,get:index=>({...flat.get(index),bank:bank*hand,grade:.04,y:.12*index-4})}
    const wheel={front:true,offset:.76*hand,load:3000,staticLoad:3000,water:1.5,hydro:0,radius:.33,treadWidth:.28}
    for(const [station,clock] of [[100,.78],[101,.8]]){
      wheel.waterStation=station
      recordWaterTrail(wheel,station,.82*hand,50,clock)
      releaseWater(wheel,clock,50,true,station>100,angle*hand)
    }
    const rival={speed:50,distance:102,side:hand*2,wheels:[wheel],road:{...path.get(34),z:-102}}
    const driver={car:cars[33],path,started:true,settings:{wet:true},speed:35,side:0,rivals:[rival]}
    place(driver,100,1)
    Object.assign(rainfallWind,{east:hand*wind,south:0})
    return sprayWash(driver)
  }
  let maximum=0,count=0
  for(const wind of [-4,0,4])for(const bank of [-.12,0,.12]){
    const straight=sample(1,0,wind,bank)
    for(const angle of [-.54,-.13,.13,.54]){
      const left=sample(-1,angle,wind,bank),right=sample(1,angle,wind,bank)
      assert.ok(Math.abs(right.right-straight.right)>1e-5)
      for(const level of ['','Low','High']){
        maximum=Math.max(maximum,Math.abs(left[`left${level}`]-right[`right${level}`]),Math.abs(left[`right${level}`]-right[`left${level}`]))
        count++
      }
    }
  }
  assert.ok(maximum<1e-12)
  console.log('Steered passing spray symmetry',{count,maximum})
}

function sparsePassingSpray(){
  const sample=(segments,shift,wind,recorded)=>{
    const trail={index:0,count:0,data:new Float64Array((segments+1)*4)}
    const wheel={front:true,offset:.73,waterTrail:trail,load:3100,staticLoad:3100,water:1.5,hydro:0,radius:.33}
    for(let index=0;index<=segments;index++){
      const station=99+shift+3*index/segments,clock=.8+(station-101)/55
      wheel.waterStation=station
      trail.index=index;trail.count++
      trail.data.set([station,.67,1,clock],4*index)
      if(recorded)releaseWater(wheel,clock,55,true,index>0,.19)
    }
    const rival={speed:55,distance:102,side:2,wheels:[wheel],road:{...flat.get(0),z:-102}}
    const driver={car:cars[33],path:flat,started:true,settings:{wet:true},speed:35,side:0,rivals:[rival]}
    place(driver,100,1)
    Object.assign(rainfallWind,{east:wind,south:0})
    return sprayWash(driver)
  }
  let count=0,maximum=0,average=0
  for(const recorded of [false,true])for(const wind of [-4,0,4])for(let tick=-6;tick<=10;tick++){
    const sparse=sample(1,tick/10,wind,recorded),dense=sample(100,tick/10,wind,recorded)
    for(const key of Object.keys(dense)){
      const error=Math.abs(sparse[key]-dense[key])
      maximum=Math.max(maximum,error);average+=error;count++
    }
  }
  average/=count
  assert.ok(maximum<.01&&average<.001,JSON.stringify({maximum,average}))
  console.log('Passing spray at 3 m vs 3 cm intervals',{count,maximum,average})
}

function passingPathQueries(){
  let reads=0
  const point=station=>{
    const part=(station-99)/3
    return {x:.12*part,y:.1*part,z:-station,rx:1-.005*part,rz:.1*part,bank:.14*part,yaw:.1*part}
  }
  const sample=step=>{
    const path={...flat,step,get:index=>{reads++;return point(index*step)}}
    const trail={index:1,count:2,data:[99.1,.44,1,.76,101.9,1.24,1,.81]}
    const rival={speed:56,distance:102,side:2,road:point(102),wheels:[{front:true,waterTrail:trail}]}
    const driver={car:cars[33],path,started:true,settings:{wet:true},speed:35,side:0,rivals:[rival]}
    place(driver,100,1)
    driver.road=point(100)
    reads=0
    return sprayWash(driver)
  }
  Object.assign(rainfallWind,{east:-2,south:0})
  const cached=sample(3),optimized=reads
  const direct=sample(.1),full=reads
  assert.ok(cached.right>0&&optimized<full/2)
  for(const key of Object.keys(cached))assert.ok(Math.abs(cached[key]-direct[key])<1e-10)
  console.log('Curved passing spray path reads',{optimized,full})
}

function highSpeedWake(){
  const car=cars[33],pace=82
  const lane={...flat,get:index=>({...flat.get(index),z:index>flat.track.length/6?flat.track.length-index*3:-index*3})}
  const sample=(gap,width,wind,wet=0,side=0,recorded=false,phase=0,skipDry=false,skipWet=false)=>{
    const wheels=[-1,1].map(hand=>{
      const offset=hand*(width-.28)*.5,water=!wet||wet===hand?1.5:0
      const wheel={offset,front:true,load:3000,staticLoad:3000,water,hydro:0,radius:.33,treadWidth:.28}
      if(recorded){
        const station=car.length*.5,age=(gap-station)/pace
        const trail=wheel.waterTrail={index:0,count:0,data:new Float64Array(8)}
        for(const index of [0,1]){
          const delta=index-.5+phase*hand,clock=1-age+delta/pace
          wheel.waterStation=station+delta+lane.track.length
          trail.index=index;trail.count++
          trail.data.set([wheel.waterStation,offset,water?1:0,clock],index*4)
          if(water?!skipWet:!skipDry)releaseWater(wheel,clock,pace,true,index>0)
        }
        if(!skipWet)wheel.water=0
      }
      return wheel
    })
    const rival={distance:gap,side,speed:pace,wheels,road:{...lane.get(0),z:-gap}}
    const driver={car,path:lane,side:0,started:true,speed:pace,settings:{wet:true},rivals:[rival]}
    place(driver,0,1)
    Object.assign(rainfallWind,{east:wind,south:0})
    return sprayWash(driver)
  }
  for(const recorded of [false,true]){
    const left=sample(14,2,0,-1,0,recorded),right=sample(14,2,0,1,0,recorded)
    assert.ok(left.left>left.right&&right.right>right.left)
    assert.ok(Math.abs(left.left-right.right)<1e-12)
    const paired=sample(14,2,0,0,0,recorded)
    assert.ok(Math.abs(paired.left-left.left-right.left)<1e-12)
    assert.ok(Math.abs(paired.right-left.right-right.right)<1e-12)
    const close=sample(8,2,0,0,0,recorded),far=sample(31,2,0,0,0,recorded)
    assert.ok(close.left>far.left&&far.left>0)
    const blown=sample(31,2,5,0,0,recorded),reversed=sample(31,2,-5,0,0,recorded)
    assert.ok(blown.right>blown.left&&Math.abs(blown.right-reversed.left)<1e-12)
  }
  for(const wind of [-4,0,4])for(const wet of [-1,0,1]){
    const center=sample(14,2,wind,wet,0,true)
    assert.deepEqual(sample(14,2,wind,wet,0,true,0,true),center)
    assert.deepEqual(sample(14,2,wind,wet,0,true,0,false,true),center)
    assert.deepEqual(sample(14,2,wind,wet,0,true,0,true,true),center)
    for(const phase of [-.5,.5]){
      const touching=sample(14,2,wind,wet,0,true,phase)
      for(const key of Object.keys(center))assert.ok(Math.abs(touching[key]-center[key])<1e-12,
        `Missing tyre spray where recorded intervals meet on ${key}`)
    }
  }
  assert.ok(sample(12,2.2,0,0,1.9).right>sample(12,1.6,0,0,1.9).right)
  const rival={speed:pace,distance:12,side:0,wheels:[{load:3000,staticLoad:3000,water:1,hydro:0}],road:{...lane.get(0),z:-12}}
  const driver={car,path:lane,side:0,started:true,speed:pace,settings:{wet:true},rivals:[rival]}
  place(driver,lane.track.length-1,1)
  assert.ok(sprayWash(driver).right>0)
  place(driver,1,1+2/pace)
  assert.ok(sprayWash(driver).right>0)
  rival.distance=lane.track.length*.5
  assert.equal(sprayWash({...driver}).right,0)
}

function historicalOffsets(){
  const car=cars[33],pace=55,lead=14,age=(lead-car.length*.5)/pace
  const sample=(turn,heading,wind,lap,sparse)=>{
    const wheels=[-1,1].map(hand=>{
      const wheel={front:true,offset:hand*.81,arm:1.46,water:1.1,hydro:0,load:3200,staticLoad:3200,radius:.33}
      for(const offset of [-1.5,-.5,.5,1.5]){
        const previousDistance=100+car.length*.5+offset+flat.track.length*lap
        const direction=turn+offset*.024
        const phase=offset/pace,clock=1-age+phase
        const along=wheel.arm*Math.cos(direction)-wheel.offset*Math.sin(direction)
        const across=wheel.offset*Math.cos(direction)+wheel.arm*Math.sin(direction)
        const sideSpeed=2,elapsed=1/120
        const body={previousDistance,distance:previousDistance+pace*elapsed,speed:pace,side:(phase+elapsed)*sideSpeed,sideSpeed}
        wheel.waterStation=previousDistance+along
        recordWaterTrail(wheel,wheel.waterStation,across+phase*sideSpeed,pace,clock)
        if(!sparse||Math.abs(offset)>1)releaseWater(wheel,clock,pace,true,offset>-1.5,direction,body)
      }
      wheel.water=0
      return wheel
    })
    const rival={speed:pace,distance:100+lead,side:age*2,heading,wheels,road:{...flat.get(0),z:-100-lead}}
    const driver={car,path:flat,started:true,settings:{wet:true},speed:35,side:0,rivals:[rival]}
    Object.assign(rainfallWind,{east:wind,south:0})
    place(driver,100,1)
    return sprayWash(driver)
  }
  let count=0,maximum=0
  for(const sparse of [false,true])for(const turn of [-.32,0,.32])for(const wind of [-3,0,3]){
    const original=sample(turn,turn,wind,0,sparse)
    assert.ok(original.right>0&&original.left>0)
    for(const heading of [-.8,0,.8])for(const lap of [0,1]){
      const current=sample(turn,heading,wind,lap,sparse)
      for(const key of Object.keys(original))maximum=Math.max(maximum,Math.abs(current[key]-original[key]))
      count++
    }
  }
  assert.ok(maximum<1e-10,`Historical tyre offsets changed by ${maximum}`)
  console.log('Historical tyre offsets',{count,maximum})
}

function historicalDamage(){
  const car=cars[33],pace=55,lead=14,age=(lead-car.length*.5)/pace
  const sample=(initial,final,damage=true,sparse=false)=>{
    const profile=side=>({total:Math.abs(side),front:.15,rear:.45,left:side<0?1:0,right:side>0?1:0})
    const wheels=[-1,1].map(hand=>{
      const wheel={front:true,offset:hand*.81,arm:1.46,water:1.1,hydro:0,load:3200,staticLoad:3200,radius:.33}
      for(const offset of sparse?[-1.5,-.5,.5,1.5]:[-.5,.5]){
        const previousDistance=100+car.length*.5+offset,clock=1-age+offset/pace
        const body={previousDistance,distance:previousDistance+pace/120,speed:pace,side:0,airDamageDrag:244,
          damage:profile(offset>0?final:initial),settings:{damage}}
        wheel.waterStation=previousDistance+wheel.arm
        recordWaterTrail(wheel,wheel.waterStation,wheel.offset,pace,clock)
        if(!sparse||Math.abs(offset)>1)releaseWater(wheel,clock,pace,true,offset>0,0,body)
      }
      return wheel
    })
    const rival={speed:pace,distance:100+lead,side:0,wheels,road:{...flat.get(0),z:-100-lead},damage:profile(final),airDamageDrag:244}
    const driver={car,path:flat,started:true,settings:{wet:true,damage},speed:35,side:0,rivals:[rival]}
    place(driver,100,1)
    return sprayWash(driver)
  }
  Object.assign(rainfallWind,{east:0,south:0})
  const intact=sample(0,0),left=sample(-1,0),right=sample(1,0)
  assert.notDeepEqual(left,right)
  assert.ok(Math.abs(left.left-right.right)<1e-12&&Math.abs(left.right-right.left)<1e-12)
  for(const side of [-1,1]){
    assert.deepEqual(sample(side,-side),side>0?right:left)
    assert.deepEqual(sample(0,side),intact)
    assert.deepEqual(sample(side,side,false),intact)
    const sparse=sample(side,-side,true,true)
    for(const key of Object.keys(sparse))assert.ok(Math.abs(sparse[key]-(side>0?right:left)[key])<1e-12)
  }
}

function resetWheelHistory(){
  const car=cars[33],pace=50,lead=12,age=(lead-car.length*.5)/pace
  const sample=(prior,wind)=>{
    const wheel={front:true,arm:1.4,offset:.74,load:3200,staticLoad:3200,water:1.3,hydro:0,radius:.33}
    for(const offset of [-1.5,-.5,.5,1.5]){
      if(offset===-1.5&&prior===undefined)continue
      const previousDistance=100+car.length*.5+offset,clock=1-age+offset/pace
      const side=offset===-1.5?prior:0
      const body={previousDistance,distance:previousDistance+pace/120,speed:pace,side}
      wheel.waterStation=previousDistance+wheel.arm
      recordWaterTrail(wheel,wheel.waterStation,wheel.offset,pace,clock)
      if(Math.abs(offset)>1)releaseWater(wheel,clock,pace,true,false,0,body)
    }
    const rival={speed:pace,reaction:1-age-1/pace,distance:100+lead,side:0,wheels:[wheel],road:{...flat.get(0),z:-100-lead}}
    const driver={car,path:flat,started:true,settings:{wet:true},speed:35,side:0,rivals:[rival]}
    place(driver,100,1)
    Object.assign(rainfallWind,{east:wind,south:0})
    return sprayWash(driver)
  }
  for(const wind of [-4,0,4]){
    const fresh=sample(undefined,wind)
    assert.ok(fresh.right>0)
    for(const side of [-1.6,-.8,.8,1.6])assert.deepEqual(sample(side,wind),fresh)
  }
}

function wrappedWheelHistory(){
  const car=cars[33],pace=48
  const sample=(passing,history,spacing,wind,lap)=>{
    const side=passing?1.6:0,lead=passing?2:12
    const wheels=[-1,1].map(hand=>{
      const wheel={front:true,arm:1.35,offset:hand*.79,load:3200,staticLoad:3200,water:1,hydro:0,radius:.33}
      for(let step=-history;step<=(passing?5:12);step++){
        const station=100+step*.4+lap*flat.track.length,clock=10+(step*.4-lead)/pace
        const body={previousDistance:station,distance:station+pace/120,speed:pace,side}
        const shift=.015*Math.sin(.25*step+hand)
        wheel.waterStation=station+wheel.arm+shift
        wheel.water=step< -100?2.25:.85+hand*.15+.14*Math.sin(.2*step)
        recordWaterTrail(wheel,wheel.waterStation,side+wheel.offset+shift,pace,clock)
        if(!(step%spacing))releaseWater(wheel,clock,pace,true,step> -history,.08*hand,body)
      }
      wheel.water=0
      return wheel
    })
    const rival={speed:pace,distance:100+lead,side,wheels,road:{...flat.get(0),z:-100-lead}}
    const driver={car,path:flat,started:true,settings:{wet:true},speed:38,side:0,rivals:[rival]}
    place(driver,100,10)
    Object.assign(rainfallWind,{east:wind,south:0})
    return sprayWash(driver)
  }
  let count=0,maximum=0
  for(const passing of [false,true])for(const spacing of [1,3,6])for(const wind of [-3,0,3]){
    const fresh=sample(passing,110,spacing,wind,0)
    assert.ok(fresh.right>0,JSON.stringify({passing,spacing,wind,fresh}))
    for(const history of [123,125,127,128,129,252,255])for(const lap of [0,1]){
      const wrapped=sample(passing,history,spacing,wind,lap)
      for(const key of Object.keys(wrapped))maximum=Math.max(maximum,Math.abs(wrapped[key]-fresh[key]))
      count++
    }
  }
  assert.ok(maximum<1e-9,`Wrapped tyre trail differs by ${maximum}`)
  console.log('Wrapped wheel histories',{count,maximum})
}

function crossingDiscontinuity(){
  const station=coveredSection(flat.track,1611)[0]
  const driver={car:cars[33],path:flat,side:0,started:true,speed:100}
  Object.assign(rainfallWind,{east:0,south:0})
  place(driver,station-5,1)
  windscreenRain(driver,screen)
  place(driver,station+5,1.1)
  driver.progress=station+42
  assert.equal(windscreenRain(driver,screen).mean,1)
  const path=route(tracks.find(track=>track.id==='JP'))
  driver.path=path
  place(driver,2610,2)
  assert.equal(windscreenRain(driver,screen).mean,0)
  place(driver,4691,2.04)
  assert.equal(windscreenRain(driver,screen).mean,1)
  place(driver,2617,2.08)
  const returned=windscreenRain(driver,screen).mean
  assert.equal(returned,windscreenRain({...driver},screen).mean)
  place(driver,2610,2.16)
  assert.equal(windscreenRain({...driver},screen).mean,0)
  driver.path=flat
  place(driver,station-5,3)
  assert.equal(windscreenRain(driver,screen).mean,1)
  place(driver,100,3.05)
  assert.equal(windscreenRain(driver,screen).mean,1)
  place(driver,station+5,3.1)
  assert.equal(windscreenRain(driver,screen).mean,1)
}

function overlapSpray(){
  Object.assign(rainfallWind,{east:0,south:0})
  const car=cars[33],speed=55
  const rival=(gap,side,amount=.7)=>({speed,distance:100+gap,side,road:{...flat.get(0),z:-100-gap},
    wheels:[-1,1].map(hand=>({offset:hand*.75,front:true,load:3000,staticLoad:3000,water:amount,hydro:0}))})
  const sample=(rivals,path=flat,station=100)=>{
    const driver={car,path,started:true,settings:{wet:true},speed,side:0,rivals}
    place(driver,station,1)
    return sprayWash(driver)
  }
  const near=rival(9,-.5),far=rival(20,.9),third=rival(27,0)
  const driver={car,path:flat,started:true,settings:{wet:true},speed,side:0,rivals:[near,far]}
  place(driver,100,1)
  const original=sprayWash(driver)
  driver.rivals.reverse()
  assert.deepEqual(sprayWash(driver),original)
  driver.rivals.unshift(third)
  const inserted=sprayWash(driver)
  for(const key of Object.keys(inserted))assert.ok(Math.abs(inserted[key]-original[key])<1e-12)
  driver.rivals=[near]
  assert.deepEqual(sprayWash(driver),sample([near]))
  const changing=rival(12,0),sameFrame={...driver,rivals:[changing,far]}
  let prior=sprayWash(sameFrame)
  for(const change of [()=>changing.speed=30,()=>changing.sideSpeed=3,()=>changing.wheels[0].treadWidth=.34,
    ()=>changing.wheels[0].offset=-.71,()=>changing.wheels[0].looseShare=1,()=>changing.wheels[0].looseShare=0,()=>changing.wheels[0].water=0,
    ()=>changing.wheels[1].hydro=.2,()=>changing.wheels[1].load=0]){
    change()
    const fresh=sprayWash(sameFrame)
    assert.notDeepEqual(fresh,prior)
    assert.deepEqual(fresh,sample([changing,far]))
    assert.equal(sprayWash(sameFrame),fresh)
    prior=fresh
  }
  const damaged=rival(13,0)
  damaged.airDamageDrag=250
  damaged.damage={total:.75,front:0,rear:0,left:.75,right:0}
  const collision={...driver,rivals:[damaged]}
  const port=sprayWash(collision)
  Object.assign(damaged.damage,{left:0,right:.75})
  const starboard=sprayWash(collision)
  assert.notDeepEqual(starboard,port)
  assert.deepEqual(starboard,sample([damaged]))
  assert.ok(Math.abs(port.left-starboard.right)<1e-12&&Math.abs(port.right-starboard.left)<1e-12)
  collision.settings={wet:true,damage:false}
  assert.deepEqual(sprayWash(collision),sample([rival(13,0)]))
  const renewed=rival(9,-.5),retained=rival(20,.9)
  const convoy={car,path:flat,started:true,settings:{wet:true},speed,side:0,rivals:[renewed,retained]}
  place(convoy,100,1)
  assert.deepEqual(sprayWash(convoy),original)
  renewed.resetSerial=1
  assert.deepEqual(sprayWash(convoy),sample([retained]))
  let maximumReturn=0,last=sample([retained])
  for(let frame=1;frame<=30;frame++){
    const delta=frame*speed/120,station=100+delta
    place(convoy,station,1+frame/120)
    for(const [gap,leader] of [[9,renewed],[20,retained]]){
      leader.distance=station+gap
      leader.road.z=-leader.distance
    }
    convoy.rivals.reverse()
    const age=(9-.5*car.length)/speed
    const baseline=sample([retained],flat,station),full=sample(convoy.rivals,flat,station)
    const actual=sprayWash(convoy)
    for(const key of Object.keys(actual)){
      if(frame/120<age)assert.ok(Math.abs(actual[key]-baseline[key])<1e-12)
      if(frame/120>=age+car.length/speed)assert.ok(Math.abs(actual[key]-full[key])<1e-12)
      assert.ok(actual[key]>=last[key]-1e-12&&actual[key]<=full[key]+1e-12)
      maximumReturn=Math.max(maximumReturn,actual[key]-last[key])
    }
    last=actual
  }
  assert.ok(maximumReturn>0&&maximumReturn<.035,`Convoy reset jump ${maximumReturn}`)
  const passing=rival(2,2)
  passing.wheels[0].waterTrail={count:2,index:1,data:[100,.82,1,.78,101,.82,1,.8]}
  const nearby={...driver,rivals:[passing]}
  const front=passing.wheels[0]
  front.waterStation=101
  const initial=sprayWash(nearby)
  releaseWater(front,.8,10,true,false)
  const suppressed=sprayWash(nearby)
  assert.ok(initial.right>suppressed.right)
  assert.deepEqual(suppressed,sample([passing]))
  releaseWater(front,.8,50,true,true)
  const refreshed=sprayWash(nearby)
  assert.ok(refreshed.right>suppressed.right)
  assert.deepEqual(refreshed,sample([passing]))
  assert.equal(sprayWash(nearby),refreshed)
  front.waterTrail={...front.waterTrail,data:front.waterTrail.data.slice()}
  assert.deepEqual(sprayWash(nearby),initial)
  let count=0,maximum=0
  for(const east of [-4,0,4]){
    Object.assign(rainfallWind,{east,south:0})
    for(const leaders of [[near,far],[near,far,third],[passing,near,third]]){
      const combined=sample(leaders),reverse=sample([...leaders].reverse())
      const singles=leaders.map(leader=>sample([leader]))
      for(const key of Object.keys(combined)){
        const expected=1-singles.reduce((dry,field)=>dry*(1-field[key]),1)
        assert.ok(Math.abs(expected-combined[key])<1e-12&&Math.abs(reverse[key]-combined[key])<1e-12)
        assert.ok(combined[key]>=0&&combined[key]<=1)
        count++
      }
      assert.ok(combined.left>Math.max(...singles.map(field=>field.left)))
    }
    let previous
    for(let tick=0;tick<=140;tick++){
      const gap=car.length*(.48+tick*.004),beside=rival(gap,1.7)
      beside.wheels[0].waterTrail=passing.wheels[0].waterTrail
      const current=sample([near,beside]).right
      if(previous!==undefined)maximum=Math.max(maximum,Math.abs(previous-current))
      previous=current
    }
  }
  assert.ok(maximum<.025,`Overtake discontinuity ${maximum}`)
  console.log('Overlapping wakes',{count,maximum,maximumReturn})
  Object.assign(rainfallWind,{east:0,south:0})
  const curve=(radius,sideSpeed)=>{
    const path={...flat,get:index=>{
      const yaw=(index*3-102)/radius,rx=Math.cos(yaw),rz=Math.sin(yaw)
      return {x:radius*(1-rx),y:0,z:-radius*rz,yaw,rx,rz}
    }}
    const lead=rival(27,sideSpeed*.42)
    lead.distance=129;lead.sideSpeed=sideSpeed;lead.road=path.get(43)
    return sample([lead],path,102)
  }
  for(const radius of [32,48,85,200])for(const slide of [-4,0,4]){
    const clockwise=curve(radius,slide),counter=curve(-radius,-slide)
    assert.ok(clockwise.left>0&&clockwise.right>0)
    assert.ok(Math.abs(clockwise.left-counter.right)<1e-10&&Math.abs(clockwise.right-counter.left)<1e-10)
  }
}

function mistEdges(){
  const car=cars[33],open={z:0,w:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  const sample=(wind,lateral,count=2,elapsed=.12,diagonal=0)=>{
    const hand=diagonal||1
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:lateral&&!diagonal?0:46,lat:lateral?25*hand:0,
      rivals:[{wheels:[]},{wheels:[]}]}
    const origin=attribute(lateral?(car.width*.31-1)*hand:0,car.height*.61+.008,-100-car.base*.28+(lateral&&!diagonal?0:1.8))
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,.8,.24)},instanceCount:count}
    const water=[.9,.9]
    Object.assign(rainfallWind,{east:lateral?wind*hand:0,south:lateral&&!diagonal?0:wind})
    place(driver,100-driver.speed*elapsed,1)
    driver.x=-driver.lat*elapsed
    sampleSpray(driver,geometry,water,.4-elapsed,open,open)
    place(driver,100,1+elapsed)
    sampleSpray(driver,geometry,water,.4,open,open)
    return sampledWash(driver)
  }
  let maximum=0,peak=0
  for(const lateral of [false,true])for(const elapsed of [.05,.1,.12,.15]){
    let prior
    for(let tick=-100;tick<=100;tick++){
      const wind=tick*.02,current=sample(wind,lateral,2,elapsed),single=sample(wind,lateral,1,elapsed)
      if(!tick)assert.ok(current.right>0,`Vanishing spray at ${elapsed} s`)
      for(const key of Object.keys(current)){
        assert.ok(Math.abs(current[key]-single[key]*(2-single[key]))<1e-12)
        if(prior)maximum=Math.max(maximum,Math.abs(current[key]-prior[key]))
        peak=Math.max(peak,current[key])
      }
      prior=current
    }
  }
  for(const elapsed of [.05,.1,.12,.15]){
    let prior
    for(let tick=-100;tick<=100;tick++){
      const wind=tick*.02,right=sample(wind,true,2,elapsed,1),left=sample(wind,true,2,elapsed,-1)
      const single=sample(wind,true,1,elapsed,1)
      for(const suffix of ['','Low','High']){
        const key='right'+suffix
        assert.ok(Math.abs(right[key]-left['left'+suffix])<1e-12)
        assert.ok(Math.abs(right[key]-single[key]*(2-single[key]))<1e-12)
        if(prior)maximum=Math.max(maximum,Math.abs(right[key]-prior[key]))
      }
      if(!tick)assert.ok(right.right>0)
      prior=right
    }
  }
  for(const direction of [-1,0,1]){
    const continuous=sample(0,true,2,.15,direction)
    const interrupted=sample(0,true,2,.151,direction)
    const paused=sample(0,true,2,.35,direction)
    assert.deepEqual(interrupted,paused)
    assert.ok(continuous[direction<0?'left':'right']>interrupted[direction<0?'left':'right'])
  }
  assert.ok(peak>.01&&maximum<.01,`Spray edge peak ${peak}, jump ${maximum}`)
  console.log('Overlapping particles along glass edges',{maximum,peak})
}

function liftingMist(){
  const car=cars[33],open={z:0,w:0},elapsed=.125,age=.4,duration=.8
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  const sample=(vertical,lateral,along,count,continuous)=>{
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:0,rivals:[{wheels:[]}]}
    const moment=age-.35*elapsed,travel=moment*(1-.41*moment/duration)
    const origin=attribute(car.width*.31-lateral*travel,car.height*.61+.008-vertical*travel,-100-car.base*.28-along*travel)
    const geometry={attributes:{origin,speed:attribute(lateral,vertical,along),timing:attribute(0,duration,.11)},instanceCount:count}
    const water=[.8,.8]
    if(continuous){
      place(driver,100,1-elapsed)
      sampleSpray(driver,geometry,water,age-elapsed,open,open)
    }
    place(driver,100,1)
    sampleSpray(driver,geometry,water,age,open,open)
    return sampledWash(driver).right
  }
  let cases=0
  for(const vertical of [-35,35])for(const lateral of [-35,0,35])for(const along of [0,36]){
    const single=sample(vertical,lateral,along,1,true),double=sample(vertical,lateral,along,2,true)
    const noHistory=sample(vertical,lateral,along,1,false)
    assert.ok(single>noHistory&&single>0,JSON.stringify({vertical,lateral,along,single,noHistory}))
    assert.ok(Math.abs(double-single*(2-single))<1e-12)
    cases++
  }
  console.log('Vertical and diagonal mist contacts',{cases})
}

function fastCrossingMist(){
  const car=cars[33],elapsed=.15,age=.4,duration=.8,open={z:0,w:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  const point={center:{x:0,y:1,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:0,far:0}
  Object.assign(rainfallWind,{east:0,south:0})
  let count=0
  for(const direction of [-1,1])for(const distance of [.1,.3,.5])for(const pace of [65,85])for(const lateral of [-36,36])for(const vertical of [false,true]){
    const depth=direction*distance,along=-direction*pace
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:0,rivals:[{wheels:[]}]}
    const at=age-elapsed*.8,run=at*(1-.41*at/duration)
    const east=vertical?0:lateral,height=vertical?lateral:0
    const origin=attribute(-east*run,1.008-height*run,-100-depth-along*run)
    const geometry={attributes:{origin,speed:attribute(east,height,along),timing:attribute(0,duration,.07)},instanceCount:1}
    for(const back of [elapsed,0]){
      place(driver,100,1-back)
      sampleSpray(driver,geometry,[1],age-back,open,open,glass)
    }
    const actual=sampledWash(driver).right
    const life=at/duration,rate=along*(1-.82*life),growth=.685*.07/Math.sqrt(at*duration)
    const impact=rate>0?.31+.94*Math.min(1,rate/59):.31*growth/(growth-rate)
    const reach=.64+.07*(.26+1.37*Math.sqrt(life))
    const forward=(1-(depth/(depth>0?4.8:1.8))**2)*Math.min(1,1+depth/reach)
    const across=.2*(1-life)**2*forward*impact/Math.sqrt(1+.71*(1-life))
    let longitudinal=0
    if(along>0){
      const target=run+depth/along
      const crossing=2*target/(1+Math.sqrt(1-1.64*target/duration))
      const fraction=crossing/duration,rate=along*(1-.82*fraction)
      const width=.64+.07*(.26+1.37*Math.sqrt(fraction))*(1+.71*(1-fraction))
      const overlap=1-(lateral*depth/along/width)**2
      longitudinal=(1-(age-crossing)/elapsed)*(1-fraction)**2*overlap*(.31+.94*Math.min(1,rate/59))/Math.sqrt(1+.71*(1-fraction))
    }
    const expected=-Math.expm1(-Math.max(longitudinal,across))
    assert.ok(actual>0&&Math.abs(expected-actual)<1e-9,JSON.stringify({depth,along,lateral,vertical,actual,expected}))
    count++
  }
  console.log('Fast receding and approaching mist past depth limits',{count})
}

function angledMist(){
  const car=cars[33],open={z:0,w:0},elapsed=.125,age=.4,duration=.8
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let maximum=0,count=0
  for(const slope of [.4,.7,1])for(const direction of [-1,1])for(const lateral of [false,true]){
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:40,rivals:[{wheels:[]}]}
    const incline=1/Math.hypot(1,slope),offset=.38*direction
    const normal={x:lateral?direction*slope*incline:0,y:lateral?0:direction*slope*incline,z:-incline}
    const point={center:{x:0,y:1,z:-1},normal}
    const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:1,far:1}
    const origin=attribute(lateral?offset:0,1.008+(lateral?0:offset),-99)
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,.42)},instanceCount:1}
    for(const back of [elapsed,0]){
      place(driver,100-driver.speed*back,1-back)
      sampleSpray(driver,geometry,[1],age-back,open,open,glass)
    }
    const time=(2-Math.abs(offset)*slope)/driver.speed,life=(age-time)/duration
    const radius=.42*(.26+1.37*Math.sqrt(life))+.64
    const pressure=(1-life)**2*(1-(Math.abs(offset)*slope/1.8)**2)*(1-(offset/radius)**2)*(.31+.94*driver.speed*incline/59)*(1-time/elapsed)
    const fullRadius=.42*(.26+1.37*Math.sqrt(age/duration))+.64
    const fade=Math.min(1,((2-Math.abs(offset)*slope)*incline/fullRadius-.45)/.55)
    const expected=-Math.expm1(-pressure*fade*fade*(3-2*fade)),actual=sampledWash(driver).right
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
  }
  assert.ok(maximum<1e-10,JSON.stringify({maximum,count}))
  console.log('Angled glass mist vs tangent plane',{count,maximum})
  let jump=0
  for(const sign of [-1,1]){
    let prior
    const normal={x:0,y:.6,z:-.8},point={center:{x:0,y:1,z:-1},normal}
    const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:1,far:1}
    for(let tick=-50;tick<=50;tick++){
      const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:40,rivals:[{wheels:[]}]}
      const origin=attribute(0,1.008+sign*.41,-101+.81+tick*.0001)
      const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,.24)},instanceCount:1}
      for(const back of [elapsed,0]){
        place(driver,100-driver.speed*back,1-back)
        sampleSpray(driver,geometry,[1],age-back,open,open,glass)
      }
      const current=sampledWash(driver).right
      if(prior!==undefined)jump=Math.max(jump,Math.abs(current-prior))
      prior=current
    }
  }
  assert.ok(jump<.0001,`Angled glass compensation discontinuity ${jump}`)
  console.log('Tangent plane onset',{jump})
}

function shallowPlaneMist(){
  const car=cars[33],open={z:0,w:0},elapsed=.125,age=.4,duration=.8
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let count=0,maximum=0
  for(const slope of [.6,.8,1])for(const direction of [-1,1])for(const lateral of [false,true])for(const back of [.8,.9]){
    const incline=1/Math.hypot(1,slope),offset=.52*direction,initialGap=.1
    const pace=(Math.abs(offset)*slope-initialGap)/(elapsed*(1-back))
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:pace,rivals:[{wheels:[]}]}
    const normal={x:lateral?direction*slope*incline:0,y:lateral?0:direction*slope*incline,z:-incline}
    const point={center:{x:0,y:1,z:-1},normal}
    const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:1,far:1}
    const across=lateral?offset:0,height=lateral?0:offset
    const distance=initialGap+pace*elapsed
    const origin=attribute(across,1.008+height,-101+distance)
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,.11)},instanceCount:1}
    for(const part of [elapsed,0]){
      place(driver,100-pace*part,1-part)
      sampleSpray(driver,geometry,[1],age-part,open,open,glass)
    }
    const life=(age-elapsed*back)/duration,reach=.11*(.26+1.37*Math.sqrt(life))+.64
    const impact=.31+.94*pace*incline/59
    const pressure=(1-life)**2*(1-(slope*offset/1.8)**2)*(1-(offset/reach)**2)*impact*(1-back)
    const full=.11*(.26+1.37*Math.sqrt(age/duration))+.64
    const portion=Math.min(distance/1.8,(distance-Math.abs(offset)*slope)*incline/full)
    const fade=Math.min(1,Math.max(0,(portion-.45)/.55))
    const expected=-Math.expm1(-pressure*fade*fade*(3-2*fade)),actual=sampledWash(driver).right
    if(distance<1.8)continue
    assert.ok(actual>0,JSON.stringify({slope,back,distance,actual,expected}))
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
  }
  assert.ok(count>=12&&maximum<1e-10,JSON.stringify({count,maximum}))
  console.log('Plane contacts without axial crossing',{count,maximum})
}

function turningPlaneMist(){
  const car=cars[33],open={z:0,w:0},elapsed=.125,age=.4,duration=.8,pace=25
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let count=0,maximum=0
  for(const angle of [-.18,-.06,.06,.18])for(const direction of [-1,1])for(const lateral of [false,true])for(const back of [.87,.93]){
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:pace,yawRate:angle/elapsed,rivals:[{wheels:[]}]}
    const incline=Math.SQRT1_2,offset=.52*direction,radius=pace*elapsed/angle
    const normal={x:lateral?direction*incline:0,y:lateral?0:direction*incline,z:-incline}
    const point={center:{x:0,y:0,z:0},normal}
    const glass={points:Array(6).fill(point),left:0,right:0,low:0,high:0,near:0,far:0}
    const cosine=Math.cos(angle*back),sine=Math.sin(angle*back)
    const across=lateral?offset:0,height=lateral?0:offset
    const origin=attribute(radius*(1-cosine)+across*cosine+.52*sine,.008+height,-100+radius*sine-across*sine+.52*cosine)
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,.11)},instanceCount:1}
    for(const fraction of [1,0]){
      place(driver,100-radius*Math.sin(angle*fraction),1-elapsed*fraction)
      driver.x=radius*(1-Math.cos(angle*fraction));driver.yaw=-angle*fraction
      sampleSpray(driver,geometry,[1],age-elapsed*fraction,open,open,glass)
    }
    const life=(age-elapsed*back)/duration,reach=.11*(.26+1.37*Math.sqrt(life))+.64
    const impact=.31+.94*pace*incline/59
    const pressure=(1-life)**2*(1-(offset/1.8)**2)*(1-(offset/reach)**2)*impact*(1-back)
    const expected=-Math.expm1(-pressure),actual=sampledWash(driver).right
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
  }
  assert.ok(maximum<1e-6,JSON.stringify({maximum,count}))
  console.log('Turning plane contacts',{count,maximum})
}

function returningMist(){
  const car=cars[33],open={z:0,w:0},elapsed=.15,age=.16,duration=.2,turn=age-elapsed*.5
  const entrance={x:0,y:-100-car.base*.28,z:0,w:-1},exit={...entrance,y:entrance.y-240}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  const sample=(hand,depth,continuous,drift)=>{
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:0,rivals:[{wheels:[]}]}
    const acceleration=100,speed=-2*turn*acceleration,run=turn*(1-.41*turn/duration)
    const portal=drift!==undefined,entry=portal?entrance:open,leave=portal?exit:open
    const wind=(acceleration*duration+.41*speed)/.67
    Object.assign(rainfallWind,{east:hand*wind/(portal?.58:1),south:0})
    const origin=attribute(hand*(car.width*.31+acceleration*turn**2-depth),car.height*.61+.008,entrance.y-(drift??0)*run)
    const geometry={attributes:{origin,speed:attribute(hand*speed,0,drift??0),timing:attribute(0,duration,.07)},instanceCount:1}
    if(continuous){
      place(driver,100,1-elapsed)
      sampleSpray(driver,geometry,[1],age-elapsed,entry,leave)
    }
    place(driver,100,1)
    sampleSpray(driver,geometry,[1],age,entry,leave)
    return sampledWash(driver)[hand>0?'right':'left']
  }
  for(const drift of [undefined,-2,0,2])for(const depth of [.015,.04,.07,.1]){
    const direct=sample(1,depth,false,drift),swept=sample(1,depth,true,drift)
    assert.ok(swept>direct,JSON.stringify({depth,swept,direct,drift}))
    assert.equal(sample(-1,depth,true,drift),swept)
    assert.equal(sample(1,-depth,true,drift),sample(1,-depth,false,drift))
    if(drift===0)assert.ok(Math.abs(swept-sample(1,depth,true))<1e-6)
  }
}

function briefPortalMist(){
  const car=cars[33],elapsed=.15,age=.16,duration=.2,size=.07
  const point={center:{x:0,y:1,z:-1},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:1,far:1}
  const entrance={x:0,y:-101,z:0,w:-1},exit={...entrance,y:-341}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  const run=moment=>moment*(1-.41*moment/duration)
  const fade=fraction=>fraction*fraction*(3-2*fraction)
  let count=0,maximum=0
  for(const drift of [-2,-.25,.25,2])for(const delay of [.61,.69,.78,.89])for(const depth of [.0001,.0005,.002,.01]){
    const turn=age-elapsed*delay,acceleration=160,speed=-2*turn*acceleration
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:0,rivals:[{wheels:[]}]}
    const wind=(acceleration*duration+.41*speed)/(.67*.58)
    Object.assign(rainfallWind,{east:wind,south:0})
    const start=acceleration*turn*turn-depth
    const origin=attribute(start,1.008,entrance.y-drift*run(turn))
    const geometry={attributes:{origin,speed:attribute(speed,0,drift),timing:attribute(0,duration,size)},instanceCount:1}
    const south=moment=>drift*(run(moment)-run(turn))
    const lateral=moment=>start+speed*run(moment)+wind*.67*moment*moment/duration*(.16+.84*fade(.5+south(moment)/8))
    assert.ok(lateral(age)>.9&&lateral(age-elapsed*.5)>0&&lateral(age-elapsed)>0&&lateral(turn)<0)
    for(const back of [elapsed,0]){
      place(driver,100,1-back)
      sampleSpray(driver,geometry,[1],age-back,entrance,exit,glass)
    }
    let before=turn,after=age
    for(let pass=0;pass<48;pass++){
      const middle=(before+after)*.5
      if(lateral(middle)>0)after=middle
      else before=middle
    }
    const life=after/duration,offset=south(after),reach=size*(.26+1.37*Math.sqrt(life))+.64
    const lateralRate=(lateral(after+1e-7)-lateral(after-1e-7))/2e-7
    const approach=(south(after+1e-7)-south(after-1e-7))/2e-7
    const growth=.685*size/Math.sqrt(after*duration)
    const impact=approach>0?.31+.94*approach/59:.31*growth/(growth-approach)
    const pressure=(1-life)**2/Math.sqrt(1+Math.min(.71,Math.abs(lateralRate)*.13)*(1-life))*impact*
      (1-(offset/(offset>0?1.8:4.8))**2)*Math.min(1,1-offset/reach)
    const expected=-Math.expm1(-pressure*(1-(age-after)/elapsed)*fade((duration-age)/elapsed))
    const actual=sampledWash(driver).right
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
    assert.ok(actual>0&&Math.abs(expected-actual)<1e-7,JSON.stringify({delay,depth,drift,actual,expected}))
  }
  console.log('Short portal contacts vs 48-step reference',{count,maximum})
}

function turningMist(){
  const car=cars[33],elapsed=.125,age=.4,duration=.8,size=.24,speed=48,open={z:0,w:0}
  const point={center:{x:0,y:1,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:0,far:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let maximum=0,linear=0,count=0
  for(const angle of [-.24,-.16,-.08,.08,.16,.24])for(const back of [.39,.55,.7,.85])for(const offset of [-.24,.24]){
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed,yawRate:angle/elapsed,rivals:[{wheels:[]}]}
    const radius=speed*elapsed/angle
    const east=fraction=>radius*(1-Math.cos(angle*fraction)),south=fraction=>radius*Math.sin(angle*fraction)
    const horizontal=east(back)+offset*Math.cos(angle*back),depth=south(back)-offset*Math.sin(angle*back)
    const origin=attribute(horizontal,1.008,-100+depth)
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,size)},instanceCount:1}
    for(const fraction of [1,0]){
      place(driver,100-south(fraction),1-elapsed*fraction)
      driver.x=east(fraction);driver.yaw=fraction?Math.sign(angle)*Math.PI*2-angle:0
      sampleSpray(driver,geometry,[1],age-elapsed*fraction,open,open,glass)
    }
    const deposit=(delay,shift,pace)=>{
      const life=(age-elapsed*delay)/duration,reach=size*(.26+1.37*Math.sqrt(life))+.64
      return -Math.expm1(-((1-life)**2)*(1-(shift/reach)**2)*(.31+.94*pace/59)*(1-delay))
    }
    const expected=deposit(back,offset,speed),actual=sampledWash(driver).right
    const chord=depth/south(1),straight=deposit(chord,horizontal-chord*east(1),south(1)/elapsed)
    maximum=Math.max(maximum,Math.abs(expected-actual));linear=Math.max(linear,Math.abs(expected-straight));count++
  }
  assert.ok(maximum<.00005&&maximum<linear*.003,JSON.stringify({count,maximum,linear}))
  console.log('Mist on constant-radius turns',{count,maximum,linear})
}

function gentleTurningMist(){
  const car=cars[33],age=.4,duration=.8,size=.24,open={z:0,w:0}
  const point={center:{x:0,y:1,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:0,far:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let maximum=0,count=0
  for(const rate of [30,60,120])for(const turn of [-1,-.4,.4,1])for(const back of [.68,.8,.9])for(const offset of [-.24,.24]){
    const speed=rate*2.8,angle=turn/rate,radius=speed/turn
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed,yawRate:turn,rivals:[{wheels:[]}]}
    const east=fraction=>radius*(1-Math.cos(angle*fraction)),south=fraction=>radius*Math.sin(angle*fraction)
    const horizontal=east(back)+offset*Math.cos(angle*back),depth=south(back)-offset*Math.sin(angle*back)
    const origin=attribute(horizontal,1.008,-100+depth)
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,size)},instanceCount:1}
    for(const fraction of [1,0]){
      place(driver,100-south(fraction),1-fraction/rate)
      driver.x=east(fraction);driver.yaw=-angle*fraction
      sampleSpray(driver,geometry,[1],age-fraction/rate,open,open,glass)
    }
    const life=(age-back/rate)/duration,reach=size*(.26+1.37*Math.sqrt(life))+.64
    const pressure=(1-life)**2*(1-(offset/reach)**2)*(.31+.94*Math.min(1,speed/59))*(1-back)
    const actual=sampledWash(driver).right,expected=-Math.expm1(-pressure)
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
  }
  assert.ok(maximum<1e-7,JSON.stringify({count,maximum}))
  console.log('Small yaw mist contacts',{count,maximum})
}

function bendPortalMist(){
  const car=cars[33],elapsed=.125,age=.4,duration=.8,size=.24,pace=48
  const point={center:{x:0,y:1,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:0,far:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  let maximum=0,count=0
  for(const angle of [-.24,-.08,.08,.24])for(const back of [.45,.7,.85])for(const side of [-1,1]){
    for(const eastWind of [-5,0,5])for(const southWind of [-4,0,4])for(const portal of [0,-1,1]){
      const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:pace,yawRate:angle/elapsed,rivals:[{wheels:[]}]}
      const radius=pace*elapsed/angle,offset=.24*side,at=age-elapsed*back,life=at/duration
      const east=fraction=>radius*(1-Math.cos(angle*fraction)),south=fraction=>radius*Math.sin(angle*fraction)
      const run=moment=>moment*(1-.41*moment/duration)
      const cosine=Math.cos(angle*back),sine=Math.sin(angle*back)
      const horizontal=east(back)+offset*cosine,depth=-100+south(back)-offset*sine
      const shift=.67*at*life*.58
      const plane={x:horizontal-shift*eastWind,y:depth-shift*southWind,z:portal*.6,w:portal?-.8:-1}
      const entrance=portal>0?{x:0,y:plane.y+240,z:0,w:-1}:plane
      const exit=portal>0?plane:{x:0,y:plane.y-240,z:0,w:-1}
      const startX=plane.x-side*run(at),startZ=plane.y-3*run(at)
      const origin=attribute(startX,1.008,startZ)
      const geometry={attributes:{origin,speed:attribute(side,0,3),timing:attribute(0,duration,size)},instanceCount:1}
      Object.assign(rainfallWind,{east:eastWind,south:southWind})
      for(const fraction of [1,0]){
        place(driver,100-south(fraction),1-elapsed*fraction)
        driver.x=east(fraction);driver.yaw=-angle*fraction
        sampleSpray(driver,geometry,[1],age-elapsed*fraction,entrance,exit,glass)
      }
      const wind=moment=>{
        const gap=(startX+side*run(moment)-plane.x)*plane.z+(startZ+3*run(moment)-plane.y)*plane.w
        const phase=.5+(portal>0?gap:-gap)/8
        return .67*moment*moment/duration*(.16+.84*phase*phase*(3-2*phase))
      }
      const rate=fn=>(fn(at+1e-6)-fn(at-1e-6))/2e-6
      const rateX=rate(run)*side+rate(wind)*eastWind,rateZ=3*rate(run)+rate(wind)*southWind
      const incoming=pace+rateX*sine+rateZ*cosine
      const stretch=Math.min(.71,.13*Math.abs(rateX*cosine-rateZ*sine))*(1-life)
      const width=size*(.26+1.37*Math.sqrt(life))*(1+stretch)+.64
      const density=(1-life)**2*(1-(offset/width)**2)*(.31+.94*incoming/59)*(1-back)/Math.sqrt(1+stretch)
      const expected=-Math.expm1(-density),actual=sampledWash(driver).right
      maximum=Math.max(maximum,Math.abs(expected-actual));count++
      assert.ok(Math.abs(expected-actual)<.00005,JSON.stringify({angle,back,side,eastWind,southWind,expected,actual}))
    }
  }
  console.log('Turning mist crossing portal wind',{count,maximum})
}

function rotatingPortalMist(){
  const car=cars[33],elapsed=.125,age=.4,duration=.8,size=.06,open={z:0,w:0}
  const point={center:{x:0,y:1,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:1,high:1,near:0,far:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let maximum=0,count=0
  for(const angle of [-.24,.24])for(const back of [.8,.84,.88,.92])for(const depth of [4.1,4.3,4.5]){
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:0,yawRate:angle/elapsed,rivals:[{wheels:[]}]}
    const origin=attribute(-depth*Math.sin(angle*back),1.008,-100-depth*Math.cos(angle*back))
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,size)},instanceCount:1}
    for(const fraction of [1,0]){
      place(driver,100,1-elapsed*fraction)
      driver.yaw=-angle*fraction
      sampleSpray(driver,geometry,[1],age-elapsed*fraction,open,open,glass)
    }
    const life=(age-elapsed*back)/duration
    const expected=-Math.expm1(-.31*(1-life)**2*(1-(depth/4.8)**2)*(1-back)),actual=sampledWash(driver).right
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
    assert.ok(actual>0&&Math.abs(expected-actual)<1e-8,JSON.stringify({angle,back,depth,actual,expected}))
  }
  console.log('Mist swept by yaw alone',{count,maximum})
}

function tiltedMist(){
  const car=cars[33],elapsed=.125,age=.4,duration=.8,size=.24,open={z:0,w:0},pace=48
  const point={center:{x:0,y:0,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:0,high:0,near:0,far:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let maximum=0,count=0
  for(const pitch of [false,true])for(const tilt of [-.16,-.04,.04,.16])for(const back of [.39,.55,.7,.85])for(const offset of [-.24,.24]){
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:pace,rivals:[{wheels:[]}]}
    const cosine=Math.cos(tilt*back),sine=Math.sin(tilt*back)
    const horizontal=pitch?.28:.28*cosine-offset*sine,height=pitch?offset*cosine:.28*sine+offset*cosine
    const origin=attribute(horizontal,.008+height,-100+pace*elapsed*back+(pitch?offset*sine:0))
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,size)},instanceCount:1}
    for(const fraction of [1,0]){
      place(driver,100-pace*elapsed*fraction,1-elapsed*fraction)
      driver[pitch?'pitch':'roll']=tilt*fraction
      sampleSpray(driver,geometry,[1],age-elapsed*fraction,open,open,glass)
    }
    const life=(age-elapsed*back)/duration,reach=size*(.26+1.37*Math.sqrt(life))+.64
    const pressure=(1-life)**2*(1-(offset/reach)**2)*(1-(.28/reach)**2)*(.31+.94*pace*(pitch?cosine:1)/59)*(1-back)
    const expected=-Math.expm1(-pressure),actual=sampledWash(driver).right
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
  }
  assert.ok(maximum<1e-7,JSON.stringify({count,maximum}))
  console.log('Pitch and roll mist contacts',{count,maximum})
}

function offsetPaneMist(){
  const car=cars[33],elapsed=.125,age=.4,duration=.8,size=.24,open={z:0,w:0},pace=48
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let maximum=0,count=0
  for(const pitch of [false,true])for(const tilt of [-.16,.16])for(const back of [.39,.55,.7,.85])for(const side of [-.47,.47])for(const level of [.65,1.1]){
    const point={center:{x:side,y:level,z:-.72},normal:{x:0,y:0,z:-1}}
    const glass={points:Array(6).fill(point),left:side,right:side,low:level,high:level,near:.72,far:.72}
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:pace,rivals:[{wheels:[]}]}
    const cosine=Math.cos(tilt*back),sine=Math.sin(tilt*back),across=side+.28,high=level+.24
    const horizontal=pitch?across:across*cosine-high*sine,height=pitch?high*cosine+.72*sine:across*sine+high*cosine
    const origin=attribute(horizontal,.008+height,-100+pace*elapsed*back+(pitch?high*sine-.72*cosine:-.72))
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,size)},instanceCount:1}
    for(const fraction of [1,0]){
      place(driver,100-pace*elapsed*fraction,1-elapsed*fraction)
      driver[pitch?'pitch':'roll']=tilt*fraction
      sampleSpray(driver,geometry,[1],age-elapsed*fraction,open,open,glass)
    }
    const life=(age-elapsed*back)/duration,reach=size*(.26+1.37*Math.sqrt(life))+.64
    const incoming=pitch?pace*cosine+level*tilt/elapsed:pace
    const pressure=(1-life)**2*(1-(.24/reach)**2)*(1-(.28/reach)**2)*(.31+.94*incoming/59)*(1-back)
    const expected=-Math.expm1(-pressure),actual=sampledWash(driver).right
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
  }
  assert.ok(maximum<1e-6,JSON.stringify({count,maximum}))
  console.log('Offset glass on suspension arcs',{count,maximum})
}

function sharedSweepMist(){
  const car=cars[33],elapsed=.125,age=.4,duration=.8,pace=48
  const open={z:0,w:0},entrance={x:0,y:-98,z:0,w:-1},exit={...entrance,y:-338}
  const points=[.85,.62,1.12].flatMap(level=>[-.47,.47].map(side=>({center:{x:side,y:level,z:-.72},normal:{x:0,y:0,z:-1}})))
  const keys=['left','right','leftLow','rightLow','leftHigh','rightHigh']
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  let maximum=0,count=0
  for(const angle of [-.19,-.03,.03,.19])for(const portal of [false,true])for(const hand of [-1,1]){
    const radius=pace*elapsed/angle
    const geometry={attributes:{origin:attribute(.15*hand,.91,-98.3),speed:attribute(hand,.1,2),timing:attribute(0,duration,1.2)},instanceCount:1}
    Object.assign(rainfallWind,{east:-hand*2,south:1})
    const sample=slots=>{
      const glass={points:slots,left:-.47,right:.47,low:.62,high:1.12,near:.72,far:.72}
      const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:pace,yawRate:angle/elapsed,rivals:[{wheels:[]}]}
      for(const fraction of [1,0]){
        place(driver,100-radius*Math.sin(angle*fraction),1-elapsed*fraction)
        driver.x=radius*(1-Math.cos(angle*fraction));driver.yaw=-angle*fraction
        driver.pitch=.07*fraction;driver.roll=.09*hand*fraction
        sampleSpray(driver,geometry,[1],age-elapsed*fraction,portal?entrance:open,portal?exit:open,glass)
      }
      return sampledWash(driver)
    }
    const combined=sample(points)
    for(const [slot,key] of keys.entries()){
      const single=sample(Array(6).fill(points[slot])).left
      assert.ok(single>0)
      maximum=Math.max(maximum,Math.abs(single-combined[key]));count++
    }
  }
  assert.ok(maximum<1e-10,JSON.stringify({maximum,count}))
  console.log('Shared sweep vs separate glass samples',{count,maximum})
}

function compoundMist(){
  const car=cars[33],elapsed=.125,age=.4,duration=.8,size=.24,open={z:0,w:0},pace=48
  const point={center:{x:0,y:0,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:0,high:0,near:0,far:0}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  Object.assign(rainfallWind,{east:0,south:0})
  let maximum=0,count=0
  for(const angle of [-.18,-.06,.06,.18])for(const pitch of [-.14,.14])for(const roll of [-.1,.1])for(const offset of [-.24,.24]){
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:pace,yawRate:angle/elapsed,rivals:[{wheels:[]}]}
    const pitchSin=Math.sin(pitch/2),pitchCos=Math.cos(pitch/2),rollSin=Math.sin(roll/2),rollCos=Math.cos(roll/2)
    const yawSin=Math.sin(angle/2),yawCos=Math.cos(angle/2)
    const real=Math.sqrt((1+yawCos*pitchCos*rollCos+yawSin*pitchSin*rollSin)/2)
    const east=(yawCos*pitchSin*rollCos+yawSin*pitchCos*rollSin)/(2*real)
    const height=(yawSin*pitchCos*rollCos-yawCos*pitchSin*rollSin)/(2*real)
    const south=(yawCos*pitchCos*rollSin-yawSin*pitchSin*rollCos)/(2*real)
    const horizontal=.28*(1-2*(height**2+south**2))+offset*2*(east*height-real*south)
    const level=.28*2*(east*height+real*south)+offset*(1-2*(east**2+south**2))
    const depth=.28*2*(east*south-real*height)+offset*2*(height*south+real*east)
    const radius=pace*elapsed/angle
    const origin=attribute(horizontal+radius*(1-yawCos),level+.008,-100+depth+radius*yawSin)
    const geometry={attributes:{origin,speed:attribute(0,0,0),timing:attribute(0,duration,size)},instanceCount:1}
    for(const fraction of [1,0]){
      place(driver,100-radius*Math.sin(angle*fraction),1-elapsed*fraction)
      driver.x=radius*(1-Math.cos(angle*fraction));driver.yaw=-angle*fraction
      driver.pitch=pitch*fraction;driver.roll=roll*fraction
      sampleSpray(driver,geometry,[1],age-elapsed*fraction,open,open,glass)
    }
    const life=(age-elapsed/2)/duration,reach=size*(.26+1.37*Math.sqrt(life))+.64
    const incoming=pace*(yawSin*2*(east*south+real*height)+yawCos*(1-2*(east**2+height**2)))
    const pressure=.5*(1-life)**2*(1-(offset/reach)**2)*(1-(.28/reach)**2)*(.31+.94*incoming/59)
    const expected=-Math.expm1(-pressure),actual=sampledWash(driver).right
    maximum=Math.max(maximum,Math.abs(expected-actual));count++
  }
  assert.ok(maximum<1e-6,JSON.stringify({count,maximum}))
  console.log('Three-axis mist vs mid-frame quaternion',{count,maximum})
}

function rotatedMist(){
  const car=cars[33],open={z:0,w:0},elapsed=.125
  const sample=(yaw,east,south,turn)=>{
    const cosine=Math.cos(yaw),sine=Math.sin(yaw)
    const rotateX=(side,depth)=>side*cosine-depth*sine
    const rotateZ=(side,depth)=>side*sine+depth*cosine
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:45,lat:8,yawRate:turn,
      roll:.06,pitch:-.04,rivals:[{wheels:[]},{wheels:[]}]}
    const source=(side,height,depth)=>({getX:()=>rotateX(side,depth),getY:()=>height,getZ:()=>rotateZ(side,depth)})
    const origin=source(-.4,car.height*.61+.008,-100-car.base*.28+2),speed=source(.4,.2,1.4)
    const timing={getX:()=>0,getY:()=>.8,getZ:()=>.6}
    const geometry={attributes:{origin,speed,timing},instanceCount:2},water=[.8,.6]
    Object.assign(rainfallWind,{east:rotateX(east,south),south:rotateZ(east,south)})
    for(const back of [elapsed,0]){
      place(driver,100-driver.speed*back,1-back)
      const depth=driver.z,side=-driver.lat*back
      driver.x=rotateX(side,depth);driver.z=rotateZ(side,depth);driver.yaw=yaw-turn*back
      driver.road={rx:cosine,rz:sine,grade:.04,bank:.03}
      sampleSpray(driver,geometry,water,.4-back,open,open)
    }
    return sampledWash(driver)
  }
  let maximum=0
  for(const turn of [-.6,0,.6])for(const [east,south] of winds){
    const base=sample(0,east,south,turn)
    assert.ok(base.right>0||base.left>0)
    for(let tick=-16;tick<=16;tick++){
      const rotated=sample(tick*Math.PI/16,east,south,turn)
      for(const key of Object.keys(base))maximum=Math.max(maximum,Math.abs(rotated[key]-base[key]))
    }
  }
  assert.ok(maximum<1e-10,`Spray changed on rotation by ${maximum}`)
  console.log('Yaw-invariant spray on banked road',{maximum})
}

function mistClock(){
  const car=cars[33],open={z:0,w:0},age=.375,elapsed=.125
  const sample=(shift,volume,previous=false)=>{
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:45,lat:0,rivals:[{wheels:[]},{wheels:[]}]}
    const origin={getX:index=>index?.31:-.31,getY:()=>car.height*.61+.008,getZ:()=>-100-car.base*.28+2}
    const timing={version:0,getX:()=>birth,getY:()=>.8,getZ:()=>.6}
    const geometry={attributes:{origin,speed:{getX:()=>0,getY:()=>0,getZ:()=>0},timing},instanceCount:2}
    const time=.0625
    let birth=shift+time-age
    place(driver,100-driver.speed*elapsed,1)
    sampleSpray(driver,geometry,volume,shift+time-elapsed,open,open)
    place(driver,100,1+elapsed)
    if(previous)driver.resetSerial=1
    birth-=shift
    timing.version++
    sampleSpray(driver,geometry,volume,time,open,open)
    return sampledWash(driver)
  }
  let count=0
  for(const east of [-3,0,3])for(const south of [-3,0,3]){
    Object.assign(rainfallWind,{east,south})
    for(const level of [1e-20,.01,.5]){
      const water=[level,.8*level],normal=sample(0,water),wrapped=sample(512,water),reset=sample(512,water,true)
      assert.deepEqual(wrapped,normal)
      assert.ok(wrapped.left>0&&wrapped.right>0)
      assert.ok(Object.values(reset).every(value=>value===0))
      count++
    }
  }
  console.log('Mist across 512-second clock shift',{count})
}

function mistExpiry(){
  const car=cars[33],open={z:0,w:0},duration=.75,elapsed=.125
  const origin={getX:index=>index?.31:-.31,getY:()=>car.height*.61+.008,getZ:()=>-100-car.base*.28+2}
  const timing={getX:()=>0,getY:()=>duration,getZ:()=>.6}
  const geometry={attributes:{origin,speed:{getX:()=>0,getY:()=>0,getZ:()=>0},timing},instanceCount:2}
  const water=[.8,.8]
  const sample=age=>{
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:45,lat:0,rivals:[{wheels:[]},{wheels:[]}]}
    place(driver,100-driver.speed*elapsed,1)
    sampleSpray(driver,geometry,water,age-elapsed,open,open)
    place(driver,100,1+elapsed)
    sampleSpray(driver,geometry,water,age,open,open)
    return sampledWash(driver)
  }
  for(const east of [-1,0,1]){
    Object.assign(rainfallWind,{east,south:0})
    const initial=sample(duration-elapsed),late=sample(duration-.001),last=sample(duration-.0001),ended=sample(duration)
    for(const key of Object.keys(initial)){
      assert.ok(initial[key]>0&&late[key]>0&&last[key]>0&&ended[key]===0)
      assert.ok(last[key]<late[key]*.02&&late[key]<initial[key]*.001,`Mist expiry step at ${key}: ${last[key]}`)
    }
  }
}

function curvedMistExpiry(){
  const car=cars[33],duration=.8,elapsed=.125,speed=48,open={z:0,w:0}
  const point={center:{x:0,y:0,z:0},normal:{x:0,y:0,z:-1}}
  const glass={points:Array(6).fill(point),left:0,right:0,low:0,high:0,near:0,far:0}
  const entrance={x:0,y:-97,z:.6,w:-.8},exit={x:0,y:-337,z:0,w:-1}
  const attribute=(east,level,south)=>({version:0,getX:()=>east,getY:()=>level,getZ:()=>south})
  let count=0,maximum=0
  for(const angle of [-.18,-.04,.04,.18])for(const tunnel of [false,true])for(const east of [-3,3]){
    const radius=speed*elapsed/angle
    const sample=remaining=>{
      const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed,yawRate:angle/elapsed,rivals:[{wheels:[]}]}
      const origin=attribute(-east*.23,.008,-98.1),age=duration-remaining
      const geometry={attributes:{origin,speed:attribute(.2,.1,2),timing:attribute(0,duration,1)},instanceCount:1}
      Object.assign(rainfallWind,{east,south:1})
      for(const fraction of [1,0]){
        place(driver,100-radius*Math.sin(angle*fraction),1-elapsed*fraction)
        driver.x=radius*(1-Math.cos(angle*fraction));driver.yaw=-angle*fraction
        driver.roll=.12*fraction;driver.pitch=-.08*fraction
        sampleSpray(driver,geometry,[1],age-elapsed*fraction,tunnel?entrance:open,tunnel?exit:open,glass)
      }
      return sampledWash(driver).right
    }
    const early=sample(.001),late=sample(.0001),end=sample(0),after=sample(-.001)
    assert.ok(early>0&&late>0&&late<early*.02&&end===0&&after===0,JSON.stringify({angle,tunnel,east,early,late,end,after}))
    const at=sample(elapsed),before=sample(elapsed+1e-6),next=sample(elapsed-1e-6)
    maximum=Math.max(maximum,Math.abs(2*at-before-next));count++
  }
  assert.ok(maximum<1e-8,JSON.stringify({count,maximum}))
  console.log('Mist fade at turn and portal',{count,maximum})
}

function portalContact(){
  const car=cars[33],open={z:0,w:0},elapsed=.125
  const entrance={x:0,y:-1575,z:0,w:-1},exit={x:0,y:-1815,z:0,w:-1}
  const sample=(station,portal,east,south)=>{
    const driver={car,path:flat,started:true,settings:{wet:true},side:0,speed:45,lat:0,rivals:[{wheels:[]},{wheels:[]}]}
    const origin={getX:index=>index?.31:-.31,getY:()=>car.height*.61+.008,getZ:()=>-station-car.base*.28+2}
    const speed={getX:()=>0,getY:()=>0,getZ:()=>2.1}
    const timing={getX:()=>0,getY:()=>.8,getZ:()=>.6}
    const geometry={attributes:{origin,speed,timing},instanceCount:2}
    const water=[.8,.8]
    Object.assign(rainfallWind,{east,south})
    place(driver,station-driver.speed*elapsed,1)
    sampleSpray(driver,geometry,water,.4-elapsed,portal?entrance:open,portal?exit:open)
    place(driver,station,1+elapsed)
    sampleSpray(driver,geometry,water,.4,portal?entrance:open,portal?exit:open)
    return sampledWash(driver)
  }
  let maximum=0
  for(const station of [1550,1695,1830])for(const east of [-3,0,3])for(const south of [-4,0,4]){
    const factor=station===1695?.16:1
    const expected=sample(station,false,east*factor,south*factor),actual=sample(station,true,east,south)
    assert.ok(expected.left>0&&expected.right>0)
    for(const key of Object.keys(expected))maximum=Math.max(maximum,Math.abs(expected[key]-actual[key]))
  }
  assert.ok(maximum<1e-12,`Portal contact error ${maximum}`)
  let largestStep=0
  for(const portal of [1575,1815])for(const south of [-4,4]){
    let previous
    for(let tick=-80;tick<=80;tick++){
      const current=sample(portal+tick*.1,true,3,south)
      if(previous)for(const key of Object.keys(current))largestStep=Math.max(largestStep,Math.abs(current[key]-previous[key]))
      previous=current
    }
  }
  assert.ok(largestStep<.01,`Portal spray jump ${largestStep}`)
  console.log('Portal vs constant-wind contact',{maximum,largestStep})
}

function sprayAgreement(){
  const path={...flat,track:{id:'MC',length:3300,width:8}}
  const plane=()=>({z:0,w:0,set(east,south,dx,dz){Object.assign(this,{x:east,y:south,z:dx,w:dz})}})
  const entrance=plane(),exit=plane(),open=plane()
  deckPlanes(path,coveredSection(path.track,1695),entrance,exit)
  const attr=(east,height,south)=>({version:0,getX:()=>east,getY:()=>height,getZ:()=>south})
  const impact=[]
  for(const station of [100,1573,1695,1813]){
    const tunnel=station>100
    const car=cars[33],lead=12,pace=45,age=(lead-car.length*.5)/pace,duration=(.47+.86)*.5
    const wheels=Array.from({length:4},(_,slot)=>({load:3200,staticLoad:3200,radius:.33,water:1.5,hydro:0,front:slot<2}))
    const rivals=[{speed:pace,distance:station+lead,side:0,wheels,road:{...flat.get(0),z:-station-lead}}]
    const driver={car,path:tunnel?path:flat,side:0,started:true,speed:20,settings:{wet:true},rivals,pitch:.04,roll:-.06,yawRate:.8}
    place(driver,station,1)
    if(station===1695)assert.equal(sprayWash({...driver}).right,0)
    for(const wheel of wheels){
      releaseWater(wheel,.992,pace,true,false)
      wheel.water=0
      releaseWater(wheel,1,pace,true,true)
    }
    const sampled={...driver}
    const origin=attr(0,.058,-station-car.length*.5),speed=attr(0,.915+.98*(pace-8)/57,.0485*pace)
    const geometry={attributes:{origin,speed,timing:attr(0,duration,.68)},instanceCount:1}
    const sample=velocity=>{
      driver.speed=sampled.speed=velocity
      sampleSpray(sampled,geometry,[1],age,tunnel?entrance:open,tunnel?exit:open)
      return [sprayWash(driver).right,-Math.log1p(-sampledWash(sampled).right)]
    }
    for(const east of [-4,0,4])for(const south of [-3,3]){
      Object.assign(rainfallWind,{east,south})
      const slow=sample(20),fast=sample(40)
      const ratio=fast[0]/slow[0]
      assert.ok(slow[0]>0&&slow[1]>0&&ratio>1,JSON.stringify({station,east,south,slow,fast}))
      assert.ok(Math.abs(ratio-fast[1]/slow[1])<1e-10,`Spray impact at ${station} m, wind ${east},${south}`)
      impact.push(ratio)
    }
  }
  assert.ok(Math.abs(impact[0]-impact[1])>Math.abs(impact[12]-impact[13]))
  assert.ok(Math.abs(impact[6]-impact[7])>Math.abs(impact[12]-impact[13]))
  assert.ok(Math.abs(impact[18]-impact[19])>Math.abs(impact[12]-impact[13]))
  console.log('Particle and estimated impact ratios',{cases:impact.length})
}

function sprayBarrier(){
  const path={...flat,track:{id:'MC',length:3300,width:8}}
  const plane=()=>({set(east,south,dx,dz){Object.assign(this,{x:east,y:south,z:dx,w:dz})}})
  const entrance=plane(),exit=plane()
  deckPlanes(path,coveredSection(path.track,1695),entrance,exit)
  const attr=(east,height,south)=>({getX:()=>east,getY:()=>height,getZ:()=>south})
  const car=cars[33]
  const geometry={attributes:{timing:attr(0,.85,.72)},instanceCount:1}
  const sample=(station,side,level=1.7)=>{
    const driver={car,path,side:0,started:true,speed:30,settings:{wet:true},rivals:[{wheels:[]}]}
    place(driver,station-car.base*.28,1)
    driver.x=driver.side=side*(11.4-car.width*.31)
    geometry.attributes.origin=attr(side*13.7,level,-station)
    geometry.attributes.speed=attr(-side*6,0,0)
    sampleSpray(driver,geometry,[1],.4,entrance,exit)
    return sampledWash(driver)[side<0?'left':'right']
  }
  for(const east of [-3,0,3]){
    Object.assign(rainfallWind,{east,south:0})
    assert.ok(sample(1695,-1)>0)
    assert.equal(sample(1695,-1,1.22),0)
    assert.equal(sample(1695,1),0)
    assert.equal(sample(1692,-1),0)
  }
}

function reverseBridge(){
  const station=coveredSection(flat.track,1611)[0]
  const driver={car:cars[33],path:flat,side:0,started:true,speed:100}
  for(const [east,south] of winds){
    Object.assign(rainfallWind,{east,south})
    driver.speed=100
    place(driver,station-6,1)
    windscreenRain(driver,screen)
    place(driver,station+6,1.12)
    const forward=windscreenRain(driver,screen).mean
    driver.speed=-100
    place(driver,station-6,1.24)
    const reverse=windscreenRain(driver,screen).mean
    assert.ok(forward>0&&forward<1&&Math.abs(forward-reverse)<1e-9)
  }
}

function paneFlow(){
  const driver={car:cars[33],path:flat,side:0,started:true,speed:0,lat:0,yawRate:0}
  const sample=(across,level)=>[across,.45+level,-1+.4*level+.2*across*level+.14*across*across+.08*level*level]
  place(driver,coveredSection(flat.track,1611)[0]-2.5,1)
  Object.assign(rainfallWind,{east:1.7,south:0})
  const values=[]
  for(const [speed,lat,turn,pitch=0,roll=0] of [[0,0,0],[0,-12,0],[0,12,0],[40,0,0],[-40,0,0],[40,4,0],[40,4,.8],[40,4,.8,-.06,.08]]){
    Object.assign(driver,{speed,lat,yawRate:turn,pitch,roll})
    const transform=(side,height,depth)=>{
      const up=side*Math.sin(roll)+height*Math.cos(roll)
      return [side*Math.cos(roll)-height*Math.sin(roll),up*Math.cos(pitch)-depth*Math.sin(pitch),
        depth*Math.cos(pitch)+up*Math.sin(pitch)]
    }
    const field=windscreenRain(driver,sample)
    function halfPane(sign){
      let wet=0,total=0
      for(let row=0;row<=4;row++)for(let column=0;column<=2;column++){
        const across=sign*column/2,level=row/4
        const [side,,depth]=transform(...sample(across,level))
        const edge=(row===0||row===4 ? .5:1)*(column===1?1:.5)
        const slope=.4+.2*across+.16*level,bend=.2*level+.28*across
        const [right,up,back]=transform(bend,slope,-1)
        const normalRate=back*(turn*side-speed)+up*7.655+right*(lat-rainfallWind.east-turn*depth)
        const weight=edge*(speed<0?Math.hypot(1,bend,slope):Math.max(0,normalRate))
        wet+=weight*field.at(across,level)
        total+=weight
      }
      return {wet,total}
    }
    const left=halfPane(-1),right=halfPane(1),total=left.total+right.total
    assert.ok(field.mean>0&&field.mean<field.peak)
    assert.ok(Math.abs(field.mean-(left.wet+right.wet)/total)<1e-12)
    assert.ok(Math.abs(field.leftShare-left.total/total)<1e-12)
    assert.ok(Math.abs(field.leftExposure-left.wet/left.total)<1e-12)
    assert.ok(Math.abs(field.rightExposure-right.wet/right.total)<1e-12)
    assert.ok(Math.abs(field.mean-field.leftExposure*field.leftShare-field.rightExposure*(1-field.leftShare))<1e-12)
    values.push(field.mean)
    assert.equal(windscreenRain(driver,sample).mean,values.at(-1))
  }
  assert.equal(new Set(values).size,values.length)
  place(driver,driver.progress+1.2,1.03)
  const crossed=windscreenRain(driver,sample),mean=crossed.mean,levels=crossed.levels.slice()
  driver.speed=22
  const slower=windscreenRain(driver,sample)
  assert.notEqual(slower.mean,mean)
  assert.deepEqual(slower.levels,levels)
  driver.speed=40
  assert.equal(windscreenRain(driver,sample).mean,mean)
  driver.clock+=1/60
  assert.ok(windscreenRain(driver,sample).mean<mean)
  console.log('Curved glass exposure',values)
}

function suspensionRain(){
  const car=cars[33],setup={trackFront:1.71,trackRear:1.68}
  const driver={car,path:flat,setup,side:0,started:true,speed:18,lat:2,yawRate:.43,pitch:.08,roll:-.055,
    wheels:Array.from({length:4},()=>({velocity:0,bumpVelocity:0}))}
  const pane=(across,level)=>[across,.45+level,-1+.4*level+.2*across*level+.14*across*across+.08*level*level]
  place(driver,coveredSection(flat.track,1611)[0]-2.5,1)
  Object.assign(rainfallWind,{east:1.7,south:0})
  const stationary=windscreenRain(driver,pane).mean
  let maximum=0,count=0
  for(const [pitchRate,rollRate,heave] of [[0,0,.8],[0,.72,0],[.88,0,0],[-.78,.36,-.66],[.6,-.7,.34]]){
    for(const [index,wheel] of driver.wheels.entries()){
      wheel.bumpVelocity=.13*index
      wheel.velocity=wheel.bumpVelocity-heave-pitchRate*car.base*(index<2?.5:-.5)-
        rollRate*(index%2?.5:-.5)*(index<2?setup.trackFront:setup.trackRear)
    }
    const exposed=windscreenRain(driver,pane)
    assert.notEqual(exposed.mean,stationary)
    const transform=(side,height,depth,time)=>{
      const roll=driver.roll+time*rollRate,pitch=driver.pitch+time*pitchRate,turn=-driver.yawRate*time
      const right=side*Math.cos(roll)-height*Math.sin(roll),up=height*Math.cos(roll)+side*Math.sin(roll)
      const back=depth*Math.cos(pitch)+up*Math.sin(pitch)
      return [right*Math.cos(turn)+back*Math.sin(turn)+time*(driver.lat-rainfallWind.east),
        up*Math.cos(pitch)-depth*Math.sin(pitch)+time*(heave+7.655),back*Math.cos(turn)-right*Math.sin(turn)-time*driver.speed]
    }
    const interval=.000001
    let water=0,flow=0,left=0
    for(let row=0;row<5;row++)for(let column=0;column<5;column++){
      const across=column*.5-1,level=row*.25,point=pane(across,level)
      const before=transform(...point,-interval),after=transform(...point,interval)
      const normal=transform(.2*level+.28*across,.4+.2*across+.16*level,-1,0)
      const speed=normal.reduce((sum,axis,index)=>sum+axis*(after[index]-before[index])/(2*interval),0)
      const weight=(column===0||column===4?.5:1)*(row===0||row===4?.5:1)*Math.max(0,speed)
      flow+=weight;water+=weight*exposed.at(across,level)
      left+=weight*(column<2?1:column===2?.5:0)
    }
    maximum=Math.max(maximum,Math.abs(water/flow-exposed.mean),Math.abs(left/flow-exposed.leftShare))
    count++
  }
  assert.ok(maximum<1e-9,JSON.stringify({maximum,count}))
  console.log('Suspension rain vs numerical velocity',{maximum,count})
}

function bridgeThreshold(){
  const station=coveredSection(flat.track,1611)[0],pane=()=>[0,.992,0]
  Object.assign(rainfallWind,{east:0,south:0})
  const sweep=distance=>{
    const driver={car:cars[33],path:flat,side:0,started:true,speed:48}
    place(driver,station+1.35,1)
    windscreenRain(driver,pane)
    place(driver,station+1.35+distance,1+distance/48)
    return windscreenRain(driver,pane).mean
  }
  const before=sweep(.7999),after=sweep(.8001)
  assert.ok(Math.abs(before-.5)<.001&&Math.abs(after-before)<.001)
}

function cross(path,station,speed,rate){
  const driver={car:cars[33],path,side:0,started:true,speed}
  const distance=speed/rate,steps=Math.ceil(45/distance)
  let shade=0,partial=0
  for(let frame=-steps;frame<=steps;frame++){
    place(driver,station+frame*distance,1+(frame+steps)/rate)
    const field=windscreenRain(driver,screen),exposure=field.mean
    assert.ok(field.mean>=0&&field.mean<=field.peak+1e-9&&field.peak<=1)
    assert.equal(windscreenRain(driver,screen).mean,exposure)
    if(Math.abs(frame)===steps)assert.equal(field.mean,1)
    if(field.mean>0&&field.mean<1)partial++
    shade+=(1-field.mean)*distance
  }
  assert.ok(partial&&shade>1)
  return shade
}

function crossings(){
  for(const id of ['IT','SG','FR']){
    const path=route(tracks.find(track=>track.id===id))
    const station=id==='IT'?1611:id==='FR'?759:path.track.landmarks[0].entry-68
    let maximum=0,runs=0
    for(const [east,south] of winds){
      Object.assign(rainfallWind,{east,south})
      const reference=cross(path,station,12,120)
      for(const [speed,rate] of [[20,60],[45,60],[60,30],[100,30],[100,10]]){
        const observed=cross(path,station,speed,rate)
        maximum=Math.max(maximum,Math.abs(observed-reference))
        runs++
      }
    }
    assert.ok(maximum<.2,`${id} swept shadow differs by ${maximum} m`)
    console.log(id,{runs,maximumDeviationMetres:maximum})
  }
}

function timings(){
  for(const [id,station,speed,rate] of [['IT',1611,60,60],['MC',1575,60,60],['FR',759,60,60],['SG',null,100,10]]){
    const path=route(tracks.find(track=>track.id===id))
    const center=station??path.track.landmarks[0].entry-68
    const driver={car:cars[33],path,side:0,started:true,speed}
    const frames=1000
    for(let pass=0;pass<2;pass++){
      const start=performance.now()
      for(let frame=0;frame<frames;frame++){
        const distance=frame*speed/rate
        place(driver,center+Math.abs(distance%80-40)-20,1+frame/rate)
        windscreenRain(driver,screen)
      }
      if(pass)console.log(id,{frames,speed,rate,meanMicroseconds:(performance.now()-start)*1000/frames})
    }
  }
}

function particleTimings(){
  const open={z:0,w:0},count=960,volume=new Float32Array(count).fill(.08)
  const driver={car:cars[33],path:flat,started:true,settings:{wet:true},speed:48,side:0,rivals:[{wheels:[]},{wheels:[]}]}
  const origin={getX:index=>index%17*.22-1.8,getY:index=>.1+index%11*.07,getZ:index=>driver.z+4-index%93*.25}
  const timing={getX:index=>driver.clock-.042-index%31*.019,getY:()=>.8,getZ:()=>.42}
  const speed={getX:index=>index%2?1:-1,getY:()=>1.3,getZ:()=>2.4}
  const geometry={instanceCount:count,attributes:{origin,speed,timing}}
  for(const rate of [60,120]){
    let start,total=0
    for(let frame=-100;frame<400;frame++){
      if(!frame)start=performance.now()
      place(driver,500+frame*driver.speed/rate,5+frame/rate)
      sampleSpray(driver,geometry,volume,driver.clock,open,open)
      total+=sampledWash(driver).right
    }
    assert.ok(total>0&&total<=500)
    console.log('Rain spray contact',{count,rate,meanMicroseconds:(performance.now()-start)*2.5})
  }
}

const original={...rainfallWind}
try{
  compareBands()
  tunnelWalls()
  stationaryRain()
  gustCrossing()
  tunnelApertures()
  tunnelGusts()
  rotatingTunnelPane()
  tiltedTunnelPane()
  waterFilmBoundary()
  waterFilmBoundary(route(tracks.find(track=>track.id==='MC')))
  tunnelIngress()
  waterFilmTrails()
  directionalFilm()
  filmCrossings()
  recordedWater()
  tyreFilm()
  patchReference()
  shoulderFilm()
  longFrameDrainage()
  reverseSpray()
  sprayGust()
  followingSpray()
  zeroTimeSprayReset()
  passingSpray()
  steeredPassingSpray()
  sparsePassingSpray()
  passingPathQueries()
  interruptedPassingSpray()
  interruptedFollowingSpray()
  highSpeedWake()
  historicalOffsets()
  historicalDamage()
  resetWheelHistory()
  wrappedWheelHistory()
  crossingDiscontinuity()
  overlapSpray()
  mistEdges()
  liftingMist()
  fastCrossingMist()
  angledMist()
  shallowPlaneMist()
  turningPlaneMist()
  returningMist()
  briefPortalMist()
  turningMist()
  gentleTurningMist()
  bendPortalMist()
  rotatingPortalMist()
  tiltedMist()
  offsetPaneMist()
  sharedSweepMist()
  compoundMist()
  rotatedMist()
  mistClock()
  mistExpiry()
  curvedMistExpiry()
  portalContact()
  sprayAgreement()
  sprayBarrier()
  reverseBridge()
  paneFlow()
  suspensionRain()
  bridgeThreshold()
  compareCurved()
  crossings()
  Object.assign(rainfallWind,original)
  particleTimings()
  timings()
}finally{Object.assign(rainfallWind,original)}
