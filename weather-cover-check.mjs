import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {cars,route,tracks} from './catalog.js'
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

function sprayGust(){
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

const original={...rainfallWind}
try{
  compareBands()
  tunnelWalls()
  stationaryRain()
  gustCrossing()
  tunnelApertures()
  waterFilmBoundary()
  waterFilmBoundary(route(tracks.find(track=>track.id==='MC')))
  waterFilmTrails()
  directionalFilm()
  reverseSpray()
  sprayGust()
  followingSpray()
  passingSpray()
  sprayAgreement()
  sprayBarrier()
  reverseBridge()
  paneFlow()
  bridgeThreshold()
  compareCurved()
  crossings()
  Object.assign(rainfallWind,original)
  timings()
}finally{Object.assign(rainfallWind,original)}
