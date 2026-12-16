import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {cars,route,tracks} from './catalog.js'
import {chassis,footprint} from './tyres.js'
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
  export function visibilityRun(path,station,side,start=side,wind=0){
    Object.assign(rainfallWind,{east:wind,south:0})
    const frame=rainFrame(path,coveredSection(path.track,station)),deck=frame.tunnelSpray
    const source=trackPosition(frame.path,station,side,{}),target=trackPosition(frame.path,station,0,{})
    const points=[target.x,target.z,target.y+1.75]
    const origin=trackPosition(frame.path,station,start,{}),age=.4,duration=.8,flight=age*(1-.41*age/duration)
    const wake={east:source.x+wind*.67*age**2/duration*.16,level:source.y+1.75,south:source.z,
      startX:origin.x,height:origin.y+1.75,startZ:origin.z,rateX:(source.x-origin.x)/flight,
      lift:(source.y-origin.y)/flight,rateZ:(source.z-origin.z)/flight,flight}
    const mask=plumeMask({deck,entrance:frame.entrance,exit:frame.exit},wake,source,.65,duration)
    return plumeVisibility(deck,wake,points,0,source,.65,mask)
  }`,resolveDir:fileURLToPath(new URL('.',import.meta.url))},write:false,bundle:true,platform:'node',format:'cjs'})
  const module={exports:{}}
  Function('module',bundle.outputFiles[0].text)(module)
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
      }
      assert.equal(visibility[0],1)
      assert.equal(visibility.at(-1),0)
      assert.ok(visibility.some(value=>value>0&&value<1),`Tunnel spray has no partial side-wall visibility at ${station} m`)
      for(let index=1;index<visibility.length;index++){
        const step=visibility[index-1]-visibility[index]
        assert.ok(step>=0&&step<=.25,`Tunnel spray visibility step ${step} at ${station} m`)
      }
    }
  }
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
  for(const distance of [6,12])for(const direction of [-1,1])for(const offset of [-.07,0,.07]){
    const driver={car:cars[33],path,side:-11,started:true,speed:100*direction}
    const start=1689+offset
    place(driver,start,1)
    driver.x=driver.side
    assert.equal(windscreenRain(driver,pane).mean,1)
    place(driver,start+direction*distance,1+distance/100)
    driver.x=driver.side
    const exposure=windscreenRain(driver,pane).mean
    assert.ok(Math.abs(exposure-(1-1.15/6))<.03,`Pillar exposure ${exposure} at ${distance} m`)
    assert.equal(windscreenRain(driver,pane).mean,exposure)
    driver.clock+=1/60
    driver.speed=0
    assert.equal(windscreenRain(driver,pane).mean,1)
  }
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
      if(!skip||index!==1)releaseWater(wheel,clock,launch,wear,index>0)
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
  for(const id of [1,33,35,36])for(const wheel of chassis(cars[id],true,'IT').wheels){
    for(const loss of [0,.8]){
      wheel.leakRate=loss
      wheel.lostCharge=loss*wheel.startPressureKPa/(wheel.gasTemp+273.15)
      footprint(wheel)
      Object.assign(wheel,{wear:.5,innerWear:.85,outerWear:.15,shoulderBias:-.4})
      for(const heading of [-.4,-.12,.12,.4]){
        wheel.steer=heading*.6
        const sample=waterFilm(flat,station,0,45,wheel,true,heading*.4)
        const mirrored=waterFilm(flat,station,0,-45,{...wheel,side:-wheel.side,steer:-heading},true)
        assert.ok(Math.abs(sample-mirrored)<1e-12)
        const narrow={...wheel,treadWidth:0,contactLength:0,steer:0}
        let wet=0,total=0
        for(const shoulder of [-1,1]){
          const inner=shoulder!==wheel.side
          const weight=(inner?.6:1.4)*(1-.68*(inner?.85:.15))
          const lateral=shoulder*.84*wheel.treadWidth/Math.sqrt(12)
          for(let step=0;step<32;step++){
            const along=wheel.contactLength*((step+.5)/32-.5)
            const point=station+along*Math.cos(heading)-lateral*Math.sin(heading)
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

function highSpeedWake(){
  const car=cars[33],pace=82
  const lane={...flat,get:index=>({...flat.get(index),z:index>flat.track.length/6?flat.track.length-index*3:-index*3})}
  const sample=(gap,width,wind,wet=0,side=0,recorded=false)=>{
    const wheels=[-1,1].map(hand=>{
      const offset=hand*(width-.28)*.5,water=!wet||wet===hand?1.5:0
      const wheel={offset,front:true,load:3000,staticLoad:3000,water,hydro:0,radius:.33,treadWidth:.28}
      if(recorded){
        const station=car.length*.5,age=(gap-station)/pace
        const trail=wheel.waterTrail={index:0,count:0,data:new Float64Array(8)}
        for(const index of [0,1]){
          const delta=index-.5,clock=1-age+delta/pace
          wheel.waterStation=station+delta+lane.track.length
          trail.index=index;trail.count++
          trail.data.set([wheel.waterStation,offset,water?1:0,clock],index*4)
          releaseWater(wheel,clock,pace,true,index>0)
        }
        wheel.water=0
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
  assert.ok(peak>.01&&maximum<.01,`Spray edge peak ${peak}, jump ${maximum}`)
  console.log('Overlapping particles along glass edges',{maximum,peak})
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
  highSpeedWake()
  crossingDiscontinuity()
  overlapSpray()
  mistEdges()
  mistClock()
  mistExpiry()
  sprayAgreement()
  sprayBarrier()
  reverseBridge()
  paneFlow()
  bridgeThreshold()
  compareCurved()
  crossings()
  Object.assign(rainfallWind,original)
  particleTimings()
  timings()
}finally{Object.assign(rainfallWind,original)}
