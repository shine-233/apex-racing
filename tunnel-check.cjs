const assert=require('node:assert/strict')
const {createServer}=require('node:http')
const {readFile}=require('node:fs/promises')
const {once}=require('node:events')
const {build}=require('esbuild')
const {chromium}=require('playwright-core')

async function fixture(){
  const bundle=await build({
    stdin:{resolveDir:__dirname,contents:`
      import * as THREE from 'three'
      import {cars,tracks,route} from './catalog.js'
      import {Drive} from './drive.js'
      import {powertrain} from './tyres.js'
      import {effects,screenSamples} from './effects.js'
      import {vehicle,dispose} from './models.js'
      import {cockpit} from './cockpit.js'
      import {deformation} from './crumple.js'
      import {headLamps,tailLamps} from './reflection-hulls.js'
      import {brakeSteam,rainfallWind,rainShelter,releaseWater,sampleSpray,sprayWash} from './weather-cover.js'
      import {sound,soundOn,audioInstance,opponentEngine} from './audio.js'
      window.opponentEngine=opponentEngine
      window.modules={THREE,cars,tracks,route,Drive,powertrain,effects,screenSamples,sound,soundOn,audioInstance,brakeSteam,rainfallWind,rainShelter,releaseWater,sampleSpray,sprayWash,vehicle,dispose,deformation,headLamps,tailLamps,cockpit}
    `},
    plugins:[{name:'audio-observer',setup(builder){
      builder.onLoad({filter:/[\\/]effects\.js$/},async({path})=>({
        contents:(await readFile(path,'utf8'))+'\nexport {screenSamples}'
      }))
      builder.onLoad({filter:/[\\/]audio\.js$/},async({path})=>({
        contents:(await readFile(path,'utf8'))+'\nexport const audioInstance=()=>audio\nexport {opponentEngine}'
      }))
    }}],bundle:true,write:false,target:'es2022'
  })
  const server=createServer((request,response)=>{
    if(request.url==='/fixture.js'){
      response.setHeader('Content-Type','application/javascript')
      response.end(bundle.outputFiles[0].contents)
    }else if(request.url==='/favicon.ico'){
      response.writeHead(204);response.end()
    }else{
      response.setHeader('Content-Type','text/html')
      response.end(request.url==='/'?'<button>Start</button><script src="/fixture.js"></script>':'<p>Return to race</p>')
    }
  })
  server.listen(0,'127.0.0.1');await once(server,'listening')
  return server
}

function prepare(){
  const {THREE,cars,tracks,route,Drive,effects,sound:mixFrame,soundOn,audioInstance}=window.modules
  const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true})
  renderer.setSize(640,360)
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(66,16/9,0.05,250)
  scene.userData.spectatorZones=[[1510,-1],[1870,1]]
  const settings={quality:1.35,wet:true,race:false,cam:0,damage:true,wear:true}
  const path=route(tracks.find(track=>track.id==='MC'))
  const sim=new Drive(path,cars.find(car=>car.id===33),settings)
  Object.assign(sim,{started:true,speed:32,rev:0.54,throttle:0.61,gear:3})
  const wet=effects(scene,path,settings)
  const rain=()=>scene.children.find(child=>child.geometry?.attributes.shower)
  const context=renderer.getContext(),pixels=new Uint8Array(640*360*4)
  let analyser,original,probe,hide=false,show=false
  let fixtureDriver,fixturePath
  function sound(driver,enabled){
    if(!driver&&fixtureDriver!==sim){
      original.interrupt();fixtureDriver=fixturePath=null
      return
    }
    if(driver&&enabled){
      if(fixtureDriver&&(fixtureDriver!==driver||fixturePath!==driver.path))original.interrupt()
      fixtureDriver=driver;fixturePath=driver.path
    }
    mixFrame(driver,enabled)
  }
  function start(){
    soundOn()
    original=audioInstance()
    analyser=original.context.createAnalyser()
    probe=new Float32Array(analyser.fftSize)
    original.master.connect(analyser)
    place(1510)
  }
  function place(progress,side=0){
    const index=Math.floor(progress/path.step),point=path.get(index)
    if(Math.abs(side)===1)side*=point.width+5.48-sim.car.width*0.5-0.4
    sim.clock+=0.125
    Object.assign(sim,{progress,index,side,x:point.x+point.rx*side,y:point.y-point.bank*side,z:point.z+point.rz*side,yaw:point.yaw})
    camera.position.set(sim.x,sim.y+1.8,sim.z)
    camera.rotation.set(0,-sim.yaw,0)
    wet.update(sim,camera,0)
    sound(sim,true)
    const combined=render()
    rain().visible=false
    combined.splashes=render().lit
    rain().visible=true
    return combined
  }
  function render(){
    renderer.render(scene,camera)
    context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
    let lit=0
    for(let index=0;index<pixels.length;index+=4)if(pixels[index+2])lit++
    return {lit,rain:rain()?.geometry.instanceCount??0,error:context.getError()}
  }
  function roll(wheel,speed){
    wheel.hubSpeed=wheel.rimSpeed=wheel.rollingSpeed=speed
    wheel.rotationRate=speed/wheel.radius
  }
  function sparkStats(sparks){
    const {radiant,tint,timing,speed}=sparks.attributes
    let count=0,hot=0,rebounds=0,duration=0,brightness=0
    for(let index=0;index<sparks.instanceCount;index++){
      if(!radiant.getX(index))continue
      count++
      const opacity=tint.getW(index)
      if(opacity>.8)hot++
      brightness=Math.max(brightness,opacity)
      duration=Math.max(duration,timing.getY(index))
      if(speed.getW(index)<0)rebounds++
    }
    return {count,hot,rebounds,duration,brightness}
  }
  function status(){
    analyser.getFloatTimeDomainData(probe)
    let power=0
    for(const sample of probe)power+=sample*sample
    return {state:original.context.state,rms:Math.sqrt(power/probe.length),gain:original.master.gain.value,
      wet:original.sides.map(side=>side.rain?.gain.value??0),tunnel:!!original.tunnel,bursts:original.bursts.size,
      wall:original.sides.map(side=>side.wall.gain.value),crowd:original.sides.map(side=>side.spectators?.voices.gain.value??0),bridge:!!original.structure,
      same:original===audioInstance(),hide,show}
  }
  function passage(station){
    if(sim.path.track.id!=='IT')sim.path=route(tracks.find(track=>track.id==='IT'))
    sim.progress=station;sim.side=0;sim.index=Math.floor(station/sim.path.step)
    sim.clock+=0.5
    sound(sim,true)
  }
  function gallery(id='CN'){
    const track=route(tracks.find(track=>track.id===id))
    const testScene=new THREE.Scene(),testSettings={...settings,wet:true}
    const driver=new Drive(track,sim.car,testSettings),particles=effects(testScene,track,testSettings)
    const shower=testScene.children.find(mesh=>mesh.geometry.attributes.shower)
    const results=[]
    const {landmarks,length}=track.track
    const crossing=id==='SG'?landmarks[0].entry-68:id==='US2'?landmarks[11].distance:id==='CA'?1740:id==='JP'?2610:4340
    const turn=id==='SG'?-.159:id==='US2'?.23:id==='JP'?-35*Math.PI/180:0
    const exitStation=crossing+85
    for(const station of id==='CN'?[-115,0,122,length-115]:[crossing,exitStation]){
      const index=Math.round(station/track.step),point=track.get(index)
      Object.assign(driver,{clock:driver.clock+.5,speed:36,progress:station,index,x:point.x,y:point.y,z:point.z,yaw:point.yaw,side:0})
      camera.position.set(point.x,point.y+1.8,point.z);camera.rotation.set(0,-point.yaw,0)
      particles.update(driver,camera,0);sound(driver,true)
      const bridge=!!original.structure
      if(id!=='CN'&&station===crossing){
        const {entrance,exitPlane}=shower.material.uniforms
        const midpoint=entrance.value.clone().lerp(exitPlane.value,.5)
        const upper=id==='JP'?track.get(Math.round(4691/track.step)):null
        const center=upper??point
        const shift=upper ? .48*Math.sin(Math.atan(upper.grade)) : 0
        if(Math.hypot(midpoint.x-center.x-center.rz*shift,midpoint.y-center.z+center.rx*shift)>1e-5)throw Error(`${id} deck misplaced`)
        if(Math.abs(midpoint.z-Math.sin(point.yaw-turn))+Math.abs(midpoint.w+Math.cos(point.yaw-turn))>1e-5)throw Error(`${id} deck facing wrong way`)
        if(turn){
          const depth=Math.hypot(midpoint.x-entrance.value.x,midpoint.y-entrance.value.y)
          if(upper&&Math.abs(depth-upper.width-5.83)>1e-5)throw Error(`${id} deck width mismatch`)
          const distance=(exitPlane.value.x-point.x)*midpoint.z+(exitPlane.value.y-point.z)*midpoint.w
          const angles=[point.yaw,point.yaw+Math.PI]
          for(const yaw of angles){
            Object.assign(driver,{progress:exitStation,yaw,side:0})
            driver.road.yaw=point.yaw
            sound(driver,true)
            const reference=original.sides.map(side=>original.targets.get(side.rain.gain))
            if(!reference.every(value=>value>0))throw Error(`${id} missing open-sky rain reference`)
            const boundary=index*track.step+distance/Math.cos(turn)
            let difference=0
            for(let offset=-4;offset<=4;offset+=.25){
              driver.progress=boundary+offset
              sound(driver,true)
              const [left,right]=original.sides.map((side,index)=>original.targets.get(side.rain.gain)/reference[index])
              difference+=left-right
            }
            if(!(difference*turn*(yaw===point.yaw?1:-1)>0))throw Error(`${id} rain did not follow bridge angle: ${difference}, yaw ${yaw-point.yaw}`)
          }
        }
      }
      shower.visible=false;renderer.render(testScene,camera)
      context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
      results.push({bridge,splashes:pixels.some((value,index)=>index%4===2&&value>0)})
    }
    particles.dispose();sound(null,false)
    return results
  }
  function rainMask(){
    const shower=rain(),uniforms=shower.material.uniforms
    camera.position.set(sim.x,sim.y+4,sim.z)
    camera.rotation.set(-Math.PI/2,0,0)
    shower.visible=false
    const hidden=render().lit
    uniforms.carCount.value=0
    const clear=render().lit
    const mist=scene.children.find(mesh=>mesh.geometry.attributes.tint)
    const {geometry,material}=mist
    const {origin,speed,timing,tint}=geometry.attributes
    const previous=scene.children.map(mesh=>mesh.visible),count=geometry.instanceCount
    const records=[origin,speed,timing,tint].map(buffer=>buffer.array.slice(0,buffer.itemSize))
    for(const mesh of scene.children)mesh.visible=mesh===mist
    origin.setXYZ(0,sim.x,sim.y+0.3,sim.z)
    speed.setXYZW(0,0,0,0,0)
    timing.setXYZW(0,material.uniforms.clock.value-0.23,1,0.48,0)
    tint.setXYZW(0,.48,.48,.48,1)
    geometry.instanceCount=1
    for(const buffer of [origin,speed,timing,tint])buffer.needsUpdate=true
    const unmasked=render().lit
    const light=material.uniforms.sunlight.value,originalLight=light.clone()
    const entry=uniforms.entrance.value,exit=uniforms.exitPlane.value
    const before=entry.clone(),after=exit.clone()
    function luminance(){
      render()
      let total=0
      for(let index=0;index<pixels.length;index+=4)total+=pixels[index]+pixels[index+1]+pixels[index+2]
      return total
    }
    function centroid(){
      let weight=0,moment=0
      for(let index=0;index<pixels.length;index+=4){
        weight+=pixels[index]
        moment+=(index/4%640)*pixels[index]
      }
      return moment/weight
    }
    function aspect(){
      const center=centroid()
      let horizontal=0,vertical=0
      for(let index=0;index<pixels.length;index+=4){
        const weight=pixels[index]
        horizontal+=(index/4%640-center)**2*weight
        vertical+=(Math.floor(index/2560)-180)**2*weight
      }
      return Math.sqrt(horizontal/vertical)
    }
    entry.set(0,0,0,0);light.set(0,1,0)
    const open=luminance(),openCenter=centroid()
    const {surface}=geometry.attributes
    surface.setXYZ(0,.42,0,.04);surface.needsUpdate=true
    const clippedGrade=luminance(),uphillCenter=centroid()
    surface.setXYZ(0,-.42,0,.04);surface.needsUpdate=true
    luminance()
    const downhillCenter=centroid()
    if(!(clippedGrade>0&&clippedGrade<open&&uphillCenter<downhillCenter))throw Error('Mist did not follow the road gradient')
    surface.setXYZ(0,0,0,0);surface.needsUpdate=true
    light.set(0,-1,0)
    const backlit=luminance()
    entry.set(sim.x-10,sim.z,1,0);exit.set(sim.x+10,sim.z,1,0)
    const covered=luminance(),coveredCenter=centroid()
    const still=aspect()
    speed.setX(0,7);speed.needsUpdate=true
    origin.setX(0,sim.x-7*.23*(1-.41*.23));origin.needsUpdate=true
    luminance()
    const moving=aspect()
    speed.setX(0,0);speed.needsUpdate=true
    const edge=3.7/camera.projectionMatrix.elements[0]
    origin.setX(0,sim.x+edge+.05);origin.needsUpdate=true
    const clipped=luminance()
    origin.setX(0,sim.x+edge+2);origin.needsUpdate=true
    const outside=luminance()
    origin.setX(0,sim.x);origin.needsUpdate=true
    light.copy(originalLight);entry.copy(before);exit.copy(after)
    uniforms.carCount.value=1
    const masked=render().lit
    ;[origin,speed,timing,tint].forEach((buffer,index)=>{buffer.array.set(records[index]);buffer.needsUpdate=true})
    geometry.instanceCount=count
    scene.children.forEach((mesh,index)=>mesh.visible=previous[index])
    shower.visible=true;uniforms.carCount.value=1
    return {hidden,clear,unmasked,masked,open,backlit,covered,openCenter,coveredCenter,still,moving,clipped,outside}
  }
  function brakeMist(){
    const {vehicle,dispose,deformation,headLamps,tailLamps}=window.modules
    const track=route(tracks.find(track=>track.id==='IT'))
    const rig=vehicle(sim.car,sim.car.color),damage=deformation(rig.body,sim.car)
    const screen=window.modules.screenSamples(rig.body.userData.wipers)
    if(!(screen?.points.length===6&&screen.far>screen.near+.17&&screen.high>screen.low+.12))throw Error('Windscreen mist samples missed the 911 glass profile')
    for(const {center,normal} of screen.points){
      if(!(normal.y>0&&normal.z<0&&Math.abs(normal.length()-1)<1e-6&&center.z<0))throw Error('Inverted 911 glass normal')
    }
    const driver=new Drive(track,sim.car,settings),testScene=new THREE.Scene(),particles=effects(testScene,track,settings,rig)
    const mist=testScene.children.find(mesh=>mesh.geometry.attributes.tint)
    const {origin,speed,timing,tint}=mist.geometry.attributes
    Object.assign(driver,{x:0,y:0,z:0,yaw:0})
    driver.road={...driver.road,grade:0,bank:0}
    particles.update(driver,camera,0)
    const shell=mist.material.uniforms.roofline.value
    if(!(shell.length===17&&shell[8].x>shell[1].x+.15&&shell[8].x>shell[8].y&&shell[8].w>shell[8].z))throw Error(`911 body section mismatch ${JSON.stringify(shell)}`)
    for(const mesh of testScene.children)mesh.visible=mesh===mist
    mist.geometry.instanceCount=1
    speed.setXYZW(0,0,0,0,0)
    timing.setXYZW(0,-.17,1,.46,0)
    tint.setXYZW(0,.28,.28,.28,1)
    for(const buffer of [speed,timing,tint])buffer.needsUpdate=true
    function refreshMist(){
      driver.clock+=1/120
      particles.update(driver,camera,0)
      mist.visible=true;mist.geometry.instanceCount=1
    }
    function steam(temperature,side){
      driver.wheels[1].brakeTemp=temperature
      rig.animate(0,0,false,driver.wheels)
      refreshMist()
      const flank=side*(driver.car.width*.5+.093),depth=-driver.car.base*.5
      camera.position.set(flank,4,depth);camera.rotation.set(-Math.PI/2,0,0)
      origin.setXYZ(0,flank,driver.wheels[1].radius,depth);origin.needsUpdate=true
      renderer.render(testScene,camera)
      context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
      let red=0
      for(let index=0;index<pixels.length;index+=4)red+=pixels[index]
      return red
    }
    const disc=[steam(1020,1),steam(80,1),steam(1020,-1),steam(80,-1)]
    if(!(disc[0]>disc[1]&&disc[2]===disc[3]))throw Error('Brake steam missed hot disc or leaked across front axle '+disc)
    function channel(distance,brake,side){
      driver.brake=brake
      rig.animate(0,0,brake,driver.wheels)
      damage.dent(driver.damage)
      refreshMist()
      const {lamps}=tailLamps(rig.body),slot=side+1,source=lamps[slot]
      const center=new THREE.Vector3().copy(source).applyMatrix4(rig.body.matrix)
      center.y+=.008
      const projected=mist.material.uniforms.lampShape.value[slot]
      if(projected.w<=0||center.distanceTo(projected)>1e-6)throw Error('Mist drifted away from tail lamps')
      const offset=center.x
      distance+=center.z
      camera.position.set(offset,6,distance);camera.rotation.set(-Math.PI/2,0,0)
      origin.setXYZ(0,offset,center.y,distance);origin.needsUpdate=true
      renderer.render(testScene,camera)
      context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
      let red=0
      for(let index=0;index<pixels.length;index+=4)red+=pixels[index]
      return red
    }
    const depth=.6
    const pair=(distance,side=1)=>channel(distance,1,side)-channel(distance,0,side)
    const result={rear:pair(depth),front:pair(-driver.car.length-depth),far:pair(depth+5)}
    Object.assign(driver.damage,{right:1,rear:.92,total:.95})
    result.left=pair(depth,-1);result.right=pair(depth)
    const crush=mist.material.uniforms.endCompression.value[0]
    if(!(crush.w>crush.z&&crush.w>.05&&crush.x<.02&&crush.y<.02))throw Error(`Spray mask missed right rear dent ${crush.toArray()}`)
    const tilt=mist.material.uniforms.tailTilt.value[0]
    if(!(tilt.lengthSq()>0&&tilt.equals(tailLamps(rig.body).lens.material.userData.beamTilt)))throw Error('Tail lamp slope not applied to spray')
    driver.damage.total=0;result.repaired=pair(depth)
    if(crush.lengthSq()||rig.body.userData.endCompression)throw Error('Spray mask remained compressed after repair')
    if(tilt.lengthSq())throw Error('Tail lamp slope not restored')
    rig.body.rotation.set(.024,0,-.016);rig.body.position.y=.045
    result.pitched=pair(depth)
    function beam(slot,distance,across,lift=0){
      const {lamps,lens}=headLamps(rig.body)
      damage.dent(driver.damage)
      refreshMist()
      const center=new THREE.Vector3().copy(lamps[slot]).applyMatrix4(rig.body.matrix)
      center.y+=.008
      const projected=mist.material.uniforms.headlights.value[slot]
      if(projected.w<=0||center.distanceTo(projected)>1e-6)throw Error('Mist drifted away from headlights')
      if(across!==undefined)center.x=across-window.modules.rainfallWind.east*.17*.17*.67
      camera.position.set(center.x,6,center.z-distance)
      origin.setXYZ(0,center.x,center.y-distance*.025+lift,center.z-distance);origin.needsUpdate=true
      function blue(visible){
        lens.visible=visible
        refreshMist()
        renderer.render(testScene,camera)
        context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
        let total=0
        for(let index=2;index<pixels.length;index+=4)total+=pixels[index]
        return total
      }
      const difference=blue(true)-blue(false)
      lens.visible=true
      return difference
    }
    rig.body.rotation.x=.079
    refreshMist()
    const noseUp=mist.material.uniforms.headTilt.value[0].y
    rig.body.rotation.x=-.079
    refreshMist()
    const noseDown=mist.material.uniforms.headTilt.value[0].y
    const pitchFrame=rig.body.matrix.elements
    const pitchCosine=pitchFrame[0]/Math.hypot(pitchFrame[0],pitchFrame[1])
    if(!(Math.abs(noseUp-noseDown-.026*pitchCosine)<1e-6))throw Error('Headlight cone ignored partial pitch compensation')
    rig.body.rotation.x=.024
    result.beam=beam(0,1.5);result.limit=beam(0,9)
    const tiltHead=mist.material.uniforms.headTilt.value[0],cleanAim=tiltHead.clone()
    Object.assign(driver.damage,{left:1,right:0,rear:0,front:.92,total:.95})
    result.dim=beam(0,1.5);result.other=beam(1,1.5)
    const damageAim=headLamps(rig.body).lens.material.userData.beamTilt
    const headFrame=rig.body.matrix.elements,lateral=Math.hypot(headFrame[0],headFrame[1])
    const cosine=headFrame[0]/lateral,sine=headFrame[1]/lateral
    const expectedAim=cleanAim.clone().add(new THREE.Vector4(
      damageAim.x*cosine+damageAim.y*sine,-damageAim.x*sine+damageAim.y*cosine,
      damageAim.z*cosine+damageAim.w*sine,-damageAim.z*sine+damageAim.w*cosine))
    if(!(damageAim.lengthSq()>0&&expectedAim.sub(tiltHead).lengthSq()<1e-10))throw Error('Headlight slope not applied to spray')
    result.nearLeft=beam(0,4.2,-.005);result.nearRight=beam(0,4.2,.005)
    driver.damage.total=0;result.restored=beam(0,1.5)
    if(cleanAim.sub(tiltHead).lengthSq()>1e-10)throw Error('Headlight slope not restored')
    const traffic=new Drive(track,driver.car,{...settings,race:true}).rivals[0]
    Object.assign(traffic,{side:0,heading:0,roll:0,pitch:0,heave:0})
    Object.assign(traffic.road,{grade:0,bank:0,x:0,y:0,z:-5.28,yaw:0,rx:1,rz:0})
    driver.rivals.push(traffic)
    const stopped=beam(0,6.4)
    traffic.side=4
    const passed=beam(0,6.4)
    traffic.side=0;traffic.road.y=3
    const overhead=beam(0,6.4)
    driver.rivals.pop()
    if(!(passed>0&&stopped<passed*.08&&overhead===passed))throw Error(`Headlight shadow failed ${stopped}/${passed}/${overhead}`)
    timing.setXYZW(0,-.08,.45,.04,4.36);timing.needsUpdate=true
    speed.setXYZW(0,0,.08*4.905,0,.008);speed.needsUpdate=true
    result.water=beam(0,1.5)
    speed.setW(0,0);speed.needsUpdate=true
    result.mud=beam(0,1.5)
    const surface=mist.geometry.attributes.surface
    surface.setXYZ(0,0,0,-.102);surface.needsUpdate=true
    timing.setXYZW(0,-.23,.19,.02,2.7);timing.needsUpdate=true
    speed.setXYZW(0,0,.19*4.905,0,.008);speed.needsUpdate=true
    const shattered=beam(0,1.5)
    timing.setX(0,-.30);timing.needsUpdate=true
    if(!(shattered>0&&beam(0,1.5)===0))throw Error('Secondary spray did not flash and expire')
    const rain=testScene.children.find(mesh=>mesh.geometry.attributes.shower)
    for(const mesh of testScene.children)mesh.visible=mesh===rain
    const {lens}=headLamps(rig.body),lamp=mist.material.uniforms.headlights.value[0]
    const seed=rain.geometry.attributes.shower
    rain.geometry.instanceCount=1
    camera.position.set(lamp.x,lamp.y-.04+4,lamp.z-1.6)
    camera.setViewOffset(640,360,.5,.5,640,360)
    seed.setXYZW(0,lamp.x/40+.5,(lamp.y-.04)/22+.5,(lamp.z-1.6)/40+.5,.5)
    seed.needsUpdate=true
    function streak(visible){
      lens.visible=visible
      driver.clock+=1/120
      particles.update(driver,camera,0)
      const {clock,drift,variation}=rain.material.uniforms
      clock.value=0;drift.value.set(0,0,0);variation.value.set(0,0)
      renderer.render(testScene,camera)
      context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
      let blue=0
      for(let index=2;index<pixels.length;index+=4)blue+=pixels[index]
      return blue
    }
    result.unlitRain=streak(false);result.litRain=streak(true)
    camera.clearViewOffset()
    const splashes=testScene.children.find(mesh=>mesh.isPoints)
    for(const mesh of testScene.children)mesh.visible=mesh===splashes
    const {edges,roadLimits}=splashes.material.uniforms
    edges.value.forEach((point,index)=>point.set(index%2?7:-7,0,(Math.floor(index/2)-8)*3))
    roadLimits.value.set(0,.064)
    camera.position.set(0,3.8,-5.6)
    rig.body.rotation.set(0,0,0);rig.body.position.y=0
    const unlit=streak(false),lit=streak(true)
    if(!(lit>unlit&&unlit>0))throw Error(`Rain splashes missed headlight glow ${unlit}/${lit}`)
    particles.dispose();dispose(rig.root)
    const formula=cars.find(car=>car.type==='F'),racer=new Drive(track,formula,settings)
    const model=vehicle(formula,formula.color,true),clouds=effects(testScene,track,settings,model)
    const fog=testScene.children.find(mesh=>mesh.geometry.attributes.tint)
    Object.assign(racer,{x:0,y:0,z:0,yaw:0})
    Object.assign(racer.road,{grade:0,bank:0})
    clouds.update(racer,camera,0)
    for(const mesh of testScene.children)mesh.visible=mesh===fog
    const buffers=fog.geometry.attributes
    fog.geometry.instanceCount=1
    buffers.timing.setXYZW(0,-.23,1,.48,0)
    buffers.tint.setXYZW(0,.22,.22,.22,1)
    const tyre=racer.wheels[1],axle=formula.base*.5
    function plume(lateral,height,south,clock){
      model.animate(0,0,false,racer.wheels,0,0,0,0,clock)
      racer.clock+=1/120
      clouds.update(racer,camera,0)
      const wind=.23*.23*.67
      buffers.origin.setXYZ(0,lateral-window.modules.rainfallWind.east*wind,height,south-window.modules.rainfallWind.south*wind)
      buffers.origin.needsUpdate=true
      camera.position.set(lateral,6,south)
      renderer.render(testScene,camera)
      context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
      let red=0
      for(let index=0;index<pixels.length;index+=4)red+=pixels[index]
      return red
    }
    if(plume(tyre.offset,tyre.radius,-axle,.1)!==0||plume(tyre.offset*.56,tyre.radius,-axle,.1)<=0)throw Error('Formula tyre or open suspension mist mask failed')
    const flank=tyre.offset+tyre.tyreWidth*.48,shoulder=tyre.radius*.72-axle
    tyre.steer=.44
    const exposed=plume(flank,tyre.radius,shoulder,.1)
    tyre.steer=-.44
    const covered=plume(flank,tyre.radius,shoulder,.1)
    tyre.steer=0
    if(!(exposed>covered&&exposed>0))throw Error('Formula spray shadow ignored front wheel steering')
    const top=tyre.radius*2+.01
    const free=plume(tyre.offset,top,-axle,.1)
    tyre.bump=.082
    if(!(free>plume(tyre.offset,top,-axle,.1)))throw Error('Formula spray shadow ignored suspension bump')
    tyre.bump=0
    const roof=formula.height*.94+.007
    racer.heave=-.052
    const lowered=plume(0,roof,0,.1)
    racer.heave=.052
    if(!(lowered>plume(0,roof,0,.1)))throw Error('Spray shadow ignored chassis heave')
    racer.heave=0
    const center=tailLamps(model.body).lamps[1]
    if(!(center.w&&plume(0,center.y,center.z+.79,.1)>plume(0,center.y,center.z+.79,.3)))throw Error('Formula mist missed rain light flash')
    clouds.dispose();dispose(model.root)
    const random=Math.random
    function sprinkle(rate){
      const spray=effects(testScene,track,settings)
      for(const wheel of racer.wheels)wheel.load=0
      Object.assign(tyre,{rimSpeed:rate,hubSpeed:45,water:1.8,load:tyre.staticLoad})
      racer.speed=45;racer.started=true
      for(let frame=0;frame<6;frame++){
        racer.clock+=.07;spray.update(racer,camera,.07)
      }
      const {geometry}=testScene.children.find(mesh=>mesh.geometry.attributes.tint)
      const {speed,origin}=geometry.attributes
      let rolled=0,drops=0
      for(let index=0;index<geometry.instanceCount;index++){
        if(speed.getW(index)<=0)continue
        if(origin.getY(index)>.12)rolled++
        drops++
      }
      spray.dispose()
      return {rolled,drops}
    }
    try{
      Math.random=()=>.2
      const rolling=sprinkle(45),locked=sprinkle(0)
      if(!rolling.rolled||locked.rolled||rolling.drops!==locked.drops)throw Error('Formula tyre shedding ignored rotation or exceeded particle budget')
    }finally{Math.random=random}
    return result
  }
  function slopeRain(){
    const track=route(tracks.find(track=>track.id==='BE'))
    const index=track.points.reduce((best,point,index)=>Math.abs(point.grade)>Math.abs(track.get(best).grade)?index:best,0)
    const point=track.get(index),offset=(point.width??track.track.width)*0.61
    const driver=new Drive(track,sim.car,settings)
    Object.assign(driver,{x:point.x,y:point.y,z:point.z,index,progress:index*track.step,clock:0,started:true})
    const testScene=new THREE.Scene(),particles=effects(testScene,track,settings)
    const shower=testScene.children.find(child=>child.geometry?.attributes.shower)
    const east=point.x+point.rx*offset,south=point.z+point.rz*offset,height=point.y-point.bank*offset
    camera.position.set(east,height+4,south);camera.rotation.set(-Math.PI/2,0,0)
    camera.setViewOffset(640,360,0.5,0.5,640,360)
    particles.update(driver,camera,0)
    for(const mesh of testScene.children)mesh.visible=mesh===shower
    const seed=shower.geometry.attributes.shower
    shower.geometry.instanceCount=1
    function lit(lift){
      const fraction=value=>value-Math.floor(value)
      seed.setXYZW(0,fraction(east/40+0.5),fraction((height+lift)/22+0.5),fraction(south/40+0.5),0.5)
      seed.needsUpdate=true
      renderer.render(testScene,camera)
      context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
      return pixels.some((value,index)=>index%4===2&&value>0)
    }
    const result=[lit(-0.24),lit(0.32)]
    const {velocity,angularVelocity}=shower.material.uniforms
    const mist=testScene.children.find(mesh=>mesh.geometry.attributes.tint).material.uniforms
    if(mist.cameraSpeed!==velocity||mist.angularVelocity!==angularVelocity)throw Error('Droplet streaks lost camera motion')
    const spin=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),.046)
    camera.quaternion.premultiply(spin);camera.position.x+=.34;driver.clock+=.02
    particles.update(driver,camera,.02)
    if(Math.abs(velocity.value.x-17)>1e-5||Math.abs(angularVelocity.value.y-2.3)>1e-5)throw Error('Rain streaks ignored camera translation or yaw')
    camera.position.x+=12;driver.clock+=.02
    particles.update(driver,camera,.02)
    if(angularVelocity.value.lengthSq()||velocity.value.length()>2)throw Error('Camera cut stretched rain streaks')
    camera.rotation.set(-Math.PI/2,0,0)
    camera.clearViewOffset()
    particles.dispose()
    return result
  }
  function passBy(){
    const track=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(track,sim.car,{...settings,wet:true,race:true})
    Object.assign(driver,{started:true,speed:20,x:0,y:0,z:0,yaw:0,eyeOffset:0})
    const tail=2.315,lift=.19
    const ear=.801*driver.car.height
    const offsets=[-15,15,tail,tail,125],lanes=[0,0,-3,3,0]
    const flat={rx:1,rz:0,yaw:0,grade:0,bank:0}
    Object.assign(driver.road,flat)
    driver.rivals.forEach((car,index)=>{
      Object.assign(car,{distance:offsets[index],side:lanes[index],speed:59})
      Object.assign(car.road,flat,{x:0,y:0,z:-car.distance})
    })
    sound(driver,true)
    if(original.opponents.slice(0,4).some(({engine})=>original.targets.get(engine.gain)!==0))throw Error('Opponent sound arrived before emission')
    driver.clock+=.1;sound(driver,true)
    const voices=original.opponents.map(({engine,wake},index)=>{
      if(index===4){
        if(engine||wake)throw Error('Out-of-range opponent retained audio sources')
        return {culled:true}
      }
      return {pitch:original.targets.get(engine.frequency),pan:original.targets.get(engine.balance),
        gain:original.targets.get(engine.gain),wake:original.targets.get(wake.gain)}
    })
    const voice=original.opponents[2].engine
    driver.settings.cam=1
    driver.y=-ear;driver.z=.24
    sound(driver,true)
    const onboard=original.targets.get(voice.gain)/voices[2].gain
    driver.rivals.length=1
    sound(driver,true)
    const trimmed=original.opponents.length===1
    const rival=driver.rivals[0]
    driver.y=driver.z=0
    Object.assign(rival.road,{x:0,z:-15,y:3})
    Object.assign(rival,{speed:0,side:0,sideSpeed:0})
    driver.clock+=.1;sound(driver,true)
    function banked(bank){
      driver.road.bank=bank;driver.clock+=.1;sound(driver,true)
      return original.targets.get(original.opponents[0].engine.balance)
    }
    const slope=[banked(-.15),banked(0),banked(.15)]
    driver.roll=.087;driver.pitch=.063
    const chassis=new THREE.Euler(driver.pitch,0,driver.roll)
    const right=new THREE.Vector3(1,0,0).applyEuler(chassis)
    const origin=new THREE.Vector3(0,ear,-.24).applyEuler(chassis)
    const delta=new THREE.Vector3(0,3+lift,-15+tail).sub(origin)
    const expected=right.dot(delta)/Math.hypot(delta.length(),1)
    if(Math.abs(banked(0)-expected)>1e-6)throw Error('Onboard pan ignored chassis roll or pitch')
    driver.heave=.054
    banked(0)
    if(Math.abs(original.listenerAxis.velocityY-.54)>1e-6)throw Error('Suspension travel missing from listener velocity')
    delta.y-=driver.heave
    if(Math.abs(banked(0)-right.dot(delta)/Math.hypot(delta.length(),1))>1e-6)throw Error('Onboard pan ignored suspension travel')
    driver.settings.cam=0
    if(banked(0)!==0||original.listenerAxis.velocityY!==0)throw Error('External audio followed chassis roll or heave')
    Object.assign(rival,{roll:-.12,pitch:.081,heave:.054})
    const outlet=new THREE.Vector3(0,lift,tail).applyEuler(new THREE.Euler(rival.pitch,0,rival.roll))
    outlet.add(new THREE.Vector3(0,3+rival.heave,-15))
    driver.clock+=.01;sound(driver,true)
    if(original.targets.get(original.opponents[0].engine.balance)!==0)throw Error('Exhaust motion arrived before the sound wave')
    banked(0)
    if(Math.abs(banked(0)-outlet.x/Math.hypot(outlet.length(),1))>1e-6)throw Error('Exhaust tone detached from the moving body')
    driver.settings.cam=1
    for(const eye of [-.35,.35])for(const side of [-1,1]){
      driver.eyeOffset=eye
      Object.assign(rival,{pitch:side*.091,roll:-side*.113,heave:side*.043})
      const listener=new THREE.Vector3(eye,ear,-.24).applyEuler(chassis)
      listener.y+=driver.heave
      const emitter=new THREE.Vector3(0,lift,tail).applyEuler(new THREE.Euler(rival.pitch,0,rival.roll))
      emitter.add(new THREE.Vector3(0,3+rival.heave,-15))
      const vector=emitter.sub(listener)
      banked(0)
      if(Math.abs(banked(0)-right.dot(vector)/Math.hypot(vector.length(),1))>1e-6)throw Error(`911 exhaust projection at seat ${eye}, roll ${rival.roll}`)
    }
    driver.eyeOffset=0
    rival.roll=rival.pitch=rival.heave=0
    driver.roll=driver.pitch=driver.heave=0;driver.settings.cam=1
    for(const velocity of [-63,0,63]){
      rival.sideSpeed=velocity
      rival.side=-velocity*.1
      banked(0)
      rival.side=0
      const position=banked(0)
      const lag=Math.hypot(3-ear,15-.24)/Math.sqrt(343**2-velocity**2)
      const lateral=-velocity*lag
      const pan=lateral/Math.hypot(lateral,3+lift-ear,15-.24-tail,1)
      if(Math.abs(position-pan)>1e-6)throw Error(`Passing sound omitted propagation time: ${position}, expected ${pan}`)
    }
    sound(sim,true)
    return {voices,onboard,trimmed,slope,empty:!original.opponents.length}
  }
  function shiftVoice(){
    const track=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(track,sim.car,{...settings,wet:false,race:true})
    driver.rivals.length=1
    const rival=driver.rivals[0]
    Object.assign(driver,{started:true,speed:20})
    Object.assign(rival,{distance:0,side:3,acceleration:6,braking:false,tractionForce:9000})
    Object.assign(rival.road,track.get(0))
    function frame(fraction,step){
      rival.speed=fraction*driver.setup.gears[0]*driver.car.limit/3.6
      driver.clock+=step;sound(driver,true)
      const {engine,gear}=original.opponents[0]
      return {gear,pitch:original.targets.get(engine.frequency),level:original.targets.get(engine.gain)}
    }
    frame(.974,.03)
    const before=frame(.974,.03)
    frame(.99,.03)
    const cut=frame(.99,.012),after=frame(.971,.18)
    frame(.845,.03)
    const down=frame(.845,.012)
    sound(null,false)
    Object.assign(rival.road,{x:driver.x,z:driver.z-58,y:driver.y,grade:0,bank:0,rz:0,rx:1})
    rival.side=0
    frame(.53,.5)
    const source=original.opponents[0],initial=source.rev
    frame(.87,.04)
    if(source.heardRev!==initial||source.rev<=initial)throw Error('Distant engine arrived too early')
    frame(.87,.19)
    if(!(source.heardRev>initial))throw Error('Distant engine pitch did not arrive')
    frame(.61,.6)
    const refreshed=original.opponents[0]
    if(refreshed===source||refreshed.heardRev!==refreshed.rev||refreshed.samples!==1)throw Error('Stale engine samples survived a clock jump')
    sound(null,false)
    const {powertrain}=window.modules
    function gearbox(id){
      const car=cars.find(car=>car.id===id),driver=new Drive(track,car,{...settings,wet:false,race:false})
      const first=driver.setup.gears[0]*car.limit/3.6,emit=original.burst,events=[]
      Object.assign(driver,{speed:first*.72,rev:.72,clock:.5,started:true,throttle:.67})
      original.burst=(...args)=>events.push(args)
      function sample(paddle,speed){
        events.length=0;driver.speed=speed;driver.clock+=.31
        for(const wheel of driver.wheels)roll(wheel,speed)
        powertrain(driver,.31,driver.throttle,false,paddle)
        sound(driver,true)
        const duration=events.find(([frequency])=>frequency>=240&&frequency<=523)?.[2]
        const blip=original.blip>driver.clock
        if(driver.shift){
          driver.clock+=driver.shift
          powertrain(driver,driver.shift,driver.throttle,false,null)
          sound(driver,true)
        }
        return {gear:driver.gear,pitch:original.targets.get(original.transmission.frequency),duration,blip}
      }
      try{
        const low=sample(null,first*.72),high=sample(1,first*.72)
        const blocked=sample(-1,first*1.1),down=sample(-1,first*.72)
        return {low,high,blocked,down}
      }finally{original.burst=emit;sound(null,false)}
    }
    return {before,cut,after,down,pdk:gearbox(61),classic:gearbox(13)}
  }
  function flatSix(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const {powertrain}=window.modules
    return cars.filter(car=>[15,33,60,61].includes(car.id)).map(car=>{
      const driver=new Drive(path,car,{...settings,wet:false})
      Object.assign(driver,{started:true,gear:4,speed:driver.setup.gears[3]*car.limit*.98/3.6,rev:1,throttle:1,clock:1})
      sound(driver,true)
      const {profile,engine,boost,targets}=original
      const frequency=targets.get(engine[0].frequency)*profile.pulses
      const level=targets.get(engine[0].gain)
      const dt=.01
      powertrain(driver,dt,1,false,1)
      sound(driver,true)
      driver.clock+=dt
      powertrain(driver,dt,1,false)
      sound(driver,true)
      const torque=driver.setup.shiftTorque
      const expectedLoad=torque*driver.setup.densityRatio
      const cut=(1-torque)*-Math.expm1(-dt/.006)
      const shifted=targets.get(engine[0].gain)
      const expectedGain=profile.level*((.12+driver.rev*.074)*(1-.57*cut)+expectedLoad*.29)
      const gear=driver.gear,load=original.driveLoad,fuelCut=original.fuelCut
      sound(null,false)
      return {id:car.id,boxer:profile.boxer,angle:profile.banks.slice(0,6),boost:boost?targets.get(boost.gain):0,frequency,expected:car.rpm/20,level,gear,load,expectedLoad,fuelCut,cut,shifted,expectedGain}
    })
  }
  function turboVent(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const emit=original.burst,events=[]
    original.burst=(frequency,level,duration)=>{if(frequency>3000)events.push({frequency,level,duration})}
    function release(id,boost,throttle=0){
      const driver=new Drive(path,cars.find(car=>car.id===id),{...settings,wet:false})
      Object.assign(driver,{speed:41,rev:.74,clock:1,throttle:1,boost,started:true})
      events.length=0;sound(driver,true)
      driver.clock+=.02;driver.throttle=throttle;driver.boost*=.7
      sound(driver,true);sound(null,false)
      return events[0]??null
    }
    try{
      return {empty:release(36,.02),road:release(36,.95),small:release(36,.95,.56),classic:release(3,.95),flat:release(60,1)}
    }finally{original.burst=emit}
  }
  function brakeAudio(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(path,cars.find(car=>car.id===48),{...settings,wet:false})
    Object.assign(driver,{speed:28,started:true,brake:0.6,rev:0.45})
    const brakes=driver.setup.brakes
    for(const wheel of driver.wheels)roll(wheel,driver.speed)
    function frame(index,hot,regen){
      driver.energy.regenKW=regen
      driver.energy.driveKW=regen?0:40
      for(const wheel of driver.wheels)wheel.brakeHeat=0
      if(index>=0)Object.assign(driver.wheels[index],{brakeHeat:56000,brakeTemp:hot?brakes.fade+brakes.range:80})
      driver.clock+=0.05;sound(driver,true)
      const target=param=>original.targets.get(param)
      const axle=index>=2?original.rearBrakes:original.brakes
      return {pan:target(axle.balance),noise:target(axle.gain),pitch:target(axle.cutoff),motor:target(original.motor.gain),whine:target(original.inverter.frequency)}
    }
    const charging=frame(-1,false,130),left=frame(0,false,0),right=frame(3,true,0)
    for(const car of cars.filter(car=>!car.cyl)){
      const ev=new Drive(path,car,{...settings,wet:false})
      Object.assign(ev,{started:true,speed:19,gear:1,clock:1})
      ev.energy.driveKW=90
      for(const wheel of ev.wheels)roll(wheel,ev.speed)
      function axle(front){
        const torque=ev.energy.motorTorque
        torque.fill(0);torque[front?0:torque.length-1]=100
        ev.clock+=.05;sound(ev,true)
        const read=param=>original.targets.get(param)
        return {front:read(original.frontMotor.gain),rear:read(original.motor.gain),first:read(original.frontMotor.frequency),second:read(original.motor.frequency)}
      }
      const nose=axle(true),tail=axle(false)
      if(!(nose.front>tail.front&&nose.rear<tail.rear))throw Error(car.name+' EV axle sound ignored torque split')
      if(ev.setup.gearbox==='taycan'){
        ev.gear=2
        const high=axle(false)
        if(high.first!==tail.first||high.second>=tail.second)throw Error('Taycan gearshift changed the wrong motor')
      }
      for(const wheel of ev.wheels)if(wheel.front)roll(wheel,0)
      const locked=axle(false)
      if(locked.front||!locked.rear)throw Error(car.name+' locked front axle still audible')
      sound(null,false)
      if(original.frontMotor)throw Error('Front motor did not release')
    }
    sound(null,false)
    return {charging,left,right}
  }
  function insetWall(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(path,sim.car,{...settings,wet:false})
    const edge=driver.road.width+5.48-driver.car.width/2-2.12
    Object.assign(driver,{speed:30,started:true})
    function frame(side,inset,yaw){
      driver.side=edge*side;driver.yaw=driver.road.yaw+yaw;driver.clock+=0.1
      for(const index of [0,1])path.get(index).wallInsetLeft=inset
      sound(driver,true)
      return original.sides.map(voice=>original.targets.get(voice.wall.gain))
    }
    const straight=frame(-1,0,0),inward=frame(-1,0.85,0),opposite=frame(1,0.85,0),angled=frame(1,0,0.48)
    sound(null,false)
    return {straight,inward,opposite,angled}
  }
  function soundShadow(){
    const track=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(track,sim.car,{...settings,wet:false,race:true})
    driver.rivals.length=1
    const rival=driver.rivals[0]
    Object.assign(driver,{started:true,speed:20})
    Object.assign(rival,{distance:track.step*16,side:0,speed:44})
    Object.assign(rival.road,track.get(16))
    function measure(){
      driver.clock+=0.05;sound(driver,true)
      driver.clock+=0.18;sound(driver,true)
      const {engine,wake}=original.opponents[0]
      return [engine.gain,engine.cutoff,wake.gain,wake.cutoff].map(parameter=>original.targets.get(parameter))
    }
    const open=measure()
    rival.heading=Math.PI
    const facing=measure()
    rival.heading=0
    for(let index=4;index<=12;index++)track.get(index).y+=4
    const hill=measure()
    for(let index=4;index<=12;index++){
      const road=track.get(index)
      road.y-=4;road.x+=road.rx*28;road.z+=road.rz*28
    }
    const wall=measure()
    sound(null,false)
    return {open,hill,wall,facing}
  }
  function crash(wet,side){
    const track=route(tracks.find(track=>track.id==='IT'))
    const testScene=new THREE.Scene(),testSettings={...settings,wet}
    const driver=new Drive(track,sim.car,testSettings)
    const particles=effects(testScene,track,testSettings)
    driver.started=true
    particles.update(driver,camera,0);sound(driver,true)
    const road=driver.road,across=side*(road.width+5.46)
    Object.assign(driver,{x:road.x+road.rx*across,z:road.z+road.rz*across,yaw:road.yaw+side*0.56,speed:34})
    if(wet)for(const wheel of driver.wheels)wheel.water=4
    driver.locate();driver.clock+=0.02
    camera.position.set(driver.x,driver.y+2,driver.z)
    driver.speed=0;driver.lat=0;driver.yawRate=0
    driver.speed=34;particles.update(driver,camera,0.02);driver.speed=0
    if(wet)for(const wheel of driver.wheels)wheel.water=0
    const emit=original.burst,pans=[]
    original.burst=function(...args){pans.push(args[4]);return emit.apply(this,args)}
    try{sound(driver,true)}finally{original.burst=emit}
    const spark=testScene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
    const origin=spark.attributes.origin
    const lateral=(origin.getX(0)-driver.x)*Math.cos(driver.yaw)+(origin.getZ(0)-driver.z)*Math.sin(driver.yaw)
    const forward=(origin.getX(0)-driver.x)*Math.sin(driver.yaw)-(origin.getZ(0)-driver.z)*Math.cos(driver.yaw)
    const contactError=Math.hypot(forward-driver.damage.contact.forward-.01*side*Math.sin(driver.yaw-road.yaw),lateral-driver.damage.contact.right-.01*side*Math.cos(driver.yaw-road.yaw))
    const count=spark.instanceCount,bursts=original.bursts.size,impact=driver.impact
    let rebounds=0,outward=0
    for(let index=0;index<count;index++){
      if(wet&&!spark.attributes.radiant.getX(index))continue
      const contact=-spark.attributes.speed.getW(index)
      if(contact>0&&spark.attributes.timing.getY(index)>contact)rebounds++
      const normal=spark.attributes.speed.getX(index)*road.rx+spark.attributes.speed.getZ(index)*road.rz
      if(normal*side>0.001)outward++
    }
    const sparks=sparkStats(spark)
    driver.impact=0;driver.speed=0
    for(let frame=0;frame<12;frame++){driver.clock+=0.15;particles.update(driver,camera,0.15)}
    const expired=spark.instanceCount===0
    particles.dispose();sound(null,false)
    return {impact,damage:driver.damage.total,lateral,contactError,count,sparks,rebounds,outward,expired,pans,bursts,clean:!original.bursts.size&&!testScene.children.length}
  }
  function rivalCrash(wet,side,damage=true,deepWater=false){
    const track=route(tracks.find(track=>track.id==='IT'))
    const testScene=new THREE.Scene(),testSettings={...settings,wet,race:true,damage}
    const driver=new Drive(track,sim.car,testSettings),particles=effects(testScene,track,testSettings)
    const [one,two,distant]=driver.rivals
    Object.assign(driver,{started:true,clock:2})
    driver.rivals.forEach((car,index)=>Object.assign(car,{distance:122+index*15,side:0}))
    Object.assign(one,{distance:13,speed:34,side:side*3.6})
    Object.assign(two,{distance:13+driver.car.length,speed:4,side:side*3.6})
    for(const rival of driver.rivals)Object.assign(rival.road,track.get(Math.round(rival.distance/track.step)))
    camera.position.set(driver.x,driver.y+2,driver.z)
    particles.update(driver,camera,0);sound(driver,true)
    driver.updateOpponents(0.02)
    const water=[one,two].map(rival=>{
      const snapshot=rival.damage.contact.snapshot
      const sample=[snapshot.depth,snapshot.flux]
      if(deepWater)Object.assign(snapshot,{depth:4,flux:36})
      return sample
    })
    Object.assign(distant.damage,{front:0.8,total:0.8})
    for(const rival of driver.rivals)rival.speed=0
    const emit=original.burst,hits=[]
    original.burst=function(...args){if(args[5])hits.push([args[3],args[4]]);return emit.apply(this,args)}
    const spark=testScene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
    function frame(){driver.clock+=0.02;particles.update(driver,camera,0.02);sound(driver,true)}
    let count,repeated,sparks
    try{
      frame();count=spark.instanceCount;sparks=sparkStats(spark)
      distant.distance=21
      Object.assign(distant.road,track.get(Math.round(distant.distance/track.step)))
      const layers=hits.length
      frame();repeated=hits.length!==layers||sparkStats(spark).count!==sparks.count
    }finally{original.burst=emit}
    particles.dispose();sound(null,false)
    return {nose:one.damage.front,tail:two.damage.rear,forward:one.damage.contact?.forward,rearward:two.damage.contact?.forward,
      count,sparks,water,hits,repeated,paired:one.damage.contact?.pairId>0&&one.damage.contact.pairId===two.damage.contact?.pairId,clean:!testScene.children.length&&!original.bursts.size}
  }
  function plankSparks(){
    const path=route(tracks.find(track=>track.id==='IT'))
    function frame(id,speed,compression,wet=false,airborne=false){
      const options={...settings,wet,race:false}
      const driver=new Drive(path,cars.find(car=>car.id===id),options)
      const scene=new THREE.Scene(),particles=effects(scene,path,options)
      const sparks=scene.children.find(mesh=>mesh.geometry.attributes.radiant).geometry
      Object.assign(driver,{speed,started:true,heave:-driver.setup.travel*compression,pitch:.006*compression})
      for(const wheel of driver.wheels){
        wheel.compression=driver.setup.travel*compression
        if(wet)wheel.water=1.2
        if(airborne&&!wheel.front)wheel.load=0
      }
      camera.position.set(driver.x,driver.y+2,driver.z)
      for(let index=0;index<12;index++){
        driver.clock+=.01;particles.update(driver,camera,.01);sound(driver,true)
      }
      const gain=original.plank?original.targets.get(original.plank.gain):0
      const stats=sparkStats(sparks)
      driver.heave=0
      for(const wheel of driver.wheels)wheel.compression=0
      driver.clock+=.26;sound(driver,true)
      const released=!original.plank
      particles.dispose();sound(null,false)
      return {gain,...stats,released}
    }
    return {hot:frame(1,84,1),wet:frame(1,84,1,true),air:frame(1,84,1,false,true),
      slow:frame(1,38,1),sprung:frame(1,84,.35),classic:frame(5,84,1),road:frame(33,84,1)}
  }
  function springStops(){
    const driver=new Drive(route(tracks.find(track=>track.id==='IT')),sim.car,{...settings,wet:false})
    Object.assign(driver,{started:true,speed:28})
    const emit=original.burst,hits=[]
    original.burst=function(...args){hits.push(args);return emit.apply(this,args)}
    function frame(){driver.clock+=.04;sound(driver,true)}
    try{
      const [front,,,rear]=driver.wheels
      frame()
      Object.assign(front,{stop:0.86,compression:0.05,load:0})
      frame()
      const silent=!hits.length
      front.load=front.staticLoad;frame();frame()
      front.stop=0;front.compression=0;frame();front.stop=0.89;front.compression=.05;frame()
      const held=hits.length
      Object.assign(rear,{stop:.8,compression:.06,velocity:.64})
      frame();frame();frame()
      front.stop=rear.stop=0
      const scene=new THREE.Scene(),particles=effects(scene,driver.path,driver.settings)
      camera.position.set(driver.x,driver.y+2,driver.z)
      const knocks=hits.length
      for(const wheel of [front,front,null,rear]){
        driver.clock+=.04
        if(wheel)wheel.curbPeak=.79
        particles.update(driver,camera,.04)
        if(wheel){
          if(wheel.curbPeak!==.79)throw Error('Effects consumed controller kerb peak')
          wheel.curbPeak=0
        }
        sound(driver,true)
      }
      particles.dispose()
      const kerbs=hits.splice(knocks)
      if(kerbs.length!==2||kerbs[0][4]>=0||kerbs[1][4]<=0)throw Error('Short kerb impacts did not reach stereo mix')
      return {hits,held,silent}
    }finally{original.burst=emit;sound(null,false)}
  }
  function damagedPanel(){
    const driver=new Drive(route(tracks.find(track=>track.id==='IT')),sim.car,{...settings,wet:false})
    Object.assign(driver,{started:true,speed:31})
    Object.assign(driver.damage,{total:0.8,right:0.8})
    const emit=original.burst,hits=[]
    original.burst=function(...args){hits.push(args);return emit.apply(this,args)}
    function frame(step){driver.clock+=step;sound(driver,true)}
    try{
      const [left,right]=driver.wheels
      frame(0)
      left.bumpVelocity=1.3;frame(.3)
      right.bumpVelocity=1.3;right.load=0;frame(.3)
      const quiet=!hits.length
      right.load=right.staticLoad;frame(.04);frame(.04)
      driver.settings.damage=false;frame(.4)
      return {quiet,hits}
    }finally{original.burst=emit;sound(null,false)}
  }
  function baySound(id='SG'){
    const path=route(tracks.find(track=>track.id===id))
    const driver=new Drive(path,sim.car,{...settings,wet:true})
    function frame(progress,side=0,turn=0){
      const index=Math.round(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      Object.assign(driver,{index,progress,side,yaw:point.yaw+turn,clock:driver.clock+.1})
      sound(driver,true)
      const quay=original.quay
      return quay&&{level:original.targets.get(quay.water.gain),foam:original.targets.get(quay.foam.gain),
        pan:original.targets.get(quay.water.balance),rain:quay.rain?original.targets.get(quay.rain.gain):0}
    }
    try{
      const outside=!!frame(3360)
      let audible=0,stereo=0,reversal=0,maximum=0,starboard=0
      for(let station=id==='SG'?3500:3690;station<=(id==='SG'?4493:4240);station+=20){
        const center=frame(station)
        if(!center||center.level<=.001)continue
        audible++
        const reverse=frame(station,0,Math.PI),left=frame(station,-5),right=frame(station,5)
        reversal=Math.max(reversal,Math.abs(center.pan+reverse.pan))
        if(right.pan-left.pan>.12)stereo++
        if(center.pan>.5&&right.level>left.level)starboard++
        maximum=Math.max(maximum,center.level)
      }
      let extension=0
      if(id==='SG')for(let station=4530;station<=4580;station+=10){
        const front=frame(station),reverse=frame(station,0,Math.PI)
        const left=frame(station,-5),right=frame(station,5)
        if(front.pan>.5&&front.level>.001&&front.foam>0&&right.level>left.level)extension++
        reversal=Math.max(reversal,Math.abs(front.pan+reverse.pan))
      }
      driver.clock+=.5
      const released=!frame(id==='SG'?4630:4600)
      return {outside,audible,stereo,starboard,reversal,maximum,extension,released}
    }finally{sound(null,false)}
  }
  function quaySound(){
    const path=route(tracks.find(track=>track.id==='MC'))
    const driver=new Drive(path,sim.car,{...settings,wet:false})
    function frame(progress,clock,turn=0,cam=0){
      const index=Math.round(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      driver.settings.cam=cam
      Object.assign(driver,{index,progress,side:0,yaw:point.yaw+turn,clock})
      sound(driver,true)
      const quay=original.quay
      return quay&&{level:original.targets.get(quay.water.gain),foam:original.targets.get(quay.foam.gain),rain:quay.rain?original.targets.get(quay.rain.gain):0,
        rollTone:original.targets.get(quay.water.cutoff),rainTone:quay.rain?original.targets.get(quay.rain.cutoff):0,
        patter:!!quay.rain,foamPan:original.targets.get(quay.foam.balance),rainPan:quay.rain?original.targets.get(quay.rain.balance):0,
        pan:original.targets.get(quay.water.balance),frequency:original.targets.get(quay.foam.cutoff)}
    }
    try{
      const outside=frame(1695,1),first=frame(2320,1.1),reverse=frame(2320,1.1,Math.PI)
      driver.heave=.12
      const raised=frame(2320,1.1)
      driver.heave=0
      const cabin=frame(2320,1.1,0,1),later=frame(2320,2.3)
      driver.settings.wet=true
      const rainfall=frame(2320,2.4),oblique=frame(2320,2.4,Math.PI/3),opposite=frame(2320,2.4,Math.PI*4/3)
      driver.speed=36
      const approaching=frame(2320,2.4,-Math.PI/2),receding=frame(2320,2.4,Math.PI/2)
      driver.speed=0
      const {rainfallWind}=window.modules
      const east=rainfallWind.east,south=rainfallWind.south
      let reversedWind
      try{
        rainfallWind.east=-east;rainfallWind.south=-south
        reversedWind=frame(2320,2.4)
      }finally{
        rainfallWind.east=east;rainfallWind.south=south
      }
      driver.settings.wet=false
      const dryAgain=frame(2320,2.5)
      const dried=frame(2320,2.91)
      const silent=frame(1695,3),released=!frame(1695,3.4)
      driver.settings.wet=true
      frame(2320,3.5)
      sound(null,false)
      return {outside:!!outside,first,reverse,raised,cabin,later,rainfall,oblique,opposite,approaching,receding,reversedWind,dryAgain,dried,silent,released,clean:!original.quay}
    }finally{sound(null,false)}
  }
  function impactReflections(){
    const path=route(tracks.find(track=>track.id==='MC'))
    const driver=new Drive(path,sim.car,{...settings,wet:false})
    const emit=original.burst,echoes=[]
    original.burst=(...args)=>{if(args[5]===.91)echoes.push(args)}
    function frame(progress,serial,age=0){
      const index=Math.floor(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      Object.assign(driver,{index,progress,side:1.7,yaw:point.yaw,clock:serial})
      driver.damage.contact={serial,clock:driver.clock-age,forward:.53,right:.8,speed:13}
      sound(driver,true)
    }
    try{
      sound(driver,true)
      frame(1230,1)
      const outside=echoes.length
      frame(1695,2)
      const inside=echoes.length
      sound(driver,true)
      const repeated=echoes.length-inside
      frame(1695,3,.16)
      const stale=echoes.length-inside-repeated
      frame(1695,4,.006)
      return {outside,echoes:echoes.slice(0,inside),repeated,stale,resumed:echoes.slice(inside+repeated+stale)}
    }finally{original.burst=emit;sound(null,false)}
  }
  function batteredAirflow(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(path,sim.car,{...settings,wet:false})
    Object.assign(driver.damage,{total:.85,right:.85})
    function frame(speed,draft,enabled,yawRate=0){
      driver.speed=speed;driver.draft=draft;driver.settings.damage=enabled
      driver.tick(1/120,{throttle:0.4})
      driver.yawRate=yawRate
      driver.draft=draft
      sound(driver,true)
      const [left,right]=original.sides
      const voice=right.whistle
      return {drag:driver.airDamageDrag,left:original.targets.get(left.wind.gain),right:original.targets.get(right.wind.gain),
        whistle:voice?original.targets.get(voice.gain):0,onlyRight:!left.whistle}
    }
    const slow=frame(6,0,true),fast=frame(65,0,true),behind=frame(65,1,true),disabled=frame(65,0,false)
    const turning=frame(65,0,false,.4),opposite=frame(65,0,false,-.4)
    sound(null,false)
    return {slow,fast,behind,disabled,turning,opposite,clean:original.sides.every(side=>!side.whistle)}
  }
  function collisionLayers(){
    const track=route(tracks.find(track=>track.id==='IT'))
    const emit=original.burst,hits=[]
    original.burst=function(...args){if(args[5])hits.push(args);return emit.apply(this,args)}
    function collision(type,face,damage){
      const driver=new Drive(track,cars.find(car=>car.type===type),{...settings,wet:false})
      sound(driver,true);hits.length=0
      driver.damage[face]=damage;driver.clock+=0.02
      sound(driver,true)
      return hits.slice()
    }
    try{
      const light=collision('S','front',0.025),panel=collision('S','front',0.47),front=collision('S','front',0.84),rear=collision('S','rear',0.84)
      const formula=collision('F','front',0.84),classic=collision('C','front',0.84)
      const driver=new Drive(track,sim.car,{...settings,wet:false,race:true})
      for(const rival of driver.rivals){
        Object.assign(rival.road,track.get(1))
        Object.assign(rival.damage,{front:1,total:1})
      }
      sound(driver,true);hits.length=0
      for(const rival of driver.rivals)rival.damage.left=0.72
      driver.clock+=0.02;sound(driver,true)
      const capped=original.impacts.size
      driver.damage.right=0.7;driver.clock+=0.02;sound(driver,true)
      const priority=hits.slice(capped)
      driver.damage.right=0.91;driver.clock+=0.02;sound(driver,true)
      const throttled=original.impacts.size
      for(let step=0;step<10;step++){
        driver.damage.right=1-(1-driver.damage.right)*0.45
        driver.clock+=0.15;sound(driver,true)
      }
      const maximum=original.impacts.size
      sound(null,false)
      return {light,panel,front,rear,formula,classic,capped,priority,throttled,maximum,clean:!original.impacts.size&&!original.bursts.size}
    }finally{original.burst=emit}
  }
  function scrapeWall(wet,sign,reverse,carbon=false){
    const track=route(tracks.find(track=>track.id==='IT'))
    const testScene=new THREE.Scene(),testSettings={...settings,wet,damage:false}
    const driver=new Drive(track,carbon?sim.car:cars.find(car=>car.id===13),testSettings),particles=effects(testScene,track,testSettings)
    const wall=driver.road,across=sign*(wall.width+5.46)
    Object.assign(driver,{started:true,x:wall.x+wall.rx*across,z:wall.z+wall.rz*across,yaw:wall.yaw,speed:0})
    driver.locate()
    camera.position.set(driver.x,driver.y+2,driver.z)
    const spray=testScene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
    function frame(seconds){
      driver.clock+=seconds;particles.update(driver,camera,seconds);sound(driver,true)
    }
    frame(0)
    const idle=!original.body.scrape
    driver.speed=reverse?-38:38
    if(wet)for(const wheel of driver.wheels)wheel.water=4
    const random=Math.random
    try{
      Math.random=()=>.75
      for(let index=0;index<12;index++)frame(.01)
    }finally{Math.random=random}
    const {origin,speed}=spray.attributes
    const count=spray.instanceCount,voice=original.body.scrape
    const pan=original.targets.get(voice.balance),gain=original.targets.get(voice.gain)
    const first=spray.attributes.radiant.array.findIndex(value=>value>0)
    const along=speed.getX(first)*wall.rz-speed.getZ(first)*wall.rx
    const offset=(origin.getX(first)-driver.x)*wall.rx+(origin.getZ(first)-driver.z)*wall.rz
    const sparks=sparkStats(spray)
    driver.side=0
    frame(0.02)
    const fading=original.targets.get(voice.gain)===0
    frame(0.3)
    const released=!original.body.scrape
    particles.dispose();sound(null,false)
    return {idle,count,sparks,pan,gain,along,offset,fading,released}
  }
  function rivalSpray(){
    const track=route(tracks.find(track=>track.id==='IT'))
    const testSettings={...settings,wet:true,race:true}
    const driver=new Drive(track,sim.car,testSettings)
    const rival=driver.rivals[0]
    driver.rivals.length=1;driver.started=true
    Object.assign(rival,{distance:6,speed:52,side:0})
    Object.assign(rival.road,track.get(Math.round(rival.distance/track.step)))
    camera.position.set(driver.x,driver.y+2,driver.z)
    const results=[]
    for(const [water,load,brakeTemp,distance=6] of [[0.2,1,80],[2,1,80],[2,0,720],[2,1,720],[2,1,720,61]]){
      rival.distance=distance
      Object.assign(rival.road,track.get(Math.round(distance/track.step)))
      const scene=new THREE.Scene(),particles=effects(scene,track,testSettings)
      for(const wheel of rival.wheels)Object.assign(wheel,{water,load:load*wheel.staticLoad,brakeTemp})
      for(let frame=0;frame<24;frame++){
        driver.clock+=0.025
        particles.update(driver,camera,0.025)
        sound(driver,true)
      }
      const spray=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      let steam=0,droplets=0
      for(let index=0;index<spray.instanceCount;index++){
        const size=spray.attributes.timing.getZ(index)
        if(size>0.2&&size<0.4)steam++
        if(size<.05)droplets++
      }
      const voice=original.opponents[0].spray
      results.push({count:spray.instanceCount,steam,droplets,gain:voice?original.targets.get(voice.gain):0})
      particles.dispose()
    }
    sound(null,false)
    return results
  }
  function wetWake(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,race:true})
    const rival=driver.rivals[0]
    driver.rivals.length=1
    Object.assign(driver,{speed:52,started:true,clock:1.5})
    Object.assign(rival,{speed:55,heading:0})
    function frame(distance,side,load,draft,depth=2,probe=driver){
      Object.assign(rival,{distance,side})
      Object.assign(rival.road,path.get(Math.round(distance/path.step)))
      for(const wheel of rival.wheels){
        roll(wheel,rival.speed)
        Object.assign(wheel,{water:depth,load:load*wheel.staticLoad})
      }
      probe.draft=draft
      sound(probe,true)
      return original.sides.map(({rain,wind})=>({rain:original.targets.get(rain.gain),wind:original.targets.get(wind.gain),cutoff:original.targets.get(wind.cutoff)}))
    }
    function steady(distance,side,load,draft){
      const probe=new Drive(path,sim.car,{...settings,wet:true,race:false})
      Object.assign(probe,{speed:driver.speed,started:true,clock:driver.clock,rivals:[rival]})
      return frame(distance,side,load,draft,2,probe)
    }
    const clean=steady(12,0,0,0),behind=steady(-12,0,1,0),distant=steady(65,0,1,0)
    const left=steady(12,-1.3,1,1),right=steady(12,1.3,1,1)
    const burst=original.burst,splashes=[]
    original.burst=(frequency,volume,duration,delay,pan)=>splashes.push({delay,pan,volume})
    try{
      for(const sign of [-1,1]){
        driver.clock+=.02;frame(9,sign*3,1,0,.2)
        driver.clock+=.02;frame(9,sign*3,1,0)
        driver.clock+=.02;frame(9,sign*3,1,0)
        if(splashes.length!==4)throw Error('Expected one splash per tyre on puddle entry')
        for(const splash of splashes.splice(0)){
          if(!(splash.delay>.005&&splash.delay<.04&&splash.pan*sign>0&&splash.volume>0))throw Error('Passing water splash direction or delay incorrect')
        }
      }
      const crossings=[]
      for(const wheel of rival.wheels){
        driver.clock+=.02;frame(9,0,1,0,.2)
        driver.clock+=.02;wheel.water=2;sound(driver,true)
        if(splashes.length!==1)throw Error('Single wheel splash missing or duplicated')
        crossings.push(splashes.pop())
      }
      if(!(crossings[0].delay>crossings[2].delay&&crossings[1].delay>crossings[3].delay&&crossings[0].pan<0&&crossings[3].pan>0))throw Error('Passing splash missed axle or side')
      driver.clock+=.02;frame(60,0,1,0,.2)
      driver.clock+=.02;frame(60,0,1,0)
      if(splashes.length)throw Error('Distant puddle entry remained audible')
    }finally{original.burst=burst}
    sound(null,false)
    return {clean,behind,distant,left,right}
  }
  function lingeringMist(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const testSettings={...settings,wet:true,race:true}
    const driver=new Drive(path,sim.car,testSettings),rival=driver.rivals[0]
    driver.rivals.length=1;driver.started=true
    const scene=new THREE.Scene(),particles=effects(scene,path,testSettings)
    camera.position.set(driver.x,driver.y+2,driver.z)
    Object.assign(rival,{distance:6,speed:48,heading:0,side:0})
    Object.assign(rival.road,path.get(Math.round(rival.distance/path.step)))
    for(const wheel of rival.wheels)Object.assign(wheel,{water:2,load:!wheel.front&&wheel.side<0?wheel.staticLoad:0})
    function frame(count){
      for(let index=0;index<count;index++){
        driver.clock+=.025
        particles.update(driver,camera,.025)
      }
      sound(driver,true)
      return original.sides.map(({rain},index)=>original.targets.get(rain.gain)/(1+Math.sin(driver.clock*13.7+index*3)*.12+Math.sin(driver.clock*29.8+index)*.068))
    }
    const random=Math.random
    try{
      Math.random=()=>.5
      const active=frame(9)
      for(const wheel of rival.wheels)wheel.load=0
      const residual=frame(1),dry=frame(42)
      return {active,residual,dry}
    }finally{Math.random=random;particles.dispose();sound(null,false)}
  }
  function bankedMist(){
    const {sampleSpray,sprayWash}=window.modules
    const path=route(tracks.find(track=>track.id==='BE'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,race:true})
    Object.assign(driver,{x:0,y:0,z:0,yaw:0,started:true,clock:1})
    Object.assign(driver.road,{rx:1,rz:0,grade:0})
    const origin=new THREE.Float32BufferAttribute([driver.car.width*.31,driver.car.height*.61+.38,-driver.car.base*.28,1],4)
    const speed=new THREE.Float32BufferAttribute([0,0,0,0],4),timing=new THREE.Float32BufferAttribute([0,1,.26,0],4)
    const geometry={attributes:{origin,speed,timing},instanceCount:1},portal=new THREE.Vector4(0,0,0,0)
    function sample(velocity,bank){
      driver.speed=velocity;driver.road.bank=bank;driver.clock+=.25
      sampleSpray(driver,geometry,[1],.22,portal,portal)
      return sprayWash(driver).right
    }
    const result={slow:sample(8,0),fast:sample(51,0),high:sample(51,-.12),low:sample(51,.12)}
    for(const angle of ['pitch','roll','heave']){
      driver[angle]=.078
      const high=sample(51,0)
      driver[angle]=-.078
      const low=sample(51,0)
      if(!(high>result.fast&&low<result.fast))throw Error(`Spray on windscreen ignored ${angle}`)
      driver[angle]=0
    }
    driver.yawRate=.65
    const inner=sample(31,0)
    driver.yawRate=-.65
    if(!(sample(31,0)>inner))throw Error('Windscreen flux ignored yaw rate')
    driver.yawRate=0
    function graze(sideways,rise){
      const travel=.22*(1-.41*.22),wind=.22*.22*.67
      speed.setXYZ(0,sideways,rise,0)
      origin.setXYZ(0,driver.car.width*.31+.94-sideways*travel-window.modules.rainfallWind.east*wind,driver.car.height*.61-rise*travel,-driver.car.base*.28-window.modules.rainfallWind.south*wind)
      return sample(31,0)
    }
    if(!(graze(8,0)>0&&graze(0,8)===0))throw Error('Windscreen missed elongated edge of spray')
    speed.setXYZ(0,0,0,0)
    for(const side of [-1,1])for(const lift of [.5,.83]){
      const wind=.22*.22*.67,top=lift>.7
      origin.setXYZ(0,side*driver.car.width*(top?.26:.31)-window.modules.rainfallWind.east*wind,driver.car.height*lift,-driver.car.base*.28-window.modules.rainfallWind.south*wind)
      sample(31,0)
      const wash=sprayWash(driver),dominant=(side<0?'left':'right')+(top?'High':'Low')
      for(const corner of ['leftLow','leftHigh','rightLow','rightHigh']){
        if(corner!==dominant&&!(wash[dominant]>wash[corner]))throw Error('Wrong windscreen corner received peak spray')
      }
    }
    driver.settings.wet=false
    if(Object.values(sprayWash(driver)).some(value=>value!==0))throw Error('Windscreen spray survived dry transition')
    driver.settings.wet=true
    const profile=window.modules.screenSamples({sample:(target,east,level)=>target.set(.87*east,.7+.46*level,-1.02+.72*level+.24*east**2)})
    sampleSpray(driver,geometry,[1],0,portal,portal,profile)
    function exposure(sideSpeed,depth){
      const wind=.22*.22*.67
      driver.speed=32;driver.lat=sideSpeed;driver.clock+=.25
      origin.setXYZ(0,-window.modules.rainfallWind.east*wind,profile.high+.16,-depth-window.modules.rainfallWind.south*wind)
      sampleSpray(driver,geometry,[1],.22,portal,portal,profile)
      return {...sprayWash(driver)}
    }
    const starboard=exposure(9,.65),port=exposure(-9,.65),near=exposure(0,profile.near),far=exposure(0,profile.far)
    if(!(starboard.right>port.right&&starboard.left<port.left&&near.leftHigh>far.leftHigh&&near.rightLow<far.rightLow))throw Error('Spray ignored glass curvature or sideslip')
    return result
  }
  function steeredDrops(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const testSettings={...settings,wet:true,race:false}
    const driver=new Drive(path,sim.car,testSettings),wheel=driver.wheels[1]
    Object.assign(driver,{started:true,speed:41})
    for(const other of driver.wheels)if(other!==wheel)other.load=0
    camera.position.set(driver.x,driver.y+2,driver.z)
    function frame(steer,curb=0,curbPeak=0){
      const scene=new THREE.Scene(),particles=effects(scene,path,testSettings)
      Object.assign(wheel,{water:1.8,steer,curbShare:curb,curb,curbPeak,bumpVelocity:curb})
      for(let step=0;step<8;step++){
        driver.clock+=.05
        particles.update(driver,camera,.05)
      }
      const spray=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      const {speed,timing,tint}=spray.attributes
      let drops=0,forward=0,lift=0,outward=0
      for(let index=0;index<spray.instanceCount;index++){
        if(timing.getZ(index)>.05||tint.getW(index)>.7)continue
        forward+=speed.getX(index)*Math.sin(driver.yaw)-speed.getZ(index)*Math.cos(driver.yaw)
        outward+=speed.getX(index)*Math.cos(driver.yaw)+speed.getZ(index)*Math.sin(driver.yaw)
        lift+=speed.getY(index)
        drops++
      }
      particles.dispose()
      return {forward:forward/drops,lift:lift/drops,outward:outward/drops,drops}
    }
    const random=Math.random
    try{
      Math.random=()=>.5
      return [frame(-.16),frame(0),frame(.16),frame(0,1),frame(0,0,.68)]
    }finally{Math.random=random}
  }
  function partialContact(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const testSettings={...settings,wet:false,race:false}
    const driver=new Drive(path,sim.car,testSettings)
    Object.assign(driver,{started:true,speed:32,curb:.7})
    for(const tyre of driver.wheels)roll(tyre,driver.speed)
    camera.position.set(driver.x,driver.y+2,driver.z)
    const wheel=driver.wheels[0]
    function trial(looseShare,curbShare,city=false){
      const route={...path,track:{...path.track,city}}
      driver.path=route
      const scene=new THREE.Scene(),particles=effects(scene,route,testSettings)
      Object.assign(wheel,{looseShare,curbShare,curb:.7*curbShare,road:looseShare>.5?city?'runoff':'grass':curbShare>.5?'curb':'asphalt'})
      for(let step=0;step<20;step++){
        driver.clock+=.05
        particles.update(driver,camera,.05)
      }
      sound(driver,true)
      const {road,kerb}=original.sides[0]
      const spray=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      const count=spray.instanceCount,origin=spray.attributes.origin
      let outer=0
      for(let index=0;index<count;index++){
        const across=(origin.getX(index)-driver.x)*driver.road.rx+(origin.getZ(index)-driver.z)*driver.road.rz
        if(across<wheel.offset-wheel.treadWidth*.2)outer++
      }
      const result={count,outer,road:original.targets.get(road.gain),kerb:original.targets.get(kerb.gain)}
      particles.dispose();sound(null,false)
      return result
    }
    const dry={clear:trial(0,0),edge:trial(.25,0),grass:trial(1,0),streetEdge:trial(.5,0,true),street:trial(1,0,true),inner:trial(0,.25),kerb:trial(0,1)}
    const wet={...testSettings,wet:true}
    dry.split=[0,1].map(corner=>{
      const scene=new THREE.Scene(),particles=effects(scene,path,wet),driver=new Drive(path,sim.car,wet)
      Object.assign(driver,{started:true,speed:37,yaw:driver.road.yaw,side:0})
      const wheel=driver.wheels[corner]
      for(const other of driver.wheels)if(other!==wheel)other.load=0
      Object.assign(wheel,{looseShare:.5,water:1.2})
      for(let step=0;step<20;step++){
        driver.clock+=.05
        particles.update(driver,camera,.05)
      }
      const spray=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      const {origin,tint,timing}=spray.attributes
      let drops=0,clouds=0,mud=0,misplaced=0
      for(let index=0;index<spray.instanceCount;index++){
        const lateral=(origin.getX(index)-driver.x)*driver.road.rx+(origin.getZ(index)-driver.z)*driver.road.rz
        const outward=(lateral-wheel.offset)*Math.sign(wheel.offset)
        const dirty=tint.getW(index)>.7||tint.getX(index)>tint.getZ(index)
        if(dirty)mud++
        else if(timing.getZ(index)>.4)clouds++
        else drops++
        if(dirty?outward<-.001:outward>.001)misplaced++
      }
      particles.dispose()
      return {drops,clouds,mud,misplaced}
    })
    return dry
  }
  function looseSurfaces(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const testSettings={...settings,wet:false,race:false}
    const driver=new Drive(path,sim.car,testSettings)
    Object.assign(driver,{started:true,speed:40})
    const index=path.points.findIndex(point=>Math.abs(point.curve)>0.004)
    const road=path.get(index)
    Object.assign(driver.road,road)
    for(const wheel of driver.wheels){wheel.road='grass';wheel.looseShare=1;wheel.gravelShare=undefined;roll(wheel,driver.speed)}
    const surfaces=[]
    for(const sign of [-1,1]){
      const scene=new THREE.Scene(),particles=effects(scene,path,testSettings)
      const side=sign*Math.sign(road.curve)*(road.width+3)
      Object.assign(driver,{index,side,yaw:road.yaw,progress:index*path.step})
      for(let frame=0;frame<4;frame++){
        driver.clock+=.125;driver.progress+=5
        driver.x=road.x+road.rx*side+road.rz*frame*5;driver.z=road.z+road.rz*side-road.rx*frame*5
        camera.position.set(driver.x,driver.y+2,driver.z)
        particles.update(driver,camera,.125)
      }
      sound(driver,true)
      const spray=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      let count=0,interpolated=0,bounces=0,clouds=0,duration=0,shade=0
      for(let point=0;point<spray.instanceCount;point++){
        const timing=spray.attributes.timing
        if(timing.getZ(point)>.05){
          clouds++;duration+=timing.getY(point);shade+=spray.attributes.tint.getX(point)
          continue
        }
        count++
        const contact=-spray.attributes.speed.getW(point)
        if(contact>0&&timing.getY(point)>contact&&timing.getY(point)<contact+.2){
          const {surface,speed}=spray.attributes
          const retained=Math.hypot(surface.getX(point),surface.getY(point))/Math.hypot(speed.getX(point),speed.getZ(point))
          if(Math.abs(retained-(.35+10*(timing.getZ(point)-.012)))>1e-5)throw Error('Unexpected gravel rebound velocity')
          bounces++
        }
        if(Math.abs(timing.getX(point)*8-Math.round(timing.getX(point)*8))>.01)interpolated++
      }
      surfaces.push({count,interpolated,bounces,clouds,duration:duration/clouds,shade:shade/clouds,frequency:original.targets.get(original.sides[0].road.cutoff)})
      particles.dispose();sound(null,false)
    }
    const emit=original.burst,hits=[]
    original.burst=(...args)=>hits.push(args)
    try{
      driver.side=-Math.sign(road.curve)*(road.width+3)
      for(const wheel of driver.wheels){wheel.road='asphalt';wheel.looseShare=0}
      for(const index of [0,3]){
        const wheel=driver.wheels[index]
        wheel.road='grass';wheel.looseShare=1;wheel.load=wheel.staticLoad
        function sample(){driver.clock+=.125;sound(driver,true)}
        sample();sample();sample()
        if(hits.length!==1||hits.pop()[4]*(index?1:-1)<=0)throw Error('Stone strike reached wrong wheel arch')
        wheel.load=0;sample()
        wheel.load=wheel.staticLoad;testSettings.wet=true;sample()
        testSettings.wet=false;wheel.road='asphalt';wheel.looseShare=0;sample()
        if(hits.length)throw Error('Unexpected dry gravel strike')
        sound(null,false)
      }
    }finally{original.burst=emit;sound(null,false)}
    const nord=route(tracks.find(track=>track.id==='DE2'))
    const corner=nord.points.findIndex(point=>Math.abs(point.curve)>.004)
    const crest=nord.get(corner),outside=-Math.sign(crest.curve)
    const runner=new Drive(nord,sim.car,testSettings)
    Object.assign(runner,{started:true,index:corner,progress:corner*nord.step,side:outside*(crest.width+3),yaw:crest.yaw,speed:40,
      x:crest.x+crest.rx*outside*(crest.width+3),y:crest.y,z:crest.z+crest.rz*outside*(crest.width+3)})
    Object.assign(runner.road,crest)
    for(const wheel of runner.wheels){wheel.road='grass';wheel.looseShare=1;wheel.gravelShare=undefined;roll(wheel,runner.speed)}
    camera.position.set(runner.x,runner.y+2,runner.z)
    function gravelTrap(front,rear){
      nord.get(corner).gravelSide=front;nord.get(corner-1).gravelSide=rear
      const scene=new THREE.Scene(),particles=effects(scene,nord,testSettings)
      for(let frame=0;frame<8;frame++){
        runner.clock+=.025;particles.update(runner,camera,.025)
      }
      sound(runner,true)
      const gravel=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      const frequency=original.targets.get(original.sides[0].road.cutoff)
      let count=0
      for(let index=0;index<gravel.instanceCount;index++)if(gravel.attributes.speed.getW(index)<0)count++
      particles.dispose();sound(null,false)
      return {frequency,count}
    }
    const clear=gravelTrap(0,0),opposite=gravelTrap(-outside,-outside),partial=gravelTrap(outside,0),full=gravelTrap(outside,outside)
    if(clear.count||opposite.count||!partial.count||partial.count>=full.count||clear.frequency>=full.frequency||clear.frequency!==opposite.frequency)throw Error('Nordschleife gravel trap ignored wheel station or side')
    for(const wheel of runner.wheels){wheel.road='asphalt';wheel.looseShare=0}
    const front=runner.wheels[0]
    let left
    function paverSound(speed,share,load=1){
      Object.assign(front,{paverShare:share,load:front.staticLoad*load,road:share>.5?'paver':'asphalt'})
      runner.speed=speed;runner.clock+=.1;sound(runner,true)
      left=original.sides[0]
      if(original.sides[1].pavers)throw Error('Left paver contact reached right channel')
      return {gain:original.targets.get(left.pavers.gain),pitch:original.targets.get(left.pavers.frequency)}
    }
    const curved=paverSound(25.75,1)
    const radius=1/crest.curve
    const wheelRate=100*(radius+front.offset)/(radius-runner.side)
    if(Math.abs(curved.pitch-wheelRate)>.01)throw Error('Paver cadence on bend '+JSON.stringify({curved,wheelRate}))
    runner.road.curve=0
    const half=paverSound(25.75,.5),whole=paverSound(51.5,1)
    if(Math.abs(half.pitch-100)>.01||Math.abs(whole.pitch-200)>.01||Math.abs(half.gain/whole.gain-.5)>.001)throw Error('Paver cadence or contact width mismatch')
    if(paverSound(0,1).gain||paverSound(36,1,0).gain)throw Error('Paver rumble at rest or airborne')
    paverSound(40,1);sound(null,false)
    if(left.pavers)throw Error('Paver voice left active after pause')
    runner.road.curve=crest.curve
    const paving=gravelTrap(outside,outside)
    if(paving.count)throw Error('Paver ejected gravel')
    front.road='asphalt';front.paverShare=0
    const opponent=new Drive(nord,sim.car,{...testSettings,race:true}).rivals[0]
    runner.rivals=[opponent];runner.x=crest.x;runner.z=crest.z;runner.side=0
    Object.assign(opponent,{distance:runner.progress,speed:38,side:outside*(crest.width+3),heading:0})
    Object.assign(opponent.road,crest)
    for(const wheel of opponent.wheels){wheel.road='grass';wheel.looseShare=1;wheel.gravelShare=undefined;roll(wheel,opponent.speed)}
    function nearbyTrap(mark){
      nord.get(corner).gravelSide=nord.get(corner-1).gravelSide=mark
      runner.clock+=.1;sound(runner,true)
      runner.clock+=.1;sound(runner,true)
      const {wake}=original.opponents[0]
      return {gain:original.targets.get(wake.gain),pitch:original.targets.get(wake.cutoff)}
    }
    const stones=nearbyTrap(outside),noStones=nearbyTrap(0)
    sound(null,false)
    if(!(stones.gain>noStones.gain&&stones.pitch>noStones.pitch))throw Error('Rival gravel sound ignored surface')
    return surfaces
  }
  function slopeMarks(){
    const path=route(tracks.find(track=>track.id==='BE'))
    const testSettings={...settings,wet:false,race:false}
    const driver=new Drive(path,sim.car,testSettings)
    const surface=new THREE.Triangle(),probe=new THREE.Ray(),contact=new THREE.Vector3()
    probe.direction.set(0,-1,0)
    const edges=path.points.map(point=>[-point.width,point.width].map(side=>new THREE.Vector3(
      point.x+side*point.rx,point.y-side*point.bank,point.z+side*point.rz)))
    function height(index,point){
      probe.origin.copy(point);probe.origin.y+=2
      for(let shift=-2;shift<=2;shift++){
        const first=(index+shift+path.count)%path.count,second=(first+1)%path.count
        const [left,right]=edges[first],[nextLeft,nextRight]=edges[second]
        for(const triangle of [[left,right,nextLeft],[right,nextRight,nextLeft]]){
          surface.set(...triangle)
          if(probe.intersectTriangle(surface.a,surface.b,surface.c,false,contact))return contact.y
        }
      }
      throw Error('Tyre mark detached from road')
    }
    const vertex=new THREE.Vector3()
    let checked=0,largest=0
    const landings=[]
    for(const field of ['grade','bank']){
      const start=path.points.reduce((best,point,index)=>Math.abs(point[field])>Math.abs(path.get(best)[field])?index:best,0)
      const scene=new THREE.Scene(),particles=effects(scene,path,testSettings)
      const rubber=scene.children.find(mesh=>mesh.geometry.attributes.treadMark).geometry
      Object.assign(driver,{started:true,speed:field==='grade'?63:46,brake:1,totalIndex:start,index:start})
      for(const wheel of driver.wheels){
        const steer=wheel.front?.09:0,hubSpeed=driver.speed*Math.cos(steer)
        roll(wheel,hubSpeed*.37)
        Object.assign(wheel,{hubSpeed,slip:.63,slipRatio:-.63,steer,water:0})
      }
      for(let frame=0;frame<55;frame++){
        const phase=start+frame*driver.speed*0.016/path.step,index=Math.floor(phase)
        const point=path.get(index),next=path.get(index+1)
        driver.x=point.x+(next.x-point.x)*(phase-index)
        driver.z=point.z+(next.z-point.z)*(phase-index)
        driver.locate();driver.yaw=driver.road.yaw+0.14;driver.clock+=0.016
        camera.position.set(driver.x,driver.y+2,driver.z)
        const before=rubber.drawRange.count/6
        particles.update(driver,camera,0.016)
        for(let segment=before;segment<rubber.drawRange.count/6;segment++)for(const corner of [2,3]){
          vertex.fromBufferAttribute(rubber.attributes.position,segment*4+corner)
          largest=Math.max(largest,Math.abs(vertex.y-height(driver.index,vertex)-0.009))
          checked++
        }
      }
      particles.dispose()
      const damp=new THREE.Scene(),mist=effects(damp,path,{...testSettings,wet:true})
      const spray=damp.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      const point=path.get(start)
      Object.assign(driver,{x:point.x,z:point.z,index:start,totalIndex:start,yaw:point.yaw,speed:49,clock:1})
      driver.locate()
      for(const wheel of driver.wheels){
        roll(wheel,driver.speed)
        Object.assign(wheel,{water:1.25,slip:0,slipRatio:0,steer:0})
      }
      camera.position.set(driver.x,driver.y+2,driver.z)
      for(let frame=0;frame<10;frame++){
        driver.clock+=0.05;mist.update(driver,camera,.05)
      }
      const {origin,speed,timing,surface}=spray.attributes
      for(let particle=0;particle<spray.instanceCount;particle++){
        if(speed.getW(particle)<=0)continue
        if(!(surface.getZ(particle)<-.034&&surface.getZ(particle)>-.114))throw Error('Missing secondary spray duration')
        const duration=timing.getY(particle)
        vertex.fromBufferAttribute(origin,particle)
        vertex.x+=duration*speed.getX(particle)
        vertex.z+=duration*speed.getZ(particle)
        vertex.y+=duration*(speed.getY(particle)-4.905*duration)
        const along=(vertex.x-point.x)*point.rz-(vertex.z-point.z)*point.rx
        const station=start+Math.round(along/path.step)
        const patch=path.get(station)
        const side=(vertex.x-patch.x)*patch.rx+(vertex.z-patch.z)*patch.rz
        if(Math.abs(side)<patch.width-1)landings.push(Math.abs(vertex.y-height(station,vertex)-.009))
      }
      mist.dispose()
    }
    landings.sort((first,second)=>first-second)
    return {checked,largest,drops:landings.length,percentile:landings[Math.floor(.95*landings.length)]}
  }
  function slide(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const testSettings={...settings,wet:false,race:false}
    const driver=new Drive(path,sim.car,testSettings)
    const scene=new THREE.Scene(),particles=effects(scene,path,testSettings)
    const rubber=scene.children.find(mesh=>mesh.geometry.attributes.treadMark).geometry
    const smoke=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
    Object.assign(driver,{started:true,speed:0,lat:22})
    for(const wheel of driver.wheels)Object.assign(wheel,{slip:1,temperature:140,tyreHeat:wheel.staticLoad*8})
    for(let frame=0;frame<10;frame++){
      driver.clock+=.02
      driver.x=driver.road.x+driver.road.rx*(frame-5)*.44
      driver.z=driver.road.z+driver.road.rz*(frame-5)*.44
      camera.position.set(driver.x,driver.y+2,driver.z)
      particles.update(driver,camera,.02)
    }
    sound(driver,true)
    const first=new THREE.Vector3(),second=new THREE.Vector3(),third=new THREE.Vector3()
    const footprints=driver.wheels.map(wheel=>wheel.contactLength*driver.lat*.02).sort((first,second)=>first-second)
    const areas=[]
    for(let segment=0;segment<rubber.drawRange.count/6;segment++){
      first.fromBufferAttribute(rubber.attributes.position,segment*4)
      second.fromBufferAttribute(rubber.attributes.position,segment*4+1).sub(first)
      third.fromBufferAttribute(rubber.attributes.position,segment*4+2).sub(first)
      areas.push(Math.abs(second.cross(third).y))
    }
    const result={footprints,areas:areas.sort((first,second)=>first-second),smoke:smoke.instanceCount,gain:original.targets.get(original.sides[0].squeal.gain)}
    particles.dispose();sound(null,false)
    return result
  }
  function dryShadows(){
    const path=route(tracks.find(track=>track.id==='MC'))
    const testSettings={...settings,wet:false,race:false}
    const driver=new Drive(path,sim.car,testSettings),scene=new THREE.Scene()
    const particles=effects(scene,path,testSettings)
    const smoke=scene.children.find(mesh=>mesh.geometry.attributes.tint)
    const {origin,speed,timing,tint,radiant,surface}=smoke.geometry.attributes
    Object.assign(driver,{started:true,speed:0,lat:22})
    for(const wheel of driver.wheels)Object.assign(wheel,{slip:1,temperature:140,tyreHeat:wheel.staticLoad*8})
    function brightness(progress,streak,lift=driver.car.height+.32,lateral=0){
      const index=Math.round(progress/path.step),point=path.get(index)
      Object.assign(driver,{index,progress,x:point.x,y:point.y,z:point.z,yaw:point.yaw})
      Object.assign(driver.road,point)
      camera.position.set(point.x,point.y+lift+3,point.z);camera.rotation.set(-Math.PI/2,0,0)
      driver.clock+=.06
      particles.update(driver,camera,.06)
      if(!smoke.visible||!smoke.geometry.instanceCount)throw Error('Dry slide produced no smoke')
      for(const mesh of scene.children)if(mesh!==smoke)mesh.visible=false
      smoke.geometry.instanceCount=1
      smoke.material.uniforms.cameraSpeed.value.set(lateral,0,0)
      smoke.material.uniforms.angularVelocity.value.set(0,0,0)
      origin.setXYZW(0,point.x,point.y+lift,point.z,0)
      speed.setXYZW(0,0,0,0,streak)
      surface.setXYZ(0,-point.bank*point.rx+point.grade*point.rz,-point.bank*point.rz-point.grade*point.rx,lift)
      timing.setXYZW(0,smoke.material.uniforms.clock.value-.22,1,streak?.04:.44,0)
      tint.setXYZW(0,.47,.47,.47,1)
      radiant.setX(0,streak?1:0)
      for(const buffer of [origin,speed,timing,tint,radiant,surface]){buffer.clearUpdateRanges();buffer.needsUpdate=true}
      renderer.render(scene,camera)
      context.readPixels(0,0,640,360,context.RGBA,context.UNSIGNED_BYTE,pixels)
      let total=0
      for(let channel=0;channel<pixels.length;channel+=4)total+=pixels[channel]
      return total
    }
    const open=brightness(1500,0),tunnel=brightness(1695,0)
    const spark=brightness(1500,.013),inside=brightness(1695,.013)
    function width(){
      let start=640,end=0
      for(let index=0;index<pixels.length;index+=4){
        if(!pixels[index])continue
        const column=index/4%640
        start=Math.min(start,column);end=Math.max(end,column)
      }
      return end-start
    }
    const still=width()
    brightness(1695,.013,driver.car.height+.32,13)
    if(!(width()>still*1.6))throw Error('Dry sparks ignored camera speed')
    const interior=brightness(1500,0,.3)
    particles.dispose();renderer.dispose()
    return {open,tunnel,spark,inside,interior}
  }
  function tyreHeat(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const options={...settings,wet:false,race:false}
    function sample(id,heat,locked,wear,runoff=0){
      const driver=new Drive(path,cars.find(car=>car.id===id),options)
      const scene=new THREE.Scene(),particles=effects(scene,path,options)
      const rubber=scene.children.find(mesh=>mesh.geometry.attributes.treadMark).geometry
      const smoke=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      Object.assign(driver,{started:true,speed:35})
      const wheel=driver.wheels[2]
      roll(wheel,locked?0:driver.speed*1.29)
      wheel.hubSpeed=driver.speed
      Object.assign(wheel,{temperature:heat?145:39,tyreHeat:heat?wheel.staticLoad*8:0,wear,slip:1,slipRatio:locked?-0.99:0.29})
      Object.assign(wheel,{runoffShare:runoff?1:0,redZoneShare:runoff===2?1:0})
      for(let frame=0;frame<20;frame++){
        wheel.spin-=wheel.rotationRate*.025
        driver.clock+=0.025;driver.progress+=driver.speed*0.025
        driver.index=Math.floor(driver.progress/path.step)
        const road=path.get(driver.index),offset=driver.progress%path.step
        Object.assign(driver.road,road)
        Object.assign(driver,{x:road.x+road.rz*offset,z:road.z-road.rx*offset,yaw:road.yaw})
        camera.position.set(driver.x,driver.y+2,driver.z)
        particles.update(driver,camera,0.025)
      }
      sound(driver,true)
      const side=original.sides[0],target=param=>original.targets.get(param)
      const result={particles:smoke.instanceCount,alpha:smoke.attributes.tint.getW(0),grooves:rubber.attributes.treadMark.getZ(0),
        travel:rubber.attributes.uv.getY(2),screech:target(side.squeal.gain),pitch:target(side.squeal.cutoff),scrub:target(side.scrub.gain),road:target(side.road.gain)}
      particles.dispose();sound(null,false)
      return result
    }
    return {cold:sample(33,false,false,0),hot:sample(33,true,false,0),lock:sample(33,true,true,1),slick:sample(15,true,false,0),
      blue:sample(33,true,false,0,1),red:sample(33,true,false,0,2)}
  }
  function wheelResidue(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const options={...settings,wet:false,race:false}
    function trial(speed,rimSpeed,dirt,airborne,wet=false,corner=2,shoulderBias=0,flatSpot=0,paintShare=0){
      options.wet=wet
      const driver=new Drive(path,sim.car,options),wheel=driver.wheels[corner]
      const scene=new THREE.Scene(),particles=effects(scene,path,options)
      const rubber=scene.children.find(mesh=>mesh.geometry.attributes.treadMark).geometry
      const smoke=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
      Object.assign(driver,{started:true,speed})
      roll(wheel,rimSpeed)
      Object.assign(wheel,{hubSpeed:speed,dirt,water:wet?1.6:0,tyreHeat:wheel.staticLoad*7,load:airborne?0:wheel.staticLoad})
      Object.assign(wheel,{flatSpot,flatAngle:.38,paintShare})
      if(shoulderBias)Object.assign(wheel,{wear:.4,innerWear:.67,outerWear:.13,shoulderBias})
      for(let frame=0;frame<20;frame++){
        wheel.spin-=rimSpeed*.025/wheel.radius
        driver.clock+=.025;driver.progress+=speed*.025
        driver.index=Math.floor(driver.progress/path.step)
        const point=path.get(driver.index),distance=driver.progress-driver.index*path.step
        Object.assign(driver.road,point)
        Object.assign(driver,{x:point.x+point.rz*distance,z:point.z-point.rx*distance,yaw:point.yaw})
        camera.position.set(driver.x,driver.y+2,driver.z)
        particles.update(driver,camera,.025)
      }
      sound(driver,true)
      const [left,right]=original.sides,target=param=>original.targets.get(param)
      const track=rubber.attributes.treadMark
      const flat=rubber.attributes.treadFlat
      const result={count:smoke.instanceCount,marks:rubber.drawRange.count,dirt:rubber.attributes.treadDirt.getX(0),
        phase:flat.getX(2)-flat.getX(0),flat:flat.getY(2),
        from:rubber.attributes.uv.getX(0),to:rubber.attributes.uv.getX(1),
        intensity:track.getY(1)-track.getY(0),grooves:track.getZ(1)-track.getZ(0),
        travel:rubber.attributes.uv.getY(2)-rubber.attributes.uv.getY(0),left:target(left.squeal.gain),right:target(right.squeal.gain),road:target(left.road.gain),spray:left.spray?target(left.spray.gain):0}
      particles.dispose();sound(null,false)
      return result
    }
    return {static:trial(0,0,0),spin:trial(0,16,0),air:trial(0,16,0,true),roll:trial(28,28,0),mud:trial(28,28,.88),
      port:trial(28,28,.88,false,false,2,.46),starboard:trial(28,28,.88,false,false,3,.46),
      spot:trial(28,28,.88,false,false,2,0,.72),stop:trial(28,0,.88,false,false,2,0,.72),
      paintLeft:trial(28,28,.88,false,false,2,0,0,.5),paintRight:trial(28,28,.88,false,false,3,0,0,.5),
      wet:trial(0,16,0,false,true),over:trial(28,42,.88),locked:trial(28,0,.88),reverse:trial(-28,-28,.88)}
  }
  function rimPulses(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,race:false}),wheel=driver.wheels[3]
    Object.assign(driver,{started:true,speed:32})
    wheel.rimDamage=.76
    function frame(speed,load=1,hydro=0){
      Object.assign(wheel,{rimSpeed:speed,rotationRate:speed/wheel.radius,load:load*wheel.staticLoad,hydro})
      driver.clock+=.062;sound(driver,true)
      const voice=original.rims[3],target=param=>original.targets.get(param)
      return voice?{pan:target(voice.balance)??voice.balance?.value,gain:target(voice.gain),pitch:target(voice.frequency)}:null
    }
    const slow=frame(18),fast=frame(36),lift=frame(36,1,.33),air=frame(36,0),locked=frame(0)
    driver.settings.damage=false
    wheel.flatSpot=.74
    const off=frame(36)
    const pulse=original.flatSpots[3],gain=()=>original.targets.get(pulse.gain)
    const flat={gain:gain(),pitch:original.targets.get(pulse.frequency)}
    wheel.looseShare=1;frame(36);flat.grass=gain()
    frame(36,0);flat.air=gain()
    driver.settings.wear=false;frame(36);flat.off=gain()
    sound(null,false)
    return {slow,fast,lift,air,locked,off,flat,clean:[...original.rims,...original.flatSpots].every(voice=>!voice)}
  }
  function fastMarks(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const testSettings={...settings,wet:false,race:false}
    const driver=new Drive(path,sim.car,testSettings)
    const scene=new THREE.Scene(),particles=effects(scene,path,testSettings)
    const rubber=scene.children.find(mesh=>mesh.geometry.attributes.treadMark).geometry
    Object.assign(driver,{started:true,speed:100,brake:1})
    for(const wheel of driver.wheels)Object.assign(wheel,{hubSpeed:100,slip:1,slipRatio:-1,brakeHeat:100*wheel.staticLoad})
    const frame=index=>{
      const point=path.get(index)
      Object.assign(driver,{x:point.x,z:point.z,index,totalIndex:index,yaw:point.yaw,clock:driver.clock+.12})
      driver.locate()
      camera.position.set(driver.x,driver.y+2,driver.z)
      particles.update(driver,camera,.12)
      return rubber.drawRange.count/6
    }
    frame(0)
    const segments=frame(4),afterJump=frame(27),afterReset=frame(31)
    const positions=rubber.attributes.position
    const first=new THREE.Vector3(),second=new THREE.Vector3()
    let maximum=0
    for(let segment=0;segment<afterReset;segment++){
      first.fromBufferAttribute(positions,segment*4)
      second.fromBufferAttribute(positions,segment*4+2)
      maximum=Math.max(maximum,first.distanceTo(second))
    }
    particles.dispose()
    return {segments,afterJump,afterReset,maximum}
  }
  function sprayCycle(){
    const track=route(tracks.find(track=>track.id==='IT'))
    const testScene=new THREE.Scene(),testSettings={...settings,wet:true,quality:0.75}
    const driver=new Drive(track,sim.car,testSettings),particles=effects(testScene,track,testSettings)
    const spray=testScene.children.find(mesh=>mesh.geometry.attributes.tint)
    const rubber=testScene.children.find(mesh=>mesh.geometry.attributes.treadMark)
    const rain=testScene.children.find(mesh=>mesh.geometry.attributes.shower)
    Object.assign(driver,{started:true,speed:46,brake:0.8,curb:0.84})
    for(const wheel of driver.wheels){
      roll(wheel,driver.speed*.75)
      Object.assign(wheel,{hubSpeed:driver.speed,slip:.78,slipRatio:-.25,water:1.95,hydro:.16,load:0})
    }
    function advanceFrame(step=.025){
      for(const wheel of driver.wheels)wheel.spin-=wheel.rotationRate*step
      driver.clock+=step;driver.progress+=driver.speed*step
      driver.index=Math.floor(driver.progress/track.step)
      const point=track.get(driver.index),advance=driver.progress%track.step
      Object.assign(driver.road,point)
      Object.assign(driver,{x:point.x+advance*point.rz,y:point.y+point.grade*advance,z:point.z-advance*point.rx,yaw:point.yaw})
      camera.position.set(driver.x,driver.y+2,driver.z)
      particles.update(driver,camera,step)
    }
    for(let frame=0;frame<16;frame++)advanceFrame()
    const airborne=!spray.geometry.instanceCount&&!rubber.geometry.drawRange.count
    const channels=['road','spray','scrub','kerb','squeal']
    // Spray layers are created on demand and retired once silent.
    const levels=side=>channels.map(name=>side[name]?original.targets.get(side[name].gain):0)
    for(const wheel of driver.wheels){wheel.road='curb';wheel.curb=.84}
    sound(driver,true)
    const quiet=original.sides.every(side=>levels(side).every(level=>level===0))&&!original.bursts.size
    for(const wheel of driver.wheels)if(wheel.side>0)wheel.load=wheel.staticLoad
    driver.wheels[1].curbPeak=.84
    driver.clock+=.025;sound(driver,true)
    const right=levels(original.sides[0]).every(level=>level===0)&&levels(original.sides[1]).every(level=>level>0)&&original.bursts.size===1
    sound(null,false)
    for(const wheel of driver.wheels)Object.assign(wheel,{load:wheel.staticLoad,road:'asphalt',curb:0,curbPeak:0,water:wheel.side>0?1.95:0.39})
    for(let frame=0;frame<3;frame++)advanceFrame()
    const marks=rubber.geometry.attributes.treadMark
    for(const axle of [0,8]){
      const shallow=marks.getW(axle),deep=marks.getW(axle+4)
      if(!(shallow>deep&&deep>0))throw Error(`Wet tread persistence must fall with water depth: ${shallow}, ${deep}`)
    }
    driver.speed=84
    for(const wheel of driver.wheels){roll(wheel,driver.speed*.75);wheel.hubSpeed=driver.speed;wheel.water=1.15}
    let instances=0
    for(let frame=0;frame<600;frame++){
      advanceFrame(1/144)
      const {start,count}=rubber.geometry.drawRange
      if(start+count>rubber.geometry.index.count||count>rubber.geometry.index.count/2)throw Error('Wet tread exceeded ring capacity')
      instances=Math.max(instances,spray.geometry.instanceCount)
    }
    const stats={airborne,quiet,right,instances,indices:rubber.geometry.drawRange.count,rain:rain.geometry.instanceCount}
    const attributes=[...Object.values(spray.geometry.attributes),...Object.values(rubber.geometry.attributes)]
    stats.finite=attributes.every(attribute=>attribute.array.every(Number.isFinite))
    stats.ranges=attributes.every(attribute=>attribute.updateRanges.length<=5&&attribute.updateRanges.every(({start,count})=>start>=0&&count>0&&start+count<=attribute.array.length))
    const versions=attributes.map(attribute=>attribute.version),clock=spray.material.uniforms.clock.value
    for(let frame=0;frame<32;frame++)particles.update(driver,camera,0.15)
    stats.frozen=spray.material.uniforms.clock.value===clock&&attributes.every((attribute,index)=>attribute.version===versions[index])
    driver.speed=0
    for(let frame=0;frame<31;frame++){driver.clock+=0.15;particles.update(driver,camera,0.15)}
    stats.expired=!spray.visible&&!rubber.visible
    driver.speed=84
    for(let frame=0;frame<12;frame++)advanceFrame()
    stats.resumed=spray.visible&&rubber.visible
    driver.clock=0;driver.started=false
    particles.update(driver,camera,0)
    stats.reset=!spray.visible&&!rubber.visible&&spray.geometry.instanceCount===0&&rubber.geometry.drawRange.count===0
    particles.dispose()
    stats.disposed=!testScene.children.length
    return stats
  }
  function puddleEntry(){
    const {releaseWater,brakeSteam}=window.modules
    function evaporate(temp,steps){
      const wheel={load:3200,radius:.32,water:1.35,rimSpeed:40,brakeTemp:temp}
      releaseWater(wheel,0,40,true,false)
      const initial=brakeSteam(wheel,0)
      wheel.water=.04
      for(let step=1;step<=steps;step++)releaseWater(wheel,.10*step/steps,40,true,true)
      const last=.10*steps/steps,steam=brakeSteam(wheel,last)
      releaseWater(wheel,last+.01,40,true,false)
      if(brakeSteam(wheel,last+.01))throw Error('Disc water survived a teleport')
      return steam/initial
    }
    const hot=evaporate(550,4),warm=evaporate(320,4)
    if(!(hot>0&&hot<warm&&warm<1&&Math.abs(hot-evaporate(550,12))<1e-6))throw Error('Disc water evaporation depends on frame rate or ignores heat')
    function drain(wear,rolling,connected){
      const wheel={wear,load:3200,radius:.32,water:1.35,rimSpeed:rolling?40:0}
      releaseWater(wheel,0,40,true,false)
      wheel.water=.04
      const entry=releaseWater(wheel,.025,40,true,connected)
      const exit=releaseWater(wheel,.05,40,true,true)
      return {entry,exit}
    }
    const fresh=drain(0,true,true),worn=drain(.82,true,true),locked=drain(0,false,true),reset=drain(0,true,false)
    if(!(locked.entry>fresh.entry&&fresh.entry>worn.entry&&fresh.entry>fresh.exit&&worn.exit===.04&&reset.entry===.04))throw Error('Retained tyre water failed to drain')
    const path=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,race:false})
    const emit=original.burst,events=[]
    original.burst=(...args)=>events.push(args)
    Object.assign(driver,{started:true,speed:39,clock:1})
    function frame(front,rear,other){
      driver.clock+=.047
      for(const wheel of driver.wheels)wheel.water=wheel.side>0?other:wheel.front?front:rear
      sound(driver,true)
    }
    try{
      frame(.4,.4,.4);frame(1.19,.4,.4);frame(.85,1.33,.4)
      frame(1.32,1.33,.4);frame(.4,.4,1.8);frame(.4,.4,1.8)
      frame(2.13,.4,.4)
      frame(.4,1.23,.4);frame(.4,.4,.4)
      driver.lat=24;frame(.4,1.23,.4)
      const wheel=driver.wheels[2],channel=original.sides[0]
      wheel.brakeTemp=487;frame(.4,1.23,.4)
      const hiss=channel.steam
      if(!hiss||!(original.targets.get(hiss.gain)>0)||original.sides[1].steam)throw Error('Brake steam missing on wet left wheel')
      const spraying=original.targets.get(hiss.gain)
      wheel.load=0;frame(.4,.4,.4)
      if(!(original.targets.get(hiss.gain)<spraying))throw Error('Stored rotor water did not dissipate after unloading')
      wheel.brakeTemp=75;frame(.4,.4,.4)
      if(original.targets.get(hiss.gain)!==0)throw Error('Cool rotor still hissing')
      driver.clock+=.41;frame(.4,.4,.4)
      if(channel.steam)throw Error('Brake steam source still active on dry road')
      return events
    }finally{original.burst=emit;sound(null,false)}
  }
  function visorRain(){
    const path=route(tracks.find(track=>track.id==='MC'))
    const levels=[]
    for(const car of cars.filter(vehicle=>vehicle.type==='F')){
      const driver=new Drive(path,car,{...settings,wet:true,cam:1,race:false})
      function frame(speed,lat=0,progress=1510,cam=1){
        const index=Math.round(progress/path.step),point=path.get(index)
        driver.settings.cam=cam
        Object.assign(driver.road,point)
        Object.assign(driver,{speed,lat,progress,index,clock:1,yaw:point.yaw,side:0,wiperPhase:.25})
        sound(driver,true)
        if(original.wiper)throw Error('Wiper played on an open cockpit')
        return original.sides.map(({rain})=>({volume:original.targets.get(rain.gain),tone:original.targets.get(rain.cutoff),pan:original.targets.get(rain.balance)}))
      }
      try{
        const slow=frame(0),fast=frame(75),left=frame(40,-12),right=frame(40,12)
        const closed=frame(40,0,1695),outside=frame(40,0,1510,0)
        driver.glassRainClock=driver.clock
        driver.glassRainField={levels:true,at:across=>(1+across)*.5}
        const masked=frame(75)
        for(const index of [0,1]){
          if(Math.abs(masked[index].volume/fast[index].volume-(index?.75:.25))>1e-6)throw Error('Visor audio ignored local rain field')
        }
        driver.glassRainClock-=.01
        if(frame(75).some((side,index)=>side.volume!==fast[index].volume))throw Error('Stale visor field retained')
        levels.push({slow,fast,left,right,closed,outside})
      }finally{sound(null,false)}
    }
    return levels
  }
  function paneRain(){
    const {vehicle,dispose,cockpit}=window.modules
    const path=route(tracks.find(track=>track.id==='MC'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,cam:1,race:false})
    const rig=vehicle(driver.car,driver.car.color),cabin=cockpit(driver.car,rig.body.userData.bonnet)
    const shape={lower:[.59,.67,-1.03],upper:[.52,1.12,-.43],normal:{x:0,y:.8,z:-.6},sweep:.25}
    driver.windscreenShape=shape
    function frame(speed,lat=0,progress=1510,clock=1){
      const index=Math.round(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      Object.assign(driver,{progress,index,clock,speed,lat,side:0,yaw:point.yaw})
      sound(driver,true)
      return original.sides.map(({glassRain})=>glassRain?{
        volume:original.targets.get(glassRain.gain),tone:original.targets.get(glassRain.cutoff),pan:original.targets.get(glassRain.balance)
      }:null)
    }
    try{
      const stopped=frame(0),fast=frame(55),left=frame(38,-15),right=frame(38,15)
      driver.pitch=.24
      const noseUp=frame(0)
      driver.pitch=-.24
      const noseDown=frame(0)
      driver.pitch=0
      driver.windscreenShape={...shape,normal:{x:0,y:.6,z:-.8}}
      const steep=frame(55),steepAtRest=frame(0)
      driver.windscreenShape=shape
      driver.wiperWet=1
      const soaked=frame(55),inside=frame(55,0,1695)
      driver.settings.cam=0
      const exterior=frame(55),gone=frame(55,0,1510,1.4)
      driver.settings.cam=1
      frame(55,0,1510,1.5)
      driver.settings.wet=false
      const dried=frame(55,0,1510,1.9)
      driver.settings.wet=true
      driver.eyeOffset=cabin.eyeOffset
      driver.wiperBlades=cabin.wiperBlades
      driver.windscreenShape=null
      cabin.updateWipers(driver,true)
      const model=frame(55,0,1510,2),tunnel=frame(55,0,1695,2.05)
      driver.settings.cam=0
      cabin.updateWipers(driver,false)
      const trailing=frame(55,0,1510,2.1)
      driver.settings.cam=1
      driver.seat={lift:3,reach:2}
      const arms=driver.wiperBlades.map((blade,index)=>cabin.root.getObjectByName('wiper-'+index))
      let samples=0,panError=0,firstReverse=null,firstReturn=null
      for(let step=0;step<30;step++){
        driver.clock+=.04
        cabin.updateWipers(driver,true)
        firstReverse??=driver.wiperReverseAt
        firstReturn??=driver.wiperReturnAt
        original.windshield(driver,true)
        if(!driver.wiperPhase)continue
        let sum=0,weights=0
        for(const [index,arm] of arms.entries()){
          const point=arm.localToWorld(new THREE.Vector3(-.356,.008,.0036))
          const range=Math.hypot(point.x,point.y-.03,point.z-.02)
          const weight=driver.wiperBlades[index].length/range
          sum+=weight*point.x/range;weights+=weight
        }
        const pan=original.targets.get(original.wiper.balance)
        panError=Math.max(panError,Math.abs(pan-sum/weights));samples++
      }
      if(!(firstReturn>firstReverse&&firstReverse>2.1))throw Error(`911 wiper times: ${firstReverse} then ${firstReturn}`)
      sound(null,false)
      const pathSG=route(tracks.find(track=>track.id==='SG'))
      const bridge=new Drive(pathSG,sim.car,{...settings,wet:true,cam:1,race:false})
      const crossing=pathSG.track.landmarks[0].entry-68
      let partial=0,difference=0,peakError=0
      for(let step=0;step<=64;step++){
        const progress=crossing-12+step*.375,index=Math.floor(progress/pathSG.step)
        const point=pathSG.get(index),next=pathSG.get(index+1),part=progress/pathSG.step-index
        Object.assign(bridge.road,point)
        Object.assign(bridge,{progress,index,clock:10+step/120,speed:45,side:0,yaw:point.yaw,
          x:point.x+(next.x-point.x)*part,y:point.y+(next.y-point.y)*part,z:point.z+(next.z-point.z)*part})
        cabin.updateWipers(bridge,true)
        const field=bridge.glassRainField
        if(!field||bridge.glassRainClock!==bridge.clock)throw Error('Cockpit did not publish the current rain field')
        if(!(field.mean>0&&field.mean<1))continue
        bridge.glassRainField={mean:1}
        sound(bridge,true)
        const clear=original.sides.map(({glassRain})=>original.targets.get(glassRain.gain))
        bridge.glassRainField=field
        sound(bridge,true)
        const ratios=original.sides.map(({glassRain},channel)=>original.targets.get(glassRain.gain)/clear[channel])
        difference=Math.max(difference,Math.abs(ratios[0]-ratios[1]))
        const combined=ratios[0]*field.leftShare+ratios[1]*(1-field.leftShare)
        peakError=Math.max(peakError,Math.abs(combined-field.mean),Math.abs(ratios[0]-field.leftExposure),Math.abs(ratios[1]-field.rightExposure))
        partial++
      }
      if(bridge.roofPoints?.length!==2||bridge.roofPoints.some(pair=>pair.length!==2||pair[0].along<=pair[1].along))throw Error('Missing 911 roof samples')
      const modelRoof=bridgeRoof(bridge.roofPoints)
      const roofTone=lat=>{
        frame(28,lat,1510,5)
        return original.sides.map(({rain})=>original.targets.get(rain.cutoff))
      }
      modelRoof.left=roofTone(-16)
      modelRoof.right=roofTone(16)
      return {stopped,fast,left,right,steep,steepAtRest,noseUp,noseDown,soaked,inside,exterior,gone,dried,model,tunnel,trailing,samples,panError,partial,difference,peakError,modelRoof}
    }finally{sound(null,false);dispose(cabin.root);cabin.dispose();dispose(rig.root)}
  }
  function roadsterRain(){
    const {vehicle,dispose,cockpit}=window.modules,car=cars.find(entry=>entry.id===39)
    const driver=new Drive(path,car,{...settings,wet:true,cam:1,race:false})
    const rig=vehicle(car,car.color),cabin=cockpit(car,rig.body.userData.bonnet)
    driver.eyeOffset=cabin.eyeOffset
    driver.wiperBlades=cabin.wiperBlades
    function frame(progress,lat){
      const index=Math.round(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      Object.assign(driver,{clock:driver.clock+1/60,index,progress,lat,side:0,speed:33,yaw:point.yaw,x:point.x,y:point.y,z:point.z})
      cabin.updateWipers(driver,true)
      driver.wiperPhase=.24
      sound(driver,true)
      if(!driver.openTop||!original.wiper)throw Error('Missing roadster wiper or open top')
      return original.sides.map(({rain,wind,glassRain})=>({rain:original.targets.get(rain.gain),wind:original.targets.get(wind.gain),
        glass:glassRain?original.targets.get(glassRain.gain):0}))
    }
    try{
      const left=frame(1510,-15),right=frame(1510,15),inside=frame(1695,0)
      for(const [rim,fold] of driver.roofPoints){
        if(!(rim.height>1.12&&fold.height<.9&&fold.along<-.96))throw Error('Roadster samples above the folded top')
      }
      return {left,right,inside}
    }finally{sound(null,false);dispose(cabin.root);cabin.dispose();dispose(rig.root)}
  }
  function fastBridge(){
    const path=route(tracks.find(track=>track.id==='IT'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,cam:1,race:false})
    function frame(progress,clock){
      const index=Math.round(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      Object.assign(driver,{progress,clock,index,speed:100,side:0,lat:0,yaw:point.yaw})
      sound(driver,true)
      return original.sides.map(({rain},channel)=>{
        const patter=1+Math.sin(clock*13.7+channel*3)*.12+Math.sin(clock*29.8+channel)*.068
        return original.targets.get(rain.gain)/patter
      })
    }
    try{
      const open=frame(1605,1),crossing=frame(1617,1.12),repeat=frame(1617,1.12)
      const exit=frame(1629,1.24),clear=frame(1641,1.36)
      const discontinuity=frame(1605,2)
      return [0,1].map(index=>[crossing,repeat,exit,clear,discontinuity].map(values=>values[index]/open[index]))
    }finally{sound(null,false)}
  }
  function bridgeRoof(roofPoints){
    const {rainfallWind,rainShelter}=window.modules,{east,south}=rainfallWind
    const path=route(tracks.find(track=>track.id==='SG'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,cam:1,race:false})
    const crossing=path.track.landmarks[0].entry-68,{base,width,height}=driver.car
    driver.roofPoints=roofPoints
    function frame(progress){
      const index=Math.floor(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      Object.assign(driver,{clock:1,progress,index,speed:0,side:0,yaw:point.yaw,heave:.07,pitch:.02,roll:-.05})
      sound(driver,true)
      return original.sides.map(({rain})=>original.targets.get(rain.gain))
    }
    try{
      const open=frame(crossing-60)
      let peakError=0,windEffect=0,asymmetry=0
      for(let step=0;step<=64;step++){
        const progress=crossing-12+step*.375
        rainfallWind.east=-east;rainfallWind.south=-south
        const reverse=frame(progress)
        rainfallWind.east=east;rainfallWind.south=south
        const normal=frame(progress)
        for(const channel of [0,1]){
          const offset=(channel?1:-1)*width*.38
          const cover=(along,across,level)=>rainShelter(path,progress+along,across,level+.07+along*.02-across*.05)
          const samples=roofPoints?.[channel]
          const shade=samples?samples.reduce((total,point)=>total+cover(point.along,point.across,point.height),0):cover(base*.5,offset,height)+cover(-base*.5,offset,height)
          const exposure=1-shade*.5
          peakError=Math.max(peakError,Math.abs(normal[channel]/open[channel]-exposure))
          windEffect=Math.max(windEffect,Math.abs(normal[channel]-reverse[channel])/open[channel])
        }
        asymmetry=Math.max(asymmetry,Math.abs(normal[0]/open[0]-normal[1]/open[1]))
      }
      return {peakError,windEffect,asymmetry}
    }finally{
      rainfallWind.east=east;rainfallWind.south=south
      sound(null,false)
    }
  }
  function rainTransition(){
    const path=route(tracks.find(track=>track.id==='MC'))
    const driver=new Drive(path,sim.car,{...settings,wet:true,cam:1,race:false})
    function frame(progress,turn=0){
      const index=Math.round(progress/path.step),point=path.get(index)
      Object.assign(driver.road,point)
      Object.assign(driver,{clock:1,progress,index,speed:0,side:0,yaw:point.yaw+turn})
      sound(driver,true)
      return original.sides.map(({rain})=>({volume:original.targets.get(rain.gain),
        tone:original.targets.get(rain.cutoff),pan:original.targets.get(rain.balance)}))
    }
    try{
      return {open:frame(1500),entry:frame(1575),closed:frame(1695),exit:frame(1815),back:frame(1575,Math.PI)}
    }finally{sound(null,false)}
  }
  function wiperReturn(){
    const driver=new Drive(path,sim.car,{...settings,wet:true,cam:1,race:false})
    const emit=original.burst,events=[]
    original.burst=(...args)=>events.push(args)
    Object.assign(driver,{started:true,speed:38,clock:1,wiperWet:1})
    function frame(phase,elapsed){
      Object.assign(driver,{wiperPhase:phase,clock:driver.clock+elapsed})
      original.windshield(driver,true)
      return events.length
    }
    try{
      sound(driver,true)
      const start=frame(.96,0),returned=frame(.008,.09),repeat=frame(.008,0)
      const flip=frame(.505,.365),stale=frame(.13,.514)
      frame(.89,.56)
      const interrupted=frame(.01,1)
      driver.wiperReturnAt=driver.clock+.04;driver.wiperReverseAt=null
      const exact=frame(.01,.05),held=frame(.01,.05)
      driver.wiperReverseAt=driver.clock+.015
      const exactFlip=frame(.56,.025)
      return {start,returned,repeat,flip,stale,interrupted,exact,held,exactFlip,events}
    }finally{original.burst=emit;sound(null,false)}
  }
  function wetCabin(){
    const path=route(tracks.find(track=>track.id==='MC'))
    path.spectatorZones=[[1510,-1],[1695,-1]]
    const driver=new Drive(path,sim.car,{...settings,wet:true,cam:1,race:false})
    const emit=original.burst,events=[]
    original.burst=(...args)=>events.push(args)
    Object.assign(driver,{started:true,speed:39,clock:1,wiperWet:.8})
    function frame(phase,side=0,progress=1510){
      const index=Math.floor(progress/path.step)
      Object.assign(driver,{progress,index,side,wiperPhase:phase,clock:driver.clock+.089})
      sound(driver,true)
      const {wiper,sides}=original,roof=sides[0].spectators?.roof
      return {wiper:wiper?original.targets.get(wiper.gain):0,pan:wiper?original.targets.get(wiper.balance):0,
        roof:roof?original.targets.get(roof.gain):0,opposite:!!sides[1].spectators?.roof}
    }
    try{
      const start=frame(0),sweep=frame(.2,-3),flip=frame(.5,3),back=frame(.62),park=frame(0)
      driver.settings.cam=0
      const exterior=frame(.25),tunnel=frame(.55,0,1695)
      frame(.66,0,1695)
      return {start,sweep,flip,back,park,exterior,tunnel,events,clean:!original.wiper}
    }finally{original.burst=emit;sound(null,false)}
  }
  function dry(){
    wet.dispose();settings.wet=false
    const dryEffects=effects(scene,path,settings)
    dryEffects.update(sim,camera,0);sound(sim,true)
    const result=render()
    dryEffects.dispose()
    return {...result,remaining:scene.children.length}
  }
  window.addEventListener('pagehide',event=>{if(event.isTrusted)hide=event.persisted})
  window.addEventListener('pageshow',event=>{if(event.isTrusted)show=event.persisted})
  document.querySelector('button').onclick=start
  window.race={status,place,dry,passage,gallery,rainMask,brakeMist,slopeRain,passBy,shiftVoice,flatSix,turboVent,brakeAudio,insetWall,soundShadow,crash,rivalCrash,plankSparks,springStops,damagedPanel,impactReflections,batteredAirflow,collisionLayers,scrapeWall,rivalSpray,wetWake,lingeringMist,bankedMist,steeredDrops,partialContact,looseSurfaces,slopeMarks,slide,dryShadows,tyreHeat,wheelResidue,rimPulses,fastMarks,sprayCycle,puddleEntry,wetCabin,mute:()=>sound(sim,false),pause:()=>sound(null,false),resume:()=>{soundOn();sound(sim,true)},audioFrame:()=>sound(sim,true),
    quaySound,baySound,rainTransition,bridgeRoof,fastBridge,roadsterRain,visorRain,paneRain,wiperReturn,
    impact:()=>{sim.impact=0.9;sound(sim,true);sim.impact=0},
    advanceAudio:seconds=>{sim.clock+=seconds;sound(sim,true)},
    pageHide:persisted=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted})),
    pageShow:()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))}
}

async function check(){
  const server=await fixture(),url=`http://127.0.0.1:${server.address().port}`
  let browser
  try{
    browser=await chromium.launch({channel:'msedge',headless:true,ignoreDefaultArgs:['--disable-back-forward-cache'],args:['--enable-unsafe-swiftshader']})
    const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[]
    page.setDefaultTimeout(15000)
    const report=message=>{console.error(message);errors.push(message)}
    page.on('pageerror',error=>report(error.stack||error.message))
    page.on('console',message=>{if(message.type()==='error'||/Shader Error|INVALID_|无法初始化赛车音频/i.test(message.text()))report(message.text())})
    async function audible(){
      await page.waitForFunction(()=>{
        race.audioFrame()
        const value=race.status()
        return value.same&&value.state==='running'&&value.gain>0.4&&value.rms>0.0001&&value.rms<1.5
      })
    }
    async function quiet(){
      await page.waitForFunction(()=>race.status().state==='suspended')
      const status=await page.evaluate(()=>race.status())
      assert.equal(status.bursts,0);assert.equal(status.tunnel,false)
    }
    async function sample(progress,inside){
      const visual=await page.evaluate(station=>race.place(station),progress)
      assert.equal(visual.rain,3072);assert.equal(visual.error,0)
      if(inside){assert.equal(visual.lit,0);assert.equal(visual.splashes,0)}
      else{
        assert.ok(visual.lit>visual.splashes+10,`Missing rain pixels at ${progress} m`)
        assert.ok(visual.splashes>5,`Missing splash pixels at ${progress} m`)
      }
      await page.waitForFunction(tunnel=>race.status().wet.every(gain=>tunnel?gain<0.0001:gain>0.005),inside)
      await audible()
      if(progress===1870){
        assert.ok(await page.evaluate(()=>race.status().tunnel))
        await page.evaluate(()=>{race.advanceAudio(.2);race.advanceAudio(.14)})
      }
      const sound=await page.evaluate(()=>race.status())
      assert.equal(sound.tunnel,inside)
      console.log(`${progress} m: rain pixels ${visual.lit}, splash pixels ${visual.splashes}, RMS ${sound.rms.toFixed(4)}, tunnel ${sound.tunnel}`)
    }
    await page.goto(url)
    if(process.argv.includes('--roof-points')){
      const result=await page.evaluate(async()=>{
        const {cars,vehicle,dispose}=window.modules
        const errors=[]
        let samples=0,formula=0,normals=0
        for(const car of cars){
          const rig=vehicle(car,car.color)
          try{
            const bonnet=rig.body.userData.bonnet,points=bonnet?.roofPoints
            if(car.type==='F'){
              formula++
              if(points)errors.push(car.name+': unexpected roof')
            }else if(points?.length!==2||!bonnet.screenSample){
              errors.push(car.name+': missing roof or windscreen samples')
            }else{
              for(const [index,pair] of points.entries()){
                if(pair.length!==2||pair[0][2]>=pair[1][2])errors.push(car.name+': front/rear ordering')
                for(const [across,height,depth,right,up,back] of pair){
                  if(!Number.isFinite(across+height+depth)||across*(index?1:-1)<=0||
                    Math.abs(across)>car.width*.5||height<=0||height>car.height+.2||Math.abs(depth)>car.length*.5){
                    errors.push(car.name+': sample outside vehicle bounds')
                  }
                  if(car.id!==39){
                    if(!(up>0&&Math.abs(1-Math.hypot(right,up,back))<1e-6))errors.push(car.name+': invalid roof normal')
                    normals++
                  }
                  samples++
                }
              }
            }
          }finally{dispose(rig.root)}
          await new Promise(resolve=>setTimeout(resolve,0))
        }
        return {samples,normals,formula,errors}
      })
      console.log('Vehicle model rain points',result)
      assert.deepEqual(result,{samples:228,normals:224,formula:5,errors:[]})
      assert.deepEqual(errors,[])
      return
    }
    const engines=await page.evaluate(()=>{
      const {Drive,cars,tracks,route}=window.modules
      const path=route(tracks.find(track=>track.id==='IT'))
      const totals={cars:0,samples:0,shifts:0,boosted:0,electric:0,hybrid:0,twoSpeed:0}
      for(const car of cars){
        const sim=new Drive(path,car,{race:true,assist:false,stability:true,wet:false})
        const rival=sim.rivals[0],voice={}
        const electric=rival.energy?.type==='EV'
        if(electric)totals.electric++
        else if(rival.energy)totals.hybrid++
        sim.started=true
        let shifts=0
        for(let step=0;step<1200;step++){
          sim.tick(1/120,{throttle:0,brake:0,steer:0,hand:false})
          if(step%2)continue
          const previous=voice.rev
          const level=window.opponentEngine(voice,rival,sim,!step,1/60)
          if(!Number.isFinite(rival.throttle)||voice.opening!==rival.throttle)throw Error(car.name+' throttle at '+step)
          if(!Number.isFinite(level)||voice.gear!==rival.gear-1||voice.rev!==rival.rev||Math.abs(voice.shiftEnd-sim.clock-rival.shift)>1e-8)throw Error(car.name+' drivetrain at '+step)
          if(step&&Math.abs(voice.heardRev-previous)>1e-8)throw Error(car.name+' propagation at '+step)
          if(sim.setup.turbo&&voice.charger.boost!==rival.boost)throw Error(car.name+' boost at '+step)
          if(sim.setup.gearbox==='mp4'&&voice.charger.turbine!==rival.turbine)throw Error(car.name+' turbine at '+step)
          if(electric){
            if(!Number.isFinite(voice.frontRotation+voice.rearRotation+voice.meshPitch))throw Error(car.name+' axle audio at '+step)
            if(rival.shift>0&&sim.setup.gears.length===2){
              const entering={}
              window.opponentEngine(entering,rival,sim,true,1/60)
              if(Math.abs(entering.rearRotation-voice.rearRotation)>1e-7||entering.frontRotation!==voice.frontRotation)throw Error(car.name+' joined during shift at '+step)
              if(voice.motorRatio>sim.setup.gears[0]&&voice.motorRatio<sim.setup.gears[1])totals.twoSpeed++
            }
          }
          if(rival.shift>0)shifts++
          if(rival.boost>.1)totals.boosted++
          totals.samples++
        }
        if(sim.setup.variator||sim.setup.gears.length===1){
          if(shifts!==0)throw Error(car.name+' unexpected stepped shift')
        }else if(!shifts)throw Error(car.name+' did not shift')
        totals.shifts+=shifts;totals.cars++
      }
      return totals
    })
    assert.ok(engines.cars>=62&&engines.electric>=6&&engines.hybrid>=14&&engines.twoSpeed>0,JSON.stringify(engines))
    assert.ok(engines.boosted>0)
    console.log('Opponent audio',engines)
    if(process.argv.includes('--opponent-engine'))return
    await page.evaluate(prepare);await page.click('button')
    await sample(1510,false)
    await page.waitForFunction(()=>race.status().crowd[0]>0.005&&race.status().crowd[1]===0)
    await sample(1610,true);await sample(1700,true)
    for(const action of ['mute','pause']){
      await page.evaluate(method=>{race.impact();race[method]()},action)
      await quiet();await page.evaluate(()=>race.resume());await audible()
      assert.ok(await page.evaluate(()=>race.status().tunnel))
    }
    await page.evaluate(()=>{race.pause();race.resume()})
    await audible();await page.waitForTimeout(150);await audible()
    await page.evaluate(()=>race.pageHide(true));await quiet()
    await page.evaluate(()=>{race.pageShow();race.resume()});await audible()
    await sample(1780,true);await sample(1870,false)
    const mask=await page.evaluate(()=>race.rainMask())
    assert.ok(mask.hidden>0&&mask.clear>mask.hidden)
    assert.ok(mask.unmasked>0&&mask.masked===0)
    assert.ok(mask.backlit>mask.open&&mask.open>mask.covered&&mask.covered>0)
    assert.ok(mask.openCenter>mask.coveredCenter+1)
    assert.ok(mask.moving>mask.still*1.25)
    assert.ok(mask.clipped>0&&mask.clipped<mask.covered&&mask.outside===0)
    const glow=await page.evaluate(()=>race.brakeMist())
    assert.ok(glow.rear>0&&glow.front===0&&glow.far===0)
    assert.ok(glow.pitched>0)
    assert.ok(glow.limit===0&&glow.beam===glow.restored&&glow.beam>glow.other&&glow.other>glow.dim&&glow.dim>0)
    assert.ok(glow.nearLeft>0&&Math.abs(glow.nearLeft/glow.nearRight-1)<.06)
    assert.ok(glow.water>0&&glow.mud===0)
    assert.ok(glow.litRain>glow.unlitRain&&glow.unlitRain>0)
    assert.ok(glow.rear===glow.repaired&&glow.rear>glow.left&&glow.left>glow.right&&glow.right>0)
    assert.deepEqual(await page.evaluate(()=>race.slopeRain()),[false,true])
    await page.waitForFunction(()=>race.status().crowd[1]>0.005&&race.status().crowd[0]<0.001)
    await page.evaluate(()=>race.place(1870,1))
    await page.waitForFunction(()=>race.status().wall[1]>0.001&&race.status().wall[0]===0)
    await page.evaluate(()=>race.place(1870,-1))
    await page.waitForFunction(()=>race.status().wall[0]>0.001&&race.status().wall[1]<0.001)
    const galleries=await page.evaluate(()=>race.gallery())
    assert.deepEqual(galleries,[true,false,true,true].map(bridge=>({bridge,splashes:!bridge})))
    for(const id of ['SG','US2','AE','CA','JP']){
      const deck=await page.evaluate(id=>race.gallery(id),id)
      assert.ok(deck[0].bridge&&!deck[1].bridge&&deck[1].splashes,`${id} crossing and exit: ${JSON.stringify(deck)}`)
      if(id==='SG'||id==='US2'||id==='JP')assert.equal(deck[0].splashes,false,`${id} bridge did not shelter road`)
    }
    const dry=await page.evaluate(()=>race.dry())
    assert.deepEqual(dry,{rain:0,error:0,lit:0,remaining:0})
    assert.deepEqual(await page.evaluate(()=>race.status().wet),[0,0])
    await page.evaluate(()=>race.passage(1611))
    assert.ok(await page.evaluate(()=>race.status().bridge&&!race.status().tunnel))
    await audible()
    await page.evaluate(()=>race.passage(1696))
    assert.equal(await page.evaluate(()=>race.status().bridge),false)
    assert.deepEqual(errors,[])
    console.log('Monaco tunnel, CN/SG/US2/AE/CA/JP rain cover and Monza passage passed')
    if(process.argv.includes('--galleries'))return
    const pass=await page.evaluate(()=>race.passBy())
    const [approach,depart,left,right,far]=pass.voices
    assert.ok(approach.pitch>left.pitch&&right.pitch>depart.pitch)
    assert.ok(left.pan<-.9&&right.pan>.9&&left.gain>approach.gain&&right.wake>depart.wake)
    assert.ok(far.culled&&Math.abs(pass.onboard-.63)<.001&&pass.trimmed&&pass.empty)
    assert.ok(pass.slope[0]>.025&&pass.slope[1]===0&&pass.slope[2]<-.025)
    console.log(`Passing voice ${approach.pitch.toFixed(1)} to ${depart.pitch.toFixed(1)} Hz, pan ${left.pan.toFixed(2)} to ${right.pan.toFixed(2)}`)
    const shift=await page.evaluate(()=>race.shiftVoice())
    assert.ok(shift.before.gear===0&&shift.cut.gear===1&&shift.after.gear===1&&shift.down.gear===0)
    assert.ok(shift.cut.level<shift.before.level&&shift.cut.level<shift.after.level,JSON.stringify(shift))
    assert.ok(shift.before.pitch>shift.after.pitch&&shift.after.pitch<shift.down.pitch)
    for(const {low,high,blocked,down} of [shift.pdk,shift.classic]){
      assert.ok(low.gear===1&&high.gear===2&&high.pitch<low.pitch&&high.duration>0)
      assert.ok(blocked.gear===2&&!blocked.duration&&!blocked.blip&&down.gear===1&&down.blip)
    }
    assert.ok(shift.pdk.high.duration<shift.classic.high.duration)
    const voices=await page.evaluate(()=>race.flatSix())
    assert.deepEqual(voices.map(voice=>voice.id),[15,33,60,61])
    for(const voice of voices){
      assert.ok(voice.boxer&&voice.angle==='010101'&&voice.boost===0)
      assert.ok(Math.abs(voice.frequency-voice.expected)<.01&&voice.gear===5,JSON.stringify(voice))
      assert.ok(Math.abs(voice.load-voice.expectedLoad)<.0001&&Math.abs(voice.fuelCut-voice.cut)<.0001,JSON.stringify(voice))
      assert.ok(voice.shifted<voice.level&&Math.abs(voice.shifted-voice.expectedGain)<.0001,JSON.stringify(voice))
    }
    if(process.argv.includes('--flat-six'))return
    const vent=await page.evaluate(()=>race.turboVent())
    assert.ok(!vent.empty&&!vent.flat&&vent.road.level>vent.small.level&&vent.road.frequency>vent.small.frequency)
    assert.ok(vent.classic.duration>vent.road.duration)
    const brakes=await page.evaluate(()=>race.brakeAudio())
    assert.ok(brakes.charging.noise===0&&brakes.charging.motor>brakes.left.motor&&brakes.charging.whine<brakes.left.whine)
    assert.ok(brakes.left.pan<0&&brakes.right.pan>0&&brakes.left.pitch<brakes.right.pitch&&brakes.left.noise<brakes.right.noise)
    const walls=await page.evaluate(()=>race.insetWall())
    assert.deepEqual(walls.straight,[0,0]);assert.deepEqual(walls.opposite,[0,0])
    assert.ok(walls.inward[0]>0&&walls.inward[1]===0&&walls.angled[1]>0&&walls.angled[0]===0)
    const shadow=await page.evaluate(()=>race.soundShadow())
    assert.ok(shadow.open.every((value,index)=>value>0&&shadow.wall[index]<value*0.4&&shadow.hill[index]<value*0.4))
    assert.ok(shadow.open[0]>shadow.facing[0]*1.2)
    const plank=await page.evaluate(()=>race.plankSparks())
    assert.ok(plank.hot.count>4&&plank.hot.gain>0&&plank.hot.released)
    assert.ok(!plank.wet.hot&&!plank.wet.rebounds&&plank.wet.gain>0&&plank.wet.released)
    assert.ok(plank.wet.count>0&&plank.wet.count<plank.hot.count*.5&&plank.wet.gain<plank.hot.gain*.5)
    assert.ok(plank.wet.duration<=.1481&&plank.wet.brightness<plank.hot.brightness*.52)
    for(const state of [plank.air,plank.slow,plank.sprung,plank.classic,plank.road])assert.ok(!state.count&&!state.gain)
    for(const wet of [true,false])for(const side of [-1,1]){
      const hit=await page.evaluate(([rain,sign])=>race.crash(rain,sign),[wet,side])
      assert.ok(hit.impact>0.2&&hit.damage>0&&hit.bursts===3&&hit.pans.length===3&&hit.pans.every(pan=>pan*side>0))
      if(wet)assert.ok(hit.sparks.count>0&&!hit.sparks.hot&&!hit.sparks.rebounds&&hit.sparks.duration<=.178&&!hit.outward,JSON.stringify({side,hit}))
      else assert.ok(hit.count>=5&&hit.lateral*side>0.5&&hit.contactError<0.001&&hit.rebounds>0&&!hit.outward)
      assert.ok(hit.expired&&hit.clean)
      const rivals=await page.evaluate(([rain,sign])=>race.rivalCrash(rain,sign),[wet,side])
      assert.ok(rivals.nose>0.1&&rivals.tail>0.1&&rivals.clean&&!rivals.repeated)
      assert.ok(rivals.water.every(sample=>sample.every(value=>wet?value>0:value===0)),JSON.stringify(rivals))
      if(wet){
        assert.ok(rivals.sparks.count>0)
        const deep=await page.evaluate(sign=>race.rivalCrash(true,sign,true,true),side)
        assert.ok(deep.sparks.count>0&&!deep.sparks.hot&&!deep.sparks.rebounds&&deep.sparks.duration<=.178,JSON.stringify(deep))
      }else assert.ok(rivals.count>=10&&rivals.count<=28)
      assert.ok(rivals.paired)
      assert.equal(rivals.hits.length,3)
      assert.deepEqual(rivals.hits.map(([delay])=>Math.round((delay-rivals.hits[0][0])*1000)),[0,7,22])
      assert.ok(rivals.hits.every(([delay,pan])=>delay>0.02&&delay<0.09&&pan*side>0))
      const rub=await page.evaluate(([rain,sign])=>race.scrapeWall(rain,sign,sign<0),[wet,side])
      assert.ok(rub.idle&&rub.gain>0&&rub.pan*side>0&&rub.fading&&rub.released)
      assert.ok(rub.sparks.count>0&&rub.along*side>0&&rub.offset*side>0.65,JSON.stringify(rub))
      const carbon=await page.evaluate(([rain,sign])=>race.scrapeWall(rain,sign,sign<0,true),[wet,side])
      assert.ok(carbon.count>0&&!carbon.sparks.count&&carbon.released,JSON.stringify(carbon))
      if(wet)assert.ok(!rub.sparks.hot&&!rub.sparks.rebounds&&rub.sparks.duration<=.136)
    }
    const spring=await page.evaluate(()=>race.springStops())
    assert.ok(spring.silent&&spring.held===1&&spring.hits.length===2)
    assert.ok(spring.hits[0][4]<0&&spring.hits[1][4]>0&&spring.hits[1][0]<spring.hits[0][0])
    const panel=await page.evaluate(()=>race.damagedPanel())
    assert.ok(panel.quiet&&panel.hits.length===2&&panel.hits.every(hit=>hit[4]>0))
    assert.ok(panel.hits[1][3]>0.02&&panel.hits[1][1]<panel.hits[0][1])
    const bay=await page.evaluate(()=>race.baySound())
    console.log('Singapore Marina Bay audio',bay)
    assert.ok(!bay.outside&&bay.released&&bay.audible===50&&bay.stereo===50&&bay.maximum<.1&&bay.reversal<.0001)
    assert.equal(bay.extension,6)
    const yas=await page.evaluate(()=>race.baySound('AE'))
    console.log('Yas Marina audio',yas)
    assert.ok(!yas.outside&&yas.released&&yas.audible===28&&yas.starboard===28&&yas.maximum<.1&&yas.reversal<.0001)
    const quay=await page.evaluate(()=>race.quaySound())
    assert.ok(!quay.outside&&quay.first.level>0&&quay.first.foam>0)
    assert.ok(quay.raised.level<quay.first.level&&quay.raised.foam<quay.first.foam)
    assert.ok(quay.first.pan<-.4&&quay.reverse.pan>.4&&Math.abs(quay.first.pan+quay.reverse.pan)<.0001)
    assert.ok(quay.cabin.level<quay.first.level*.5&&quay.cabin.frequency<quay.first.frequency)
    assert.ok(Math.abs(quay.later.foam-quay.first.foam)>.00001)
    assert.ok(quay.rainfall.rain>0&&quay.dryAgain.rain===0&&quay.rainfall.level>quay.first.level)
    assert.ok(!quay.first.patter&&quay.rainfall.patter&&quay.dryAgain.patter&&!quay.dried.patter)
    assert.ok(Math.abs(quay.oblique.foamPan-quay.oblique.pan)>.001)
    for(const tone of ['rollTone','frequency','rainTone']){
      assert.ok(quay.approaching[tone]>quay.rainfall[tone]*1.06&&quay.receding[tone]<quay.rainfall[tone]*.94)
      assert.ok(Math.abs(quay.approaching[tone]+quay.receding[tone]-2*quay.rainfall[tone])<.001)
    }
    assert.ok(quay.reversedWind.foam>quay.rainfall.foam&&quay.reversedWind.rain<quay.rainfall.rain)
    for(const channel of ['foamPan','rainPan'])assert.ok(Math.abs(quay.oblique[channel]+quay.opposite[channel])<.0001)
    assert.ok(!quay.silent.level&&!quay.silent.foam&&quay.released&&quay.clean)
    console.log('Monaco quayside audio passed',quay.first,quay.cabin,quay.rainfall)
    const reflections=await page.evaluate(()=>race.impactReflections())
    assert.ok(!reflections.outside&&reflections.echoes.length===2)
    const [port,starboard]=reflections.echoes
    assert.ok(port[4]<0&&starboard[4]>0&&starboard[3]<port[3]&&starboard[1]>port[1])
    assert.equal(reflections.repeated,0)
    assert.equal(reflections.stale,0)
    assert.equal(reflections.resumed.length,2)
    for(const side of [0,1])assert.ok(Math.abs(reflections.echoes[side][3]-reflections.resumed[side][3]-.006)<1e-6)
    const airflow=await page.evaluate(()=>race.batteredAirflow())
    assert.ok(airflow.fast.drag>airflow.behind.drag&&airflow.behind.drag>airflow.slow.drag)
    assert.ok(airflow.fast.whistle>0&&airflow.fast.onlyRight&&airflow.fast.right>airflow.fast.left)
    assert.ok(airflow.behind.right<airflow.fast.right&&airflow.slow.whistle===0&&airflow.clean)
    assert.ok(airflow.disabled.drag===0&&airflow.disabled.whistle===0&&airflow.disabled.right===airflow.disabled.left)
    assert.ok(airflow.turning.left>airflow.turning.right&&airflow.opposite.left<airflow.opposite.right,JSON.stringify(airflow))
    assert.ok(!airflow.turning.whistle&&!airflow.opposite.whistle)
    const intact=await page.evaluate(()=>{
      const random=Math.random
      try{Math.random=()=>.75;return race.rivalCrash(false,1,false)}finally{Math.random=random}
    })
    assert.ok(intact.nose===0&&intact.tail===0&&intact.forward>0&&intact.rearward<0)
    assert.ok(intact.paired&&intact.count===9&&intact.sparks.hot===9&&intact.hits.length===3&&!intact.repeated&&intact.clean)
    const layers=await page.evaluate(()=>race.collisionLayers())
    assert.ok(layers.light.length===2&&layers.front.length===3&&layers.light[0][1]<layers.front[0][1])
    assert.ok(layers.front[2][0]>layers.panel[2][0]&&layers.front[2][5]>layers.panel[2][5])
    assert.ok(layers.front[0][0]>layers.rear[0][0]&&layers.formula[2][0]>layers.classic[2][0])
    assert.ok(layers.formula[1][2]<layers.classic[1][2]&&layers.priority.every(args=>args[4]>0))
    assert.ok(layers.capped===12&&layers.priority.length===3&&layers.throttled===15&&layers.maximum===18&&layers.clean)
    assert.deepEqual(errors,[])
    console.log('Passing, transmissions, brakes, suspension, collision, sparks and damage audio passed')
    if(process.argv.includes('--collisions'))return
    const [shallow,deep,lifted,boiling,farSpray]=await page.evaluate(()=>race.rivalSpray())
    assert.ok(deep.count>shallow.count*2&&shallow.count>0&&lifted.count===0)
    assert.ok(deep.steam===0&&boiling.steam>20&&boiling.count>deep.count)
    assert.ok(farSpray.count>0&&farSpray.count<deep.count&&farSpray.steam===0&&!farSpray.droplets&&deep.droplets>0)
    assert.ok(deep.gain>shallow.gain&&shallow.gain>lifted.gain)
    const wake=await page.evaluate(()=>race.wetWake())
    const cloud=await page.evaluate(()=>race.lingeringMist())
    assert.ok(cloud.active[0]>cloud.active[1]&&cloud.residual[0]>cloud.dry[0])
    assert.ok(Math.abs(cloud.dry[0]-cloud.dry[1])<1e-6)
    const banked=await page.evaluate(()=>race.bankedMist())
    assert.ok(banked.high>banked.fast&&banked.fast>banked.low&&banked.fast>banked.slow&&banked.slow>0)
    const steering=await page.evaluate(()=>race.steeredDrops())
    assert.ok(steering[0].forward>steering[1].forward&&steering[1].forward>steering[2].forward&&steering[0].forward<0)
    for(const key of ['drops','lift','outward'])assert.ok(steering[3][key]>steering[1][key])
    for(const key of ['drops','lift','outward'])assert.ok(steering[4][key]>steering[1][key])
    assert.deepEqual(wake.clean,wake.behind)
    assert.deepEqual(wake.clean,wake.distant)
    for(const index of [0,1]){
      const near=index?wake.right[index]:wake.left[index],far=index?wake.left[index]:wake.right[index]
      assert.ok(near.rain>far.rain&&near.rain>wake.clean[index].rain)
      assert.ok(near.wind<wake.clean[index].wind&&near.cutoff<wake.clean[index].cutoff)
    }
    const contact=await page.evaluate(()=>race.partialContact())
    for(const street of [contact.streetEdge,contact.street])assert.equal(street.count+street.outer+street.kerb,0)
    assert.ok(contact.street.road>contact.clear.road&&contact.street.road<contact.grass.road)
    assert.ok(Math.abs(contact.streetEdge.road-(contact.clear.road+contact.street.road)*.5)<1e-6)
    assert.ok(contact.edge.count>0&&contact.edge.count<contact.grass.count)
    assert.equal(contact.edge.outer,contact.edge.count)
    for(const split of contact.split)assert.ok(split.drops&&split.clouds&&split.mud&&!split.misplaced)
    assert.ok(contact.edge.road>contact.clear.road&&contact.edge.road<contact.grass.road)
    assert.ok(contact.inner.kerb>0&&contact.inner.kerb<contact.kerb.kerb&&contact.inner.count<contact.kerb.count)
    const [gravel,grass]=await page.evaluate(()=>race.looseSurfaces())
    assert.ok(gravel.count>grass.count*1.5&&gravel.frequency>grass.frequency&&grass.interpolated>25&&gravel.interpolated>50)
    assert.ok(gravel.bounces===gravel.count&&grass.bounces===0)
    assert.ok(gravel.clouds>grass.clouds&&gravel.duration>grass.duration&&gravel.shade>grass.shade)
    const marks=await page.evaluate(()=>race.slopeMarks())
    assert.ok(marks.drops>30&&marks.percentile<0.012)
    console.log(`Spa: ${marks.drops} droplet landings, 95th percentile error ${(marks.percentile*1000).toFixed(3)} mm`)
    console.log(`Spa: ${marks.checked} tread edges, maximum error ${(marks.largest*1000).toFixed(3)} mm`)
    assert.ok(marks.checked===864&&marks.largest<0.001)
    const slide=await page.evaluate(()=>race.slide())
    const shade=await page.evaluate(()=>race.dryShadows())
    console.log('Monaco dry smoke and spark brightness',shade)
    assert.ok(shade.open>shade.tunnel&&shade.tunnel>0&&shade.spark>0&&Math.abs(shade.inside/shade.spark-1)<.1)
    assert.equal(shade.interior,0)
    assert.equal(slide.areas.length,36)
    assert.ok(slide.smoke>=20&&slide.gain>0.2)
    for(const [index,area] of slide.areas.entries()){
      const expected=slide.footprints[Math.floor(index/9)]
      assert.ok(expected>0&&Math.abs(area/expected-1)<.01,`Sideways tyre imprint ${index}: ${area} m², expected ${expected} m²`)
    }
    const tyres=await page.evaluate(()=>race.tyreHeat())
    const residue=await page.evaluate(()=>race.wheelResidue())
    assert.ok(!residue.static.count&&!residue.static.marks&&!residue.air.count&&!residue.air.left&&!residue.air.marks)
    assert.ok(residue.spin.marks>=6&&residue.spin.marks<=18&&!residue.wet.marks)
    assert.ok(residue.spin.count>12&&residue.spin.left>0&&!residue.spin.right)
    assert.ok(residue.mud.road>residue.roll.road&&residue.mud.dirt>.8&&residue.mud.marks>0&&!residue.roll.marks)
    assert.ok(residue.wet.spray>0&&residue.wet.count>0&&residue.spin.spray===0)
    assert.ok(residue.over.travel>residue.mud.travel&&residue.locked.travel===0&&residue.reverse.travel<0)
    assert.ok(residue.port.intensity>0&&residue.starboard.intensity<0)
    assert.ok(residue.port.grooves<0&&residue.starboard.grooves>0)
    assert.ok(residue.spot.flat>.7&&!residue.mud.flat&&residue.stop.phase===0)
    assert.ok(Math.abs(residue.spot.phase+Math.PI*residue.spot.travel)<.00001)
    assert.ok(Math.abs(residue.paintLeft.from-.5)<.0001&&residue.paintLeft.to===1)
    assert.ok(Math.abs(residue.paintRight.to-.5)<.0001&&residue.paintRight.from===0)
    const rims=await page.evaluate(()=>race.rimPulses())
    assert.ok(rims.fast.pitch===rims.slow.pitch*2&&rims.fast.pan>0&&rims.fast.gain>rims.lift.gain)
    assert.ok(!rims.air.gain&&!rims.locked.gain&&!rims.off.gain&&rims.clean)
    assert.ok(rims.flat.gain>rims.flat.grass&&rims.flat.grass>0&&rims.flat.pitch===rims.fast.pitch)
    assert.ok(!rims.flat.air&&!rims.flat.off)
    assert.ok(tyres.hot.particles>tyres.cold.particles&&tyres.hot.alpha>tyres.cold.alpha)
    assert.ok(tyres.lock.screech<tyres.hot.screech&&tyres.lock.scrub>tyres.hot.scrub&&tyres.hot.scrub>tyres.cold.scrub)
    assert.ok(tyres.lock.pitch<tyres.hot.pitch&&tyres.hot.pitch<tyres.cold.pitch)
    assert.ok(tyres.lock.travel===0&&tyres.hot.travel>0&&tyres.slick.grooves===0&&tyres.hot.grooves>tyres.lock.grooves)
    for(const key of ['road','scrub','alpha'])assert.ok(tyres.red[key]>tyres.blue[key]&&tyres.blue[key]>tyres.hot[key])
    const fast=await page.evaluate(()=>race.fastMarks())
    assert.ok(fast.segments>=24&&fast.afterJump===0&&fast.afterReset===fast.segments&&fast.maximum<1.8)
    const buffers=await page.evaluate(()=>race.sprayCycle())
    const entry=await page.evaluate(()=>race.puddleEntry())
    assert.deepEqual(entry.map(event=>Math.sign(event[4])),[-1,-1,1,1,-1,-1,-1])
    assert.ok(entry[0][0]>entry[1][0]&&entry[2][0]>entry[3][0]&&entry[2][3]===entry[3][3])
    assert.ok(entry[4][1]>entry[0][1]&&entry[4][2]>entry[0][2])
    assert.ok(entry[6][1]>entry[5][1]&&entry[6][2]>entry[5][2])
    const singleSeaters=await page.evaluate(()=>race.visorRain())
    assert.ok(singleSeaters.length>=5)
    for(const {slow,fast,left,right,closed,outside} of singleSeaters){
      assert.ok(slow[0].pan<0&&slow[1].pan>0)
      assert.ok(left[0].volume>right[0].volume&&left[1].volume<right[1].volume)
      for(const index of [0,1]){
        assert.ok(fast[index].tone>slow[index].tone&&fast[index].volume>slow[index].volume)
        assert.ok(!closed[index].volume&&outside[index].tone>fast[index].tone)
      }
    }
    console.log('Open cockpit rain',singleSeaters.length,singleSeaters[0].slow[0],singleSeaters[0].fast[0])
    const pane=await page.evaluate(()=>race.paneRain())
    assert.ok(pane.fast[0].pan<0&&pane.fast[1].pan>0)
    assert.ok(pane.left[0].volume>pane.right[0].volume&&pane.left[1].volume<pane.right[1].volume)
    for(const index of [0,1]){
      assert.ok(pane.stopped[index].volume>0&&pane.fast[index].tone>pane.stopped[index].tone)
      assert.ok(pane.steep[index].volume>pane.fast[index].volume&&pane.steepAtRest[index].volume<pane.stopped[index].volume)
      assert.ok(pane.noseUp[index].tone>pane.stopped[index].tone&&pane.noseDown[index].tone<pane.stopped[index].tone)
      assert.ok(pane.soaked[index].volume<pane.fast[index].volume&&pane.soaked[index].tone<pane.fast[index].tone)
      assert.ok(!pane.inside[index].volume&&!pane.exterior[index].volume&&!pane.gone[index]&&!pane.dried[index])
      assert.ok(pane.model[index]?.volume>0&&pane.model[index].tone>1900&&Math.abs(pane.model[index].pan)<=.92)
      assert.ok(!pane.tunnel[index].volume&&!pane.trailing[index].volume)
    }
    assert.ok(pane.model[0].pan<pane.model[1].pan)
    assert.ok(pane.samples>15&&pane.panError<1e-6,`911 wiper: ${pane.samples} positions, max panning error ${pane.panError}`)
    console.log('911 cabin rain',pane.model,'wiper',pane.samples,pane.panError)
    console.log('SG bridge windshield exposure',pane.partial,pane.difference,pane.peakError)
    assert.ok(pane.partial>=4&&pane.difference>.004&&pane.peakError<1e-6)
    console.log('Windscreen impact rain',pane.stopped[0],pane.fast[0],pane.steep[0])
    const roof=await page.evaluate(()=>race.bridgeRoof())
    console.log('Singapore bridge roof',roof)
    assert.ok(roof.peakError<1e-6&&roof.windEffect>.05&&roof.asymmetry>.01)
    console.log('911 bridge roof',pane.modelRoof)
    assert.ok(pane.modelRoof.peakError<1e-6&&pane.modelRoof.windEffect>.05&&pane.modelRoof.asymmetry>.01)
    assert.ok(pane.modelRoof.left[0]>pane.modelRoof.right[0]&&pane.modelRoof.left[1]<pane.modelRoof.right[1])
    const roadster=await page.evaluate(()=>race.roadsterRain())
    for(const signal of ['wind','rain']){
      assert.ok(roadster.left[0][signal]>roadster.right[0][signal])
      assert.ok(roadster.left[1][signal]<roadster.right[1][signal])
    }
    assert.ok(roadster.left.every(side=>side.glass>0)&&roadster.inside.every(side=>!side.glass&&!side.rain))
    console.log('MX-5 open-top rain and wind',roadster.left)
    const crossing=await page.evaluate(()=>race.fastBridge())
    console.log('Monza bridge rain at 100 m/s',crossing)
    for(const [ratio,repeated,exit,clear,discontinuity] of crossing){
      assert.ok(ratio>.45&&ratio<.87&&repeated===ratio)
      assert.ok(exit>.99&&exit<=1.000001)
      assert.ok(Math.abs(clear-1)<1e-6&&Math.abs(discontinuity-1)<1e-6)
    }
    const transition=await page.evaluate(()=>race.rainTransition())
    for(const index of [0,1]){
      const {open,entry,closed,exit,back}=transition
      assert.ok(open[index].volume>entry[index].volume&&entry[index].volume>0&&!closed[index].volume)
      assert.ok(entry[index].tone<open[index].tone&&exit[index].tone>open[index].tone)
      assert.ok(Math.abs(entry[index].pan)<Math.abs(open[index].pan)&&Math.abs(exit[index].pan)>Math.abs(open[index].pan))
      const reversedTone=2*open[index].tone-entry[1-index].tone
      assert.ok(Math.abs(back[index].tone-reversedTone)<1e-5,`Reversed at the same portal: ${back[index].tone}, expected ${reversedTone}`)
    }
    console.log('Monaco roof rain transition',transition.entry[0],transition.exit[0])
    const returnCycle=await page.evaluate(()=>race.wiperReturn())
    const {start,returned,repeat,flip,stale,interrupted}=returnCycle
    assert.deepEqual([start,returned,repeat,flip,stale,interrupted],[0,1,1,2,2,2])
    assert.deepEqual([returnCycle.exact,returnCycle.held,returnCycle.exactFlip],[3,3,4])
    assert.deepEqual(returnCycle.events.map(event=>Math.sign(event[4])),[-1,1,-1,1])
    const cabin=await page.evaluate(()=>race.wetCabin())
    assert.ok(cabin.start.roof>0&&!cabin.start.opposite&&cabin.sweep.roof>cabin.flip.roof&&cabin.tunnel.roof===0)
    assert.ok(cabin.sweep.wiper>cabin.flip.wiper&&cabin.sweep.pan<0&&cabin.back.pan>0)
    assert.ok(!cabin.park.wiper&&!cabin.exterior.wiper&&cabin.clean)
    assert.deepEqual(cabin.events.map(event=>Math.sign(event[4])),[1,-1])
    assert.deepEqual(buffers,{airborne:true,quiet:true,right:true,instances:288,indices:6144,rain:1024,finite:true,ranges:true,frozen:true,expired:true,resumed:true,reset:true,disposed:true})
    await page.evaluate(()=>race.resume());await audible()
    await page.goto(url+'/leave');await page.goBack({waitUntil:'commit'})
    await page.waitForFunction(()=>window.modules&&document.readyState==='complete')
    const restored=await page.evaluate(()=>!!window.race?.status().hide&&race.status().show)
    if(restored){
      await quiet();await page.evaluate(()=>race.resume());await audible()
      console.log('Native BFCache restoration passed')
    }else{
      console.log('Edge reloaded on Back. Persisted pagehide/pageshow tested with synthetic events only.')
      await page.waitForFunction(()=>window.modules);await page.evaluate(prepare);await page.click('button');await audible()
    }
    await page.evaluate(()=>race.pageHide(false))
    await page.waitForFunction(()=>race.status().state==='closed')
    assert.equal(await page.evaluate(()=>race.status().same),false)
    assert.deepEqual(errors,[])
    console.log('Wet and dry GPU rendering, Web Audio output, mute, pause and teardown passed')
  }finally{await browser?.close();server.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
