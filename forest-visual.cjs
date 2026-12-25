const {chromium}=require('playwright-core')
const visualEntry=require('./qa/visual-entry.cjs')
const previewPath=require('./qa/preview-path.cjs')
const assert=require('node:assert/strict')
async function capture(page,spec,mobile){
  const [track,distance,pan='0',weather,vehicle='34']=spec.split('-')
  const info=await page.evaluate(data=>window.inspection(...data),[track,Number(distance),Number(pan),weather==='wet',Number(vehicle)])
  await page.screenshot({path:previewPath('wood-'+spec+(mobile?'-mobile':'')),quality:94})
  assert.ok(info)
  if(pan==='48'&&track==='JP')assert.ok(info.spectatorRows>0&&info.spectatorDepth>.45,JSON.stringify(info))
  if(info.mirrors)assert.equal(info.mapOverlap,0,JSON.stringify(info))
  if(weather==='wet'){
    assert.equal(info.rainSky.width,2048)
    if(process.argv.includes('--byte'))assert.ok(info.rainSky.filtered)
    assert.ok(info.rainSky.contrast>25&&info.rainSky.seam<14,JSON.stringify(info.rainSky))
  }
  if(pan==='8')assert.ok(info.contrast>60&&info.changed>.12,JSON.stringify(info))
  if(pan==='13')assert.ok(info.reflectedPixels>40,JSON.stringify(info))
  if(track==='IT'){
    assert.equal(info.showGrid,pan!=='15')
    assert.equal(info.gridSamples,pan==='15'?0:96)
    assert.equal(info.launchSamples,pan==='15'?0:48)
    assert.equal(info.tyreSamples,pan==='15'?0:48)
    assert.ok(info.gridWearContrast>180)
    assert.ok(info.aggregateContrast>160)
    if(pan==='17')assert.ok(info.aggregatePixels>(weather?.025:.08),JSON.stringify(info))
    if(pan==='18')assert.ok(info.wheelChanges.every(count=>count>15),JSON.stringify(info))
  }
  if(track==='US9'){
    assert.equal(info.landmarkOaks,3)
    assert.equal(info.raineyOaks,28)
    assert.equal(info.tenthOak,1)
    assert.equal(info.crestOaks,55)
    assert.equal(info.infieldOaks,48)
    assert.equal(info.eleventhOaks,48)
    assert.equal(info.fifthOaks,92)
    assert.equal(info.sixthOaks,83)
    assert.equal(info.rahalOaks,32)
    assert.ok(info.seam<.001,JSON.stringify(info))
    assert.ok(info.trimmed>0,JSON.stringify(info))
  }
  if(track==='US5'||track==='US9'){
    assert.ok(info.trees>50,JSON.stringify(info))
    assert.ok(info.minGap>=-.001,JSON.stringify(info))
  }
  console.log(spec,info)
}
async function withDeadline(page,spec,operation){
  let timer,fail
  const failure=new Promise((resolve,reject)=>{
    fail=reject
    timer=setTimeout(()=>reject(new Error('No result after 90 seconds')),90000)
  })
  const crash=()=>fail(new Error('Renderer crashed'))
  const consoleError=message=>{if(message.type()==='error')fail(new Error(message.text().slice(0,1000)))}
  page.on('pageerror',fail).on('crash',crash).on('console',consoleError)
  try{await Promise.race([operation(),failure])}
  catch(error){throw new Error(spec+': '+error.message,{cause:error})}
  finally{
    clearTimeout(timer)
    page.off('pageerror',fail).off('crash',crash).off('console',consoleError)
  }
}
async function run(){
  const entry=`
  import {environmentSource} from './graphics-recovery.js'
  import {gridPosition as startingSlot} from './grid-position.js'
  import {corkscrewOaks,crestOaks,infieldOaks,fifthOaks,sixthOaks,rahalOaks,raineyOaks,tenthOak,eleventhOaks,woodlandClearance} from './woodland.js'
  window.inspection=async(location,distance,pan,wet,vehicle)=>{
    renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
      const details=[vertex,fragment].map(shader=>{
        const source=gl.getShaderSource(shader)
        const flags=source.match(/^#define [A-Z_0-9]+/gm)??[]
        return [gl.getShaderInfoLog(shader),source.length,flags.join(' ')].join(' ')
      })
      console.error(['WebGL link failed',gl.getProgramInfoLog(program),...details].join('\\n'))
    }
    if(photographing)photoMode(false)
    if(sim)garage()
    showCar(vehicle);showTrack(tracks.findIndex(item=>item.id===location));Object.assign(settings,{cam:pan===3?1:0,line:false,sound:false,wet,quality:2,race:false,grid:pan!==15});resize()
    try{
      await startVisualRace()
      sim.index=Math.round(distance/sim.path.step);sim.totalIndex=sim.index;sim.progress=distance;sim.reset(true);sim.started=true;cameraYaw=sim.yaw;paused=true
      if(pan===12){
        sim.speed=44;sim.gear=4;settings.cam=1;settings.measured=false
      }
      if(pan===11){
        const point=sim.path.get(sim.index),side=point.kerbMask&1?-1:1
        const lateral=side*(point.width-.21)
        sim.x=point.x+lateral*point.rx;sim.z=point.z+lateral*point.rz;sim.y=point.y-lateral*point.bank
        sim.side=lateral
        sim.yaw=cameraYaw=point.yaw
      }
      if(pan===6||pan===7||pan===14){
        const point=sim.path.get(sim.index),side=pan===7?-1:1
        const inset=side>0?point.railInsetRight:point.railInsetLeft
        const lateral=side*(point.width+5.52-(inset??0)-car.length/2-.18)
        sim.x=point.x+lateral*point.rx;sim.z=point.z+lateral*point.rz;sim.y=point.y-lateral*point.bank
        sim.yaw=cameraYaw=pan===14?point.yaw:point.yaw-side*Math.PI/2
        if(pan===14)sim.side=lateral
        settings.cam=pan===6?0:2
        chaseBack=Infinity
      }
      let platformBase,platformAim
      if(pan===46){
        platformBase=new T.Matrix4()
        scene.getObjectByName('media-platform').getMatrixAt(0,platformBase)
        platformAim=new T.Vector3(0,1.46,0).applyMatrix4(platformBase)
        let nearest=Infinity
        sim.path.points.forEach((road,index)=>{
          const gap=platformAim.distanceToSquared(road)
          if(gap<nearest){nearest=gap;sim.index=index}
        })
        sim.totalIndex=sim.index;sim.progress=sim.index*sim.path.step;sim.reset(true);sim.started=true;cameraYaw=sim.yaw;sim.clock=.04
      }
      if(pan===45){sim.clock=0;sim.speed=28}
      if(pan===54){sim.clock=.02;sim.impact=.75}
      let towerBase,towerAim
      if(pan===48){
        towerBase=new T.Matrix4()
        scene.getObjectByName('media-tower').getMatrixAt(0,towerBase)
        towerAim=new T.Vector3(0,3.73,0).applyMatrix4(towerBase)
        let nearest=Infinity
        sim.path.points.forEach((road,index)=>{
          const gap=towerAim.distanceToSquared(road)
          if(gap<nearest){nearest=gap;sim.index=index}
        })
        sim.totalIndex=sim.index;sim.progress=sim.index*sim.path.step;sim.reset(true);sim.started=true;cameraYaw=sim.yaw;sim.clock=.04
      }
      drawRace(.016)
      if(pan===45){
        const name=location==='JP'?'suzuka-corner-board':'silverstone-corner-board'
        const signs=scene.getObjectByName(name),base=new T.Matrix4(),focus=new T.Vector3()
        let slot,nearest=Infinity
        for(let index=0;index<signs.count;index++){
          signs.getMatrixAt(index,base);focus.setFromMatrixPosition(base)
          const range=Math.hypot(focus.x-sim.x,focus.z-sim.z)
          if(range<nearest){nearest=range;slot=index}
        }
        signs.getMatrixAt(slot,base);focus.setFromMatrixPosition(base)
        const point=sim.path.get(sim.index)
        sim.x=focus.x-point.rz*car.length*.498;sim.z=focus.z+point.rx*car.length*.498;sim.y=focus.y
        sim.side=(sim.x-point.x)*point.rx+(sim.z-point.z)*point.rz
        sim.clock=.032;scene.userData.update(sim);drawRace(.016)
        signs.getMatrixAt(slot,base)
        if(base.elements[5]>.94)throw Error('Corner board did not tilt after contact')
        view.position.set(focus.x+point.rx*5.1-point.rz*4.3,focus.y+2.35,focus.z+point.rz*5.1+point.rx*4.3)
        focus.y+=.8;view.lookAt(focus);renderer.render(scene,view)
      }
      if(platformBase){
        if(!scene.getObjectByName('media-footings')?.visible||!scene.getObjectByName('media-photographers')?.visible)throw Error('Missing photography platform hardware or photographer')
        view.position.set(-2.7,2.31,2.56).applyMatrix4(platformBase)
        view.lookAt(platformAim);renderer.render(scene,view)
      }
      if(pan===54){
        const pool=scene.getObjectByName('rescue-light-pool')
        if(!pool?.visible||!scene.getObjectByName('rescue-light-glow')?.visible)throw Error('Missing active rescue light or wet platform reflection')
        const station=new T.Matrix4();pool.getMatrixAt(0,station)
        const eye=new T.Vector3(0,.74,1.26).applyMatrix4(station)
        view.position.set(-3,3.25,6.01).applyMatrix4(station);view.lookAt(eye);renderer.render(scene,view)
      }
      if(towerBase){
        view.position.set(6.18,6.68,-7.65).applyMatrix4(towerBase)
        view.lookAt(towerAim);renderer.render(scene,view)
      }
      const shadow=scene.userData.sun.shadow
      if(shadow.camera.zoom!==1||!shadow.map)throw Error('Missing driving shadow map')
      if(pan===12){
        const tilt=reducedMotion?.matches?0:driverPitch(sim,rig.root.rotation.x)
        const expected=seat.tilt*Math.PI/180+tilt
        const exterior=view.quaternion.clone().premultiply(rig.root.quaternion.clone().invert())
        const eyePitch=new T.Euler().setFromQuaternion(exterior).x-Math.atan2(.22-car.height*.801,32-.24)
        if(!Number.isFinite(tilt)||Math.abs(cabinView.rotation.x-expected)>1e-8||Math.abs(eyePitch-expected)>1e-8)throw Error('Cabin pitch mismatch '+JSON.stringify({expected,eyePitch,inside:cabinView.rotation.x}))
        console.log('Driving gaze in degrees',tilt*180/Math.PI)
      }
      if(pan===6||pan===7){
        if(chaseBack>car.length/2||chaseBack<1.1)throw Error('Chase camera outside barrier '+chaseBack)
        view.updateMatrixWorld()
        for(const lateral of [-1,1])for(const longitudinal of [-1,1])for(const height of [0,car.height]){
          const corner=new T.Vector3(lateral*car.width/2,height,longitudinal*car.length/2)
          const projected=rig.root.localToWorld(corner).project(view)
          if(Math.abs(projected.x)>.98||Math.abs(projected.y)>.98||projected.z>=1)throw Error('Vehicle out of frame '+JSON.stringify(projected))
        }
      }
      if([14,24,35,55].includes(pan)){
        const raceMap=shadow.map
        photoMode(true);get('photoLens').value=String(pan===14?55:pan);angle=pan===14?Math.PI/2:-2.33;drawPhoto()
        if(shadow.camera.zoom!==3||shadow.map!==raceMap)throw Error('Photo shadow map scale or allocation changed')
        if(pan===14){
          const point=sim.path.get(sim.index)
          const side=(view.position.x-point.x)*point.rx+(view.position.z-point.z)*point.rz
          if(side>point.width+5.52-(point.railInsetRight??0)-.5)throw Error('Photo camera inside rail')
          if(location==='MC'&&distance===1695&&view.position.y>point.y+7.5)throw Error('Photo camera above tunnel')
        }
        const local=rig.root.worldToLocal(view.position.clone())
        if(local.y<=car.height*.47)throw Error('Photo camera below road plane')
        get('photo').hidden=true
      }
      if(pan===1||pan===2){
        const point=sim.path.get(sim.index),side=pan===2?-1:1,position=pan===2?10:13,aim=pan===2?16:24,reach=pan===2?3:9
        view.position.set(point.x+side*point.rx*position,point.y+3.8,point.z+side*point.rz*position)
        view.lookAt(point.x+side*point.rx*aim+point.rz*reach,point.y+3.9,point.z+side*point.rz*aim-point.rx*reach)
        renderer.render(scene,view)
      }
      if(location==='BE'&&(pan===30||pan===31)){
        const seats=[]
        scene.traverse(mesh=>{if(mesh.geometry?.name==='raidillon-seat'&&mesh.visible)seats.push(mesh)})
        if(!seats.length)throw Error('Missing Raidillon seats')
        const matrix=new T.Matrix4()
        seats[0].getMatrixAt(0,matrix)
        const point=(across,up,along)=>new T.Vector3(across,up,along).applyMatrix4(matrix)
        view.position.copy(pan===31?point(-4,2.4,1):point(-6,4,-9))
        view.lookAt(pan===31?point(.37,1.21,5):point(3.4,2.7,2))
        get('hud').hidden=true
        if(reflections)reflections.render(scene,view,sim.clock,sim.progress,sim.speed,sim)
        else renderer.render(scene,view)
      }
      if(location==='BE'&&pan>=26&&pan<=29){
        if(pan<=27){
          const portal=scene.getObjectByName(pan===26?'eau-rouge-portal--1':'eau-rouge-portal-1')
          const position=portal.geometry.attributes.position
          const point=index=>new T.Vector3().fromBufferAttribute(position,index)
          const end=portal.geometry.attributes.uv?352:160
          const arch=point(0).lerp(point(end+1),.5),rear=point(3).lerp(point(end+2),.5)
          view.position.copy(arch).addScaledVector(arch.clone().sub(rear).normalize(),13)
          view.position.y+=2.2
          view.lookAt(arch.x,arch.y+.72,arch.z)
        }else{
          const house=scene.getObjectByName('eau-rouge-chalet'),transform=new T.Matrix4()
          house.getMatrixAt(0,transform)
          const point=(east,up,south)=>new T.Vector3(east/7.76,(up-1.83)/8.31,south/11.6).applyMatrix4(transform)
          view.position.copy(pan===28?point(11,4.8,18):point(1,1.6,14))
          view.lookAt(pan===28?point(1.2,4.4,2):point(0,1,5.84))
        }
        get('hud').hidden=true
        if(reflections)reflections.render(scene,view,sim.clock,sim.progress,sim.speed,sim)
        else renderer.render(scene,view)
      }
      if(pan===9){
        const point=sim.path.get(sim.index),edge=point.width+5.52-(point.railInsetLeft??0)
        const focus=point.y+edge*point.bank
        view.position.set(point.x-point.rx*(edge-2.3),focus+.72,point.z-point.rz*(edge-2.3))
        view.lookAt(point.x-point.rx*edge+point.rz*1.42,focus+.62,point.z-point.rz*edge-point.rx*1.42)
        renderer.render(scene,view)
      }
      function drawGridView(){
        if(reflections)reflections.render(scene,view,sim.clock,sim.progress,sim.speed,sim)
        else renderer.render(scene,view)
      }
      if(pan===19){
        const point=sim.path.get(sim.index),edge=point.width+4.6
        const target=new T.Vector3(point.x+point.rx*edge,point.y-point.bank*edge,point.z+point.rz*edge)
        view.position.copy(target).add(new T.Vector3(-point.rz*7,7.2,point.rx*7))
        view.lookAt(target)
        rig.root.visible=false;get('hud').hidden=true
        drawGridView()
      }
      if(pan===18){
        const point=sim.path.get(0)
        view.position.set(point.x,point.y+2.1,point.z)
        view.up.set(point.rz,0,-point.rx)
        view.lookAt(point.x,point.y,point.z)
        rig.root.visible=false
        drawGridView()
        view.up.set(0,1,0)
      }
      if(pan===16||pan===17){
        const point=sim.path.get(sim.index)
        const side=pan===17?2.83:2,along=pan===17?.6:1.4
        view.position.set(point.x+point.rx*side,point.y+(pan===17?.92:4.8),point.z+point.rz*side)
        view.lookAt(point.x+point.rx*side+point.rz*along,point.y,point.z+point.rz*side-point.rx*along)
        rig.root.visible=false
        drawGridView()
      }
      const stats={...renderer.info.render}
      if(towerBase){
        stats.spectatorRows=0;stats.spectatorDepth=Infinity
        const matrix=new T.Matrix4(),position=new T.Vector3()
        scene.traverseVisible(mesh=>{
          const geometry=mesh.geometry
          if(geometry?.name!=='terrace-spectators')return
          geometry.computeBoundingBox()
          for(let index=0;index<mesh.count;index++){
            mesh.getMatrixAt(index,matrix)
            if(position.setFromMatrixPosition(matrix).distanceTo(view.position)>20)continue
            stats.spectatorRows++
            stats.spectatorDepth=Math.min(stats.spectatorDepth,geometry.boundingBox.max.z-geometry.boundingBox.min.z)
          }
        })
      }
      if(pan===16||pan===17){
        const probe=document.createElement('canvas')
        probe.width=96;probe.height=54
        const context=probe.getContext('2d')
        context.drawImage(renderer.domElement,0,0,probe.width,probe.height)
        const pixels=context.getImageData(0,0,probe.width,probe.height).data
        const luminance=Array.from({length:pixels.length/4},(_,index)=>pixels[index*4+1]).sort((first,second)=>first-second)
        stats.roadMedian=luminance[luminance.length/2]
        stats.paintContrast=luminance[Math.floor(luminance.length*.99)]-stats.roadMedian
        if(stats.roadMedian<8||stats.roadMedian>150||stats.paintContrast<15)throw Error('Invalid grid exposure '+JSON.stringify(stats))
      }
      if(location==='IT'){
        const road=scene.children.find(mesh=>mesh.material?.customProgramCacheKey?.().startsWith('grooves-'))
        const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader}
        road.material.onBeforeCompile(shader)
        stats.showGrid=shader.fragmentShader.includes('gridLaunch[slot]')
        if(!shader.fragmentShader.includes('textureGrad(finishGrid'))throw Error('Missing start line')
        const slots=shader.uniforms.gridSlots?.value??[],wear=shader.uniforms.gridWear.value,pigment=wear.image.data
        if(!stats.showGrid&&(shader.uniforms.gridSlots||shader.uniforms.gridLaunch||/gridSlots|gridLaunch|gridCoverage/.test(shader.fragmentShader)))throw Error('Inactive grid still present')
        if(wear.format!==T.RGFormat)throw Error('Missing aggregate channel')
        let low=255,high=0,dark=255,light=0
        for(let index=0;index<pigment.length;index+=2){
          low=Math.min(low,pigment[index]);high=Math.max(high,pigment[index])
          dark=Math.min(dark,pigment[index+1]);light=Math.max(light,pigment[index+1])
        }
        stats.gridWearContrast=high-low
        stats.aggregateContrast=light-dark
        if(pan===17||pan===18){
          const probe=document.createElement('canvas')
          probe.width=renderer.domElement.width;probe.height=renderer.domElement.height
          const context=probe.getContext('2d',{willReadFrequently:true})
          const sample=()=>{
            context.drawImage(renderer.domElement,0,0)
            return context.getImageData(0,0,probe.width,probe.height).data
          }
          const original=sample()
          if(pan===17){
            const flat=pigment.slice()
            for(let index=1;index<flat.length;index+=2)flat[index]=128
            wear.image.data=flat;wear.needsUpdate=true
            drawGridView()
            const plain=sample()
            wear.image.data=pigment;wear.needsUpdate=true
            drawGridView()
            let changed=0
            for(let index=1;index<original.length;index+=4)if(Math.abs(original[index]-plain[index])>1)changed++
            stats.aggregatePixels=changed/(probe.width*probe.height)
          }else{
            const compile=road.material.onBeforeCompile,key=road.material.customProgramCacheKey
            road.material.onBeforeCompile=program=>{
              compile(program)
              program.fragmentShader=program.fragmentShader.replace('rubberSweep=max(rubberSweep,launchSweep);','')
            }
            road.material.customProgramCacheKey=()=>key()+'-without-grid-crossing'
            road.material.needsUpdate=true
            drawGridView()
            const plain=sample()
            road.material.onBeforeCompile=compile;road.material.customProgramCacheKey=key;road.material.needsUpdate=true
            drawGridView()
            const row=sim.path.get(0),slot=slots[18],imprint=shader.uniforms.gridLaunch.value[18]
            const drift=imprint.y*((slot.z-slot.y)/imprint.x)**2
            stats.wheelChanges=[-1,1].map(side=>{
              const across=slot.x+side*slot.w+drift
              const center=new T.Vector3(row.x+row.rx*across,row.y-row.bank*across,row.z+row.rz*across).project(view)
              const column=Math.round((1+center.x)*probe.width/2),line=Math.round((1-center.y)*probe.height/2)
              let changed=0
              for(let depth=-10;depth<=10;depth++)for(let lateral=-10;lateral<=10;lateral++){
                const offset=4*((line+depth)*probe.width+column+lateral)+1
                if(Math.abs(original[offset]-plain[offset])>1)changed++
              }
              return changed
            })
          }
        }
        const entrants=cars.filter(car=>car.type==='G')
        stats.gridSamples=0;stats.launchSamples=0;stats.tyreSamples=0
        for(let serial=0;serial<slots.length;serial++){
          const pitch=slots[1].y-slots[0].y,split=(slots[18].y+slots[19].y)*.5
          const grid=startingSlot(sim.path,serial-19)
          const imprint=shader.uniforms.gridLaunch.value[serial]
          const previousCar=entrants[serial%entrants.length]
          const [track,tyre]=previousCar.wheels[1]
          const rear=previousCar.base/2+2.83
          if(imprint.x<3.4||imprint.x>7.8||Math.abs(imprint.y)>.165||imprint.w<.19||imprint.w>.58)throw Error('Launch range '+serial)
          for(const side of [-1,1]){
            const slot=slots[serial],centre=slot.x+side*slot.w
            if(Math.abs(centre-grid.side-side*track/2)>.0001||imprint.z*2!==tyre||slot.z!==rear)throw Error('Wrong tyre size '+serial)
            if(Math.abs(centre+imprint.y-grid.side)+imprint.z+.139>=1.33)throw Error('Track clipped '+serial)
            stats.tyreSamples++
          }
          for(const [sample,shift] of [-1.09,-.58,0,.07,-rear,imprint.x-rear].entries()){
            const station=grid.distance+2.83+shift,length=sim.path.track.length
            const roadStation=(station+length)%length
            const offset=roadStation>length*.5?roadStation-length:roadStation
            const first=offset+.35<split?slots[0].y:slots[19].y-19*pitch
            const slot=slots[Math.round((offset+.35-first)/pitch)]
            const row=sim.path.get(Math.round(roadStation/sim.path.step))
            if(!slot||Math.abs(offset-slot.y-shift)>.0001||slot.x!==grid.side||sim.path.get(0).width!==row.width)throw Error('Grid anchor mismatch '+serial)
            if(sample<4)stats.gridSamples++
            else stats.launchSamples++
          }
        }
      }
      if(wet){
        if(scene.background!==scene.environment)throw Error('Rain environment and background differ')
        const original=environmentSource(scene.background)
        const source=original.image
        if(!source?.getContext)throw Error('Missing rain panorama source')
        {
          const {width,height}=source
          const data=source.getContext('2d').getImageData(0,0,width,height/2).data
          let seam=0,low=255,high=0
          for(let row=0;row<height/2;row++){
            const first=row*width*4+1
            seam=Math.max(seam,Math.abs(data[first]-data[first+(width-1)*4]))
            for(let col=0;col<width;col+=8){
              const level=data[first+col*4]
              low=Math.min(low,level);high=Math.max(high,level)
            }
          }
          stats.rainSky={width,seam,contrast:high-low,filtered:original!==scene.background}
        }
      }
      if(pan===13){
        const boats=scene.getObjectByName('yacht-reflections')
        if(!boats?.count||boats.geometry.attributes.cabinReduction?.count!==boats.count)throw Error('Missing cabin sections')
        const matrix=new T.Matrix4(),target=new T.Vector3(),position=new T.Vector3(),beam=new T.Vector3()
        let nearest=Infinity
        for(let index=0;index<boats.count;index++){
          boats.getMatrixAt(index,matrix)
          position.setFromMatrixPosition(matrix)
          const distance=position.distanceTo(rig.root.position)
          if(distance<nearest){nearest=distance;target.copy(position);beam.setFromMatrixColumn(matrix,0).normalize()}
        }
        const offset=target.clone().sub(rig.root.position)
        offset.y=0;offset.normalize()
        if(beam.dot(offset)<0)beam.negate()
        if(beam.dot(offset)<.8)offset.addScaledVector(beam,1.5).normalize()
        offset.multiplyScalar(24)
        view.position.copy(target).add(offset);view.position.y+=6
        view.lookAt(target);get('hud').hidden=true
        const probe=document.createElement('canvas')
        probe.width=384;probe.height=216
        const context=probe.getContext('2d',{willReadFrequently:true})
        function harbor(show){
          boats.visible=show;renderer.render(scene,view)
          context.drawImage(renderer.domElement,0,0,probe.width,probe.height)
          return context.getImageData(0,0,probe.width,probe.height).data
        }
        const baseline=harbor(false),reflected=harbor(true)
        stats.reflectedPixels=0;stats.vessels=boats.count
        for(let offset=0;offset<baseline.length;offset+=4){
          if(Math.abs(baseline[offset+1]-reflected[offset+1])>4)stats.reflectedPixels++
        }
      }
      if(pan===8||pan===10||pan===11){
        const probe=document.createElement('canvas')
        probe.width=96;probe.height=54
        const context=probe.getContext('2d',{willReadFrequently:true})
        function sample(){
          context.drawImage(renderer.domElement,0,0,probe.width,probe.height)
          const colors=context.getImageData(0,0,probe.width,probe.height).data
          return Array.from({length:colors.length/4},(_,index)=>Math.round((colors[index*4]+colors[index*4+1]+colors[index*4+2])/3))
        }
        const chase=sample()
        if(pan===10||pan===11){
          const shade=rig.root.getObjectByName('underbody-occlusion')
          if(pan===11){
            const vertices=shade.geometry.attributes.position
            const heights=Array.from({length:vertices.count},(_,index)=>vertices.getZ(index))
            stats.projectionRange=Math.max(...heights)-Math.min(...heights)
            if(!(stats.projectionRange>.035&&stats.projectionRange<.4))throw Error('Unexpected shoulder profile '+stats.projectionRange)
          }
          shade.visible=false;drawRace(0)
          const unshaded=sample()
          stats.contactPixels=unshaded.filter((value,index)=>value-chase[index]>3).length
          if(!stats.contactPixels)throw Error('Missing ground occlusion')
          shade.visible=true;drawRace(.016)
        }else{
          settings.cam=1;drawRace(.016)
          const cockpitPixels=sample()
          if(innerHeight<=580&&innerWidth>=innerHeight){
            const canvas=get('map'),map=canvas.getBoundingClientRect()
            function checkMap(name,rect){
              if(rect.right<=map.left||rect.left>=map.right||rect.bottom<=map.top||rect.top>=map.bottom)return
              throw Error('Cockpit map overlaps '+name+': '+JSON.stringify({map,rect}))
            }
            for(const selector of ['.top','#corner','#heat','.speed','.touch button','.actions button'])for(const panel of document.querySelectorAll(selector)){
              const rect=panel.getBoundingClientRect()
              if(rect.width&&rect.height)checkMap(selector,rect)
              if(!panel.matches('.actions button,.touch button')||!rect.width||!rect.height)continue
              const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)
              if(!panel.contains(hit))throw Error('Button blocked '+(panel.id||panel.dataset.key))
            }
            const point=new T.Vector3(),layer=document.createElement('canvas')
            layer.width=canvas.width;layer.height=canvas.height
            const mirrorMask=layer.getContext('2d',{willReadFrequently:true})
            stats.mirrors=0;stats.mapRect=map.toJSON();stats.lenses=[]
            cabin.root.traverseVisible(mesh=>{
              if(!mesh.name.endsWith('-mirror-lens'))return
              const vertices=mesh.geometry.attributes.position,triangles=mesh.geometry.index,projected=[]
              const rect={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}
              for(let index=0;index<vertices.count;index++){
                point.fromBufferAttribute(vertices,index).applyMatrix4(mesh.matrixWorld).project(cabinView)
                if(point.z< -1||point.z>1)continue
                const across=(1+point.x)*innerWidth/2,down=(1-point.y)*innerHeight/2
                projected[index]=[(across-map.left)*canvas.width/map.width,(down-map.top)*canvas.height/map.height]
                rect.left=Math.min(rect.left,across);rect.right=Math.max(rect.right,across)
                rect.top=Math.min(rect.top,down);rect.bottom=Math.max(rect.bottom,down)
              }
              if(rect.right<0||rect.left>innerWidth||rect.bottom<0||rect.top>innerHeight)return
              stats.mirrors++
              stats.lenses.push({name:mesh.name,...rect})
              if(mesh.name==='interior-mirror-lens')for(const button of document.querySelectorAll('.actions button')){
                const bounds=button.getBoundingClientRect()
                if(bounds.right>rect.left&&bounds.left<rect.right&&bounds.bottom>rect.top&&bounds.top<rect.bottom){
                  throw Error(button.id+' covers mirror '+JSON.stringify({bounds,rect}))
                }
              }
              if(rect.right<=map.left||rect.left>=map.right||rect.bottom<=map.top||rect.top>=map.bottom)return
              const vertex=index=>projected[triangles?triangles.getX(index):index]
              for(let index=0;index<(triangles?.count??vertices.count);index+=3){
                const first=vertex(index),second=vertex(index+1),third=vertex(index+2)
                if(!first||!second||!third)continue
                mirrorMask.beginPath();mirrorMask.moveTo(...first);mirrorMask.lineTo(...second);mirrorMask.lineTo(...third);mirrorMask.fill()
              }
            })
            if(!stats.mirrors)throw Error('No visible cockpit mirror')
            mirrorMask.globalCompositeOperation='source-in'
            mirrorMask.drawImage(canvas,0,0)
            const overlap=mirrorMask.getImageData(0,0,canvas.width,canvas.height).data
            stats.mapOverlap=0
            for(let index=3;index<overlap.length;index+=4)if(overlap[index])stats.mapOverlap++
          }
          stats.contrast=Math.min(Math.max(...chase)-Math.min(...chase),Math.max(...cockpitPixels)-Math.min(...cockpitPixels))
          stats.changed=cockpitPixels.filter((value,index)=>Math.abs(value-chase[index])>15).length/cockpitPixels.length
        }
      }
      if(location==='US9'){
        stats.seam=0;stats.trimmed=0
        for(const side of [-1,1]){
          const mesh=scene.getObjectByName('laguna-bank-'+side),count=sim.path.count
          const positions=mesh.geometry.attributes.position
          for(let index=0;index<count;index++){
            const outer=index*4+1,previous=((index+count-1)%count)*4+3
            const first=mesh.position.clone().fromBufferAttribute(positions,outer)
            const other=mesh.position.clone().fromBufferAttribute(positions,previous)
            stats.seam=Math.max(stats.seam,first.distanceTo(other))
            const point=sim.path.get(index),toe=scene.userData.bankToe(point,side)
            if(toe){
              stats.seam=Math.max(stats.seam,first.distanceTo(other.set(toe.east,toe.height,toe.south)))
              if(toe.span<43&&Math.abs(index*sim.path.step-2490)<65)stats.trimmed++
            }
          }
        }
      }
      const available=scene.userData.woodlandClearance
      if(available){
        stats.trees=0;stats.minGap=Infinity
        const openSite=location==='US9'?woodlandClearance(sim.path):null
        const approach=openSite?crestOaks(sim.path):[]
        const fifth=openSite?fifthOaks(sim.path):[]
        const sixth=openSite?sixthOaks(sim.path):[]
        const rahal=openSite?rahalOaks(sim.path):[]
        const infield=openSite?infieldOaks(sim.path):[]
        const eleventh=openSite?eleventhOaks(sim.path):[]
        const survey=[...approach,...infield,...fifth,...sixth,...rahal,...eleventh]
        const landmarks=openSite?[...corkscrewOaks,...raineyOaks,tenthOak].map(oak=>{
          const row=sim.path.get(Math.round(oak.station/sim.path.step))
          const corkscrew=corkscrewOaks.includes(oak),edge=corkscrew?-oak.offset:oak.offset
          return {east:row.x+edge*row.rx,south:row.z+edge*row.rz,corkscrew,tenth:oak===tenthOak,found:false}
        }):[]
        scene.traverse(mesh=>{
          if(!mesh.isInstancedMesh||!mesh.geometry.userData.crownRadius)return
          const matrix=mesh.matrix.clone()
          for(let index=0;index<mesh.count;index++){
            mesh.getMatrixAt(index,matrix)
            const frame=matrix.elements,width=Math.hypot(frame[0],frame[1],frame[2])
            const radius=width*mesh.geometry.userData.crownRadius
            const target=landmarks.find(oak=>!oak.found&&Math.hypot(oak.east-frame[12],oak.south-frame[14])<.0001)
            if(target)target.found=true
            const crest=survey.find(oak=>!oak.found&&Math.hypot(oak.east-frame[12],oak.south-frame[14])<.0001)
            if(crest)crest.found=true
            const margin=(crest||target?.corkscrew||target?.tenth?openSite:available)(frame[12],frame[14])-radius
            stats.minGap=Math.min(stats.minGap,margin);stats.trees++
          }
        })
        stats.landmarkOaks=landmarks.filter(oak=>oak.corkscrew&&oak.found).length
        stats.raineyOaks=landmarks.filter(oak=>!oak.corkscrew&&!oak.tenth&&oak.found).length
        stats.tenthOak=landmarks.filter(oak=>oak.tenth&&oak.found).length
        stats.crestOaks=approach.filter(oak=>oak.found).length
        stats.infieldOaks=infield.filter(oak=>oak.found).length
        stats.eleventhOaks=eleventh.filter(oak=>oak.found).length
        stats.fifthOaks=fifth.filter(oak=>oak.found).length
        stats.sixthOaks=sixth.filter(oak=>oak.found).length
        stats.rahalOaks=rahal.filter(oak=>oak.found).length
      }
      return stats
    }catch(error){throw new Error(location+' '+distance+' view '+pan+': '+error.message)}
  }`
  const {script,html}=visualEntry(entry)
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const mobile=process.argv.includes('--mobile')
    const size=process.argv.find(value=>/^--size=\d+x\d+$/.test(value))?.slice(7).split('x').map(Number)
    const viewport=size?{width:size[0],height:size[1]}:mobile?{width:844,height:390}:{width:1152,height:648}
    const reuse=process.argv.includes('--reuse')
    let page
    for(const spec of process.argv.slice(2).filter(value=>!value.startsWith('--'))){
      if(!page){
        page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile})
        if(process.argv.includes('--byte'))await page.evaluate(()=>{
          const prototype=WebGL2RenderingContext.prototype,original=prototype.getExtension
          prototype.getExtension=function(name){
            return name==='EXT_color_buffer_float'||name==='EXT_color_buffer_half_float'?null:original.call(this,name)
          }
        })
        await withDeadline(page,spec+' startup',async()=>{
          await page.setContent(html);await page.addScriptTag({content:script});await page.waitForSelector('#loading',{state:'hidden'})
        })
      }
      await withDeadline(page,spec,()=>capture(page,spec,mobile))
      if(!reuse){await page.close();page=null}
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
