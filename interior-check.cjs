async function resources(all){
  const gradient=()=>({addColorStop(){}})
  function drawingContext(){
    const createImageData=(width,height)=>({data:new Uint8ClampedArray(width*height*4)})
    const getImageData=(east,down,width,height)=>createImageData(width,height)
    return new Proxy({createImageData,getImageData,createRadialGradient:gradient,createLinearGradient:gradient,measureText:()=>({width:370})},{get:(target,key)=>target[key]??(()=>{})})
  }
  globalThis.document={createElement(){const context=drawingContext();return {getContext:()=>context}}}
  globalThis.window={}
  globalThis.Path2D=class{constructor(){return drawingContext()}}
  const T=await import('three'),{cars,tracks,route}=await import('./catalog.js'),{Drive}=await import('./drive.js')
  const {cockpit}=await import('./cockpit.js'),{prototypeBody}=await import('./prototypes.js')
  const {classicGauges,classicGaugeLayout}=await import('./coachkit.js')
  const {steeringLock,steeringTravel}=await import('./steering.js')
  const {sampleSpray,releaseWater}=await import('./weather-cover.js'),{vehicle:buildVehicle,dispose}=await import('./models.js')
  const renderer={
    outputColorSpace:T.SRGBColorSpace,capabilities:{maxTextureSize:4096},extensions:{has:()=>true},shadowMap:{autoUpdate:true},target:null,
    getRenderTarget(){return this.target},setRenderTarget(value){this.target=value},getDrawingBufferSize:size=>size.set(1536,864),copyFramebufferToTexture(){},
    render(stage,camera){
      stage.updateMatrixWorld();camera.updateMatrixWorld()
      stage.traverseVisible(node=>{if(node.name==='windshield-spray'||node.name==='windshield-droplets')node.onBeforeRender(this,stage,camera)})
    }
  }
  const grips=process.argv.find(arg=>arg.startsWith('--race-grips='))
  if(grips){
    const {checkRaceGrips}=await import('./cockpit-hd-grips.mjs')
    return checkRaceGrips(grips.slice('--race-grips='.length),{cars,path:route(tracks[3]),Drive,cockpit,buildVehicle,dispose,renderer})
  }
  return cabinChecks({T,cars,tracks,route,Drive,cockpit,classicGauges,classicGaugeLayout,prototypeBody,steeringLock,steeringTravel,sampleSpray,releaseWater,buildVehicle,dispose},1536,864,renderer,all)
}

function cabinChecks({T,cars,tracks,route,Drive,aeroLoads,roadFrame,cockpit,classicGauges,classicGaugeLayout,deformation,finishMoisture,prototypeBody,steeringLock,steeringTravel,sampleSpray,sampledWash,releaseWater,buildVehicle,dispose},innerWidth,innerHeight,probe,allCars){
    const path=route(tracks[3]),scene=new T.Scene(),view=new T.PerspectiveCamera(65,innerWidth/innerHeight,0.01,4)
    scene.background=new T.Color(0x889aaf)
    const renderer=probe??new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    if(!probe){renderer.setSize(innerWidth,innerHeight);document.body.style.margin=0;document.body.appendChild(renderer.domElement)}
    const rearScene=new T.Scene(),vehicle=new T.Group()
    rearScene.background=new T.Color(0xb8cbe2);rearScene.add(vehicle);vehicle.rotation.z=0.046
    for(const side of [-1,1]){
      const marker=new T.Mesh(new T.BoxGeometry(1.4,0.95,0.8),new T.MeshBasicMaterial({color:side<0?0xef4939:0x1267ff}))
      marker.position.set(side*3.2,-0.28,6);rearScene.add(marker)
    }
    function placeOnCenterline(sim,progress){
      const index=Math.round(progress/sim.path.step),road={...sim.path.get(index)}
      Object.assign(sim,{road,index,progress,side:0,x:road.x,y:road.y,z:road.z,yaw:road.yaw})
    }
    function checkVisor(car){
      const cabin=cockpit(car),sim=new Drive(path,car,{assist:true,wet:true,quality:1})
      const road={x:0,z:-12,rx:1,rz:0,grade:0,bank:0,yaw:0}
      Object.assign(sim,{x:0,y:0,z:0,yaw:0,road,speed:54,clock:1,started:true,rivals:[{road,side:0,speed:0,distance:12,wheels:[]}]})
      const empty=new T.Vector4(),point=values=>new T.Float32BufferAttribute(values,3)
      const origin=new T.Float32BufferAttribute([0,0.8*car.height,-0.28*car.base,1],4)
      const spray={instanceCount:1,attributes:{origin,speed:point([0,0,0]),timing:point([0,1,0.04])}}
      cabin.updateWipers(sim);sampleSpray(sim,spray,[2],0.16,empty,empty);cabin.update(sim)
      const stage=new T.Scene(),camera=view.clone(),frame=new T.WebGLRenderTarget(128,128)
      const cloud=cabin.root.getObjectByName('windshield-droplets'),sheet=cabin.root.getObjectByName('windshield-spray')
      stage.add(cloud,sheet)
      const cover=new T.Mesh(new T.PlaneGeometry(4,3),new T.MeshBasicMaterial({color:0x000000}))
      cover.position.z=-0.5;stage.add(cover)
      cloud.geometry.attributes.position.setXYZ(0,0,0,-0.971)
      cloud.geometry.attributes.bead.setXYZ(0,18,1,0)
      cloud.geometry.setDrawRange(0,1);sheet.geometry.attributes.layer.array.fill(1)
      const pixel=new Uint8Array(4),target=renderer.getRenderTarget()
      renderer.setRenderTarget(frame)
      for(const surface of [cloud,sheet]){
        cloud.visible=surface===cloud;sheet.visible=surface===sheet
        for(const tilt of [0,0.135,-0.135]){
          camera.position.set(0,tilt/2,-tilt/2);camera.rotation.x=tilt
          renderer.render(stage,camera);renderer.readRenderTargetPixels(frame,64,64,1,1,pixel)
          if(!pixel[2])throw Error('Occluded helmet water on '+surface.name)
        }
      }
      const mirrors=cabin.root.getObjectsByProperty('name','mirror-droplets')
      if(mirrors.length!==2||mirrors[0].material!==mirrors[1].material||mirrors[0].material===cloud.material||mirrors[0].material.uniforms.backgroundFrame!==cloud.material.uniforms.backgroundFrame)throw Error('Formula mirror water material')
      const [water]=mirrors
      cloud.visible=sheet.visible=cover.visible=false
      stage.add(water);water.position.set(0,0,-0.75)
      water.geometry.attributes.position.setXYZ(0,0,0,0.0005)
      water.geometry.attributes.bead.setXYZ(0,16,1,0)
      water.geometry.setDrawRange(0,1)
      camera.rotation.x=0
      for(const lateral of [-0.28,0.28]){
        camera.position.set(lateral,0,0)
        renderer.render(stage,camera)
        const east=new T.Vector3(0,0,-0.7495).project(camera).x
        renderer.readRenderTargetPixels(frame,Math.floor((1+east)*64),64,1,1,pixel)
        if(!pixel[2])throw Error('Mirror water did not follow glass')
        renderer.readRenderTargetPixels(frame,64,64,1,1,pixel)
        if(pixel[2])throw Error('Mirror water pinned to helmet')
      }
      renderer.setRenderTarget(target);frame.dispose();dispose(stage);dispose(cabin.root);cabin.dispose()
    }
    function checkSpray(car){
      const samples=[]
      const street=route(tracks.find(track=>track.id==='MC'))
      for(const [side,progress,carried] of [[-1,0],[0,0],[1,0],[0,1695],[1,1695],[1,1695,true]]){
        const cabin=cockpit(car),sim=new Drive(progress?street:path,car,{assist:true,wet:true})
        const wheels=Array.from({length:4},(_,index)=>({front:index<2,load:2500,staticLoad:2500,water:2.5,hydro:0.2,road:'track'}))
        placeOnCenterline(sim,progress)
        const road=sim.path.get(Math.round((progress+10)/sim.path.step))
        const rivals=side?[{road,wheels,side:side*1.1,speed:52,distance:progress+10,heading:0}]:[]
        Object.assign(sim,{speed:50,rivals,clock:1,started:true})
        if(carried)for(const wheel of wheels){
          wheel.rollingRadius=0.36
          releaseWater(wheel,sim.clock-1/120,52,true,false)
          wheel.water=0
          releaseWater(wheel,sim.clock,52,true,true)
        }
        cabin.update(sim)
        const geometry=cabin.root.getObjectByName('windshield-droplets').geometry
        const film=cabin.root.getObjectByName('windshield-spray')
        if(film.visible!==Boolean(side&&!progress||carried))throw Error('Windscreen spray visibility on '+car.name+' at '+[side,progress,carried])
        const {position,bead}=geometry.attributes
        let left=0,right=0
        for(let index=0;index<geometry.drawRange.count;index++){
          const area=bead.getX(index)**2*bead.getY(index)
          if(position.getX(index)<-0.5)left+=area
          if(position.getX(index)>0.5)right+=area
        }
        samples.push([left,right]);dispose(cabin.root);cabin.dispose()
      }
      const [left,clear,right,covered,mist,residue]=samples
      if(left[0]<=clear[0]*1.12||right[1]<=clear[1]*1.12||left[1]>=right[1]||right[0]>=left[0])throw Error('Directional spray '+JSON.stringify(samples))
      if(covered[0]+covered[1]!==0||mist[0]+mist[1]!==0||residue[1]<=residue[0])throw Error('Tunnel spray '+JSON.stringify(samples))
    }
    function checkSprayFilm(car){
      const cabin=cockpit(car),sim=new Drive(path,car,{assist:true,wet:true,quality:1.5})
      const road={x:0,z:-12,rx:1,rz:0,grade:0,bank:0,yaw:0}
      Object.assign(sim,{x:0,y:0,z:0,yaw:0,road,speed:54,clock:1,started:true,rivals:[{road,side:0,speed:0,distance:12,wheels:[]}]})
      const film=cabin.root.getObjectByName('windshield-spray'),drops=cabin.root.getObjectByName('windshield-droplets')
      sim.settings.wet=false;cabin.update(sim)
      sim.settings.wet=true;cabin.updateWipers(sim,false)
      if(film.geometry.index||film.geometry.attributes.position||drops.geometry.attributes.position)throw Error('Wet buffers allocated before entering a wet cockpit')
      sim.clock+=1
      const empty=new T.Vector4()
      const point=values=>new T.Float32BufferAttribute(values,3)
      const origin=new T.Float32BufferAttribute([-0.31*car.width,0.46*car.height,-0.28*car.base,1],4)
      const cloud={instanceCount:1,attributes:{origin,speed:point([0,0,0]),timing:point([0,1,0.04])}}
      function sample(){
        cabin.updateWipers(sim)
        sampleSpray(sim,cloud,[2],0.16,empty,empty)
        cabin.update(sim)
        if(!film.visible)throw Error('Missing tyre spray film')
        const {position,layer}=film.geometry.attributes
        const target=up=>{
          let nearest=Infinity,value=0
          for(let index=0;index<position.count;index++){
            const distance=Math.hypot(position.getX(index)+cabin.eyeOffset+0.31*car.width,position.getY(index)-up)
            if(distance<nearest){nearest=distance;value=layer.getX(index)}
          }
          return value
        }
        return target(-0.14)-target(0.16)
      }
      if(sample()<=0.03)throw Error('Low spray film')
      const {position,layer}=film.geometry.attributes
      const indices=film.geometry.index
      if(position.count!==105*45||layer.count!==position.count||indices?.count!==104*44*6)throw Error('Incomplete film mesh')
      origin.setY(0,0.9*car.height);sim.clock+=1
      if(sample()>=-0.03)throw Error('High spray film')
      scene.add(cabin.root);renderer.render(scene,view)
      const uniforms=drops.material.uniforms
      if(!uniforms.refraction.value||!uniforms.backgroundFrame.value||film.material.uniforms.backgroundFrame!==uniforms.backgroundFrame)throw Error('Missing shared wet frame')
      const frame=uniforms.backgroundFrame.value,reference=Math.max(0.55,Math.min(2.4,innerHeight/864))
      if(Math.abs(uniforms.pixelScale.value-reference)>0.001)throw Error('Droplet projection reference')
      view.fov=45;view.updateProjectionMatrix();renderer.render(scene,view)
      const measured=Math.max(0.55,Math.min(2.4,innerHeight/864*Math.tan(65*Math.PI/360)/Math.tan(45*Math.PI/360)))
      if(Math.abs(uniforms.pixelScale.value-measured)>0.001||uniforms.backgroundFrame.value!==frame)throw Error('Droplet projection with measured FOV')
      view.fov=65;view.updateProjectionMatrix()
      const arm=cabin.root.getObjectByName('wiper-0'),base=arm.position
      const before=layer.array.slice()
      let cleared=0,untouched=0,merges=0
      for(let frame=0;frame<12;frame++){
        sim.clock+=1/30;sample()
        merges+=drops.userData.merges
        const {position:centers,bead}=drops.geometry.attributes
        for(let index=0;index<drops.geometry.drawRange.count;index++){
          if(!Number.isFinite(centers.getX(index)+centers.getY(index)+bead.getX(index))||bead.getX(index)>13.501)throw Error('Invalid merged drop')
        }
        const angle=-arm.rotation.z,sine=Math.sin(angle),cosine=Math.cos(angle)
        for(let index=0;index<position.count;index++){
          const across=base.x-position.getX(index),up=position.getY(index)-base.y
          const along=across*cosine+up*sine,offset=up*cosine-across*sine-0.008
          if(along<0.1||along>0.61||before[index]<0.2)continue
          if(frame===0&&offset>0.002&&offset<0.008){
            if(layer.getX(index)<before[index]*0.9)throw Error('Spray removed ahead of blade')
            untouched++
          }
          if(Math.abs(offset)>0.0014)continue
          if(layer.getX(index)>before[index]*0.15)throw Error('Spray not wiped')
          cleared++
        }
      }
      if(!untouched)throw Error('No film sample ahead of blade')
      if(!cleared)throw Error('No blade contact with film')
      if(!merges)throw Error('Spray never coalesced')
      const targets=new Set(),render=renderer.render
      renderer.render=function(scene,camera){
        targets.add(this.getRenderTarget())
        return render.call(this,scene,camera)
      }
      try{
        cabin.renderMirror(renderer,rearScene,view,vehicle,100)
        const resources=[...targets,frame],released=new Map(resources.map(resource=>[resource,0]))
        const record=event=>released.set(event.target,released.get(event.target)+1)
        for(const resource of resources)resource.addEventListener('dispose',record)
        if(!targets.size)throw Error('Missing warm mirror targets')
        for(const [delta,inside] of [[0,false],[0.55,false],[0.02,true],[0.02,false],[0.55,false]]){
          sim.clock+=delta;cabin.updateWipers(sim,inside)
          if(uniforms.backgroundFrame.value!==frame||[...released.values()].some(Boolean))throw Error('Premature cockpit eviction')
        }
        sim.clock+=0.25;cabin.updateWipers(sim,false)
        sim.clock+=0.1;cabin.updateWipers(sim,false)
        if(uniforms.backgroundFrame.value||uniforms.refraction.value||[...released.values()].some(count=>count!==1))throw Error('Stale cockpit targets while outside')
        targets.clear();cabin.updateWipers(sim,true);cabin.renderMirror(renderer,rearScene,view,vehicle,101)
        if(targets.size!==resources.length-1||resources.slice(0,-1).some(target=>!targets.has(target)))throw Error('Mirror target reuse after returning')
        sim.settings.quality=1;targets.clear();cabin.updateWipers(sim);cabin.renderMirror(renderer,rearScene,view,vehicle,102)
        const [shared]=targets
        if(targets.size!==1||released.get(shared)!==1||resources.some(resource=>resource!==frame&&resource!==shared&&released.get(resource)!==2))throw Error('Independent mirrors retained after quality switch')
        sim.settings.quality=1.5;targets.clear();cabin.updateWipers(sim);cabin.renderMirror(renderer,rearScene,view,vehicle,103)
        if(targets.size!==resources.length-1||resources.slice(0,-1).some(target=>!targets.has(target)))throw Error('Mirror targets recreated on quality switch')
        const narrow=view.clone()
        for(const target of targets)released.set(target,0)
        narrow.aspect=1;targets.clear()
        for(const time of [104,853])cabin.renderMirror(renderer,rearScene,narrow,vehicle,time)
        if(targets.size||resources.slice(0,-1).some(resource=>released.get(resource)!==0))throw Error('Premature eviction in narrow view')
        for(const time of [854,855])cabin.renderMirror(renderer,rearScene,narrow,vehicle,time)
        if(targets.size||resources.slice(0,-1).some(resource=>released.get(resource)!==1))throw Error('Hidden mirror targets not reclaimed')
        cabin.renderMirror(renderer,rearScene,view,vehicle,856)
        if(targets.size!==resources.length-1||resources.slice(0,-1).some(target=>!targets.has(target)))throw Error('Missing mirrors after widening view')
        for(const resource of resources)resource.removeEventListener('dispose',record)
      }finally{renderer.render=render}
      cabin.update(sim);renderer.render(scene,view)
      if(!uniforms.refraction.value||!uniforms.backgroundFrame.value||uniforms.backgroundFrame.value===frame)throw Error('Stale refraction on return')
      sim.settings.reducedCabin=true;cabin.update(sim);renderer.render(scene,view)
      if(uniforms.refraction.value||uniforms.backgroundFrame.value||!drops.visible)throw Error('Adaptive wet glass must drop only the capture')
      delete sim.settings.reducedCabin;cabin.update(sim);renderer.render(scene,view)
      if(!uniforms.refraction.value||!uniforms.backgroundFrame.value)throw Error('Missing refraction after adaptive recovery')
      let copied=0
      const sampleSize=new T.Vector2(),resize={
        outputColorSpace:T.SRGBColorSpace,capabilities:{maxTextureSize:4096},getRenderTarget:()=>null,
        getDrawingBufferSize:target=>target.copy(sampleSize),copyFramebufferToTexture:()=>copied++
      }
      for(const [width,height,expected] of [[640,360,false],[720,405,false],[800,450,false],[800,450,true],[800,450,true],[4097,512,false],[4096,2400,false]]){
        sampleSize.set(width,height);film.onBeforeRender(resize,scene,view)
        if(uniforms.refraction.value!==expected||!!uniforms.backgroundFrame.value!==expected)throw Error('Unexpected framebuffer at '+width+'x'+height)
      }
      if(copied!==2)throw Error('Refraction copies during resize')
      renderer.render(scene,view)
      if(uniforms.backgroundFrame.value?.image.width!==innerWidth)throw Error('Refraction did not return after resize')
      const previousFrame=uniforms.backgroundFrame.value
      let disposed=0
      previousFrame.addEventListener('dispose',()=>disposed++)
      sampleSize.set(900,508);cabin.update(sim);film.onBeforeRender(resize,scene,view)
      if(disposed!==1||uniforms.backgroundFrame.value||uniforms.refraction.value||copied!==2)throw Error('Duplicate update retained stale refraction')
      sampleSize.set(844,390);cabin.update(sim,undefined,true);film.onBeforeRender(resize,scene,view)
      const pausedFrame=uniforms.backgroundFrame.value
      if(pausedFrame?.image.width!==844||pausedFrame.image.height!==390||!uniforms.refraction.value||copied!==3)throw Error('No refraction on paused resize')
      pausedFrame.addEventListener('dispose',()=>disposed++)
      sampleSize.set(640,360);film.onBeforeRender(resize,scene,view)
      if(disposed!==2||uniforms.backgroundFrame.value?.image.width!==640||copied!==4)throw Error('Paused resize retained old frame')
      cabin.update(sim);sampleSize.set(720,405);film.onBeforeRender(resize,scene,view)
      if(uniforms.backgroundFrame.value||uniforms.refraction.value||copied!==4)throw Error('Resize debounce lost after resume')
      if(!probe){
        let active=null,releases=0
        const watch=()=>releases++
        for(const [width,height,paused,ready,count] of [[900,508,false,false,0],[900,508,false,true,0],[844,390,true,true,1],[640,360,true,true,2],[720,405,false,false,3],[720,405,false,true,3],[innerWidth,innerHeight,true,true,4]]){
          renderer.setSize(width,height);cabin.update(sim,undefined,paused);renderer.render(scene,view)
          const current=uniforms.backgroundFrame.value
          if(current&&current!==active){active=current;current.addEventListener('dispose',watch)}
          if(releases!==count||uniforms.refraction.value!==ready||!!current!==ready||current&&(current.image.width!==width||current.image.height!==height))throw Error('Stale WebGL rain capture at '+width+'x'+height)
        }
        active.removeEventListener('dispose',watch)
      }
      sim.settings.wet=false;cabin.update(sim)
      if(film.visible||uniforms.backgroundFrame.value)throw Error('Spray film reset')
      sim.settings.wet=true;sim.clock+=1
      if(sample()>=-0.03||indices!==film.geometry.index||position!==film.geometry.attributes.position||layer!==film.geometry.attributes.layer)throw Error('Spray film reuse')
      sim.settings.wet=true;sim.rivals=[]
      const sideGlass=cabin.root.getObjectByName('door-mirror-lens')
      function streak(speed,accel,lateral,lat){
        Object.assign(sim,{speed,accel,lateral,lat})
        sim.clock+=0.016;cabin.update(sim)
        const glass=sideGlass.getObjectByName('mirror-droplets').geometry
        let across=0,rise=0
        for(let index=0;index<glass.drawRange.count;index++){
          across+=glass.attributes.bead.getY(index);rise+=glass.attributes.bead.getZ(index)
        }
        if(!(rise<0))throw Error('Side mirror rain lost gravity')
        return across
      }
      if(!(streak(40,0,0,0)<0&&streak(-12,0,0,0)>0))throw Error('Side mirror rain in reverse')
      if(!(streak(0,12,0,0)<0&&streak(0,-12,0,0)>0))throw Error('Side mirror rain under braking')
      if(!(streak(0,0,12,0)<0&&streak(0,0,-12,0)>0))throw Error('Side mirror rain while turning')
      if(!(streak(0,0,0,12)<0&&streak(0,0,0,-12)>0))throw Error('Side mirror rain while sliding')
      cabin.root.removeFromParent();dispose(cabin.root);cabin.dispose()
    }
    function checkDisplayReflection(car){
      const cabin=cockpit(car),street=route(tracks.find(track=>track.id==='MC'))
      const sim=new Drive(street,car,{assist:true,wet:false})
      const display=cabin.root.getObjectByName('instrument-cluster').children.find(mesh=>mesh.material?.map?.image.width===800)
      const stage=new T.Scene(),frame=new T.WebGLRenderTarget(65,65)
      const plane=new T.Mesh(new T.PlaneGeometry(0.3,0.3),display.material)
      const pixel=new Uint8Array(4),saved=plane.material.map
      const black=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);black.needsUpdate=true
      plane.material.map=black;plane.position.z=-0.4;stage.add(plane)
      const facing=new T.Vector3(0,0,1),half=new T.Vector3(-1.4,3,0.56).normalize().add(facing).normalize()
      function sample(normal,station,wet){
        plane.quaternion.setFromUnitVectors(facing,normal)
        sim.clock+=1;sim.progress=station;sim.settings.wet=wet;cabin.update(sim)
        renderer.render(stage,view);renderer.readRenderTargetPixels(frame,32,32,1,1,pixel)
        return pixel[0]
      }
      renderer.setRenderTarget(frame)
      try{
        const day=sample(half,1300,false),shade=sample(facing,1300,false),rain=sample(half,1300,true),tunnel=sample(half,1695,false)
        if(day<18||shade>=day*0.25||rain>=day*0.3||tunnel>=day*0.1)throw Error('Instrument glass reflected light '+[day,shade,rain,tunnel])
      }finally{
        renderer.setRenderTarget(null);frame.dispose();plane.material.map=saved;black.dispose();plane.geometry.dispose();dispose(cabin.root);cabin.dispose()
      }
    }
    function checkRimReflection(car){
      const cabin=cockpit(car),sim=new Drive(path,car,{assist:true,wet:false})
      const cluster=cabin.root.getObjectByName('instrument-cluster'),wheel=cabin.root.getObjectByName('steering-wheel')
      const glass=cluster.children.find(node=>node.material?.name==='dial-crystal')
      const shader={...T.ShaderLib.basic,uniforms:{}}
      glass.material.onBeforeCompile(shader)
      const {wheelAxis,wheelShape,dialToWheel}=shader.uniforms
      const stage=new T.Scene(),frame=new T.WebGLRenderTarget(257,257),pixel=new Uint8Array(4)
      const plane=new T.Mesh(new T.PlaneGeometry(0.3,0.3),glass.material)
      plane.material.opacity=1;plane.position.z=-0.4;stage.add(plane)
      const offset=dialToWheel.value.clone(),facing=new T.Vector3(0,0,1),initial=rearScene.userData.sunOffset
      rearScene.userData.sunOffset=facing.clone().applyQuaternion(vehicle.quaternion)
      cabin.renderMirror(renderer,rearScene,view,vehicle,300)
      function sample(distance,input,angle=0){
        sim.steer=input;sim.clock+=0.2;cabin.update(sim)
        const turn=wheel.rotation.z
        if(Math.abs(wheelAxis.value.x-Math.cos(turn))+Math.abs(wheelAxis.value.y-Math.sin(turn))>1e-6)throw Error('Dial reflection rotation on '+car.name)
        dialToWheel.value.makeTranslation(distance*Math.cos(angle),distance*Math.sin(angle),-0.14)
        renderer.render(stage,view);renderer.readRenderTargetPixels(frame,128,128,1,1,pixel)
        return pixel[0]
      }
      renderer.setRenderTarget(frame)
      try{
        const radius=wheel.userData.rim.radius*wheel.scale.x
        const origin=new T.Vector3().setFromMatrixPosition(offset)
        if(origin.distanceTo(cluster.position.clone().sub(wheel.position))>1e-6||Math.abs(wheelShape.value.x-radius)>1e-6)throw Error('Dial reflection projection on '+car.name)
        sim.steer=0.01;cabin.update(sim)
        const turn=0.0072/wheel.rotation.z
        const dark=sample(0.154*wheel.scale.x,0,0.079),open=sample(0.11,turn),rim=sample(radius,turn),center=sample(0.01,turn)
        if(open<16||Math.max(dark,rim,center)>=open*0.65)throw Error('Missing reflected wheel on '+car.name+' '+[dark,open,rim,center])
        const ports={5:[0.074,0.105,0.134],11:[0.081,0.109,0.137],12:[0.077,0.115],13:[0.081,0.102,0.117],14:[0.074,0.105,0.134],41:[0.081,0.109,0.137],42:[0.081,0.109,0.137],43:[0.081,0.109,0.137]}
        for(const distance of ports[car.id]??[])for(const angle of [0.079,Math.PI-0.079,-Math.PI/2]){
          const solid=(car.id===11||car.type==='R')&&angle<0
          const value=sample(distance*wheel.scale.x,turn,angle+0.72)
          if(solid?value>open*0.65:value<open*0.8)throw Error('Reflected spoke opening on '+car.name+' '+[angle,distance,value,open])
        }
      }finally{
        rearScene.userData.sunOffset=initial
        renderer.setRenderTarget(null);frame.dispose();plane.geometry.dispose();dispose(cabin.root);cabin.dispose()
      }
    }
    function checkVentReflection(car){
      const cabin=cockpit(car),glass=cabin.root.getObjectByName('dashboard-reflection')
      const stage=new T.Scene(),camera=view.clone(),frame=new T.WebGLRenderTarget(640,360)
      glass.material.opacity=1;stage.add(glass)
      renderer.setRenderTarget(frame)
      const point=new T.Vector3()
      function sample(rise){
        camera.position.y=rise;renderer.render(stage,camera)
        const pixels=new Uint8Array(frame.width*frame.height*4),profile=[]
        renderer.readRenderTargetPixels(frame,0,0,frame.width,frame.height,pixels)
        for(let row=0;row<28;row++){
          const up=(row-14)*0.004
          point.set(0.32,up-0.105,up*0.4-0.975).project(camera)
          const across=Math.round((1+point.x)*320),down=Math.round((1+point.y)*180)
          let total=0
          for(let delta=-8;delta<=8;delta++)total+=pixels[(640*down+across+delta)*4+1]
          profile.push(total/17)
        }
        return profile
      }
      try{
        const low=sample(-0.065),high=sample(0.065)
        if(low.filter((value,index)=>Math.abs(value-high[index])>25).length<4)throw Error('Missing vent reflection parallax on '+car.name)
      }finally{
        renderer.setRenderTarget(null);frame.dispose();dispose(glass);dispose(cabin.root);cabin.dispose()
      }
    }
    function checkTunnelFinish(car){
      const street=route(tracks.find(track=>track.id==='MC'))
      const cabin=cockpit(car),sim=new Drive(street,car,{assist:true,wet:true,quality:1.5})
      const hood=cabin.root.getObjectByName('endurance-bonnet')
      for(const child of cabin.root.children)child.visible=child===hood||child.isLight
      scene.add(cabin.root)
      const frame=new T.WebGLRenderTarget(640,360)
      renderer.setRenderTarget(frame)
      function pixels(station,enabled){
        sim.progress=station;sim.settings.reflections=enabled
        cabin.update(sim);renderer.render(scene,view)
        const sample=new Uint8Array(frame.width*frame.height*4)
        renderer.readRenderTargetPixels(frame,0,0,frame.width,frame.height,sample)
        return sample
      }
      const compare=(first,second)=>{
        let changed=0
        for(let pixel=1;pixel<first.length;pixel+=4)if(Math.abs(first[pixel]-second[pixel])>28)changed++
        return changed
      }
      try{
        Object.assign(sim,{clock:1,speed:30,side:0,yaw:sim.road.yaw})
        const off=pixels(1695,false),on=pixels(1695,true),next=pixels(1698,true)
        if(compare(off,on)<30||compare(next,on)<15)throw Error('Missing moving tunnel reflections')
        if(compare(pixels(1900,true),pixels(1900,false)))throw Error('Tunnel reflection after exit')
      }finally{
        renderer.setRenderTarget(null);frame.dispose();cabin.root.removeFromParent();dispose(cabin.root);cabin.dispose()
      }
    }
    function checkCameraExposure(car){
      const street=route(tracks.find(track=>track.id==='MC'))
      const cabin=cockpit(car),sim=new Drive(street,car,{assist:true,wet:false})
      const monitor=cabin.root.getObjectByName('interior-mirror-lens').material
      const sample=(progress,elapsed)=>{
        sim.clock+=elapsed;sim.progress=progress;cabin.update(sim)
        return monitor.color.r
      }
      const daylight=sample(1300,1),entering=sample(1695,0.08),hold=sample(1695,0),dark=sample(1695,0.63)
      const leaving=sample(1950,0.08),exposed=sample(1950,0.58)
      if(daylight<0.9||dark>0.58||!(dark<entering&&entering<daylight)||entering!==hold||!(dark<leaving&&leaving<exposed)||exposed<0.91)throw Error('Rear monitor exposure on '+car.name)
      const screen=cabin.root.getObjectByName('rear-traffic'),{position,color}=screen.geometry.attributes
      const road={...sim.road,x:0,y:0,z:24,yaw:0,grade:0,rx:1,rz:0,bank:0,curve:0}
      sim.path={...street,get:index=>({...road,z:4-index*street.step})}
      const rival={road,distance:street.track.length-18,side:-2.8,speed:45}
      Object.assign(sim,{progress:4,rivals:[rival],side:0,speed:42,lat:0,x:0,y:0,z:0,yaw:0,road:{...road,z:0}})
      let frame=1300
      const refresh=()=>{frame+=100;cabin.renderMirror(renderer,rearScene,view,vehicle,frame);cabin.update(sim)}
      sim.started=false;refresh()
      if(screen.visible||screen.geometry.drawRange.count)throw Error('Rear vehicle marker before race')
      sim.started=true
      for(const quality of [1,1.5]){
        sim.settings.quality=quality;cabin.update(sim)
        for(const [closing,tint] of [[-2,0x92d9ff],[1,0xe8edf0],[2,0x54ed8c],[4,0xffdf32],[6,0xff3535]]){
          rival.speed=sim.speed+closing;sim.clock+=0.05;refresh()
          const steady=tint===0xe8edf0
          if(!screen.visible||screen.geometry.drawRange.count!==(steady?6:3)||position.getX(0)<=0||new T.Color().fromBufferAttribute(color,0).getHex()!==tint)throw Error('Rear vehicle marker at '+quality+' speed '+closing)
          if(steady?position.getX(0)!==position.getX(1)||position.getY(0)!==position.getY(2):Math.sign(position.getY(1)-position.getY(0))!==Math.sign(closing))throw Error('Rear vehicle trend at '+closing)
          const version=position.version
          rival.side=1.3;sim.clock+=0.016;cabin.renderMirror(renderer,rearScene,view,vehicle,frame+16);cabin.update(sim)
          if(version!==position.version||position.getX(0)<=0)throw Error('Vehicle marker moved before camera refresh')
          rival.side=-2.8
        }
      }
      for(const side of [-1,1]){
        rival.distance=street.track.length-1.8;rival.side=2.8*side
        sim.clock+=0.1;refresh()
        if(screen.geometry.drawRange.count!==6||position.getX(3)*side>=-screen.parent.geometry.parameters.width*0.43)throw Error('Wrong overtaking side')
        rival.distance=street.track.length-2.3
        for(let step=0;step<5;step++){
          sim.clock+=0.18;refresh()
          if(!screen.visible||screen.geometry.drawRange.count!==6)throw Error('Missing passing alert hold')
        }
        sim.clock+=0.11;refresh()
        if(screen.geometry.drawRange.count!==3)throw Error('Stale passing alert')
        rival.distance=street.track.length-1.8;sim.clock+=0.1;refresh()
        rival.distance=street.track.length-2.3;sim.clock+=0.3;refresh()
        if(screen.geometry.drawRange.count!==3)throw Error('Stale passing alert after clock gap')
        rival.distance=street.track.length-0.8;road.z=4.8;sim.clock+=0.1;refresh()
        if(screen.geometry.drawRange.count!==3||position.getX(0)*side>=-screen.parent.geometry.parameters.width*0.43)throw Error('Missing alongside arrow')
        rival.distance=10;road.z=-6;sim.clock+=0.1;refresh()
        if(screen.visible)throw Error('Stale alongside arrow after pass')
        road.z=24
      }
      const near={...rival,side:0,distance:street.track.length-10,speed:sim.speed+2,road:{...road,z:14}}
      rival.side=0;rival.distance=street.track.length-20
      sim.rivals=[rival,near];refresh()
      if(screen.geometry.drawRange.count!==3||new T.Color().fromBufferAttribute(color,0).getHex()!==0x54ed8c)throw Error('Distant marker obscures nearest car')
      rival.side=4;refresh()
      if(screen.geometry.drawRange.count!==6)throw Error('Missing adjacent marker')
      rival.distance=street.track.length-2;rival.heading=Math.PI;refresh()
      if(screen.geometry.drawRange.count!==3)throw Error('Rear warning on opposite heading')
      rival.heading=0;rival.sideSpeed=-4.8;refresh()
      if(screen.geometry.drawRange.count!==6)throw Error('Overtake warning despite closing lane')
      sim.rivals=[rival];rival.sideSpeed=0;sim.lat=4.8;refresh()
      if(screen.geometry.drawRange.count!==3)throw Error('Overtake warning despite player lane change')
      sim.lat=0;sim.yaw=sim.road.yaw+0.119;refresh()
      if(screen.geometry.drawRange.count!==3)throw Error('Overtake warning despite player heading')
      sim.yaw=sim.road.yaw;sim.road.curve=0.042;sim.side=1.8;refresh()
      if(screen.geometry.drawRange.count!==3)throw Error('Outside rival on longer path projected to pass')
      rival.speed=sim.speed;rival.scale=0.81;refresh()
      if(screen.geometry.drawRange.count!==9||position.getX(6)>=0)throw Error('Missing inside overtake on shorter path')
      sim.road.curve=0;sim.side=0;sim.clock+=1.1
      sim.rivals=Array.from({length:5},(_,index)=>({...near,side:(index-2)*2.7,road:{...road,z:20-index},distance:street.track.length-16+index}))
      refresh()
      if(screen.geometry.drawRange.count!==12||position.getX(0)>=0||position.getX(9)<=0)throw Error('Expected four nearest vehicle markers')
      sim.rivals=[{...near,distance:street.track.length-84,road:{...road,z:88}}];refresh()
      if(!screen.visible)throw Error('Missing distant marker')
      sim.rivals[0].road.x=19;refresh()
      if(screen.visible||screen.geometry.drawRange.count)throw Error('Distant marker outside coverage')
      sim.rivals[0].road.x=0;sim.rivals[0].road.z=103;refresh()
      if(screen.visible)throw Error('Rear marker beyond 95 meters')
      sim.rivals[0].road.z=88;refresh()
      if(!screen.visible)throw Error('Rear marker missing before finish')
      sim.finished=true;refresh()
      if(screen.visible||screen.geometry.drawRange.count)throw Error('Rear vehicle marker after finish')
      dispose(cabin.root);cabin.dispose()
    }
    function checkAntiGlare(car){
      const street=route(tracks.find(track=>track.id==='MC'))
      const cabin=cockpit(car),sim=new Drive(street,car,{assist:true,wet:false,damage:true})
      const mirror=cabin.root.getObjectByName('interior-mirror-lens').material
      const front=cabin.root.getObjectByName('door-mirror-lens').material
      const road={...sim.road,x:0,y:0,z:0,yaw:0,grade:0,bank:0,rx:1,rz:0,curve:0}
      sim.path={...street,get:index=>({...road,z:1695-index*street.step})}
      const rear={side:0,distance:1688,road:{...road,z:7},heading:0}
      let frame=1300
      function refresh(elapsed=0.7,opponents){
        frame+=elapsed*1000;sim.clock+=elapsed
        cabin.renderMirror(renderer,rearScene,view,vehicle,frame)
        cabin.update(sim,opponents)
        return mirror.color.r
      }
      Object.assign(sim,{progress:1695,clock:1,side:0,x:0,y:0,z:0,yaw:0,road});cabin.update(sim)
      const base=mirror.color.r,external=front.color.r
      sim.rivals=[rear];sim.clock+=0.016;cabin.update(sim)
      if(mirror.color.r!==base)throw Error('Central mirror dimmed before camera refresh')
      const bright=refresh(0.5)
      if(bright>base*0.77||front.color.r!==external)throw Error('Central mirror dimming')
      rear.damage={total:0.93,front:1,left:1,right:1}
      if(refresh(0.5)<=bright)throw Error('Damaged rival lamps')
      rear.damage=null;rear.heading=Math.PI
      if(refresh()!==base)throw Error('Rear car changed heading')
      const distant={...rear,heading:0,distance:1678,road:{...road,z:17}}
      sim.rivals=[distant,rear]
      if(refresh()!==base)throw Error('Rear car glare through traffic')
      rear.side=3.2
      if(refresh()>=base)throw Error('Unblocked rear lights')
      rear.side=0;rear.road.y=-2
      if(!(refresh()<base))throw Error('Vehicle below beam obstructs rear lights')
      distant.road.y=-4
      if(refresh()!==base)throw Error('Glare from downhill beam below mirror')
      distant.road.grade=0.23
      if(!(refresh()<base))throw Error('Missing uphill beam')
      distant.road.x=6
      if(refresh()!==base)throw Error('Rear exposure ignores track bend')
      distant.heading=-0.34
      if(!(refresh()<base))throw Error('Aim on curve did not recover rear exposure')
      const opponent=buildVehicle(car,car.color,true),opponents=[opponent]
      const lens=opponent.body.children.find(mesh=>mesh.material?.isMeshBasicMaterial&&mesh.material.color.getHex()===0xf3feff)
      if(!lens)throw Error('Missing low detail lamp for glare test')
      rear.heading=0;rear.road.y=0;sim.rivals=[rear];opponent.root.position.set(0,0.008,7)
      const sample=()=>refresh(0.7,opponents)
      const level=sample()
      if(!(level<base))throw Error('Missing lamp geometry exposure')
      opponent.body.rotation.x=-0.09
      if(!(sample()>level))throw Error('Rear lamp pitch ignored')
      opponent.body.rotation.x=0;lens.material.userData.beamTilt=new T.Vector4(0,-0.09,0,-0.09)
      if(!(sample()>level))throw Error('Rear lamp damage deflection ignored')
      lens.visible=false
      if(sample()!==base)throw Error('Hidden lamps cause glare')
      dispose(opponent.root)
      dispose(cabin.root);cabin.dispose()
    }
    function checkWiperFlow(car){
      const screenSample=(across,level)=>[across,.45+level,-1+.4*level+.2*across*level+.14*across**2+.08*level**2]
      const cabin=cockpit(car,{screenSample})
      const path={track:{id:'IT',length:5793,width:8},step:3,get:index=>({x:0,y:0,z:-index*3,rx:1,rz:0,yaw:0})}
      const sim=new Drive(route(tracks.find(track=>track.id==='IT')),car,{assist:true,wet:true,quality:1})
      const wind={...rainfallWind},progress=coveredSection(path.track,1611)[0]-2.5
      try{
        Object.assign(rainfallWind,{east:1.7,south:0})
        Object.assign(sim,{path,progress,side:0,x:0,y:0,z:-progress,yaw:0,road:path.get(0),clock:1,started:true,rivals:[],speed:40,lat:0,yawRate:0})
        cabin.updateWipers(sim)
        sim.clock+=.2
        const stroke=cabin.updateWipers(sim),phase=sim.wiperPhase,wet=sim.wiperWet,mean=sim.glassRainField.mean
        if(!(stroke>0&&mean>0&&mean<1))throw Error('Missing partial windscreen cover')
        for(const [key,value] of [['speed',12],['lat',4],['yawRate',.8]]){
          const prior=sim[key]
          sim[key]=value
          if(cabin.updateWipers(sim)!==stroke||sim.wiperPhase!==phase||sim.wiperWet!==wet)throw Error('Duplicate wiper step on '+key)
          if(!(Math.abs(sim.glassRainField.mean-mean)>1e-8))throw Error('Stale same-frame windscreen flow on '+key)
          sim[key]=prior
          cabin.updateWipers(sim)
          if(sim.glassRainField.mean!==mean)throw Error('Unrestored windscreen flow on '+key)
        }
      }finally{
        Object.assign(rainfallWind,wind)
        releaseWater(sim);dispose(cabin.root);cabin.dispose()
      }
    }
    function checkTunnel(car){
      const street=route(tracks.find(track=>track.id==='MC'))
      const cabin=cockpit(car),sim=new Drive(street,car,{assist:true,wet:true})
      const arm=cabin.root.getObjectByName('wiper-0'),park=arm.rotation.z
      if(Math.sign(arm.position.x)!==(car.id===13?-1:1)||Math.sign(park)!==Math.sign(-arm.position.x))throw Error('Wiper handedness on '+car.name)
      Object.assign(sim,{speed:34,clock:1,rivals:[]});placeOnCenterline(sim,1410)
      Object.assign(sim.damage,{front:0.95,left:0.82,total:0.97})
      cabin.update(sim)
      const droplets=cabin.root.getObjectByName('windshield-droplets'),wet=droplets.geometry
      const glint=droplets.material.uniforms.glintStrength,exposed=glint.value
      const fracture=cabin.root.getObjectByName('fracture-droplets')
      const sheen=cabin.root.getObjectByName('dashboard-reflection')?.material,daylight=sheen?.opacity
      const instruments=cabin.root.getObjectByName('instrument-cluster')
      let surface
      instruments.traverse(node=>{
        if(node.material?.isMeshBasicMaterial&&node.material.map?.image.width>=1000)surface=node.material
      })
      const count=wet.drawRange.count
      if(sim.glassRainClock!==sim.clock||sim.glassRainField?.mean!==1)throw Error('Missing exposed rain field on '+car.name)
      if(droplets.userData.trails!==0||count<=0||count>wet.attributes.position.count||!fracture.visible)throw Error('Initial windscreen droplets on '+car.name)
      function advance(frames){
        for(let frame=0;frame<frames;frame++){
          placeOnCenterline(sim,sim.progress+sim.speed/30);sim.clock+=1/30
          const version=wet.attributes.position.version,stroke=cabin.updateWipers(sim),position=arm.rotation.z
          if(version!==wet.attributes.position.version)throw Error('Exterior wiper updated cabin particles on '+car.name)
          cabin.update(sim)
          if(stroke!==cabin.updateWipers(sim)||arm.rotation.z!==position||Math.abs(Math.abs(park-position)-stroke*(car.id===13?2.377:1.347))>0.000001)throw Error('Wiper phase mismatch on '+car.name)
          if(wet.drawRange.count>wet.attributes.position.count)throw Error('Water buffer exceeded')
        }
      }
      advance(10)
      if(!droplets.userData.trails||wet.drawRange.count<=droplets.userData.trails)throw Error('Missing windscreen trails on '+car.name)
      if(!droplets.userData.ridges)throw Error('Wiper spill on '+car.name)
      const exposedBeads=fracture.geometry.drawRange.count
      sim.progress=1581;advance(30)
      if(!fracture.visible||fracture.geometry.drawRange.count>=exposedBeads)throw Error('Missing gradual crack drainage on '+car.name)
      advance(159)
      if(sim.glassRainClock!==sim.clock||sim.glassRainField?.mean!==0)throw Error('Stale sheltered rain field on '+car.name)
      if(arm.rotation.z!==park||sim.wiperPhase!==0||sim.wiperWet>0.01||fracture.visible||wet.drawRange.count>=count/2)throw Error('Tunnel shelter on '+car.name)
      if(car.id===44&&!(surface?.color.r<0.76))throw Error('Tunnel screen adaptation on '+car.name)
      if(car.id===44&&!(sheen?.opacity<daylight*0.15))throw Error('Tunnel reflections on '+car.name)
      if(glint.value>exposed*0.2)throw Error('Tunnel droplet highlights on '+car.name)
      sim.progress=1821;advance(11)
      if(arm.rotation.z===park||!sim.wiperPhase||!sim.wiperWet||!fracture.visible)throw Error('Tunnel exit on '+car.name)
      if(car.id===44&&surface.color.r<0.93)throw Error('Daylight screen adaptation on '+car.name)
      if(car.id===44&&sheen.opacity<daylight*0.93)throw Error('Tunnel exit reflections on '+car.name)
      if(glint.value<exposed*0.93)throw Error('Tunnel exit droplet highlights on '+car.name)
      const version=wet.attributes.position.version
      let stroke=0
      for(let frame=0;frame<75;frame++){
        sim.clock+=1/30;stroke=cabin.updateWipers(sim)
        if(frame>31&&stroke>0.56)break
      }
      if(wet.attributes.position.version!==version||stroke<=0.56)throw Error('Exterior wiper clock on '+car.name)
      cabin.update(sim)
      if(cabin.updateWipers(sim)!==stroke||wet.attributes.position.version===version)throw Error('Cockpit wiper resume on '+car.name)
      sim.settings.wet=false;cabin.update(sim)
      if(car.id===44&&sheen.opacity<=daylight)throw Error('Dry reflections on '+car.name)
      if(arm.rotation.z!==park||sim.wiperPhase||sim.wiperWet||fracture.visible||cabin.root.getObjectByName('windshield-droplets').visible)throw Error('Weather reset on '+car.name)
      dispose(cabin.root);cabin.dispose()
    }
    function checkGrip(cabin,sim,car){
      const originalSteer=sim.steer,originalGear=sim.gear,originalShift=sim.shift
      const lever=cabin.root.getObjectByName('gear-lever')
      if(!lever)throw Error('Missing gear lever on '+car.name)
      if(car.id===5){
        const knob=lever.children.find(mesh=>mesh.material.name==='type79-walnut')
        if(!knob?.material.clearcoat||!knob.material.vertexColors)throw Error('Missing Type 79 gear knob finish')
        const {position,color}=knob.geometry.attributes
        let minimum=Infinity,maximum=0
        for(let index=0;index<position.count;index++){
          const radius=Math.hypot(position.getX(index),position.getY(index)-0.103,position.getZ(index))
          if(Math.abs(radius-0.017)>1e-6)throw Error('Type 79 gear knob radius')
          minimum=Math.min(minimum,color.getX(index));maximum=Math.max(maximum,color.getX(index))
        }
        if(maximum-minimum<0.5)throw Error('Missing Type 79 wood grain')
        const tub=cabin.root.children.find(mesh=>mesh.material?.name==='type79-tub')
        if(!tub||tub.material.bumpMap!==tub.material.map)throw Error('Missing Type 79 aluminum lining')
        const lining=cabin.root.children.filter(mesh=>mesh.isMesh)
        const ray=new T.Raycaster(),axis=new T.Vector3(0,0,1),point=new T.Vector3(),up=new T.Vector3(0,0.03,1)
        cabin.root.updateWorldMatrix(true,true)
        const matrix=cabin.root.matrixWorld
        const railProfile=[[0.69,-0.296,-0.513],[0.46,-0.259,-0.678],[0.095,-0.211,-0.928]]
        function checkRivet(distance){
          ray.set(point.clone().addScaledVector(axis,0.012).applyMatrix4(matrix),axis.clone().negate().transformDirection(matrix))
          ray.far=0.022
          const layers=ray.intersectObjects(lining,false)
          if(!layers.some(layer=>layer.object===tub)||Math.abs(0.012-layers[0].distance-distance)>0.00018)throw Error('Detached Type 79 rivet')
        }
        for(const side of [-1,1]){
          const angle=-side*0.214,center=new T.Vector3(side*0.407,-0.405,-0.649)
          for(let index=-6;index<=6;index++){
            point.set(index*0.024,0.096,0.0934).applyAxisAngle(axis,angle).add(center)
            checkRivet(0.0033*0.47)
          }
          const rail=new T.CatmullRomCurve3(railProfile.map(([east,rise,south])=>new T.Vector3(east*side,rise,south)))
          for(let index=0;index<12;index++){
            const station=(index+0.5)/12
            axis.copy(up).projectOnPlane(rail.getTangentAt(station)).normalize()
            point.copy(rail.getPointAt(station)).addScaledVector(axis,0.0692)
            checkRivet(0.0036*0.53)
          }
          axis.set(0,0,1)
        }
      }
      if([38,39,46,55].includes(car.id)){
        const marking=lever.children.find(mesh=>mesh.material.name==='shift-pattern')
        if(!marking?.material.alphaTest||marking.material.map.image.width!==256)throw Error('Missing shift pattern on '+car.name)
        const {position}=marking.geometry.attributes
        for(let index=0;index<position.count;index++){
          const radius=Math.hypot(position.getX(index),position.getY(index)-0.103,position.getZ(index))
          if(radius<0.0191||radius>0.0192)throw Error('Shift pattern mismatch on '+car.name)
        }
      }
      const plate=car.type==='C'
      if([13,14].includes(car.id)){
        const cap=lever.children.find(mesh=>mesh.material.name==='classic-shift-pattern')
        if(cap?.material.map.image.width!==256)throw Error('Missing gate diagram on '+car.name)
        const {position,normal}=cap.geometry.attributes,center=new T.Vector3(0,0.103,0),point=new T.Vector3()
        for(let index=0;index<position.count;index++){
          const radius=point.fromBufferAttribute(position,index).distanceTo(center)
          // CircleGeometry retains its indexed centre and shared rim vertices.
          const expected=index===0?Math.sqrt(0.021**2-0.011**2):0.021
          if(Math.abs(radius-expected)>1e-6)throw Error('Gear knob radius on '+car.name)
        }
        const axis=new T.Vector3().fromBufferAttribute(normal,0)
        if(axis.x>=0||axis.y<=0||axis.z<=0)throw Error('Gate diagram orientation on '+car.name)
        lever.updateWorldMatrix(true,true)
        const ray=new T.Raycaster(center.addScaledVector(axis,0.04).applyMatrix4(lever.matrixWorld),axis.negate().transformDirection(lever.matrixWorld))
        if(ray.intersectObjects(lever.children)[0]?.object!==cap)throw Error('Gear knob occluded on '+car.name)
      }
      function checkGateMark(gear){
        if(!plate)return
        const frame=lever.parent,marks=frame.children.filter(node=>node.isMesh)
        const down=new T.Vector3(0,-1,0).transformDirection(frame.matrixWorld)
        const ray=new T.Raycaster(new T.Vector3(),down,0,0.01)
        const [across,along]=[[-3,0],[0,0],[0,5],[3,-2],[2,0],[-3,-3]][gear]
        const south=gear%2?-0.052:0.052
        ray.ray.origin.set(lever.position.x+across/1000,0.01,south+along/1000).applyMatrix4(frame.matrixWorld)
        const surfaces=ray.intersectObjects(marks)
        if(!surfaces.length||Math.abs(0.01-surfaces[0].distance-0.00639)>0.00001)throw Error('Gate marking misaligned on '+car.name+' gear '+gear)
        if(!surfaces.some(contact=>Math.abs(0.01-contact.distance-0.00625)<0.00001))throw Error('Gate marking outside plate on '+car.name)
      }
      function checkSlot(){
        if(!plate)return
        const frame=lever.parent,body=frame.children.filter(node=>node.isMesh)
        frame.updateWorldMatrix(true,true)
        const direction=new T.Vector3(0,-1,0).transformDirection(frame.matrixWorld)
        const ray=new T.Raycaster(new T.Vector3(),direction,0,0.0098)
        for(let index=0;index<8;index++){
          const angle=index*Math.PI/4
          ray.ray.origin.copy(lever.position).add(new T.Vector3(0.005*Math.cos(angle),0.01,0.005*Math.sin(angle))).applyMatrix4(frame.matrixWorld)
          if(ray.intersectObjects(body).length)throw Error('Metal plate intersects shifter on '+car.name+' gear '+sim.gear)
        }
        ray.ray.origin.set(0.009,0.01,0.049).applyMatrix4(frame.matrixWorld)
        if(!ray.intersectObjects(body).length)throw Error('Missing gate plate on '+car.name)
      }
      const boot=cabin.root.getObjectByName('shift-boot')
      if([31,38,39,42,43,46,55].includes(car.id)!==Boolean(boot))throw Error('Shift boot type on '+car.name)
      function checkBoot(){
        checkSlot()
        if(!boot)return
        const {position}=boot.geometry.attributes
        const axis=new T.Vector3(),count=boot.geometry.parameters.points.length
        const rally=car.type==='R'
        for(let index=0;index<position.count;index+=count){
          axis.fromBufferAttribute(position,index)
          if(Math.abs(axis.y-(rally?0.008:0))>1e-6||Math.abs(Math.hypot(axis.x,axis.z)-(rally?0.043:0.052))>1e-6)throw Error('Shift boot base moved on '+car.name)
          axis.fromBufferAttribute(position,index+count-1).sub(lever.position).applyQuaternion(lever.quaternion.clone().invert())
          if(Math.abs(axis.y-(rally?0.044:0.055))>1e-6||Math.abs(Math.hypot(axis.x,axis.z)-0.00485)>1e-6)throw Error('Shift boot collar detached on '+car.name)
        }
      }
      const hand=cabin.root.getObjectByName(car.id===38?'left-grip':'right-grip')
      const fingers=hand.getObjectByName('shift-fingers')
      if(!fingers||fingers.children.length!==3)throw Error('Missing shifting fingers on '+car.name)
      function pose(open,closed){
        for(const mesh of fingers.children){
          const values=mesh.morphTargetInfluences
          if(values.length!==2||Math.abs(values[0]-open)>0.001||Math.abs(values[1]-closed)>0.001)throw Error('Bad shifting grip on '+car.name)
        }
      }
      const glove=[...fingers.children,...hand.children.filter(node=>node.isMesh)]
      const point=new T.Vector3(),expected=car.type==='C'?0.021:car.type==='R'?0.02:[5,11].includes(car.id)?0.017:0.019
      const transform=new T.Matrix4(),local=new T.Matrix4()
      function checkContact(gripping){
        // SkinnedMesh refreshes bindMatrixInverse only in updateMatrixWorld.
        hand.parent.updateWorldMatrix(true,false);hand.updateMatrixWorld(true)
        lever.updateWorldMatrix(true,false)
        transform.copy(lever.matrixWorld).invert()
        let minimum=Infinity
        for(const mesh of glove){
          local.multiplyMatrices(transform,mesh.matrixWorld)
          for(let vertex=0;vertex<mesh.geometry.attributes.position.count;vertex++){
            mesh.getVertexPosition(vertex,point)
            point.applyMatrix4(local);point.y-=0.103
            const gap=car.id===3?(Math.hypot(point.x/0.01479,point.y/0.02193,point.z/0.01479)-1)*0.01479:
              car.id===40||car.id===41?Math.hypot(Math.max(Math.abs(point.x)-0.002,0),Math.max(Math.abs(point.y)-0.0265,0),Math.max(Math.abs(point.z)-0.0015,0))-0.013:
              point.length()-expected
            minimum=Math.min(minimum,gap)
          }
        }
        if(minimum<0||gripping&&minimum>0.0025)throw Error('Shift finger gap on '+car.name+' at '+sim.clock+'s: '+minimum)
      }
      // Use the same 20 degree wheel turn on each rack, below hand release.
      sim.steer=40*steeringLock(car)/steeringTravel(car);sim.gear=2;sim.shift=0;sim.clock+=0.75;cabin.update(sim)
      sim.clock+=0.51;cabin.update(sim)
      pose(0,0)
      hand.parent.updateMatrix()
      const start=hand.parent.matrix.clone()
      sim.gear=3;sim.clock+=0.3;cabin.update(sim)
      for(let step=1;step<=20;step++){
        sim.clock+=0.00525;cabin.update(sim)
        if(step===10)pose(1,0)
        checkContact(step===20)
      }
      const duration=sim.setup.shiftTime
      if(!(duration>0))throw Error('Missing shift duration on '+car.name)
      for(const step of [0.04,0.46,0.5]){
        sim.clock+=duration*step;cabin.update(sim)
        pose(0,1)
        checkBoot()
        if([40,41].includes(car.id)&&step===0.46&&Math.abs(lever.rotation.x-0.235)>1e-6)throw Error('Sequential shift missed on '+car.name)
        if(![40,41].includes(car.id)&&step===0.46&&Math.abs(lever.rotation.x||lever.position.z)>1e-6)throw Error('Missed shift crossover on '+car.name)
        const knob=lever.localToWorld(new T.Vector3(0,0.103,0))
        const grip=hand.getWorldPosition(new T.Vector3())
        if(grip.distanceTo(knob)>1e-6)throw Error('Missed knob on '+car.name)
        checkContact(true)
      }
      for(let step=0;step<20;step++){
        sim.clock+=0.007;cabin.update(sim);checkContact(false)
      }
      sim.clock+=0.05;cabin.update(sim);hand.parent.updateMatrix()
      pose(0,0)
      if([40,41].includes(car.id)&&Math.abs(lever.rotation.x)>0.001)throw Error('Sequential lever did not center on '+car.name)
      if(start.elements.some((value,index)=>Math.abs(value-hand.parent.matrix.elements[index])>1e-6))throw Error('Failed to regrip on '+car.name)
      for(const [gear,delay] of [[2,0.072],[1,0.159],[2,0.199],[3,0.315],[4,0.381],[3,0.52]]){
        const grip=hand.getWorldPosition(new T.Vector3()),knob=lever.localToWorld(new T.Vector3(0,0.103,0))
        sim.gear=gear;cabin.update(sim)
        if(grip.distanceTo(hand.getWorldPosition(new T.Vector3()))>1e-6||knob.distanceTo(lever.localToWorld(new T.Vector3(0,0.103,0)))>1e-6)throw Error('Discontinuous shift in '+gear+' on '+car.name)
        sim.clock+=delay;cabin.update(sim);checkBoot()
      }
      hand.parent.updateMatrix()
      if(start.elements.some((value,index)=>Math.abs(value-hand.parent.matrix.elements[index])>1e-6))throw Error('Failed to regrip after linked shifts on '+car.name)
      const serial=sim.resetSerial
      sim.gear=2;cabin.update(sim);sim.clock+=0.105+duration*0.5;cabin.update(sim)
      pose(0,1)
      sim.resetSerial=(serial??0)+1;cabin.update(sim);hand.parent.updateMatrix()
      pose(0,0);checkBoot()
      if(start.elements.some((value,index)=>Math.abs(value-hand.parent.matrix.elements[index])>1e-6))throw Error('Shift persisted after vehicle reset on '+car.name)
      sim.resetSerial=serial;sim.gear=3;cabin.update(sim)
      const reverseTime=sim.reverseTime
      for(const delay of [0.45,0]){
        sim.reverseTime=delay;sim.clock+=0.16;cabin.update(sim)
        sim.clock+=0.105+duration*0.5;cabin.update(sim)
        const knob=lever.localToWorld(new T.Vector3(0,0.103,0))
        if(hand.getWorldPosition(new T.Vector3()).distanceTo(knob)>1e-6)throw Error('Reverse shift grip on '+car.name)
        if([40,41].includes(car.id)&&Math.sign(lever.rotation.x)!==(delay?-1:1))throw Error('Sequential reverse motion on '+car.name)
        sim.clock+=0.32;cabin.update(sim)
        checkBoot()
        if(delay)checkGateMark(0)
        if(car.id===39){
          const travel=lever.position.clone().applyQuaternion(lever.quaternion.clone().invert())
          if(Math.abs(travel.y+(delay?0.008:0))>1e-6||Math.abs(lever.rotation.z-(delay?0.225:0))>1e-6)throw Error('MX-5 push-down reverse lockout')
        }
        if(![40,41].includes(car.id)&&Math.sign(lever.rotation.x||lever.position.z)!==(delay&&car.id!==39?1:-1))throw Error('Incorrect manual reverse gate on '+car.name)
      }
      sim.reverseTime=reverseTime
      sim.steer=originalSteer;sim.clock+=0.06;cabin.update(sim)
      if(![40,41].includes(car.id)){
        const positions=new Set()
        for(let selected=1;selected<=sim.setup.gears.length;selected++){
          sim.gear=selected;sim.clock+=0.1;cabin.update(sim)
          sim.clock+=0.52;cabin.update(sim);checkBoot()
          checkGateMark(selected)
          const knob=lever.localToWorld(new T.Vector3(0,0.103,0))
          const slot=lever.parent.worldToLocal(knob)
          if(Math.sign(slot.z)!==(selected%2?-1:1))throw Error('Wrong H-pattern row in gear '+selected+' on '+car.name)
          positions.add([slot.x.toFixed(3),slot.z.toFixed(3)].join('/'))
        }
        if(positions.size!==sim.setup.gears.length)throw Error('Overlapping H-pattern slots on '+car.name)
        if([42,43].includes(car.id)&&(sim.gear!==6||Math.abs(lever.rotation.x-0.17)>1e-5||Math.abs(lever.rotation.z+0.15)>1e-5))throw Error('Missing H-pattern sixth gear on '+car.name)
      }
      sim.gear=sim.gear===3?2:3;sim.shift=duration;sim.clock+=0.6;cabin.update(sim)
      sim.clock+=duration*.7;sim.shift=duration*.3;cabin.update(sim)
      pose(0,1);checkContact(true)
      sim.clock+=duration*.3+.15;sim.shift=0;cabin.update(sim)
      pose(0,0)
      sim.gear=originalGear;sim.shift=originalShift;sim.clock+=0.1;cabin.update(sim);sim.clock+=0.5;cabin.update(sim)
    }
    function checkSignals(cabin,sim){
      const speed=sim.speed,prior=sim.slowZoneDistance,steer=sim.steer
      sim.speed=80/3.6;sim.slowZoneDistance=()=>248;sim.steer=0.46
      const lamps=cabin.root.getObjectByName('marshal-lights')
      const readLamp=index=>{const tint=new T.Color();lamps.getColorAt(index,tint);return tint.getHex()}
      if(sim.car.type==='F'&&lamps?.parent!==cabin.root.getObjectByName('instrument-cluster'))throw Error('Missing wheel flag LEDs')
      let version=-1
      for(const signal of ['yellow','doubleYellow','green','blue','chequered','nextSlow','slow80']){
        sim.trackSignal=signal;cabin.update(sim)
        const face=cabin.root.getObjectByName('marshal-display')
        if(!face?.visible||face.material.map.version<=version)throw Error('Missing signal '+signal)
        const priorLamp=lamps?.instanceColor.version
        version=face.material.map.version;cabin.update(sim)
        if(lamps){
          const active={yellow:2,doubleYellow:6,green:6,blue:6,chequered:3,nextSlow:4,slow80:6}
          const lit=Array.from({length:6},(_,index)=>readLamp(index)).filter(tint=>tint!==0x222733)
          if(lit.length!==active[signal]||new Set(lit).size!==1||lamps.instanceColor.version!==priorLamp)throw Error('Wrong flag LED state '+signal)
        }
        if(face.frustumCulled)throw Error('Signal may be culled before projection')
        for(const [fov,aspect,tilt] of [[10,4/3,8],[65,16/9,0],[110,32/9,-8],[10,9/16,-6]]){
          const camera=view.clone(),position=face.geometry.attributes.position
          camera.fov=fov;camera.aspect=aspect;camera.rotation.x=tilt*Math.PI/180
          camera.position.set(0,tilt/100,-tilt/80);camera.updateProjectionMatrix();camera.updateMatrixWorld()
          face.onBeforeRender(renderer,scene,camera)
          const bounds=new T.Box3(),corner=new T.Vector3()
          for(let index=0;index<position.count;index++){
            corner.fromBufferAttribute(position,index).applyMatrix4(face.matrixWorld).project(camera)
            bounds.expandByPoint(corner)
            const across=corner.x*Math.sign(cabin.eyeOffset||-1)
            if(across<0.139||across>0.931||corner.y>=0||corner.y<=-1||Math.abs(corner.z)>=1)throw Error('Clipped signal '+signal+' at '+fov+' degrees')
          }
          const size=bounds.getSize(corner)
          if(size.y<0.065||size.y>0.101||size.x>0.621||Math.abs(size.x*aspect/size.y-face.scale.x*3)>0.001)throw Error('Signal proportions at '+fov+' degrees')
          const readout=cabin.root.getObjectByName('steering-readout')
          if(!readout.visible)throw Error('Steering readout missing')
          readout.onBeforeRender(renderer,scene,camera)
          const textBounds=new T.Box3(),vertices=readout.geometry.attributes.position
          for(let index=0;index<vertices.count;index++){
            corner.fromBufferAttribute(vertices,index).applyMatrix4(readout.matrixWorld).project(camera)
            textBounds.expandByPoint(corner)
          }
          if(textBounds.min.x<=-1||textBounds.max.x>=1||textBounds.min.y<=-1||textBounds.max.y>=0||textBounds.min.x<bounds.max.x&&textBounds.max.x>bounds.min.x&&textBounds.min.y<bounds.max.y&&textBounds.max.y>bounds.min.y)throw Error('Steering readout crossing signal')
        }
        if(face.material.map.version!==version)throw Error('Repeated signal upload')
        if(signal==='nextSlow'){
          sim.slowZoneDistance=()=>241;cabin.update(sim)
          if(face.material.map.version!==version)throw Error('Repeated distance upload')
          sim.slowZoneDistance=()=>240;cabin.update(sim)
          if(face.material.map.version===version)throw Error('Slow zone approach distance')
        }
        if(signal==='slow80'){
          const ctx=face.material.map.image.getContext('2d')
          if(ctx.getImageData(14,14,1,1).data[1]<100)throw Error('Unexpected speed alert')
          sim.speed=80.1/3.6;cabin.update(sim)
          if(ctx.getImageData(14,14,1,1).data[1]>50)throw Error('Missing speed alert')
          if(lamps&&readLamp(0)!==0xff3229)throw Error('Missing 80 km/h LED warning')
        }
      }
      sim.speed=speed;sim.slowZoneDistance=prior;sim.steer=steer
      sim.trackSignal='';cabin.update(sim)
      if(cabin.root.getObjectByName('marshal-display').visible)throw Error('Signal reset')
      if(lamps&&Array.from({length:6},(_,index)=>readLamp(index)).some(tint=>tint!==0x222733))throw Error('Stale wheel flag LEDs')
    }
    function checkFlatSix(cabin,sim,id){
      const rs=id===33,touring=id===60
      const lastPaddle=sim.lastPaddle
      const hood=cabin.root.getObjectByName('flat-six-bonnet')
      const painted=hood?.children.find(mesh=>mesh.material.isMeshPhysicalMaterial)
      if(!painted||Math.abs(hood.position.x+cabin.eyeOffset)>0.0001)throw Error('911 bonnet position')
      const {position,normal}=painted.geometry.attributes
      let left=false,right=false
      for(let index=0;index<position.count;index++){
        if(normal.getY(index)<0.92||position.getY(index)<0.84)continue
        if(position.getX(index)<-0.65)left=true
        if(position.getX(index)>0.65)right=true
      }
      if(!left||!right)throw Error('911 fender surface')
      const vent=hood.children.find(mesh=>mesh.material.color.getHex()===0x05070a)
      vent.geometry.computeBoundingBox()
      if((vent.geometry.boundingBox.max.x>0.63)!==rs)throw Error('911 RS extraction vents')
      const wheel=cabin.root.getObjectByName('steering-wheel'),indicator=wheel.children.find(mesh=>mesh.material?.name==='drs-indicator')
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const plate=cluster.children.find(mesh=>mesh.material?.map?.image.width===1440)
      if(!plate||Boolean(indicator)!==rs||cabin.root.getObjectByName('shift-lights'))throw Error('911 instrument layout')
      const watch=cabin.root.getObjectByName('lap-seconds').parent,display=cabin.root.getObjectByName('center-console')
      const solids=cabin.root.children.filter(node=>node.isMesh&&!node.material.transparent)
      cabin.root.updateWorldMatrix(true,true)
      for(const [frame,across,rise,depth] of [[watch,0,-0.027,0.046],[display,0.106,-0.045,0.0055],[display,0.056,-0.03,0.0055]]){
        const target=frame.localToWorld(new T.Vector3(across,rise,depth))
        const distance=target.length(),ray=new T.Raycaster(new T.Vector3(),target.normalize(),0.01,distance-0.001)
        if(ray.intersectObjects(frame===watch?[...solids,display]:solids,true).length)throw Error('911 dashboard blocks '+(frame===watch?'lap timer':'center console'))
      }
      for(const [name,across,rise,depth] of [['speed',-0.008,-0.02,0.0035],['speed units',-0.008,-0.033,0.0035],['gear',0.017,-0.021,0.0035],['PDK',0.099,-0.027,0.002],
        ['ABS',-0.129,-0.036,0.002],['TC',-0.099,-0.036,0.002],['damage',-0.071,-0.036,0.002]]){
        const target=cluster.localToWorld(new T.Vector3(across,rise,depth))
        const distance=target.length(),ray=new T.Raycaster(new T.Vector3(),target.normalize(),0.01,distance-0.001)
        const blockage=ray.intersectObjects([...solids,wheel],true)[0]
        if(blockage)throw Error('911 dashboard blocks '+name+' at '+blockage.point.toArray())
      }
      const {gear,airbrake,trim,speed,drsReady,drsRequest,rev,draft,frontAero,downforce}=sim,race=sim.settings.race
      const context=plate.material.map.image.getContext('2d'),draw=context.fillText,labels=[]
      context.fillText=function(text,east,down,...args){
        if(east===1055||this.getTransform().e===1055)labels.push(String(text))
        return draw.call(this,text,east,down,...args)
      }
      function expect(kmh,elapsed,expected){
        labels.length=0;sim.speed=kmh/3.6;sim.clock+=elapsed;cabin.update(sim)
        if(labels.join(' ')!==expected)throw Error('Touring '+kmh+' km/h expected '+expected+' got '+labels.join(' '))
      }
      try{
        const lamps=cabin.root.getObjectByName('tach-shift-strips'),bulb=new T.Color()
        if(!lamps?.isInstancedMesh||lamps.count!==14)throw Error('911 physical shift indicators')
        sim.settings.race=true;sim.trim=0;sim.airbrake=0;sim.gear=2;sim.drsReady=false;sim.rev=0.64
        expect(65,0.2,'TRACK 2 PDK')
        const refresh=plate.material.map.version
        for(let index=0;index<14;index++){
          lamps.getColorAt(index,bulb)
          if(bulb.getHex()!==0x273039)throw Error('911 idle shift indicators')
        }
        sim.rev=0.932;sim.clock+=0.008;cabin.update(sim)
        if(plate.material.map.version!==refresh)throw Error('911 shift indication refreshed entire screen')
        for(let index=0;index<14;index++){
          lamps.getColorAt(index,bulb)
          if(bulb.getHex()!==(index%7===0?0x273039:index%7<2?0xff453d:index%7<4?0xffc93c:0x26e070))throw Error('911 independent shift indicators')
        }
        sim.rev=0.982;sim.clock+=0.008;cabin.update(sim)
        for(let index=0;index<14;index++){
          lamps.getColorAt(index,bulb)
          if(bulb.getHex()!==(index%7<2?0xff453d:index%7<4?0xffc93c:0x26e070))throw Error('911 full shift indicators')
        }
        sim.settings.race=false;sim.rev=rev
        if(rs){
          const consoleScreen=display.children.find(mesh=>mesh.material?.map?.image.width===1024)
          const text=consoleScreen.material.map.image.getContext('2d'),write=text.fillText
          let telemetry,consoleSpeed
          text.fillText=function(value,...args){
            if(String(value).endsWith(' kgf'))telemetry=value
            if(String(value).endsWith(' km/h'))consoleSpeed=value
            return write.call(this,value,...args)
          }
          try{
            sim.draft=0
            for(const [kmh,trim,expected] of [[200,0,409],[285,0,860],[285,1,587]]){
              sim.speed=kmh/3.6;sim.trim=trim;telemetry=null
              const standard={speed:sim.speed,draft:0,trim}
              aeroLoads({...sim,setup:{...sim.setup,densityRatio:1}},standard,0.612*sim.speed**2)
              if(Math.round(standard.downforce/9.81)!==expected)throw Error('GT3 RS reference downforce at '+kmh+' km/h')
              aeroLoads(sim,sim,0.612*sim.speed**2)
              sim.clock+=0.16;cabin.update(sim)
              const local=Math.round(standard.downforce*sim.setup.densityRatio/9.81)
              if(telemetry!==local+' kgf')throw Error('GT3 RS downforce at '+kmh+' km/h got '+telemetry)
            }
            for(const delta of [1/30,1/120,1/60,1/60,1/24,1/90,1/30]){
              const refresh=plate.material.map.version
              sim.speed-=0.6;sim.clock+=delta;consoleSpeed=null;cabin.update(sim)
              const expected=refresh===plate.material.map.version?null:Math.round(sim.speed*3.6)+' km/h'
              if(consoleSpeed!==expected)throw Error('GT3 RS console desync expected '+expected+' got '+consoleSpeed)
            }
          }finally{text.fillText=write}
          const thumb=cabin.root.getObjectByName('drs-thumb'),button=wheel.getObjectByName('drs-switch'),steer=sim.steer
          if(thumb.parent.name!=='left-grip')throw Error('GT3 RS DRS should be on left')
          sim.steer=0
          const transitions=sim.settings.wet?[
            [true,false,0,0,'TRACK',0x43454b],
            [true,true,0,0,'DRS · WET',0x43454b],
            [true,false,0,0,'TRACK',0x43454b],
            [true,true,0.5,0,'CLOSING',0xffdf74]
          ]:[
            [true,false,0,0,'DRS READY',0xffdf74],
            [true,true,0.5,0,'OPENING',0xffdf74],
            [true,true,1,0,'DRS OPEN',0x62ffaa],
            [false,false,0.5,0,'CLOSING',0xffdf74]
          ]
          for(const [ready,request,drag,brake,title,tint] of [
            [false,false,0,0,'TRACK',0x43454b],
            ...transitions,
            [false,false,0.2,1,'AIR BRAKE',0xff4938],
            [false,false,0,0,'TRACK',0x43454b]
          ]){
            labels.length=0;Object.assign(sim,{drsReady:ready,drsRequest:request,trim:drag,airbrake:brake})
            sim.clock+=0.2;cabin.update(sim)
            if(labels[0]!==title||indicator.material.color.getHex()!==tint)throw Error('GT3 RS indicator '+title+' got '+labels.join(' '))
            if(request){
              checkContact(thumb,button,0.0265)
              sim.steer=steeringLock(sim.car)*0.83;sim.clock+=0.2;cabin.update(sim)
              if(button.position.z!==0||thumb.children.some(mesh=>mesh.morphTargetInfluences.some(Boolean)))throw Error('GT3 RS pressed out of reach')
              sim.steer=0;sim.clock+=0.2;cabin.update(sim)
              checkContact(thumb,button,0.0265)
            }else{
              if(button.position.z!==0)throw Error('GT3 RS switch did not release')
              sim.clock+=0.05;cabin.update(sim)
              if(thumb.children.some(mesh=>mesh.morphTargetInfluences.some(Boolean)))throw Error('GT3 RS thumb did not return')
            }
          }
          sim.steer=steer
          return
        }
        const up=wheel.getObjectByName('pdk-upshift'),down=wheel.getObjectByName('pdk-downshift')
        if(!up||!down||!cabin.root.getObjectByName('pdk-selector'))throw Error('Touring controls')
        sim.gear=2;sim.airbrake=0;sim.trim=0;sim.drsReady=true;sim.drsRequest=false;expect(0,0.3,'TRACK')
        sim.airbrake=1;sim.gear=3;sim.lastPaddle={direction:1};expect(0,0.25,'TRACK')
        const checkUp=paddleTravel(cabin,1,sim.car)
        sim.airbrake=0;sim.trim=1;expect(0,0.075,'TRACK')
        if(up.rotation.x<0.14||down.rotation.x!==0)throw Error('Touring PDK')
        const right=cabin.root.getObjectByName('upshift-finger'),left=cabin.root.getObjectByName('downshift-finger')
        checkUp(true)
        if(left?.rotation.y!==0)throw Error('Touring upshift grip')
        sim.trim=0;expect(91,0.2,touring?'SPOILER 50%':'TRACK');expect(110,0.2,touring?'SPOILER 100%':'TRACK');expect(67,0.2,'TRACK')
        checkUp(false)
        sim.gear=2;sim.lastPaddle={direction:-1};expect(67,0.2,'TRACK')
        const checkDown=paddleTravel(cabin,-1,sim.car)
        expect(67,0.075,'TRACK');checkDown(true)
        if(right.rotation.y!==0)throw Error('Touring downshift grip')
        sim.gear=3;expect(67,0.2,'TRACK');expect(67,0.075,'TRACK')
        checkDown(false)
        if(up.rotation.x||down.rotation.x||left.rotation.y||right.rotation.y)throw Error('Automatic PDK moved fingers')
      }finally{
        delete context.fillText
        sim.settings.race=race
        Object.assign(sim,{gear,airbrake,trim,speed,drsReady,drsRequest,rev,draft,frontAero,downforce,lastPaddle});sim.clock+=0.2;cabin.update(sim)
      }
    }
    function checkFracture(cabin,sim,car,sample){
      const original=sim.damage,enabled=sim.settings.damage
      const hit=side=>({forward:car.length*0.5,right:car.width*side*0.5,speed:22})
      const right=()=>cabin.root.children.find(item=>item.name==='windshield-fracture'&&item.visible&&item.position.x>0)
      sim.settings.damage=true
      sim.damage={front:0.86,left:0,right:0.5,total:0.92,contact:hit(1)};cabin.update(sim)
      const position=right().position.clone()
      sim.damage.contact=hit(-1);cabin.update(sim)
      if(!right().position.equals(position))throw Error('Crack moved after collision')
      sim.damage=original;cabin.update(sim)
      sim.damage={front:0.86,left:0,right:0.5,total:0.92,contact:hit(-1)};cabin.update(sim)
      if(right().position.x>=position.x-0.11||right().position.y<=position.y)throw Error('Impact location missing')
      const visible=()=>cabin.root.children.filter(item=>item.name==='windshield-fracture'&&item.visible)
      const contacts=[]
      Object.defineProperty(sim.damage,'windshieldHits',{value:contacts,configurable:true})
      cabin.update(sim)
      if(visible().length)throw Error('Windshield damage without front window contact')
      contacts.push({across:-0.23,height:0.31,strain:0.8},{across:-0.61,height:0.68,strain:0.5})
      cabin.update(sim)
      const cracks=visible()
      if(cracks.length!==2)throw Error('Missing independent windshield fracture')
      for(const [index,pane] of cracks.entries()){
        const hit=contacts[index]
        const target=new T.Vector3(...sample(hit.across,hit.height)).add(new T.Vector3(-cabin.eyeOffset,-cabin.eyeHeight,-cabin.eyeDepth))
        if(pane.position.distanceTo(target)>1e-6)throw Error('Windshield fracture and exterior do not align')
        const {position}=pane.geometry.attributes
        if(position.count<25||position.getY(0)===position.getY(position.count-1))throw Error('Missing windshield projection')
        for(let vertex=0;vertex<position.count;vertex++)if(pane.position.z+position.getZ(vertex)>-0.957)throw Error('Windshield fracture in front of dashboard')
        const version=position.version;cabin.update(sim)
        if(version!==position.version)throw Error('Repeated windshield mapping')
      }
      const originalMap=cracks[0].material.map
      const start={across:-0.131,height:0.411},end={across:-0.053,height:0.452}
      const fork=[start,{across:-0.148,height:0.52}],ring=[end,{across:0.052,height:0.23}]
      const crossing=[{across:-0.103,height:0.397},{across:-0.071,height:0.427}]
      contacts[0].rays=[{...end,points:[start,end],fork,rings:[ring]},{...crossing[1],points:crossing}]
      cabin.update(sim)
      const pane=cracks[0],{rayBounds,droplets}=pane.userData
      if(pane.material.map===originalMap||pane.userData.beadCount!==4)throw Error('Missing shared windshield crack')
      if(Math.abs(droplets.geometry.attributes.position.getX(0)-droplets.geometry.attributes.position.getX(1))<0.001)throw Error('Rain beads concentrated on first crack')
      const ctx=pane.material.map.image.getContext('2d'),revision=pane.material.map.version
      const impactX=768*(contacts[0].across-rayBounds.west)/rayBounds.width,impactY=768*(rayBounds.low+rayBounds.height-contacts[0].height)/rayBounds.height
      const frost=ctx.getImageData(Math.floor(impactX)-2,Math.floor(impactY)-2,5,5).data
      if(!frost.some((value,channel)=>channel%4===3&&value>175&&frost[channel-3]>175))throw Error('Missing impact glass frosting')
      for(const point of [start,end,fork[1],ring[1]]){
        const along=(point.across-rayBounds.west)/rayBounds.width,down=(point.height-rayBounds.low)/rayBounds.height
        const alpha=ctx.getImageData(768*along-2,768*(1-down)-2,5,5).data
        if(!alpha.some((value,channel)=>channel%4===3&&value>125))throw Error('Missing shared crack vertex')
      }
      for(const [index,point] of [start,crossing[0],end,crossing[1]].entries()){
        const expected=-0.958-0.017*(1-point.across**2)+0.001
        if(Math.abs(pane.position.z+droplets.geometry.attributes.position.getZ(index)-expected)>1e-6)throw Error('Misplaced crack bead')
      }
      cabin.update(sim)
      if(pane.material.map.version!==revision)throw Error('Repeated crack texture upload')
      delete contacts[0].rays;contacts.pop();cabin.update(sim)
      if(pane.material.map!==originalMap)throw Error('Stale windshield crack texture')
      if(visible().length!==1)throw Error('Unexpected second windshield fracture')
      delete sim.damage.windshieldHits;cabin.update(sim)
      if(visible().length!==2||visible().some(pane=>pane.geometry.attributes.position.getZ(0)!==0))throw Error('Stale windshield projection')
      sim.damage=original;sim.settings.damage=enabled;cabin.update(sim)
    }
    // The knuckle supplies only part of the stroke. Transform the fingertip
    // through the distal bone, including the reflected left-hand bind pose.
    function paddleTravel(cabin,side,car){
      const finger=cabin.root.getObjectByName(side>0?'upshift-finger':'downshift-finger')
      const skin=finger.children.find(node=>node.isSkinnedMesh)
      const {bones,boneInverses}=skin.skeleton
      const distal=bones.findIndex(bone=>bone.name.endsWith('-index-dip'))
      const blade=cabin.root.getObjectsByProperty('isGroup',true).find(node=>node.userData.blade&&node.position.x*side>0)
      const {east,up,south}=finger.userData.tip
      const local=new T.Vector3(east-Math.abs(finger.parent.position.x),up,south).sub(finger.position)
        .applyMatrix4(skin.bindMatrix).applyMatrix4(boneInverses[distal])
      function sample(){
        const point=bones[distal].localToWorld(local.clone())
        return {reach:blade.parent.worldToLocal(point.clone()).z,depth:blade.worldToLocal(point).z}
      }
      const rest=sample()
      return pulled=>{
        const {reach,depth}=sample(),travel=reach-rest.reach
        if(pulled){
          if(!(blade.rotation.x>=.14&&finger.rotation.y>0&&travel>.007&&Math.abs(depth-rest.depth)<.0007))
            throw Error('Index finger missed paddle on '+car.name+' side '+side+' travel '+travel+' depth change '+(depth-rest.depth))
        }else if(blade.rotation.x||finger.rotation.y||Math.abs(travel)>.0001)throw Error('Held paddle did not release on '+car.name)
      }
    }
    function checkColumn(cabin,sim){
      const {steer,gear,lastPaddle}=sim
      const perDegree=steeringLock(sim.car)*2/steeringTravel(sim.car)
      const wheel=cabin.root.getObjectByName('steering-wheel')
      const column=cabin.root.getObjectByName('steering-column')
      const up=column.getObjectByName('column-upshift'),down=column.getObjectByName('column-downshift')
      if(sim.car.id===26){
        const cluster=wheel.getObjectByName('instrument-cluster')
        const display=cluster.children.find(child=>child.material.isMeshBasicMaterial&&child.material.map)
        display.geometry.computeBoundingBox()
        const size=display.geometry.boundingBox.getSize(new T.Vector3()).multiply(wheel.scale)
        if(Math.abs(size.x-0.108)>1e-6||Math.abs(size.y-0.0648)>1e-6||!cabin.root.getObjectByName('lst-selector'))throw Error('Jesko controls and SmartCluster dimensions')
      }
      sim.gear=2;sim.steer=0;sim.clock+=0.23;cabin.update(sim)
      sim.clock+=0.075;cabin.update(sim)
      if(up.rotation.x||down.rotation.x)throw Error('Automatic shift moved fixed paddles')
      sim.gear=3;sim.steer=132*perDegree;sim.lastPaddle={direction:1};sim.clock+=0.27;cabin.update(sim)
      sim.clock+=0.075;cabin.update(sim)
      if(column.parent!==cabin.root||Math.abs(wheel.rotation.z+132*Math.PI/180)>1e-6||up.rotation.x<0.14||down.rotation.x!==0)throw Error('Lost fixed paddles')
      const indexFinger=cabin.root.getObjectByName('upshift-finger')
      const curl=indexFinger.rotation.y
      if(sim.car.id===28?!(curl>0&&curl<.22*up.rotation.x):curl!==0)throw Error('Column paddle edge contact on '+sim.car.name)
      sim.steer=139*perDegree;cabin.update(sim)
      if(indexFinger.rotation.y!==0)throw Error('Column paddle out of reach on '+sim.car.name)
      for(const side of [-1,1]){
        sim.gear+=side;sim.steer=-side*5*perDegree;sim.lastPaddle={direction:side};sim.clock+=0.24;cabin.update(sim)
        const checkTravel=paddleTravel(cabin,side,sim.car)
        sim.clock+=0.075;cabin.update(sim)
        checkTravel(true)
      }
      Object.assign(sim,{steer,gear,lastPaddle});sim.clock+=0.29;cabin.update(sim)
    }
    function checkDriver(cabin,car){
      const sim=new Drive(path,car,{assist:true,wet:false})
      Object.assign(sim,{started:true,clock:1,roll:0.06,pitch:0,heave:0,lateral:0})
      cabin.update(sim)
      for(let frame=0;frame<16;frame++){sim.clock+=1/60;cabin.update(sim)}
      const root=cabin.root,tilt=root.rotation.z,height=root.position.y
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        if(tilt||height)throw Error('Reduced motion on '+car.name)
        return
      }
      if(tilt<0.025||tilt>0.035||height*cabin.eyeOffset<=0)throw Error('Driver lean on '+car.name)
      sim.roll=-0.06;cabin.update(sim)
      if(root.rotation.z!==tilt||root.position.y!==height)throw Error('Paused driver drift on '+car.name)
      for(let frame=0;frame<16;frame++){sim.clock+=1/60;cabin.update(sim)}
      if(root.rotation.z> -0.025||root.position.y*cabin.eyeOffset>=0)throw Error('Driver lean reversal on '+car.name)
      sim.clock=0;cabin.update(sim)
      if(root.rotation.z||root.position.lengthSq())throw Error('Driver reset on '+car.name)
    }
    function checkWishbones(cabin,sim,car,bonnet){
      const rim=cabin.root.getObjectByName('formula-coaming')
      if(Boolean(rim)!==[1,2,4].includes(car.id))throw Error('Missing cockpit surround on '+car.name)
      if(rim){
        if(rim.children.some(mesh=>!mesh.material.isMeshStandardMaterial))throw Error('Unlit cockpit surround on '+car.name)
        for(const side of [-1,1]){
          const [east,up,south]=bonnet.coaming[side](0.253,0)
          const anchor=new T.Vector3(east*1.72,up-0.745,south*1.86-0.087),point=new T.Vector3()
          if(!rim.children.some(mesh=>{
            const {position}=mesh.geometry.attributes
            for(let index=0;index<position.count;index++)if(point.fromBufferAttribute(position,index).distanceToSquared(anchor)<1e-9)return true
          }))throw Error('Mismatched coaming on '+car.name)
        }
      }
      const wheels=sim.wheels.slice(0,2),saved=wheels.map(({bump,steer,camber,load})=>({bump,steer,camber,load}))
      const links=['left','right'].map(side=>cabin.root.getObjectByName('wishbones-'+side))
      const point=(arm,end)=>new T.Vector3(0,end*arm.scale.y*0.5,0).applyQuaternion(arm.quaternion).add(arm.position)
      const anchors=links.map(group=>group.children.map(arm=>point(arm,-1)))
      const heave=sim.heave;sim.heave=0
      for(const sign of [-1,1]){
        wheels.forEach((wheel,index)=>Object.assign(wheel,{steer:sign*0.19,camber:0.036,bump:sign*(index?-0.038:0.038),load:wheel.staticLoad*(index?0.53:1.39)}))
        sim.clock+=0.04;cabin.update(sim)
        for(const [index,wheel] of wheels.entries()){
          const hub=cabin.root.getObjectByName(index?'cockpit-front-right':'cockpit-front-left')
          if(Math.abs(hub.rotation.y+wheel.steer)>1e-6||Math.abs(hub.rotation.z+(index?1:-1)*wheel.camber)>1e-6)throw Error('Front hub rotation on '+car.name)
          const source=bonnet.frontUprights[index],assembly=hub.getObjectByName('front-upright')
          const count=group=>group.children.reduce((sum,node)=>sum+(node.geometry.index??node.geometry.attributes.position).count,0)
          if(!source.children.length||count(source)!==count(assembly)||assembly.parent!==hub)throw Error('Upright assembly on '+car.name)
          if([1,2].includes(car.id)){
            assembly.updateWorldMatrix(true,true)
            const eye=cabin.root.getWorldPosition(new T.Vector3()),sample=new T.Vector3()
            const local=new T.Matrix4(),inverse=cabin.root.matrixWorld.clone().invert()
            let highest=-Infinity,innermost=Infinity
            for(const mesh of assembly.children){
              local.multiplyMatrices(inverse,mesh.matrixWorld)
              const {position}=mesh.geometry.attributes
              for(let vertex=0;vertex<position.count;vertex++){
                sample.fromBufferAttribute(position,vertex).applyMatrix4(local)
                highest=Math.max(highest,sample.y)
                innermost=Math.min(innermost,Math.abs(sample.x/sample.z))
              }
            }
            const expected=hub.position.y+car.wheels[0][2]
            if(highest<expected+0.018||innermost<0.18)throw Error('Deflector missing or blocking central sightline on '+car.name)
            const ray=new T.Raycaster()
            for(const mirror of cabin.root.getObjectsByProperty('name','formula-mirror-lens')){
              const [width,height]=mirror.userData.radii
              for(const across of [-0.8,0,0.8])for(const up of [-0.6,0,0.6]){
                sample.set(across*width,up*height,0);mirror.localToWorld(sample);sample.sub(eye)
                ray.far=sample.length();ray.set(eye,sample.normalize())
                if(ray.intersectObject(assembly).length)throw Error('Mirror behind deflector on '+car.name)
              }
            }
          }
          let load
          hub.traverse(node=>{if(node.material?.userData.deformation)load=node.material.userData.deformation.value})
          if(!Number.isFinite(load)||Math.abs(load-wheel.load/wheel.staticLoad)>1e-5)throw Error('Front load on '+car.name)
          if(links[index].children.length!==6||bonnet.frontSuspension[index].length!==6)throw Error('Incomplete front suspension on '+car.name)
          for(const [number,arm] of links[index].children.entries()){
            const joint=point(arm,1).sub(hub.position).applyQuaternion(hub.quaternion.clone().invert())
            const {start,relative}=bonnet.frontSuspension[index][number]
            const width=new T.Vector3(1,0,0).applyQuaternion(arm.quaternion)
            if(Math.abs(width.z)>1e-6)throw Error('Wishbone chord rotation on '+car.name)
            const anchor=point(arm,-1);anchor.y+=car.height*0.801
            if(joint.distanceTo(relative)>1e-6||anchor.distanceTo(start)>1e-6)throw Error('Mismatched suspension geometry on '+car.name)
            if(point(arm,-1).distanceTo(anchors[index][number])>1e-6||Math.abs(joint.x)>0.23||Math.abs(joint.y)>0.162)throw Error('Wishbone travel on '+car.name)
          }
        }
      }
      wheels.forEach((wheel,index)=>Object.assign(wheel,saved[index]));sim.heave=heave;sim.clock+=0.04;cabin.update(sim)
    }
    function checkHalo(cabin,car,bonnet,wet){
      if([3,5].includes(car.id))return
      const halo=cabin.root.getObjectByName('formula-halo'),spec=bonnet?.halo
      if(!halo||!spec?.frame?.[-1]?.length||!spec.frame[1]?.length||spec.stem?.length!==2)throw Error('Missing shared Halo geometry on '+car.name)
      const transform=([east,up,south])=>new T.Vector3(east*1.72,up-0.574-0.193*T.MathUtils.smoothstep(south,-0.187,0.311),south*1.06-0.4),vertices=[]
      halo.traverse(mesh=>{
        const position=mesh.geometry?.attributes?.position
        if(!position)return
        for(let index=0;index<position.count;index++)vertices.push(new T.Vector3().fromBufferAttribute(position,index))
      })
      for(const point of [...spec.frame[-1],...spec.frame[1],...spec.stem].map(transform)){
        if(Math.min(...vertices.map(vertex=>vertex.distanceTo(point)))>0.026)throw Error('Cockpit Halo differs from exterior structure on '+car.name)
      }
      if(halo.children.length!==4||!halo.children.some(mesh=>mesh.material.color.getHex()===0xa3a6ac&&mesh.geometry.attributes.position.count===384))throw Error('Missing Halo fasteners on '+car.name)
      const coat=halo.children.find(mesh=>mesh.material.name==='halo-carbon')?.material
      if(!coat?.clearcoat||Boolean(finishMoisture(coat)?.views)!==wet)throw Error('Halo coating moisture on '+car.name)
    }
    function checkContact(thumb,button,depth){
      const point=new T.Vector3(),skin=thumb.children[0]
      let closest=Infinity
      for(let index=0;index<skin.geometry.attributes.position.count;index++){
        skin.getVertexPosition(index,point);button.worldToLocal(skin.localToWorld(point))
        if(Math.hypot(point.x,point.y)<0.005)closest=Math.min(closest,point.z)
      }
      if(button.position.z!==-0.0016||Math.abs(closest-depth)>0.0007)throw Error('DRS thumb missed switch by '+(closest-depth)+' m')
    }
    function checkSteering(cabin,sim,car){
      const wheel=cabin.root.getObjectByName('steering-wheel')
      const display=cabin.root.getObjectByName('instrument-cluster')
      const leds=cabin.root.getObjectByName('shift-lights')
      sim.steer=0.054;sim.clock+=0.03;cabin.update(sim)
      if(!wheel||display?.parent!==wheel||!leds||wheel.getObjectByName('shift-lights')!==leds||Math.abs(wheel.rotation.z+0.054*Math.PI/0.513)>0.0001)throw Error('Lost display on '+car.name)
      const indicator=wheel.children.find(mesh=>mesh.material?.name==='drs-indicator')
      const lcd=display.children.find(mesh=>mesh.material?.map?.image.width===800)
      lcd.geometry.computeBoundingBox()
      const page=lcd.material.map,{x:width,y:height}=lcd.geometry.boundingBox.getSize(new T.Vector3())
      if(page.image.height!==480||Math.abs(width/height-800/480)>0.00001||Math.abs(Math.hypot(width,height)*wheel.scale.x-4.3*0.0254)>0.00001)throw Error('Formula display format on '+car.name)
      if(leds.count!==15)throw Error('Formula shift light count on '+car.name)
      const spread=cabin.root.getObjectByName('shift-lights-glow'),originalRev=sim.rev
      for(const rev of [0.35,0.82,1,0.27]){
        sim.rev=rev;cabin.update(sim)
        if(spread?.instanceMatrix!==leds.instanceMatrix||spread.instanceColor!==leds.instanceColor||spread.visible!==(rev>0.56))throw Error('Unsynchronized shift lights on '+car.name)
      }
      sim.rev=originalRev;cabin.update(sim)
      const {drsReady,trim,drsRequest,lastPaddle}=sim,context=page.image.getContext('2d')
      const {reverseTime,speed,gear,steer}=sim
      const readout=cabin.root.getObjectByName('steering-readout').material.map.image.getContext('2d')
      const fill=context.fillText,draw=readout.fillText
      let panelGear,overlayGear,caption
      context.fillText=function(text,east,down,...args){
        if(east===112&&down===221)panelGear=String(text)
        fill.call(this,text,east,down,...args)
      }
      readout.fillText=function(text,east,down,...args){
        if(down===48)overlayGear=text.split(' ')[0]
        if(down===102)caption=text
        draw.call(this,text,east,down,...args)
      }
      try{
        sim.gear=1;sim.steer=0.3
        for(const [velocity,reverseDelay,expected] of [[-1.3,0,'1'],[0,0.43,'R'],[-1.3,0,'1']]){
          panelGear=overlayGear=caption=undefined
          sim.speed=velocity;sim.reverseTime=reverseDelay;sim.clock+=0.13;cabin.update(sim)
          if(panelGear!==expected||overlayGear!==expected)throw Error('Driver display reverse mismatch on '+car.name+' read '+panelGear+' and '+overlayGear+' expected '+expected)
          if(velocity<0&&caption!=='车辆后溜')throw Error('Missing rollback warning on '+car.name)
        }
      }finally{
        delete context.fillText;delete readout.fillText
        Object.assign(sim,{reverseTime,speed,gear,steer});sim.clock+=0.16;cabin.update(sim)
      }
      const thumb=cabin.root.getObjectByName('drs-thumb'),button=wheel.getObjectByName('drs-switch')
      sim.drsRequest=undefined
      for(const [ready,ratio] of [[true,0],[true,1],[false,0]]){
        const tint=ready&&!sim.settings.wet?(ratio?0x62ffaa:0xffdf74):ratio?0xffdf74:0x43454b
        sim.drsReady=ready;sim.trim=ratio;sim.clock+=0.08;cabin.update(sim)
        const [red,green]=context.getImageData(253,260,1,1).data
        if(indicator?.material.color.getHex()!==tint||(tint===0x43454b?green>48:tint===0x62ffaa?green-red<90:red-green<12))throw Error('DRS indication on '+car.name)
        if(button.position.z!==0||thumb.children.some(mesh=>mesh.morphTargetInfluences.some(Boolean)))throw Error('Automatic DRS moved the hand on '+car.name)
      }
      sim.drsRequest=true;sim.clock+=0.055;cabin.update(sim)
      if(button.position.z!==0||thumb.children.some(mesh=>mesh.morphTargetInfluences[0]<0.98))throw Error('DRS approach on '+car.name)
      sim.clock+=0.08;cabin.update(sim)
      if(button.position.z!==-0.0016||indicator.material.color.getHex()!==0x43454b)throw Error('DRS switch travel on '+car.name)
      checkContact(thumb,button,0.0185)
      sim.drsRequest=false;sim.clock+=0.18;cabin.update(sim)
      if(button.position.z!==0||thumb.children.some(mesh=>mesh.morphTargetInfluences.some(Boolean)))throw Error('DRS switch stuck on '+car.name)
      for(const direction of [1,-1]){
        sim.lastPaddle={direction};sim.clock+=0.05;cabin.update(sim)
        const checkTravel=paddleTravel(cabin,direction,car)
        sim.clock+=0.075;cabin.update(sim)
        checkTravel(true)
        sim.clock+=0.09;cabin.update(sim)
        checkTravel(false)
      }
      Object.assign(sim,{drsReady,trim,drsRequest,lastPaddle});sim.clock+=0.08;cabin.update(sim)
    }
    function checkSuit(cabin,bonnet,car){
      if(car.type==='F'&&bonnet?.suit==null)throw Error('Missing formula suit on '+car.name)
      for(const side of ['left','right'])for(const part of ['grip','sleeve']){
        const assembly=cabin.root.getObjectByName(side+'-'+part)
        const textile=assembly.children.find(mesh=>mesh.material?.name==='driving-suit')
        if(!textile?.material.map||textile.material.map!==textile.material.bumpMap)throw Error('Untextured '+side+' '+part+' on '+car.name)
        if(bonnet?.suit!=null&&textile.material.color.getHex()!==bonnet.suit)throw Error('Inconsistent '+side+' '+part+' on '+car.name)
        if(car.type==='C'&&part==='grip'){
          const leather=assembly.children.find(mesh=>mesh.material?.name==='perforated-glove')?.material
          if(!leather?.map||leather.map!==leather.bumpMap||leather.map===textile.material.map)throw Error('Missing classic glove grain on '+car.name)
          // Compare with the shaped slim grip, including the raised thumb
          // rest. A constant torus radius overstates air gaps on its inside.
          let clearance=Infinity
          assembly.traverse(mesh=>{
            if(!mesh.isMesh)return
            const position=mesh.geometry.attributes.position
            for(let vertex=0;vertex<position.count;vertex++){
              const y=position.getY(vertex),radial=Math.hypot(0.19+position.getX(vertex),y)
              const distance=Math.hypot(radial-.19,position.getZ(vertex)),level=y/radial
              const thumb=Math.exp(-((level-.265)**2)/.006)*(Math.max(0,.19-radial)/distance)**2
              const grip=1-T.MathUtils.smoothstep(Math.abs(level),.29,.57)
              clearance=Math.min(clearance,distance-(.016+.001344*grip+.00252*thumb))
            }
          })
          if(!(clearance>=.00023&&clearance<.00025))throw Error('Classic rim contact on '+side+' of '+car.name+' at '+clearance)
        }
        // The skinned sleeve also parents its wrist bone; only the batched meshes count.
        if(part==='sleeve'&&assembly.children.filter(node=>node.isMesh).length>4)throw Error('Unbatched sleeve on '+car.name)
      }
    }
    function checkRange(cabin,sim,car){
      const wheel=cabin.root.getObjectByName('steering-wheel'),steer=sim.steer
      const hands=['left-grip','right-grip'].map(name=>cabin.root.getObjectByName(name))
      const radians=steeringTravel(car)*Math.PI/360
      const sample=hand=>hand.position.clone().multiply(hand.parent.scale).applyQuaternion(hand.parent.quaternion).add(hand.parent.position)
      sim.clock+=0.51;cabin.update(sim)
      for(let index=-16;index<=16;index++){
        sim.steer=steeringLock(car)*index/16;cabin.update(sim)
        if(Math.abs(wheel.rotation.z+radians*index/16)>0.0001)throw Error('Steering range on '+car.name)
        const [left,right]=hands.map(sample)
        if(!(left.distanceTo(right)>0.17)||left.z<wheel.position.z-0.001||right.z<wheel.position.z-0.001)throw Error('Hand overlap on '+car.name)
        if([1,2,4].includes(car.id))for(const hand of hands){
          const expected=hand.position.clone().multiply(wheel.scale).applyQuaternion(wheel.quaternion).add(wheel.position)
          if(expected.distanceTo(sample(hand))>0.00001)throw Error('Formula grip lost on '+car.name)
        }
      }
      sim.steer=steer;cabin.update(sim)
    }
    function checkShoulders(cabin,sim,car){
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const display=cluster.children.find(node=>node.material?.map?.image.width===1440)
      const prototype=car.type!=='G',center=prototype?1204:[1200,240,1200,1200,240,240,720,720][car.id-15]
      const ctx=display.material.map.image.getContext('2d')
      const saved=sim.wheels.map(({innerTemp,outerTemp,rimDamage,suspensionDamage,leakRate,pressureLoss})=>({innerTemp,outerTemp,rimDamage,suspensionDamage,leakRate,pressureLoss}))
      const damage=sim.settings.damage
      sim.settings.damage=true
      for(const wheel of sim.wheels){
        wheel.innerTemp=sim.setup.optimum+33;wheel.outerTemp=sim.setup.optimum-27
        wheel.rimDamage=wheel.side<0?0.23:0;wheel.suspensionDamage=wheel.front?0.53:0
        wheel.leakRate=0
      }
      sim.clock+=0.08;cabin.update(sim)
      for(const wheel of sim.wheels){
        const east=center+wheel.side*(prototype?110:114),down=prototype?wheel.front?183:295:wheel.front?164:287
        for(const side of [-1,1]){
          const [red,,blue]=ctx.getImageData(east+side*65,down,1,1).data
          if((blue-red)*side*wheel.side<110)throw Error('Tread orientation on '+car.name)
        }
      }
      for(const enabled of [true,false]){
        sim.settings.damage=enabled;sim.clock+=0.08;cabin.update(sim)
        for(const wheel of sim.wheels){
          const east=center+wheel.side*(prototype?110:114),down=prototype?wheel.front?255:367:wheel.front?246:369
          const [red,green,blue]=ctx.getImageData(east+(prototype?98:31),down-14,1,1).data
          const warning=red>215&&red-blue>100
          if(warning!==(enabled&&(wheel.front||wheel.side<0))||warning&&(green<135)!==wheel.front)throw Error('Corner damage warning on '+car.name)
          if(enabled&&wheel.front&&wheel.side<0){
            const [rimRed,rimGreen]=ctx.getImageData(east+(prototype?25:2),down-14,1,1).data
            if(rimRed<215||rimGreen<135)throw Error('Rim severity masked on '+car.name)
          }
        }
      }
      sim.settings.damage=true
      const corner=sim.wheels.find(wheel=>wheel.side>0&&!wheel.front)
      corner.leakRate=0.11;corner.pressureLoss=0.24;sim.clock+=0.08;cabin.update(sim)
      const alert=ctx.getImageData(center+(prototype?110:114)-93,prototype?353:355,1,1).data
      if(alert[0]<215||alert[1]>135)throw Error('Tyre leak alert on '+car.name)
      const channel=center+(prototype?110:114),row=prototype?367:369
      corner.rimDamage=0.26;corner.suspensionDamage=0.72;sim.clock+=0.08;cabin.update(sim)
      for(const [offset,severe] of prototype?[[-96,true],[26,false],[98,true]]:[[2,false],[31,true]]){
        const [red,green]=ctx.getImageData(channel+offset,row-14,1,1).data
        if(red<215||(green<135)!==severe)throw Error('Compound corner warning on '+car.name+' offset '+offset+' RG '+red+' '+green)
      }
      if(!prototype){
        const glyphs=ctx.getImageData(channel-105,row-17,80,17).data
        if(!glyphs.some((value,index)=>index%4===0&&value>215&&glyphs[index+1]<135))throw Error('Missing combined tyre loss text on '+car.name)
      }
      sim.settings.damage=damage
      sim.wheels.forEach((wheel,index)=>Object.assign(wheel,saved[index]))
      sim.clock+=0.08;cabin.update(sim)
    }
    function checkPressures(cabin,sim,car){
      let face
      cabin.root.traverse(node=>{
        const image=node.material?.map?.image
        if(image?.width===(car.id===52?840:car.id===45?864:1440)&&image.height===(car.id===52?270:car.id===45?396:416))face=image
      })
      if(!face)throw Error('Missing tyre monitor on '+car.name)
      const context=face.getContext('2d'),original=context.fillText,damage=sim.settings.damage
      const saved=sim.wheels.map(({pressureKPa,hotPressureKPa})=>({pressureKPa,hotPressureKPa})),pressures=[185.1,210.2,243.9,undefined],drawn=new Map()
      try{
        sim.settings.damage=false
        context.fillText=function(value,...args){drawn.set(value,this.fillStyle);return original.call(this,value,...args)}
        sim.wheels.forEach((wheel,index)=>Object.assign(wheel,{pressureKPa:pressures[index],hotPressureKPa:250}))
        sim.clock+=0.2;cabin.update(sim)
        const badge=car.type==='P'||car.type==='G'||car.id===40
        const warning=badge?'TP 1.85':'1.85'
        for(const value of [warning,'2.10','2.44','–']){
          const tint=drawn.get(value)
          if(!tint||(value===warning?tint!==(badge?'#070c12':'#ffbe41'):tint==='#ffbe41'))throw Error('Tyre pressure display '+value+' on '+car.name)
        }
      }finally{
        context.fillText=original;sim.settings.damage=damage
        sim.wheels.forEach((wheel,index)=>Object.assign(wheel,saved[index]))
        sim.clock+=0.2;cabin.update(sim)
      }
    }
    function checkBladeSync(cabin,sim,exterior){
      const clock=sim.clock,speed=sim.speed,rivals=sim.rivals
      const arms=cabin.wiperBlades.map((blade,index)=>cabin.root.getObjectByName('wiper-'+index))
      const baseline=[]
      sim.rivals=[]
      for(const pace of [0,84]){
        sim.speed=pace
        const cycleRate=0.9+0.46*(0.36+0.53*pace/84)
        const period=1/cycleRate+Math.max(0.055,1.32-1.67*(0.36+0.53*pace/84))
        for(const fps of [120,30,15]){
          sim.clock=clock+1
          cabin.updateWipers(sim)
          if(sim.wiperReturnAt!==null||sim.wiperReverseAt!==null)throw Error('Uncleared wiper events on '+sim.car.name)
          for(let frame=1;frame<=fps*7;frame++){
            sim.clock=clock+1+frame/fps
            const stroke=cabin.updateWipers(sim)
            for(const [ratio,timestamp] of [[0.5,sim.wiperReverseAt],[1,sim.wiperReturnAt]]){
              const first=ratio/cycleRate,previous=Math.floor((frame/fps-first)/period)
              if(previous<0?timestamp!==null:!(Math.abs(timestamp-(clock+1+first+previous*period))<1e-7))throw Error('Wiper timing at '+fps+' Hz on '+sim.car.name)
            }
            if(frame%(fps/15)!==0)continue
            const index=frame*15/fps
            if(fps===120)baseline[index]=stroke
            else if(Math.abs(baseline[index]-stroke)>0.00001)throw Error('Frame-dependent blade on '+sim.car.name+' at '+fps)
            exterior.update(stroke)
            for(const [index,arm] of arms.entries()){
              const rotation=exterior.startAngle+exterior.angleSpan*exterior.sweep
              if(Math.abs(arm.rotation.z+Math.sign(exterior.scale[index])*rotation)>1e-6)throw Error('Wiper model disagreement on '+sim.car.name)
            }
            if(cabin.updateWipers(sim)!==stroke)throw Error('Wiper moved during pause on '+sim.car.name)
          }
        }
        if(pace===84){
          const start=clock+1,serial=sim.resetSerial
          sim.clock=start;cabin.updateWipers(sim)
          sim.clock=start+0.58;cabin.updateWipers(sim)
          sim.clock=start+1.25;cabin.updateWipers(sim)
          const reverse=start+period+0.5/cycleRate,park=start+1/cycleRate
          if(!(Math.abs(sim.wiperReverseAt-reverse)<1e-7&&Math.abs(sim.wiperReturnAt-park)<1e-7))throw Error('Dropped wiper turn on '+sim.car.name)
          for(const reset of [true,false]){
            if(reset)sim.resetSerial++
            else sim.settings.wet=false
            if(cabin.updateWipers(sim)!==0||sim.wiperPhase||sim.wiperReturnAt!==null||sim.wiperReverseAt!==null)throw Error('Old wiper event after '+(reset?'restart':'dry transition')+' on '+sim.car.name)
            if(reset){sim.clock+=0.51;cabin.updateWipers(sim)}
          }
          sim.resetSerial=serial;sim.settings.wet=true
        }
      }
      Object.assign(sim,{clock,speed,rivals});exterior.update(cabin.updateWipers(sim))
    }
    function checkWindscreen(cabin,sim,bonnet){
      if(sim.car.type==='C'||sim.car.type==='P'){
        const prototype=sim.car.type==='P'
        const hood=cabin.root.getObjectByName(prototype?'endurance-bonnet':'classic-bonnet')
        const cluster=cabin.root.getObjectByName('instrument-cluster')
        for(const corner of hood.children){
          corner.geometry.computeBoundingBox()
          if(!(corner.geometry.boundingBox.max.z+hood.position.z<cluster.position.z-0.066))throw Error('Bonnet enters gauge housing on '+sim.car.name)
        }
        if(sim.car.id===13&&bonnet){
          hood.updateWorldMatrix(true,true)
          const down=new T.Vector3(0,-1,0).transformDirection(hood.matrixWorld)
          for(const side of [-1,1]){
            const target=new T.Vector3(...bonnet.cap(side,-1.062,0.79,0.081))
            target.x+=side*0.008
            const ray=new T.Raycaster(hood.localToWorld(target),down)
            const lid=ray.intersectObjects(hood.children)[0]
            if(!lid||Math.abs(hood.worldToLocal(lid.point).y-bonnet.cap(side,-1.062,0.79,0.021)[1])>0.004)throw Error('GT40 filler height on side '+side)
          }
        }
        if(prototype){
          const shape=prototypeBody(sim.car),position=hood.children.find(mesh=>mesh.material.isMeshPhysicalMaterial).geometry.attributes.position
          const surround=cabin.root.getObjectByName('endurance-surround'),rear=cabin.root.getObjectByName('interior-mirror-lens')
          const {width,height}=rear.geometry.parameters,ray=new T.Raycaster(),direction=new T.Vector3(),eye=new T.Vector3()
          cabin.root.updateMatrixWorld(true)
          for(const lift of [-0.04,0,0.09])for(const reach of [-0.06,0,0.12]){
            eye.set(0,lift,reach).applyMatrix4(cabin.root.matrixWorld)
            for(let index=-5;index<=5;index++)for(const edge of [-0.48,0,0.48]){
              direction.set(width*index*0.098,height*edge,0).applyMatrix4(rear.matrixWorld).sub(eye)
              ray.far=direction.length();ray.set(eye,direction.normalize())
              if(ray.intersectObject(surround).length)throw Error('Header blocks rear screen on '+sim.car.name+' at '+[lift,reach,index,edge])
            }
          }
          const seam=new T.Vector3(),point=new T.Vector3(),joins=new Map()
          const edge=new T.Vector3(),normal=new T.Vector3()
          for(const mesh of hood.children){
            const vertices=mesh.geometry.attributes.position
            for(let index=0;index<vertices.count;index+=3){
              point.fromBufferAttribute(vertices,index)
              edge.fromBufferAttribute(vertices,index+1).sub(point)
              normal.fromBufferAttribute(vertices,index+2).sub(point).cross(edge)
              if(!(normal.lengthSq()>1e-18))throw Error('Collapsed bonnet face on '+sim.car.name+' at '+point.toArray())
            }
          }
          const key=point=>Math.fround(point.x)+','+Math.fround(point.y)+','+Math.fround(point.z)
          for(const side of [-1,1]){
            for(let step=0;step<=77;step++){
              const depth=T.MathUtils.lerp(shape.front,shape.windshield,step/77)
              seam.fromArray(shape.center(side,depth,1));point.fromArray(shape.crown(side,depth,0))
              if(point.distanceToSquared(seam)>1e-10)throw Error('Open wing seam on '+sim.car.name+' at '+depth)
              if(bonnet?.fixed&&seam.z<-bonnet.fixed)seam.z=-bonnet.fixed+(Math.fround(seam.z)+bonnet.fixed)*bonnet.forward
              joins.set(key(seam),step===0||step===77?3:6)
            }
          }
          for(let index=0;index<position.count;index++){
            const id=key(point.fromBufferAttribute(position,index))
            if(joins.has(id))joins.set(id,joins.get(id)-1)
          }
          for(const [id,missing] of joins)if(missing>0)throw Error('Missing wing seam vertices on '+sim.car.name+' at '+id)
        }
      }
      const single=['P','C'].includes(sim.car.type)||[0,23].includes(sim.car.id)
      const hasFrit=!'PGCR'.includes(sim.car.type)
      cabin.updateWipers(sim,true)
      const shape=cabin.root.getObjectByName('windshield-droplets').userData.screenShape
      if(sim.windscreenShape!==shape)throw Error('Detached wet audio shape on '+sim.car.name)
      if(sim.car.type==='F'||!bonnet?.screenSample)return
      const pane=cabin.root.getObjectByName('windscreen-plane')
      const lower=bonnet.screenSample(0.68,0.16),upper=bonnet.screenSample(0.68,0.84)
      const angle=Math.atan2(upper[2]-lower[2],upper[1]-lower[1])
      if(!shape?.normal||shape.normal.x!==0||Math.abs(shape.normal.y-Math.sin(angle))>1e-6||Math.abs(shape.normal.z+Math.cos(angle))>1e-6)throw Error('Wrong exterior windscreen normal on '+sim.car.name)
      if(!pane||Math.abs(pane.rotation.x-angle)>1e-6||angle<=0||angle>=Math.PI/2)throw Error('Windscreen inclination on '+sim.car.name)
      const band=pane.getObjectByName('windscreen-frit'),drops=pane.getObjectByName('windshield-droplets'),sheet=pane.getObjectByName('windshield-spray')
      if(!drops||!sheet||hasFrit&&band?.material.map.image.height!==224||!pane.getObjectByName('wiper-0')||Boolean(pane.getObjectByName('wiper-1'))===single)throw Error('Separated glass layers on '+sim.car.name)
      const edge=band?.geometry.attributes.position,point=new T.Vector3()
      const mirrors=cabin.root.getObjectsByProperty('name',sim.car.id===31?'twin-mirror-lens':sim.car.id===23?'valkyrie-monitor':'interior-mirror-lens')
      if(mirrors.length!==(sim.car.id===31?2:sim.car.id===23?3:1))throw Error('Interior mirror count on '+sim.car.name)
      pane.updateWorldMatrix(true,false)
      if(!sim.settings.wet){
        const inverse=pane.matrixWorld.clone().invert(),local=new T.Matrix4()
        let closestArm=-Infinity,farthestMount=Infinity
        function depth(group,arm){
          group.updateWorldMatrix(true,true)
          group.traverse(part=>{
            if(!part.isMesh)return
            local.multiplyMatrices(inverse,part.matrixWorld)
            const vertices=part.geometry.attributes.position
            for(let vertex=0;vertex<vertices.count;vertex++){
              point.fromBufferAttribute(vertices,vertex).applyMatrix4(local)
              if(arm)closestArm=Math.max(closestArm,point.z)
              else farthestMount=Math.min(farthestMount,point.z)
            }
          })
        }
        for(const mirror of mirrors)depth(mirror.parent,false)
        for(const [index] of cabin.wiperBlades.entries())depth(pane.getObjectByName('wiper-'+index),true)
        const clearance=(farthestMount-closestArm)*pane.scale.x
        if(!Number.isFinite(clearance)||clearance<0.00499)throw Error('Wiper arm and mirror overlap on '+sim.car.name+' at '+clearance)
      }
      for(const mirror of mirrors){
        mirror.updateWorldMatrix(true,false)
        if(sim.car.type==='C'&&!sim.settings.wet){
          const housing=mirror.parent.getObjectByName('interior-mirror-housing')
          housing.updateWorldMatrix(true,true)
          const {width,height}=mirror.geometry.parameters
          const ray=new T.Raycaster(),direction=new T.Vector3(0,0,-1).transformDirection(mirror.parent.matrixWorld)
          ray.far=0.06
          for(const side of [-1,1])for(const vertical of [-1,1])for(const degrees of [15,30,45,60,75]){
            const angle=degrees*Math.PI/180
            for(const margin of [0.002,0.004,0.007,0.009]){
              const east=width/2-0.019+(0.019+margin)*Math.cos(angle),up=height/2-0.019+(0.019+margin)*Math.sin(angle)
              point.set(side*east,vertical*up,0.03).applyMatrix4(mirror.parent.matrixWorld)
              ray.set(point,direction)
              const hit=ray.intersectObject(housing,true)[0]
              if(margin===0.009?hit:!hit||hit.distance<(margin===0.007?0.016:0.0129)||hit.distance>(margin===0.002?0.0131:margin===0.004?0.0136:0.022))throw Error('Mirror corner at '+degrees+'° offset '+margin+' on '+sim.car.name)
            }
          }
        }
        if(sim.car.id===31){
          const housing=mirror.parent.getObjectByName('twin-mirror-housing')
          const ray=new T.Raycaster(),eye=cabin.root.getWorldPosition(new T.Vector3())
          housing.updateWorldMatrix(true,true)
          for(const up of [-0.019,0,0.019])for(let column=-8;column<=8;column++){
            point.set(column*0.011,up,0).applyMatrix4(mirror.matrixWorld).sub(eye)
            ray.far=point.length()-0.0001;ray.set(eye,point.normalize())
            if(ray.intersectObject(housing,true).length)throw Error('McLaren mirror housing covers lens')
          }
        }
        const toGlass=pane.matrixWorld.clone().invert().multiply(mirror.matrixWorld)
        const lens=mirror.geometry.attributes.position
        for(let index=0;index<lens.count;index++){
          point.fromBufferAttribute(lens,index).applyMatrix4(toGlass)
          if((point.z+0.971)*pane.scale.x<0.061)throw Error('Interior mirror crosses wet glass on '+sim.car.name)
        }
      }
      const direction=cabin.eyeOffset>0?-1:1
      const bonnetGroup=cabin.root.children.find(node=>node.name.endsWith('-bonnet'))
      if(bonnetGroup){
        const pass=[...bonnetGroup.children].sort((first,second)=>first.renderOrder-second.renderOrder)
        let cleared=0
        const sink={clearDepth(){cleared++}}
        if(bonnetGroup.renderOrder>=pane.renderOrder||pass.at(-1).frustumCulled||pass.at(-1).renderOrder<=pass.at(-2).renderOrder)throw Error('Bonnet order on '+sim.car.name)
        for(const part of pass){
          if(cleared||part.material.transparent||!part.material.depthWrite)throw Error('Incomplete bonnet depth on '+sim.car.name)
          part.onAfterRender(sink)
        }
        if(cleared!==1||!drops.material.depthTest||!sheet.material.depthTest)throw Error('Bonnet hides wet glass on '+sim.car.name)
      }
      for(const [index,blade] of cabin.wiperBlades.entries()){
        const arm=pane.getObjectByName('wiper-'+index)
        if(blade.plane!==pane.matrix.elements)throw Error('Detached blade audio transform on '+sim.car.name)
        if(Math.sign(arm.position.x)!==direction||blade.direction!==direction)throw Error('Mirrored wiper pivot on '+sim.car.name)
        const strip=arm.children.find(mesh=>mesh.material.color.getHex()===0x34353b)
        const vertices=strip.geometry.attributes.position,contact=new Float32Array(15).fill(-Infinity)
        for(let vertex=0;vertex<vertices.count;vertex++){
          if(vertices.getZ(vertex)>0.01)continue
          const station=Math.round(((vertices.getX(vertex)+0.356)/blade.length+0.5)*14)
          contact[station]=Math.max(contact[station],vertices.getZ(vertex)+arm.position.z)
        }
        if(contact.some(depth=>Math.abs(depth+0.973)>0.00012))throw Error('Blade contact on '+sim.car.name)
        for(let step=0;step<=32;step++){
          const phase=blade.angleSpan*step/32-blade.angle
          for(const radius of [0.356-blade.length/2,0.356,0.356+blade.length/2]){
            const east=arm.position.x+direction*(-radius*Math.cos(phase)+0.008*Math.sin(phase))
            const up=arm.position.y+radius*Math.sin(phase)+0.008*Math.cos(phase)
            if(Math.abs(east+0.45*cabin.eyeOffset)>0.743-0.31*(up+0.235)||up< -0.243||up>0.693)throw Error('Wiper leaves windscreen on '+sim.car.name+' at '+step)
          }
        }
      }
      for(let index=0;index<(edge?.count??0);index++){
        point.fromBufferAttribute(edge,index).applyMatrix4(pane.matrix)
        if(point.y> -0.12||point.z> -0.77)throw Error('Frit in driving view on '+sim.car.name)
      }
      if(!sim.settings.wet)return
      const {position}=drops.geometry.attributes
      if(position.count!==(single?1283:1379)||drops.geometry.drawRange.count<80)throw Error('Inclined glass water budget on '+sim.car.name)
      for(let index=0;index<drops.geometry.drawRange.count;index++){
        point.fromBufferAttribute(position,index)
        if(Math.abs(point.x+0.45*cabin.eyeOffset)>0.743-0.31*(point.y+0.235)+1e-5)throw Error('Water outside windscreen on '+sim.car.name)
        point.applyMatrix4(pane.matrix)
        if(!(point.z< -0.08))throw Error('Water behind eye on '+sim.car.name)
      }
    }
    function checkCabinTrim(cabin,sim){
      if(![33,34,45,47,52,53,54,60,61].includes(sim.car.id))return
      const initial=sim.settings.quality
      const detail=()=>cabin.root.getObjectByName('cabin-trim-detail')
      sim.settings.quality=1;cabin.update(sim)
      if(detail()?.visible)throw Error('Low quality trim on '+sim.car.name)
      sim.settings.quality=1.5;cabin.update(sim)
      const group=detail()
      // Dedicated seat and bottle assemblies have separate mesh budgets.
      const trim=group?.children.filter(node=>node.isMesh)
      if(!group?.visible||trim.length>4)throw Error('Cabin trim batches on '+sim.car.name)
      const triangles=trim.reduce((total,child)=>total+child.geometry.attributes.position.count/3,0)
      if(!(triangles>0&&triangles<=1750))throw Error('Cabin trim budget on '+sim.car.name+' '+triangles)
      cabin.root.updateMatrixWorld(true)
      const blockers=[group,...cabin.root.children.filter(node=>node.isMesh&&!node.material.transparent)]
      const ray=new T.Raycaster(),eye=cabin.root.getWorldPosition(new T.Vector3()),target=new T.Vector3()
      function visible(mesh,east,up,south){
        target.set(east,up,south).applyMatrix4(mesh.matrixWorld).sub(eye)
        ray.far=target.length()-0.0005;ray.set(eye,target.normalize())
        const hit=ray.intersectObjects(blockers)[0]
        if(hit)throw Error('Trim obstructs '+mesh.name+' on '+sim.car.name+' at '+hit.point.toArray())
      }
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const ultra=sim.car.id===47,coupe=sim.car.id===60||sim.car.id===61,wide=sim.car.id<=34||coupe
      for(const side of [-1,1])for(const up of ultra?[-0.019,0,0.019]:[-0.04,0,0.04]){
        for(const across of ultra?[0,0.04,0.075]:wide?[0,0.095,0.177]:[0,0.067,0.12])visible(cluster,side*across,up,ultra?0.023:0.004)
      }
      const glass=cabin.root.getObjectByName('door-mirror-lens')
      for(const part of [-0.68,0,0.68])visible(glass,(glass.userData.radii?.[0]??0.068)*part,0,0)
      const rs=sim.car.id===33,axis=new T.Vector3(0,1,0),origin=new T.Vector3(-0.44,-0.219,-0.455)
      const camera=new T.PerspectiveCamera(cabin.fov(16/9),16/9,0.01,4)
      for(const along of [0.1,0.25,0.5,0.75,0.9]){
        const bow=Math.sin(along*Math.PI)
        target.set((along-0.5)*0.112,(rs?-0.007:0.003)*bow,0.013+bow*(rs?0.028:0.021)).applyAxisAngle(axis,0.57).add(origin)
        const pixel=target.clone().project(camera)
        if(Math.abs(pixel.x)>1||Math.abs(pixel.y)>1)throw Error('Door pull outside view on '+sim.car.name)
        target.applyMatrix4(cabin.root.matrixWorld)
        ray.far=Infinity;ray.set(eye,target.clone().sub(eye).normalize())
        const hit=ray.intersectObjects(blockers)[0]
        if(!hit||hit.point.distanceTo(target)>0.001||hit.object.material.color.getHex()!==(rs?0xd71d17:sim.car.id===54?0xd7b78f:sim.car.id===60?0x3e4044:0xa3a6ac))throw Error('Door pull hidden on '+sim.car.name+' at '+along)
        const finish=hit.object.material
        if(rs?finish.metalness!==0||finish.roughness<0.9||!finish.bumpMap:finish.metalness<0.6)throw Error('Door pull finish on '+sim.car.name)
      }
      const switches=coupe?2:wide?0:4
      for(let index=0;index<switches+(coupe?1:0);index++){
        const rotary=index===switches
        target.set(rotary?0.043:0.016+(index-1.5)*0.026,-0.048,rotary?0.028:0.02358).applyAxisAngle(axis,0.57).add(origin)
        const pixel=target.clone().project(camera)
        if(Math.abs(pixel.x)>1||Math.abs(pixel.y)>1)throw Error('Window switch outside view on '+sim.car.name)
        target.applyMatrix4(cabin.root.matrixWorld)
        ray.set(eye,target.clone().sub(eye).normalize())
        const hit=ray.intersectObjects(blockers)[0]
        if(!hit||hit.point.distanceTo(target)>0.001)throw Error('Window switch hidden on '+sim.car.name+' at '+index)
      }
      sim.settings.quality=1;cabin.update(sim)
      if(group.visible)throw Error('Cabin trim still visible on '+sim.car.name)
      sim.settings.quality=2;cabin.update(sim)
      if(detail()!==group||!group.visible)throw Error('Repeated trim allocation on '+sim.car.name)
      sim.settings.quality=initial;cabin.update(sim)
    }
    function checkDialVisibility(cabin,sim){
      const {car,steer}=sim
      if(![3,5,11,12,13,14,29,31,32,36,38,39,41,42,43,48,51,57,58,59].includes(car.id))return
      sim.steer=0;cabin.update(sim);cabin.root.updateMatrixWorld(true)
      const steering=cabin.root.getObjectByName('steering-wheel'),cluster=cabin.root.getObjectByName('instrument-cluster')
      const driver=['left-grip','right-grip','left-sleeve','right-sleeve'].map(name=>cabin.root.getObjectByName(name))
      const blockers=[steering,...driver,...cabin.root.children.filter(node=>node.isMesh&&!node.material.transparent)]
      for(const needle of cluster.children.filter(node=>node.name.endsWith('-needle'))){
        if(needle.children.length!==1||!needle.children[0].isMesh)throw Error(car.name+' unbatched '+needle.name)
      }
      const ray=new T.Raycaster(),point=new T.Vector3(),eye=cabin.root.getWorldPosition(new T.Vector3())
      function checkSightline(target,part='dial'){
        target.sub(eye);ray.far=target.length()-0.0005;ray.set(eye,target.normalize())
        const hit=ray.intersectObjects(blockers)[0]
        if(hit)throw Error(car.name+' obstructed '+part+' at '+hit.point.toArray()+' by '+(hit.object.parent.name||'dash'))
      }
      const nsx=car.id===38,spyder=car.id===29,fit=car.id===58,dual=nsx||car.id===59
      if(nsx)for(const name of ['nsx-power-lamp','nsx-limit-lamp'])checkSightline(cabin.root.getObjectByName(name).getWorldPosition(point))
      if(car.id===3){
        for(const [name,width] of [['mp44-tach',0.105],['mp44-lcd',0.057]]){
          const display=cluster.getObjectByName(name)
          for(const rise of [-0.011,0,0.011])for(let index=-8;index<=8;index++){
            point.set(width*index/8,rise,0.00325)
            checkSightline(point.applyMatrix4(display.matrixWorld))
          }
        }
      }else if(car.id===5||car.id===11||car.type==='C'){
        const count=car.id===12?3:car.id===13?8:car.type==='C'?5:car.id===5?4:3
        const glass=cluster.children.filter(node=>node.material?.name==='dial-crystal')
        if(glass.length!==1||!glass[0].material.transparent||glass[0].material.depthWrite)throw Error('Crystal material on '+car.name)
        const normals=glass[0].geometry.attributes.normal
        for(let index=0;index<normals.count;index++)if(normals.getZ(index)<0.9)throw Error('Reversed dial lens on '+car.name)
        blockers.push(...cluster.children.filter(node=>node.material?.isMeshStandardMaterial))
        if(car.id===5||car.id===11){
          const lamps=cluster.getObjectByName('mechanical-warnings'),mount=new T.Matrix4()
          if(lamps?.count!==3||!lamps.material.vertexColors)throw Error('Missing warning lamps on '+car.name)
          const prism=lamps.geometry.attributes.color
          let brightest=0,darkest=Infinity
          for(let index=0;index<prism.count;index++){
            brightest=Math.max(brightest,prism.getX(index));darkest=Math.min(darkest,prism.getX(index))
          }
          if(brightest<2||darkest>0.5)throw Error('Flat warning lamps on '+car.name)
          for(let index=0;index<3;index++){
            lamps.getMatrixAt(index,mount)
            for(const across of [-0.003,0,0.003]){
              point.set(across,0,0.0034).applyMatrix4(mount)
              checkSightline(point.applyMatrix4(lamps.matrixWorld))
            }
            for(const across of [-0.008,0,0.008]){
              point.set(across,-0.0114,-0.002).applyMatrix4(mount)
              checkSightline(point.applyMatrix4(lamps.matrixWorld))
            }
          }
        }
        if(car.type==='C'){
          blockers.push(cabin.root.getObjectByName('classic-bonnet'))
          const switches=cabin.root.getObjectByName(['kurzheck-switches','gt40-fuseboard','p4-switches'][car.id-12])
          if(car.id===12){
            for(const up of [0.022,-0.019])for(let index=0;index<4;index++){
              point.set(-0.096+index*0.036,up,0.012).applyMatrix4(switches.matrixWorld)
              checkSightline(point,'switch '+index)
            }
            for(const [east,up] of [[-0.078,0.04],[-0.006,0.04],[-0.096,0],[-0.043,0],[0.011,0]]){
              point.set(east,up,0.009).applyMatrix4(switches.matrixWorld)
              checkSightline(point,'switch label '+east)
            }
          }
          if(car.id===14)for(let index=0;index<4;index++)for(const height of [-0.006,0.023]){
            point.set(-0.094+index*0.038,height,0.008).applyMatrix4(switches.matrixWorld)
            checkSightline(point,'switch '+index)
          }
          if(car.id===14)for(const across of [0.0245,0.048,0.0715]){
            point.set(across,-0.042,0.0062).applyMatrix4(switches.matrixWorld)
            checkSightline(point,'battery label')
          }
          if(car.id===14){
            const axis=new T.Vector3(0,0,-1).transformDirection(switches.matrixWorld)
            const master=new T.Raycaster(new T.Vector3(),axis)
            const scale=switches.getWorldScale(new T.Vector3()).z
            for(const [east,up,level] of [[0.077,-0.002,0.04],[0.077,0,0.041],[0.077,-0.004,0.041],[0.062,0.0195,0.03978],[0.092,-0.002,0.0205],[0.104,-0.002,0.01666]]){
              master.ray.origin.set(east,up,0.05).applyMatrix4(switches.matrixWorld)
              const hit=master.intersectObject(switches)[0]
              if(!hit||Math.abs(0.05-hit.distance/scale-level)>0.00009)throw Error('330 P4 master switch at '+east+','+up)
            }
          }
          if(car.id===13)for(let fuse=0;fuse<8;fuse++)for(const height of [-0.024,0,0.024]){
            point.set(-0.098+fuse*0.018,height,0.019).applyMatrix4(switches.matrixWorld)
            checkSightline(point,'fuse '+fuse)
          }
          blockers.push(switches)
          if(car.id===13){
            const vent=cluster.getObjectByName('gt40-vent')
            for(const offset of [-0.027,0,0.027]){
              point.set(offset,0,0.02).applyMatrix4(vent.matrixWorld)
              checkSightline(point,'driver vent')
            }
          }
          const mirror=cabin.root.getObjectByName('door-mirror-lens')
          const [width,height]=mirror.userData.radii??[0.068,0.032]
          checkSightline(mirror.getWorldPosition(point),'mirror center')
          for(const radius of [0.52,0.91])for(let index=0;index<20;index++){
            const angle=index*Math.PI/10
            point.set(width*radius*Math.cos(angle),height*radius*Math.sin(angle),0)
            checkSightline(point.applyMatrix4(mirror.matrixWorld),'mirror lens')
          }
        }
        if(car.type==='P')blockers.push(cabin.root.getObjectByName('endurance-bonnet'))
        const probe=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1).transformDirection(cluster.matrixWorld))
        const depthScale=cluster.getWorldScale(new T.Vector3()).z
        const fittings=cluster.children.filter(node=>node.material?.isMeshStandardMaterial)
        for(let index=0;index<count;index++){
          const gauge=cluster.getObjectByName('gauge-'+index),center=gauge.position,radius=gauge.userData.radius
          if(!(radius>0.02&&radius<0.07))throw Error('Invalid analogue dial size on '+car.name)
          const slot=0.4+index*2.4
          for(const across of [-0.00075,0,0.00075]){
            probe.ray.origin.set(center.x-across*Math.sin(slot),center.y+across*Math.cos(slot),0.021).applyMatrix4(cluster.matrixWorld)
            const hit=probe.intersectObjects(fittings,false)[0],depth=0.021-hit?.distance/depthScale
            if(!hit||Math.abs(depth-(across?0.01:0.00966))>0.00003)throw Error('Dial spindle cap on '+car.name+' gauge '+index+' depth '+depth)
          }
          for(const [fraction,min,max] of [[0.04,0.0105,0.012],[0.91,0.00595,0.008],[0.999,0.005,car.id===13&&index>=5?0.0053:0.0074]]){
            probe.ray.origin.set(center.x+radius*fraction,center.y+0.00001,0.021).applyMatrix4(cluster.matrixWorld)
            const hit=probe.intersectObject(glass[0])[0],depth=0.021-hit?.distance/depthScale
            if(!(depth>=min&&depth<=max))throw Error('Dial glass clearance on '+car.name+' gauge '+index+' radius '+fraction+' depth '+depth)
          }
          for(let sample=0;sample<=36;sample++){
            const span=car.id===12?[[43,252],[218,104],[132,276]][index]:null
            const angle=index===4?Math.PI*sample/18:span?Math.PI*(span[0]+span[1]*sample/36)/180:Math.PI*(0.77+1.46*sample/36)
            point.set(center.x+radius*0.89*Math.cos(angle),center.y-radius*0.89*Math.sin(angle),0.0031)
            checkSightline(point.applyMatrix4(cluster.matrixWorld))
            if(sample%3===0){
              point.set(center.x+radius*0.62*Math.cos(angle),center.y-radius*0.62*Math.sin(angle),0.0031)
              checkSightline(point.applyMatrix4(cluster.matrixWorld),'dial '+index+' inner scale')
            }
          }
        }
        if(car.id===11){
          const segment=cluster.getObjectByName('segment-display')
          for(const east of [-0.044,0,0.044])for(const up of [-0.017,0,0.017]){
            point.set(east,up,0.0045);checkSightline(point.applyMatrix4(segment.matrixWorld))
          }
        }
      }else if(car.type==='R'){
        for(const needle of cluster.children.filter(node=>node.name.endsWith('-needle'))){
          const radius=needle.userData.scaleRadius
          for(let index=0;index<=36;index++){
            const angle=Math.PI*(0.76+1.48*index/36)
            point.set(needle.position.x+radius*Math.cos(angle),-radius*Math.sin(angle),0.0045)
            checkSightline(point.applyMatrix4(cluster.matrixWorld))
          }
        }
      }else if([32,48,51].includes(car.id)){
        const [width,height,scale,labels]={
          32:[1280,400,0.285/1280,[[237,54,102],[1035,54,100],[133,128,90],[1125,308,85],[1035,151,120],[640,350,100]]],
          48:[1600,442,0.0254*16.8/Math.hypot(1600,442),[[430,158,80],[1170,156,96],[430,227,98],[1170,231,108],[800,108,80],[800,354,100]]],
          51:[1200,480,0.0254*12.3/Math.hypot(1200,480),[[211,130,98],[990,130,96],[211,229,100],[990,229,96],[211,330,90],[600,407,53]]]
        }[car.id]
        for(const [east,down,span] of labels)for(const part of [-1,-0.5,0,0.5,1]){
          const across=(east+part*span-width/2)*scale,up=(height/2-down)*scale
          if(car.id===48)point.set(0.788*Math.sin(across/0.79),up,0.79-0.788*Math.cos(across/0.79))
          else point.set(across,up,car.id===32?0.0036:0)
          checkSightline(point.applyMatrix4(cluster.matrixWorld))
        }
      }else if(car.id===57){
        for(const radius of [0.04,0.08,0.116])for(let index=0;index<36;index++){
          const angle=Math.PI*index/18
          point.set(radius*Math.cos(angle),radius*Math.sin(angle),0.0025)
          checkSightline(point.applyMatrix4(cluster.matrixWorld))
        }
      }else{
        const spacing=dual?0.10633:car.id===39?0.114:(spyder?398:410)*0.000321
        if(car.id===31)blockers.push(cabin.root.getObjectByName('indicator-stalk'),cabin.root.getObjectByName('wiper-stalk'))
        if(car.id===31)for(const side of [-1,1])for(const offset of [-0.039,0,0.039])for(const up of [-0.073,-0.061]){
          point.set(side*spacing+offset,up,0.0072)
          checkSightline(point.applyMatrix4(cluster.matrixWorld),'LCD')
        }
        for(const side of dual?[-1,1]:[-1,0,1])for(let index=0;index<=36;index++){
          const radius=dual?0.048:fit?side?0.032:0.046:side?0.04:0.054
          const mclaren=side<0?index/18:side?(48+336*index/36)/180:0.25+1.5*index/36
          const angle=Math.PI*(car.id===31?mclaren:spyder?0.735+1.53*index/36:car.id===59?0.74+1.52*index/36:0.75+1.5*index/36)
          const across=fit?(side<0?-381:side*380)*0.000269:side*spacing
          point.set(across+radius*Math.cos(angle),-radius*Math.sin(angle),0.0065)
          checkSightline(point.applyMatrix4(cluster.matrixWorld))
        }
      }
      sim.steer=steer;cabin.update(sim)
    }
    function checkRallyDials(cabin,sim){
      const {car,rev,speed,boost,energy,gear,shift}=sim
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const map=cluster.children.find(mesh=>mesh.material?.map?.image.width===1440).material.map
      if(car.id===40){
        const context=map.image.getContext('2d'),fill=context.fillText,labels=[]
        context.fillText=function(word,...args){labels.push(String(word));fill.call(this,word,...args)}
        try{
          for(const power of [100,0,-90]){
            sim.energy={...energy,driveKW:Math.max(power,0),regenKW:Math.max(-power,0),soc:0.83}
            labels.length=0;sim.clock+=0.1;cabin.update(sim)
            if(!labels.includes('83%')||!labels.includes(power+' kW'))throw Error('Missing Rally1 hybrid reading at '+power+' kW')
          }
        }finally{context.fillText=fill;sim.energy=energy;sim.clock+=0.1;cabin.update(sim)}
        return
      }
      const temperatures=sim.wheels.map(({temperature,brakeTemp})=>({temperature,brakeTemp}))
      sim.gear=3;sim.shift=0;sim.speed=0;sim.rev=0;cabin.update(sim)
      const nextGear=sim.setup.gears[sim.gear]
      const range=(Math.ceil(car.rpm/1000)+1)*1000
      let version=map.version,shiftLamp=false
      const keys=['rpm','speed','boost']
      if(car.id===42)keys.push('tyre')
      if(car.id===43)keys.push('brake')
      for(const ratio of [0,0.373,0.875,1.05]){
        sim.rev=ratio*range/car.rpm;sim.speed=ratio*240/3.6;sim.boost=ratio
        sim.wheels.forEach((wheel,index)=>{wheel.temperature=index===3?ratio*160:0;wheel.brakeTemp=index===1?ratio*900:0})
        sim.clock+=0.008;cabin.update(sim)
        for(const key of keys){
          const pointer=cluster.getObjectByName(key+'-needle')
          if(!pointer||Math.abs(pointer.rotation.z+Math.PI*(0.76+1.48*Math.min(1,ratio)))>1e-6)throw Error('Wrong '+key+' pointer on '+car.name)
        }
        const nextRpm=sim.speed*3.6/car.limit/nextGear
        const upshift=sim.rev>=0.95&&!sim.finished&&!sim.shift&&!sim.reversing&&nextRpm>0.19&&nextRpm<0.988
        if((map.version!==version)!==(upshift!==shiftLamp))throw Error('Unexpected rally shift lamp refresh on '+car.name)
        version=map.version;shiftLamp=upshift
      }
      sim.rev=0.97
      for(const ratio of [0.12,0.75,1.01,0.74]){
        sim.speed=ratio*car.limit*nextGear/3.6
        sim.clock+=0.01;cabin.update(sim)
        const ready=ratio>0.19&&ratio<0.988
        if((map.version!==version)!==(ready!==shiftLamp))throw Error('Rally upshift at next gear ratio '+ratio+' on '+car.name)
        version=map.version;shiftLamp=ready
      }
      sim.rev=0.4;sim.clock+=0.01;cabin.update(sim)
      if((map.version!==version)!==shiftLamp)throw Error('Stale rally shift lamp on '+car.name)
      version=map.version
      sim.speed=-24/3.6;sim.clock+=0.01;cabin.update(sim)
      if(map.version===version)throw Error('Missing rally rollback warning on '+car.name)
      const rollingVersion=map.version
      sim.gear=2;sim.clock+=0.01;cabin.update(sim)
      if(map.version===rollingVersion)throw Error('Stale rally gear indicator on '+car.name)
      sim.wheels.forEach((wheel,index)=>Object.assign(wheel,temperatures[index]))
      Object.assign(sim,{rev,speed,boost,gear,shift});sim.clock+=0.1;cabin.update(sim);sim.clock+=0.5;cabin.update(sim)
    }
    function checkLapAllowance(cabin,car){
      const main=cabin.root.getObjectByName('instrument-cluster'),side=cabin.root.getObjectByName('endurance-power')
      const displays=[[main,1440],[side,768]].map(([unit,width])=>{
        const context=unit.children.find(node=>node.material?.map?.image.width===width).material.map.image.getContext('2d')
        return {context,draw:context.fillText,words:[]}
      })
      const circuit=id=>new Drive(route(tracks.find(track=>track.id===id)),car,{assist:true,wet:false})
      const limited=circuit('FR'),free=circuit('BE')
      try{
        for(const {context,draw,words} of displays)context.fillText=function(text,...args){words.push(String(text));draw.call(this,text,...args)}
        for(const [sim,spent,amount] of [[limited,0,'2.00'],[limited,1250000,'0.75'],[limited,1999900,'<0.01'],[limited,2000000,'0.00'],[limited,0,'2.00'],[free,0,'']]){
          sim.energy.soc=0.75;sim.energy.lapUsed=spent;sim.clock+=0.1
          for(const {words} of displays)words.length=0
          cabin.update(sim)
          for(const [index,{words}] of displays.entries()){
            const exhausted=spent===2000000
            if(words.includes('LAP LIMIT')!==exhausted||!words.includes('SOC 75%'))throw Error('R18 lap warning '+words)
            const expected=amount&&(!exhausted||index===1)?`LAP LEFT  ${amount} MJ`:undefined
            if(words.find(word=>word.startsWith('LAP LEFT'))!==expected)throw Error('R18 lap budget '+words)
          }
        }
      }finally{for(const {context,draw} of displays)context.fillText=draw}
    }
    function checkLiveDials(cabin,sim){
      const {car,rev,speed,boost,energy}=sim
      if(car.type==='R')return checkRallyDials(cabin,sim)
      if(![29,31,36,58,59].includes(car.id))return
      const spyder=car.id===29,nismo=car.id===36,corolla=car.id===59
      const speedRange={29:350,31:400,36:360,58:220,59:200}[car.id]
      const tach=cabin.root.getObjectByName('tach-needle'),speedometer=cabin.root.getObjectByName('speed-needle')
      const auxiliary=cabin.root.getObjectByName('aux-needle')
      if(car.id===31){
        const wiper=cabin.root.getObjectByName('wiper-stalk'),indicator=cabin.root.getObjectByName('indicator-stalk')
        const wet=sim.settings.wet
        for(const [rain,velocity] of wet?[[true,0],[true,84],[false,0]]:[[false,0]]){
          sim.settings.wet=rain;sim.speed=velocity;sim.clock+=1;cabin.update(sim)
          const expected=sim.wiperWet>0.72?-0.092:sim.wiperWet>0.154?-0.046:0
          if(wiper.rotation.z!==expected||indicator.rotation.z!==0)throw Error('McLaren column control at '+velocity+' m/s')
        }
        sim.settings.wet=wet;sim.speed=speed;sim.resetSerial=(sim.resetSerial??0)+1
        const [fuel,oil,water]=['fuel','oil','water'].map(name=>cabin.root.getObjectByName(name+'-needle'))
        if(!(speedometer.position.x>0&&fuel.position.x<0&&oil.position.x<fuel.position.x&&water.position.x>fuel.position.x))throw Error('McLaren dial layout')
        const cluster=cabin.root.getObjectByName('instrument-cluster')
        const glass=cluster.children.filter(node=>node.material?.name==='dial-crystal')
        if(glass.length!==1||glass[0].material.depthWrite||!glass[0].material.transparent)throw Error('McLaren dial crystal')
        const face=cluster.children.find(node=>node.material?.map?.image.width===1440).material
        const display=cluster.children.find(node=>node.material?.map?.image.width===512).material.map
        const shader={uniforms:{},fragmentShader:'#include <map_fragment>'}
        face.onBeforeCompile(shader)
        const axes=shader.uniforms.dialAxes.value,version=face.map.version,screenVersion=display.version
        const throttle=sim.throttle
        const context=display.image.getContext('2d'),draw=context.fillText,readings=[]
        sim.throttle=1;sim.rev=0.97;sim.speed=0;sim.clock+=0.1;cabin.update(sim)
        const before=[fuel,oil,water].map(needle=>needle.rotation.z)
        const exteriorVersion=display.version
        for(const velocity of [50,0]){
          sim.speed=velocity;sim.clock+=10;cabin.updateWipers(sim,false)
        }
        if(display.version!==exteriorVersion)throw Error('External view refreshed McLaren LCD')
        context.fillText=function(word,...args){readings.push(String(word));draw.call(this,word,...args)}
        try{cabin.updateWipers(sim,true);cabin.update(sim)}finally{context.fillText=draw}
        if(!readings.includes('0.5 km'))throw Error('McLaren trip distance after camera change: '+readings.join(' '))
        if(!(fuel.rotation.z>before[0]&&oil.rotation.z<before[1]&&water.rotation.z<before[2]))throw Error('McLaren thermal gauges')
        if(face.map.version!==version||display.version===screenVersion)throw Error('McLaren LCD refresh')
        for(const [index,needle] of [fuel,oil,water,tach,speedometer].entries()){
          const axis=axes[index],angle=needle.rotation.z
          if(!(Math.abs(axis.x-Math.cos(angle))<1e-6&&Math.abs(axis.y-Math.sin(angle))<1e-6&&axis.z>0))throw Error('McLaren shadow direction on '+needle.name)
        }
        sim.throttle=throttle
      }
      function expectAngle(needle,fraction){
        const position=Math.min(1,Math.max(0,fraction))
        const mclaren=needle===tach?0.25+1.5*position:(48+336*position)/180
        const target=-Math.PI*(car.id===31?mclaren:spyder?0.735+1.53*position:corolla?0.74+1.52*position:0.75+1.5*position)
        if(!(Math.abs(needle.rotation.z-target)<1e-6))throw Error(car.name+' wrong '+needle.name+' at '+fraction)
      }
      for(const [rpm,velocity,demand] of [[1200,-12,0],[4300,122,0.42],[7800,236,0.88],[9200,413,1.2]]){
        sim.rev=rpm/car.rpm;sim.speed=velocity/3.6
        if(nismo)sim.boost=demand
        const regen=velocity===236
        if(spyder)sim.energy={...energy,driveKW:regen?0:demand*energy.peak/1000,regenKW:regen?demand*energy.recovery/1000:0}
        sim.clock+=0.008;cabin.update(sim)
        expectAngle(tach,rpm/(spyder?10000:car.id===31?9000:8000))
        expectAngle(speedometer,Math.abs(velocity)/speedRange)
        if(spyder||nismo)expectAngle(auxiliary,spyder&&!regen?demand*0.93:demand)
        if(spyder&&auxiliary.userData.enamel.getHex()!==(regen?0x49eeb2:0xb9f947))throw Error('918 net power direction')
      }
      Object.assign(sim,{speed,rev,boost,energy});sim.clock+=0.05;cabin.update(sim)
    }
    function checkNsxDials(cabin,sim){
      const {speed,steer,rev,gear,shift,reverseTime,throttle}=sim
      const tach=cabin.root.getObjectByName('tach-needle'),speedometer=cabin.root.getObjectByName('speed-needle')
      const power=cabin.root.getObjectByName('nsx-power-lamp'),limit=cabin.root.getObjectByName('nsx-limit-lamp')
      const steering=cabin.root.getObjectByName('steering-wheel')
      const angle=fraction=>-Math.PI*(0.75+1.5*Math.min(1,fraction))
      sim.steer=0
      for(const [rpm,ratio,velocity,green,red,opening=17,changing=0,reverse=0] of [
        [6800,1,30,0,0],[6900,1,35,1,0],[7100,1,40,2,0],[7300,1,45,2,1],
        [7500,1,48,2,2],[7500,2,90,2,2],[7500,3,150,2,1],[7700,3,160,2,2],
        [7700,4,200,0,0,16],[7700,5,230,0,0,90,0.15],[7900,1,-7,0,0,90,0,0.5],
        [8100,0,0,0,0,90],[9100,6,330,2,2,90]
      ]){
        Object.assign(sim,{gear:ratio,rev:rpm/sim.car.rpm,speed:velocity/3.6,throttle:opening/90,shift:changing,reverseTime:reverse})
        sim.clock=Math.ceil(sim.clock)+0.025
        for(let phase=0;phase<2;phase++){
          cabin.update(sim)
          if(Math.abs(tach.rotation.z-angle(rpm/9000))>1e-6||Math.abs(speedometer.rotation.z-angle(Math.abs(velocity)/320))>1e-6)throw Error('NSX-R analogue dials')
          if(power.material.color.getHex()!==(green>phase?0x4aff67:0x231e1d)||limit.material.color.getHex()!==(red>phase?0xff3122:0x231e1d))throw Error('NSX-R shift lamps at '+rpm+' rpm in gear '+ratio+', phase '+phase)
          sim.clock+=0.125
        }
      }
      const width=new T.Box3().setFromObject(steering,true).getSize(new T.Vector3()).x
      if(Math.abs(width-0.36)>0.001)throw Error('NSX-R steering width '+width)
      Object.assign(sim,{speed,steer,rev,gear,shift,reverseTime,throttle})
      sim.clock+=1;cabin.update(sim);sim.clock+=0.5;cabin.update(sim)
    }
    function checkDriverEye(cabin,body,car){
      const {helmet,steeringWheel,bonnet}=body.userData
      const eye=new T.Vector3(cabin.eyeOffset,cabin.eyeHeight,cabin.eyeDepth)
      const relative=eye.clone().sub(helmet.position)
      // The Ferrari exterior driver models use different helmet origins.
      const [rise,depth]=car.id===28?[.041,.058]:car.id===34?[-.001,.089]:[-.007,-.07]
      if(Math.abs(relative.x)>1e-5||Math.abs(relative.y-rise)>1e-5||Math.abs(relative.z-depth)>1e-5)throw Error('Eye outside helmet on '+car.name)
      const wheel=steeringWheel.position
      const prototype=car.type==='P',minimumReach={P:.179,G:.203,R:.227}[car.type]??.25
      const minimumRise={P:.2,G:.15,R:.19}[car.type]??.25
      if(Math.abs(eye.x-wheel.x)>1e-5||eye.z-wheel.z<minimumReach||eye.y-wheel.y<minimumRise)throw Error('Eye outside steering position on '+car.name)
      const rim=cabin.root.getObjectByName('steering-wheel'),cluster=cabin.root.getObjectByName('instrument-cluster')
      if(rim.position.z>=0||rim.position.y>=0||Math.abs(rim.position.x)>1e-5)throw Error('Cockpit steering axis on '+car.name)
      if(cluster.parent!==rim&&cluster.position.z>=rim.position.z)throw Error('Instrument panel in front of steering wheel on '+car.name)
      function screenAtEye(level){
        let left=-1,right=1
        for(let iteration=0;iteration<16;iteration++){
          const across=(left+right)*.5
          if(bonnet.screenSample(across,level)[0]<eye.x)left=across
          else right=across
        }
        const point=new T.Vector3(...bonnet.screenSample((left+right)*.5,level))
        if(Math.abs(point.x-eye.x)>.0001)throw Error('Eye outside windscreen width on '+car.name)
        return point
      }
      const lower=screenAtEye(0),upper=screenAtEye(1)
      if(eye.y<=lower.y||eye.y>=upper.y||eye.z<=upper.z)throw Error('Eye outside windscreen sightline on '+car.name)
      const hood=cabin.root.getObjectByName(prototype?'endurance-bonnet':bonnet.cap?'road-bonnet':'flat-six-bonnet')
      for(const lift of [-.05,0,.05])for(const reach of [-.08,0,.08]){
        const seat=new T.Vector3(0,lift,reach)
        const exterior=lower.clone().sub(eye).sub(seat)
        const interior=lower.clone().add(hood.position).sub(seat)
        if(exterior.distanceTo(interior)>1e-6)throw Error('World and cockpit eye mismatch on '+car.name)
      }
    }

    function checkRoadsterDials(cabin,sim){
      const tach=cabin.root.getObjectByName('tach-needle'),speed=cabin.root.getObjectByName('speed-needle')
      const initial={speed:sim.speed,rev:sim.rev,lap:sim.lap,progress:sim.progress}
      const readout=cabin.root.getObjectByName('steering-readout'),seatView=view.clone(),steer=sim.steer
      sim.steer=0
      for(const [lift,reach,fov,visible] of [[0,0,65,false],[0.09,-0.06,65,true],[0.09,-0.06,48,false],[-0.04,0.12,65,true],[0,0,65,false]]){
        seatView.position.set(0,lift,reach);seatView.fov=fov;seatView.updateProjectionMatrix()
        cabin.renderMirror(renderer,rearScene,view,vehicle,525,seatView.position,seatView)
        cabin.update(sim)
        if(readout.visible!==visible)throw Error('MX-5 gauge visibility at seat '+lift+', '+reach+', '+fov)
      }
      sim.steer=steer
      const steering=cabin.root.getObjectByName('steering-wheel')
      const width=new T.Box3().setFromObject(steering,true).getSize(new T.Vector3()).x
      if(Math.abs(width-0.366)>0.001)throw Error('MX-5 steering width '+width)
      if(Math.abs(speed.position.x*speed.parent.scale.x-0.09878)>0.0001)throw Error('MX-5 speedometer offset')
      const angle=fraction=>-Math.PI*(0.75+1.5*Math.min(1,fraction))
      for(const [rpm,velocity] of [[0,0],[7000,144],[7500,-3],[8100,262]]){
        sim.speed=velocity/3.6;sim.rev=rpm/sim.car.rpm;sim.clock+=0.008;cabin.update(sim)
        if(!tach||!speed||Math.abs(tach.rotation.z-angle(rpm/8000))>1e-6||Math.abs(speed.rotation.z-angle(Math.abs(velocity)/240))>1e-6)throw Error('MX-5 analogue dials')
      }
      const cluster=cabin.root.getObjectByName('instrument-cluster'),screen=cluster.children.find(mesh=>mesh.material?.map?.image.width===1440)
      const ctx=screen.material.map.image.getContext('2d'),draw=ctx.fillText,labels=[]
      ctx.fillText=function(word,east,down,...args){
        if(east===331&&down===153)labels.push(word)
        return draw.call(this,word,east,down,...args)
      }
      try{
        for(const [lap,progress] of [[1,1580],[2,sim.path.track.length+12],[2,sim.path.track.length-31]]){
          sim.lap=lap;sim.progress=progress;sim.clock+=0.05;cabin.update(sim)
        }
        if(labels.join('/')!=='1.6 km/0.0 km/0.0 km')throw Error('MX-5 lap distance reset')
      }finally{
        ctx.fillText=draw;Object.assign(sim,initial);sim.clock+=0.05;cabin.update(sim)
      }
    }
    function checkWheelMetal(steering,car){
      const switches=car.id===11||car.type==='R'
      const angles=switches?[0.079,Math.PI-0.079]:[0.079,Math.PI-0.079,-Math.PI/2]
      const ports=switches?[0.081,0.109,0.137]:car.id===12?[0.077,0.115]:[0.074,0.105,0.134]
      steering.updateWorldMatrix(true,true)
      const ray=new T.Raycaster(),axial=new T.Vector3(0,0,-1).transformDirection(steering.matrixWorld)
      const depth=(east,up)=>{
        ray.set(steering.localToWorld(new T.Vector3(east,up,0.035)),axial)
        return ray.intersectObject(steering)[0]?.distance/steering.scale.x
      }
      if(car.id===13){
        for(const angle of angles)for(const offset of [0.078,0.097,0.115]){
          const sample=distance=>depth(offset*Math.cos(angle)-distance*Math.sin(angle),offset*Math.sin(angle)+distance*Math.cos(angle))
          if(Number.isFinite(sample(0))||Number.isFinite(sample(0.003)))throw Error('GT40 split spoke slot')
          if(!(sample(0.01)<0.036&&sample(-0.01)<0.036))throw Error('GT40 split spoke frame')
        }
        if(!(depth(0,0)<0.016&&depth(0.055,0)<0.019&&depth(0.055,0)>depth(0,0)))throw Error('GT40 hub padding')
        for(let sample=0;sample<12;sample++){
          const angle=Math.PI*(sample*7+0.5)/42
          const inset=radius=>depth(radius*Math.cos(angle),radius*Math.sin(angle))
          if(!(inset(0.06)>inset(0.0589)+0.0004&&inset(0.06)>inset(0.0612)+0.00025))throw Error('GT40 steering pad channel '+sample)
        }
        const fuseboard=steering.parent.getObjectByName('gt40-fuseboard')
        const outlet=steering.parent.getObjectByName('gt40-vent')
        if(!outlet||outlet.children.length!==4||outlet.rotation.y>=0)throw Error('GT40 side vent')
        const dash=steering.parent.getObjectByName('instrument-cluster')
        const legend=dash.children.find(mesh=>mesh.material?.name==='gt40-switch-legend')
        if(legend?.geometry.attributes.position.count!==48)throw Error('GT40 switch plate count')
        dash.updateWorldMatrix(true,true)
        const mount=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1).transformDirection(dash.matrixWorld))
        const scale=dash.getWorldScale(new T.Vector3()).z
        for(const sign of [-1,1])for(let index=0;index<4;index++){
          const east=sign*(0.088+index*0.038)
          for(const [offset,depth] of [[0.0065,0.0274],[0.00955,0.02458]]){
            mount.ray.origin.set(east+offset,-0.058,0.051).applyMatrix4(dash.matrixWorld)
            const hit=mount.intersectObject(dash,true)[0]
            if(!hit||Math.abs(0.051-hit.distance/scale-depth)>0.00005)throw Error('GT40 toggle mounting '+east+' offset '+offset)
          }
        }
        for(const [name,tile] of [['lightToggle',1],['wiperToggle',0]]){
          const control=dash.getObjectByName(name)
          const {position,uv}=legend.geometry.attributes
          let count=0
          for(let vertex=0;vertex<position.count;vertex++)if(Math.abs(position.getX(vertex)-control.position.x)<0.017){
            if(Math.abs(uv.getX(vertex)*8-tile-0.5)>0.50001||position.getY(vertex)<=control.position.y)throw Error('GT40 legend alignment '+name)
            count++
          }
          if(count!==6)throw Error('GT40 missing switch label '+name)
        }
        const tach=steering.parent.getObjectByName('gauge-0')
        const blade=tach.children[0].geometry
        blade.computeBoundingBox()
        if(Math.abs(blade.boundingBox.min.x+0.32*tach.userData.radius)>0.00001)throw Error('GT40 tach counterweight')
        const cover=fuseboard.children.find(node=>node.material.name==='gt40-fuse-glass')
        if(!cover?.material.transparent||cover.material.depthWrite)throw Error('GT40 fuse cover')
        fuseboard.updateWorldMatrix(true,true)
        const toward=new T.Vector3(0,0,-1).transformDirection(fuseboard.matrixWorld)
        const master=new T.Raycaster(new T.Vector3(),toward,0,0.043)
        for(const [east,up,level] of [[0.084,0.021,0.02625],[0.0852,0.021,0.026],[0.084,0.034,0.0104],[0.06,0.013,0.0104]]){
          master.ray.origin.set(east,up,0.044).applyMatrix4(fuseboard.matrixWorld)
          const surface=master.intersectObject(fuseboard,true)[0]
          if(!surface||Math.abs(0.044-surface.distance-level)>0.00007)throw Error('GT40 master switch at '+east+','+up)
        }
        return
      }
      if(switches)for(const offset of ports){
        if(!(depth(0,-offset)<.036))throw Error('Missing solid lower spoke on '+car.name)
      }
      for(const angle of angles)for(const offset of ports){
        const sample=distance=>depth(offset*Math.cos(angle)-distance*Math.sin(angle),offset*Math.sin(angle)+distance*Math.cos(angle))
        if(Number.isFinite(sample(0))||Number.isFinite(sample(0.006)))throw Error('Blocked spoke port on '+car.name)
        if(!(sample(0.013)<0.036))throw Error('Missing spoke surround on '+car.name)
      }
      if(car.id===12)for(const angle of angles)for(const distance of [0.096,0.137]){
        if(!(depth(distance*Math.cos(angle),distance*Math.sin(angle))<0.036))throw Error('917 spoke web')
      }
      for(let bolt=0;bolt<6;bolt++){
        const angle=bolt*Math.PI/3,east=0.038*Math.cos(angle),up=0.038*Math.sin(angle)
        const recess=depth(east,up)-depth(east+0.0027,up)
        if(!(recess>0.0017&&recess<0.0021))throw Error('Hub bolt recess on '+car.name+' '+bolt)
      }
    }
    function checkWheelView(cabin,sim,car){
      const steering=cabin.root.getObjectByName('steering-wheel'),cluster=cabin.root.getObjectByName('instrument-cluster')
      if(car.type==='R'||car.type==='C'||[5,11].includes(car.id))checkWheelMetal(steering,car)
      if(cluster.parent!==steering)return
      const seatView=view.clone(),readout=cabin.root.getObjectByName('steering-readout'),steer=sim.steer
      const panel=cluster.children.find(mesh=>mesh.material?.map?.image.width>=600)
      const point=new T.Vector3()
      let time=170
      sim.steer=0
      for(const [lift,reach,tilt,fov] of [[0,0,0],[9,-6,5],[9,-6,5,45],[-4,12,-5],[0,0,0]]){
        seatView.aspect=16/9;seatView.fov=fov??cabin.fov(16/9,{lift,reach,tilt})
        seatView.position.set(0,lift/100,reach/100);seatView.rotation.x=tilt*Math.PI/180;seatView.updateProjectionMatrix()
        time+=40;cabin.renderMirror(renderer,rearScene,view,vehicle,time,seatView.position,seatView)
        cabin.update(sim);panel.updateWorldMatrix(true,false)
        const {position}=panel.geometry.attributes
        let edge=0
        for(let index=0;index<position.count;index++){
          point.fromBufferAttribute(position,index).applyMatrix4(panel.matrixWorld).project(seatView)
          edge=Math.max(edge,Math.abs(point.y),Math.abs(point.x))
        }
        if(seatView.fov<60||edge<0.93){
          if(readout.visible)throw Error('Duplicate seat readout on '+car.name)
        }else if(edge>=1&&(!readout.visible||readout.material.opacity<0.9))throw Error('Offscreen steering display on '+car.name)
      }
      sim.steer=steer;cabin.update(sim)
    }
    function checkPressureLamp(cabin,sim){
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const panel=cluster.children.find(mesh=>mesh.material?.map?.image.width===1200)
      const ctx=panel.material.map.image.getContext('2d'),wheel=sim.wheels[0]
      const finished=sim.finished,pressures=sim.wheels.map(tyre=>tyre.pressureKPa),heat=wheel.brakeTemp
      const lamp=(position,corner)=>{
        const [red,green,blue]=ctx.getImageData(position+(corner%2?26:15),corner<2?391:407,1,1).data
        return red<195?'off':green>119&&blue<130?'pressure':'brake'
      }
      const check=(low,hot)=>{
        wheel.pressureKPa=wheel.hotPressureKPa*(low?0.65:1)
        wheel.brakeTemp=hot?sim.setup.brakes.fade+sim.setup.brakes.range:heat
        sim.clock+=0.1
        cabin.update(sim)
        const expected=[hot?'brake':low?'pressure':'off',hot&&low?'pressure':'off']
        for(let corner=0;corner<4;corner++){
          const readings=[lamp(673,corner),lamp(600,corner)]
          if(expected.some((value,index)=>(corner?'off':value)!==readings[index]))throw Error('M3 corner '+corner+' warnings '+readings+' expected '+(corner?'off,off':expected))
        }
      }
      try{
        sim.finished=true
        for(const tyre of sim.wheels)tyre.pressureKPa=tyre.hotPressureKPa
        check(true,false);check(true,true);check(false,true);check(false,false)
      }finally{
        sim.finished=finished;wheel.brakeTemp=heat
        sim.wheels.forEach((tyre,index)=>tyre.pressureKPa=pressures[index])
        sim.clock+=0.1;cabin.update(sim)
      }
    }
    function checkGT(cabin,sim,car){
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const alerts=cluster.getObjectByName('corner-alerts'),lights=cluster.getObjectByName('shift-lights')
      if(!lights||alerts?.count!==8)throw Error('GT alerts absent on '+car.name)
      const states=sim.wheels.map(wheel=>({...wheel})),saved={rev:sim.rev,abs:sim.abs,tc:sim.tc,started:sim.started}
      const {brakes,optimum}=sim.setup,severe=brakes.fade+brakes.range*0.5
      sim.abs=sim.tc=true
      for(const wheel of sim.wheels){
        wheel.abs=wheel.front&&wheel.side<0;wheel.tc=!wheel.front&&wheel.side>0
        wheel.brakeTemp=wheel.front&&wheel.side>0?severe:brakes.fade
        wheel.temperature=!wheel.front&&wheel.side<0?optimum-23:optimum;wheel.slip=0
      }
      sim.started=false;sim.rev=0.684;sim.clock+=0.044;cabin.update(sim)
      const color=new T.Color(),read=(mesh,index)=>{mesh.getColorAt(index,color);return color.getHex()}
      const target=[0xffae16,0x1e2126,0x1e2126,0x489bfa,0x1e2126,0xff2916,0x48f0d5,0x1e2126]
      if(target.some((tint,index)=>read(alerts,index)!==(index%2?tint:0x1e2126)))throw Error('GT wheel alerts before race on '+car.name)
      sim.started=true;sim.clock+=0.044;cabin.update(sim)
      if(target.some((tint,index)=>read(alerts,index)!==tint))throw Error('GT wheel channels on '+car.name)
      const pattern=[0,8,16].map(index=>Number(read(lights,index)!==0x222631)).join('')
      const expected=[16,18].includes(car.id)?'101':[17,20,22].includes(car.id)?'010':'100'
      if(pattern!==expected)throw Error('GT shift pattern on '+car.name)
      sim.abs=sim.tc=false
      const [left,right]=sim.wheels
      for(const [degrees,disc,tyreLamp,discLamp] of [
        [-22,brakes.fade+0.1,0x8fe3ff,0xff8c17],[-10,severe-0.1,0x1e2126,0xff8c17],
        [13.99,severe,0x1e2126,0xff2916],[14,brakes.fade,0xff8c17,0x1e2126],
        [28,severe,0xff2916,0xff2916],[0,brakes.fade,0x1e2126,0x1e2126]
      ]){
        left.temperature=optimum+degrees;right.brakeTemp=disc
        sim.clock+=0.044;cabin.update(sim)
        if(read(alerts,1)!==tyreLamp||read(alerts,5)!==discLamp||read(alerts,0)!==0x1e2126||read(alerts,6)!==0x1e2126)throw Error('GT alerts at '+left.temperature+' and '+disc+' on '+car.name)
      }
      sim.wheels.forEach((wheel,index)=>Object.assign(wheel,states[index]))
      Object.assign(sim,saved);sim.clock+=0.044;cabin.update(sim)
    }
    function checkEndurance(cabin,sim,car){
      const unit=cabin.root.getObjectByName('endurance-power')
      const map=unit?.children.find(node=>node.material.map?.image.width===768)?.material.map
      if(!map)throw Error('Missing power display on '+car.name)
      const surround=cabin.root.getObjectByName('endurance-surround'),height=car.height*0.199-0.046
      surround.updateWorldMatrix(true,true)
      for(const side of [-1,1])for(const along of [0.35,0.42,0.48]){
        const edge=surround.localToWorld(new T.Vector3(side*along*car.width/2,height-0.011,-0.476))
        const ray=new T.Raycaster(new T.Vector3(),edge.normalize(),0.01,1.1)
        if(!ray.intersectObject(surround,true).length)throw Error('Open roof seam on '+car.name)
      }
      const baseline=sim.energy,context=map.image.getContext('2d')
      for(const direction of [1,-1]){
        sim.energy={...baseline,driveKW:direction>0?baseline.peak*0.0008:0,regenKW:direction<0?baseline.recovery*0.0008:0,soc:0.75}
        sim.clock+=0.11;cabin.update(sim)
        const [red,green]=context.getImageData(460,190-direction*20,1,1).data
        if(direction*(red-green)<25)throw Error('Energy direction on '+car.name)
      }
      sim.energy=null;sim.clock+=0.11;cabin.update(sim)
      const [red,green]=context.getImageData(453,147,1,1).data
      if(Math.abs(red-green)>27)throw Error('Stale power history on '+car.name)
      sim.energy=baseline;sim.clock+=0.11;cabin.update(sim)
    }
    function checkHistoricVisor(cabin,bonnet,sim){
      const pane=cabin.root.getObjectByName('historic-visor-glass')
      if(!pane?.material.transparent||pane.material.depthWrite||pane.material.opacity>0.1)throw Error('Historic visor transparency')
      const position=pane.geometry.attributes.position
      for(let column=0;column<79;column++){
        const side=column<39?-1:1,along=Math.abs(column-39)/39,profile=bonnet.visor[side]
        const upper=9*79+column
        const rise=profile(along,1)[1]-profile(along,0)[1]
        if(Math.abs(position.getY(upper)-position.getY(column)-rise)>1e-6)throw Error('Historic visor profile')
        if(position.getY(upper)>-0.004||position.getZ(upper)>-0.79)throw Error('Historic visor too high or close')
      }
      const lenses=cabin.root.getObjectsByProperty('name','formula-mirror-lens')
      if(lenses.length!==2)throw Error('Missing historic mirrors')
      const ray=new T.Raycaster(),point=new T.Vector3()
      cabin.root.updateWorldMatrix(true,true)
      const surround=pane.parent.children.filter(node=>node.isMesh&&node!==pane)
      const plate=surround.find(node=>node.material.clearcoat)
      const nose=cabin.root.getObjectByName('formula-nose')
      if(!plate||!nose.children.some(node=>node.material===plate.material))throw Error('Historic cowl paint')
      for(let index=-10;index<=10;index++)for(const across of index===0?[-1e-8,1e-8]:[index*0.023]){
        ray.set(cabin.root.getWorldPosition(point),new T.Vector3(across,-0.16,-1).transformDirection(cabin.root.matrixWorld))
        ray.far=1.12
        if(!ray.intersectObjects(surround).length)throw Error('Historic cowl gap at '+index)
      }
      const drops=pane.getObjectByName('historic-visor-droplets')
      if(sim.settings.wet){
        const front=cabin.root.getObjectByName('windshield-droplets')
        if(!drops?.visible||drops.material===front.material||drops.material.uniforms.backgroundFrame!==front.material.uniforms.backgroundFrame)throw Error('Historic rain projection')
        const {geometry}=drops,{count}=geometry.drawRange
        if(count<=0||count>128)throw Error('Historic rain density')
        for(let index=0;index<count;index++){
          point.fromBufferAttribute(geometry.attributes.position,index).applyMatrix4(drops.matrixWorld)
          ray.set(point,new T.Vector3(0,0,-1).transformDirection(drops.matrixWorld));ray.far=0.001
          const hit=ray.intersectObject(pane,false)[0]
          if(!hit||Math.abs(hit.distance-0.0005)>1e-6)throw Error('Historic droplet detached')
        }
        const {position}=geometry.attributes,version=position.version
        cabin.update(sim)
        if(position.version!==version)throw Error('Paused historic rain upload')
        sim.settings.wet=false;cabin.update(sim)
        if(drops.visible)throw Error('Historic rain after drying')
        sim.settings.wet=true;sim.clock+=0.12;cabin.update(sim)
        if(!drops.visible||position!==drops.geometry.attributes.position||position.version===version)throw Error('Historic rain restart')
        const tunnel=new Drive(route(tracks.find(track=>track.id==='MC')),sim.car,{assist:true,wet:true})
        Object.assign(tunnel,{clock:sim.clock+1,speed:50});placeOnCenterline(tunnel,1540)
        cabin.update(tunnel)
        const exposed=geometry.drawRange.count
        for(let step=0;step<44;step++){
          tunnel.clock+=0.1;placeOnCenterline(tunnel,1580+step*5);cabin.update(tunnel)
          if(!step&&!drops.visible)throw Error('Historic rain disappeared at tunnel entrance')
        }
        if(geometry.drawRange.count>=exposed*0.1)throw Error('Historic rain persisted in tunnel')
        for(let step=0;step<10;step++){
          tunnel.clock+=0.1;placeOnCenterline(tunnel,1840+step*5);cabin.update(tunnel)
        }
        if(geometry.drawRange.count<exposed*0.5)throw Error('Historic rain after tunnel exit')
        cabin.update(sim)
      }else if(drops?.visible)throw Error('Dry historic rain')
      const obstacles=[...surround,...cabin.root.children.filter(node=>node.isMesh&&!node.material.transparent)]
      for(const lens of lenses){
        const [width,height]=lens.userData.radii
        for(const radius of [0,0.55,0.91])for(let index=0;index<(radius?20:1);index++){
          const angle=index*Math.PI/10
          point.set(width*radius*Math.cos(angle),height*radius*Math.sin(angle),0).applyMatrix4(lens.matrixWorld)
          ray.ray.origin.setFromMatrixPosition(cabin.root.matrixWorld)
          ray.ray.direction.subVectors(point,ray.ray.origin).normalize()
          ray.far=point.distanceTo(ray.ray.origin)-0.0001
          if(ray.intersectObjects(obstacles).length)throw Error('Historic mirror blocked at '+radius+' '+index)
        }
      }
    }
    function checkMP44(cabin,sim){
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const tach=cluster.getObjectByName('mp44-tach'),lcd=cluster.getObjectByName('mp44-lcd')
      const display=body=>body.children.find(mesh=>mesh.material.isMeshBasicMaterial&&mesh.material.map)
      const {map}=display(tach).material
      if(map!==display(lcd).material.map||map.image.width!==768||cluster.getObjectByName('gauge-0'))throw Error('MP4/4 displays')
      const mirrors=cabin.root.getObjectsByProperty('name','formula-mirror-lens')
      if(mirrors.length!==2)throw Error('MP4/4 wing mirrors')
      const seams=cabin.root.getObjectByName('steering-wheel').children.find(mesh=>mesh.material?.color?.getHex()===0xe4dac7)
      const thread=seams?.geometry.attributes.position
      if(thread?.count!==176*2*16*3)throw Error('MP4/4 rim seam count')
      const distance=new T.Vector3()
      for(let index=0;index<176;index++){
        const start=index*96,above=start+(index%2?48:0)
        const high=distance.fromBufferAttribute(thread,above+14)
        const low=new T.Vector3().fromBufferAttribute(thread,(index%2?start:start+48)+14)
        if(Math.abs(high.distanceTo(low)-0.00058)>1e-6||high.z<=low.z)throw Error('MP4/4 crossed rim threads')
      }
      for(const mirror of mirrors){
        const [width,height]=mirror.userData.radii,vertices=mirror.geometry.attributes.position
        let diagonal=0,red=false
        for(let index=0;index<vertices.count;index++)diagonal=Math.max(diagonal,Math.min(Math.abs(vertices.getX(index))/width,Math.abs(vertices.getY(index))/height))
        mirror.parent.traverse(node=>{if(node.material?.color?.getHex()===0xe62716)red=true})
        if(!red||Math.abs(diagonal-0.5**0.19)>0.001)throw Error('MP4/4 mirror housing profile')
      }
      const {speed,gear,rev,steer,reverseTime}=sim
      sim.steer=0;sim.reverseTime=0;sim.clock+=0.5;cabin.update(sim)
      const ray=new T.Raycaster(),eye=cabin.root.getWorldPosition(new T.Vector3())
      const obstacles=cabin.root.children.filter(node=>node.isMesh&&!node.material.transparent||node.name==='steering-wheel')
      for(const name of ['left-grip','right-grip','left-sleeve','right-sleeve','gear-lever'])obstacles.push(cabin.root.getObjectByName(name))
      function checkPlate(name,coordinates){
        const card=display(cabin.root.getObjectByName(name))
        card.geometry.computeBoundingBox()
        for(const [across,up] of coordinates){
          const point=card.geometry.boundingBox.getCenter(new T.Vector3())
          point.x+=across;point.y+=up
          const target=card.localToWorld(point).sub(eye)
          ray.far=target.length()-0.001;ray.set(eye,target.normalize())
          if(ray.intersectObjects(obstacles).length)throw Error(name+' obstructed at '+[across,up]+' gear '+sim.gear)
        }
      }
      for(let selected=1;selected<=6;selected++){
        sim.gear=selected;sim.clock+=0.1;cabin.update(sim);sim.clock+=0.5;cabin.update(sim)
        cabin.root.updateMatrixWorld(true)
        checkPlate('mp44-gate-card',[-0.031,0,0.031].flatMap(across=>[-0.017,0,0.017].map(up=>[across,up])))
      }
      checkPlate('mp44-adjuster',[[0,0]])
      const context=map.image.getContext('2d'),labels=[],bars=[]
      const originalText=context.fillText,originalRect=context.fillRect
      context.fillText=function(word,...args){labels.push(String(word));originalText.call(this,word,...args)}
      context.fillRect=function(east,down,width,height){
        if(down===72&&width===13&&this.fillStyle!=='#252727')bars.push(east)
        originalRect.call(this,east,down,width,height)
      }
      try{
        for(const [rpm,expected] of [[5600,0],[8600,14],[12200,32],[14000,41]]){
          labels.length=bars.length=0;sim.gear=5;sim.rev=rpm/sim.car.rpm;sim.speed=71;sim.clock+=0.12;cabin.update(sim)
          if(bars.length!==expected||!labels.includes('256')||!labels.includes('5')||!labels.includes('14'))throw Error('MP4/4 telemetry at '+rpm+' rpm '+bars.length)
        }
      }finally{
        context.fillText=originalText;context.fillRect=originalRect
        Object.assign(sim,{speed,gear,rev,steer,reverseTime});sim.clock+=0.55;cabin.update(sim)
        sim.clock+=0.5;cabin.update(sim)
      }
    }
    function checkDialLighting(cabin,sim,car,count){
      const cluster=cabin.root.getObjectByName('instrument-cluster')
      const dial=cluster.children.find(node=>node.material?.map?.image.width===384*count)
      const pointer=cluster.getObjectByName('gauge-0').children[0].material
      const shader={...T.ShaderLib.basic,uniforms:{}}
      dial.material.onBeforeCompile(shader)
      const {dialShadow,dialAxes,tachProfile,dialLamps}=shader.uniforms
      const tach=cluster.getObjectByName('gauge-0'),peak=cluster.getObjectByName('peak-rpm')
      const blade=tach.children[0].geometry,profile=tachProfile.value
      blade.computeBoundingBox()
      if(Math.abs(blade.boundingBox.min.x+profile.x*tach.userData.radius)>1e-7||profile.y!==(car.id===13?0.15:0))throw Error('Counterweight shadow geometry on '+car.name)
      if(!peak&&(profile.z!==0||profile.w!==0))throw Error('Unexpected retained needle shadow on '+car.name)
      const crystal=cluster.children.find(node=>node.material?.name==='dial-crystal').material
      const cover={...T.ShaderLib.basic,uniforms:{}}
      crystal.onBeforeCompile(cover)
      const {screenSky,screenSun}=cover.uniforms
      if(!crystal.defines?.DIAL_COVER||!screenSun||!screenSky)throw Error('Missing glass reflection on '+car.name)
      const street=new Drive(route(tracks.find(track=>track.id==='MC')),car,{assist:true,wet:sim.settings.wet})
      const initial=rearScene.userData.sunOffset
      const aim=(across,up,depth)=>{
        rearScene.userData.sunOffset=new T.Vector3(across,up,depth).applyQuaternion(vehicle.quaternion)
        cabin.renderMirror(renderer,rearScene,view,vehicle,380)
      }
      function advance(progress,delta){
        placeOnCenterline(street,progress);street.clock+=delta;cabin.update(street)
        if(peak&&(Math.abs(profile.z-Math.cos(peak.rotation.z))>1e-7||Math.abs(profile.w-Math.sin(peak.rotation.z))>1e-7))throw Error('917 retained needle shadow rotation')
        for(let index=0;index<count;index++){
          const axis=dialAxes.value[index],needle=cluster.getObjectByName('gauge-'+index)
          if(Math.abs(axis.x-Math.cos(needle.rotation.z))>1e-7||Math.abs(axis.y-Math.sin(needle.rotation.z))>1e-7||axis.z!==needle.userData.radius||axis.w<=0)throw Error('Lagging dial shadow '+index+' on '+car.name)
        }
        return dial.material.color.clone()
      }
      try{
        Object.assign(street,{clock:sim.clock+1,rev:0.28,speed:35,rivals:[]})
        aim(3,4,5)
        const day=advance(1300,0),needle=pointer.color.clone(),shadow=dialShadow.value
        const dayLamp=car.type==='C'&&street.settings.wet?0.12:0
        if(Math.abs(dialLamps.value-dayLamp)>1e-7)throw Error('Daylight instrument lamps on '+car.name)
        const sky=screenSky.value.b
        if(!(screenSun.value.w>0&&sky>0))throw Error('Unlit dial cover on '+car.name)
        if(shadow.w!==count||Math.abs(shadow.x+0.00138)>1e-7||Math.abs(shadow.y+0.00184)>1e-7||Math.abs(shadow.z-(sim.settings.wet?0.0784:0.49))>1e-6)throw Error('Dial shadow offset on '+car.name)
        aim(-3,4,5);street.rev=0.96;street.speed=50;advance(1450,1/30)
        if(shadow.x<=0)throw Error('Reversed dial shadow on '+car.name)
        if(peak){
          const retained=peak.rotation.z
          street.rev=0.25;advance(1470,1/18)
          if(peak.rotation.z!==retained||Math.abs(peak.rotation.z-tach.rotation.z)<0.6)throw Error('917 retained needle shadow during lift')
        }
        const entry=advance(1695,1/30)
        const lit=dialLamps.value
        if(car.type==='C'&&!(lit>dayLamp&&lit<1))throw Error('Instrument lamp transition on '+car.name)
        if(screenSun.value.w!==0||screenSky.value.b>=sky*0.15)throw Error('Exterior dial glare inside tunnel on '+car.name)
        if(shadow.z!==0||entry.r>=day.r*0.75||!entry.equals(advance(1695,0)))throw Error('Tunnel dial entry on '+car.name)
        if(lit!==dialLamps.value)throw Error('Instrument lights changed on pause on '+car.name)
        let inside
        for(let step=0;step<12;step++)inside=advance(1695,0.2)
        if(Math.abs(dialLamps.value-Number(car.type==='C'))>1e-6)throw Error('Tunnel instrument lamp level on '+car.name)
        if(inside.r<entry.r+0.09||inside.b>inside.r*0.8||Math.abs(pointer.color.r/needle.r-inside.r/day.r)>1e-7)throw Error('Tunnel dial adaptation on '+car.name)
        for(let step=0;step<8;step++)advance(1840,0.2)
        if(Math.abs(dialLamps.value-dayLamp)>1e-6)throw Error('Instrument lamp recovery on '+car.name)
        if(Math.abs(dial.material.color.b-day.b)>0.001||Math.abs(pointer.color.r-needle.r)>0.001||shadow.z<=0)throw Error('Tunnel dial exit on '+car.name)
        aim(3,4,-5);advance(1910,1/30)
        if(shadow.z!==0)throw Error('Backlit dial shadow on '+car.name)
      }finally{
        rearScene.userData.sunOffset=initial??new T.Vector3(-1.4,3,0.56).applyQuaternion(vehicle.quaternion)
        cabin.renderMirror(renderer,rearScene,view,vehicle,420);cabin.update(sim)
        if(!initial)delete rearScene.userData.sunOffset
      }
    }
    function checkClassicSwitches(cabin,sim,car,model){
      cabin.root.updateWorldMatrix(true,true)
      const trim=cabin.root.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
      const normal=new T.Vector3(0,1,0).transformDirection(cabin.root.matrixWorld)
      for(const depth of [-0.53,-0.425,-0.28,-0.12])for(let column=0;column<=16;column++){
        const origin=cabin.root.localToWorld(new T.Vector3(-0.54+column*0.054,0.07,depth))
        if(!new T.Raycaster(origin,normal,0.05,0.25).intersectObjects(trim).length)throw Error('Missing headliner on '+car.name+' at '+depth+' column '+column)
      }
      const street=new Drive(route(tracks.find(track=>track.id==='MC')),car,{assist:true,wet:false})
      const pointers=model?.body.userData.pointers
      if(model&&pointers?.length!==classicGaugeLayout[car.id].length)throw Error('Exterior dial count on '+car.name)
      const pull=cabin.root.getObjectByName('lightPull'),blade=cabin.root.getObjectByName('wiperPull')
      const lamp=cabin.root.getObjectByName('lightToggle'),wiper=cabin.root.getObjectByName('wiperToggle')
      for(const [progress,wet,speed,mode,bright] of [[1300,false,30,0,false],[1695,false,35,0,true],[1840,false,45,0,false],[1840,true,0,1,true],[1840,true,84,2,true],[1695,true,84,0,true]]){
        if(wet&&!sim.settings.wet)continue
        placeOnCenterline(street,progress);street.speed=speed;street.clock+=1;street.settings.wet=wet
        cabin.updateWipers(street,false);cabin.update(street)
        const shared=classicGauges.get(street)
        if(!shared||classicGauges.has(sim)||shared.length!==classicGaugeLayout[car.id].length)throw Error('Classic gauge state on '+car.name)
        for(const [index,gauge] of shared.entries()){
          const [east,up,radius]=classicGaugeLayout[car.id][index]
          if(gauge.needle.position.x!==east||gauge.needle.position.y!==up||gauge.radius!==radius||!Number.isFinite(gauge.read(street)))throw Error('Classic gauge layout on '+car.name)
          if(pointers){
            const pointer=pointers[index]
            pointer.update(street.rev,street.speed,street)
            const error=pointer.pivot.rotation.z+Math.PI/2-gauge.needle.rotation.z
            if(!(Math.cos(error)>0.99999999))throw Error('Exterior dial alignment '+index+' on '+car.name)
          }
        }
        if(car.id===12){
          if(pull.position.z!==(bright?0.018:0.012))throw Error('917 light pull')
          if(!blade||Math.abs(blade.position.z-0.012-mode*0.004)>1e-6)throw Error('917 wiper pull at '+progress+' speed '+speed)
        }else if(lamp.rotation.x!==(bright?-0.46:0.46)||wiper.rotation.x!==(1-mode)*0.46)throw Error('Classic switch position on '+car.name+' at '+progress+' speed '+speed)
      }
      const dial=cabin.root.getObjectByName('instrument-cluster').children.find(node=>node.material?.map?.image.width===384*classicGaugeLayout[car.id].length)
      const atlas=dial.material.map
      street.slowZoneDistance=()=>Infinity;cabin.update(street)
      const before=atlas.version
      street.slowZoneDistance=()=>0;cabin.update(street)
      if((atlas.version>before)!==(car.id!==12))throw Error('Speed limit on wrong dial on '+car.name)
      const tach=classicGauges.get(street)[0]
      function runNeedle(steps){
        street.resetSerial=(street.resetSerial??0)+1;street.rev=0.2;cabin.update(street)
        if(tach.velocity!==0)throw Error('Classic tach inertia after reset on '+car.name)
        const start=tach.fraction
        street.rev=0.9
        for(let frame=0;frame<steps;frame++){
          street.clock+=0.05/steps;cabin.updateWipers(street,false)
          if(tach.sampleClock!==street.clock||tach.velocity<=0)throw Error('Inactive exterior tach on '+car.name)
          if(pointers){
            pointers[0].update(street.rev,street.speed,street)
            const error=pointers[0].pivot.rotation.z+Math.PI/2-tach.needle.rotation.z
            if(!(Math.cos(error)>0.99999999))throw Error('Damped exterior tach on '+car.name)
          }
        }
        const fraction=tach.fraction,velocity=tach.velocity
        cabin.update(street)
        if(tach.fraction!==fraction||tach.velocity!==velocity||!(fraction>start&&fraction<tach.read(street)/tach.max))throw Error('Unstable camera transition on '+car.name)
        const retained=tach.peak?.rotation.z
        street.rev=0.23
        for(let frame=0;frame<steps;frame++){
          street.clock+=0.05/steps;cabin.updateWipers(street,false)
          if(tach.peak?.rotation.z!==retained)throw Error('Retained peak lost on lift on '+car.name)
        }
        if(!(tach.velocity<0&&tach.fraction<fraction&&tach.fraction>tach.read(street)/tach.max))throw Error('Unstable tach on lift on '+car.name)
        return [fraction,velocity,tach.fraction,tach.velocity]
      }
      const single=runNeedle(1),split=runNeedle(6)
      if(single.some((value,index)=>Math.abs(value-split[index])>1e-8))throw Error('Frame-dependent tach on '+car.name)
      cabin.updateWipers(sim,true);cabin.update(sim)
      if(classicGauges.has(street)||!classicGauges.has(sim))throw Error('Classic dial handover on '+car.name)
    }
    function checkDials(cabin,sim,car,model){
      if(car.type==='C')checkClassicSwitches(cabin,sim,car,model)
      const previous={time:sim.time,speed:sim.speed,rev:sim.rev,resetSerial:sim.resetSerial}
      if(car.id===13)sim.resetSerial=(sim.resetSerial??0)+1
      sim.clock+=0.6;sim.time=65.5;sim.speed=50;sim.rev=0.8;cabin.update(sim)
      const mph=car.id===13,peak=values=>Math.max(...values)
      const fractions=[sim.rev*car.rpm/(1000*(Math.ceil(car.rpm/1000)+1)),mph?sim.speed*2.236936/220:180/(car.id===12?400:360),
        (peak(sim.wheels.map(wheel=>wheel.brakeTemp))*(mph?1.8:1)+(mph?32:0))/(mph?1800:1000),
        (peak(sim.wheels.map(wheel=>wheel.temperature))*(mph?1.8:1)+(mph?32:0))/(mph?320:160),5.5/60]
      fractions.length=car.id===12?1:car.type==='C'?5:car.id===5?4:3
      if(mph)fractions.push((82*1.8+32)/300,fractions[0]*11.2*14.22334/120,1)
      if(!probe&&[5,13,14].includes(car.id)){
        const panel=cabin.root.getObjectByName('instrument-cluster')
        const canvas=panel.children.find(mesh=>mesh.material?.map?.image.width===fractions.length*384)?.material.map.image
        if(!canvas)throw Error('Missing temperature dials on '+car.name)
        const ctx=canvas.getContext('2d'),{optimum,brakes}=sim.setup
        const checkBand=(index,celsius,ink)=>{
          const ratio=mph?(celsius*1.8+32)/(index===2?1800:320):celsius/(index===2?1000:160)
          const angle=Math.PI*(0.77+1.46*ratio),east=384*index+192,up=192
          for(const offset of [-0.036,-0.02,0,0.02,0.036]){
            const [red,green,blue]=ctx.getImageData(east+161*Math.cos(angle+offset),up+161*Math.sin(angle+offset),1,1).data
            if((red<<16|green<<8|blue)===ink)return
          }
          throw Error('Temperature scale '+index+' at '+celsius+' C on '+car.name)
        }
        for(const [delta,ink] of [[-26,0x316a9e],[-17,0x5897ad],[0,0x527748],[20,0xbc7b1a],[35,0xb93123]])checkBand(3,optimum+delta,ink)
        checkBand(2,brakes.fade+brakes.range*0.2,0xbc7b1a)
        checkBand(2,brakes.fade+brakes.range*0.7,0xb93123)
      }
      if(Boolean(cabin.root.getObjectByName('segment-display'))!==(car.id===11))throw Error('Auxiliary LCD on '+car.name)
      if(car.id===5||car.id===11){
        const lamps=cabin.root.getObjectByName('mechanical-warnings'),color=new T.Color()
        const saved=sim.wheels.map(({brakeTemp,temperature})=>({brakeTemp,temperature}))
        const {brakes,optimum}=sim.setup
        for(const wheel of sim.wheels)Object.assign(wheel,{brakeTemp:120,temperature:optimum})
        for(const mask of [0,1,2,3,4,5,6,7,0]){
          sim.wheels[1].brakeTemp=brakes.fade+(mask&1?0.1:0)
          sim.wheels[3].temperature=optimum+(mask&2?14:13.99)
          sim.rev=mask&4?0.96:0.959;cabin.update(sim)
          for(let index=0;index<3;index++){
            lamps.getColorAt(index,color)
            if((color.r>0.9)!==!!(mask&(1<<index)))throw Error('Warning lamp '+index+' on '+car.name)
          }
          const version=lamps.instanceColor.version;cabin.update(sim)
          if(lamps.instanceColor.version!==version)throw Error('Static warning lamp upload on '+car.name)
        }
        sim.wheels.forEach((wheel,index)=>Object.assign(wheel,saved[index]))
        sim.rev=0.8;sim.clock+=0.6;cabin.update(sim)
      }
      fractions.forEach((fraction,index)=>{
        const needle=cabin.root.getObjectByName('gauge-'+index)
        const expected=index===4?Math.PI/2-Math.PI*2*fraction:car.id===12&&!index?-Math.PI*(15+280*fraction)/180:-Math.PI*(0.77+1.46*T.MathUtils.clamp(fraction,0,1))
        if(!needle||Math.abs(needle.rotation.z-expected)>1e-6)throw Error('Gauge '+index+' on '+car.name)
      })
      if(car.id===12){
        const peak=cabin.root.getObjectByName('peak-rpm'),live=cabin.root.getObjectByName('gauge-0')
        if(!(peak.position.z<live.position.z&&cabin.root.getObjectByName('kurzheck-switches')))throw Error('917 controls')
        const tag=cabin.root.getObjectByName('kurzheck-key-tag')
        const motion={started:sim.started,accel:sim.accel,lateral:sim.lateral}
        sim.started=true;sim.accel=-8;sim.lateral=7;sim.clock+=1;cabin.update(sim)
        for(let frame=0;frame<12;frame++){sim.clock+=1/60;cabin.update(sim)}
        const paused=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        if(paused?tag.rotation.x||tag.rotation.z:!(tag.rotation.x>0.2&&tag.rotation.z<-0.32))throw Error('917 key tag motion')
        sim.clock+=0.4;cabin.update(sim)
        if(tag.rotation.x||tag.rotation.z)throw Error('917 key tag suspension')
        Object.assign(sim,motion)
        const cluster=cabin.root.getObjectByName('instrument-cluster')
        cluster.updateWorldMatrix(true,true)
        const direction=new T.Vector3(0,0,-1).transformDirection(cluster.matrixWorld)
        for(const [east,up,covered] of [[0,0.097,true],[0.14,0.097,false],[0,0.106,false]]){
          const origin=cluster.localToWorld(new T.Vector3(east,up,0.06))
          const hit=new T.Raycaster(origin,direction).intersectObject(cluster)[0]
          if(!!hit!==covered||hit&&hit.distance>0.035*cluster.scale.z)throw Error('917 instrument hood')
        }
        const oil=cabin.root.getObjectByName('gauge-1'),pressure=cabin.root.getObjectByName('gauge-2')
        const reset=sim.resetSerial,throttle=sim.throttle
        sim.resetSerial=(reset??0)+1
        sim.rev=7800/car.rpm;sim.clock+=1;cabin.updateWipers(sim,false)
        sim.rev=2300/car.rpm;sim.clock+=1;cabin.updateWipers(sim,true);cabin.update(sim)
        if(Math.abs(peak.rotation.z+(15+280*0.78)*Math.PI/180)>1e-6||live.rotation.z<=peak.rotation.z)throw Error('917 peak rpm not retained')
        sim.resetSerial=reset;sim.clock+=0.1;cabin.update(sim)
        if(Math.abs(peak.rotation.z-live.rotation.z)>1e-6)throw Error('917 peak rpm not reset')
        if(Math.abs(oil.rotation.z+(218+104*42/80)*Math.PI/180)>1e-6||Math.abs(pressure.rotation.z+(132+276*0.23*1.12)*Math.PI/180)>1e-6)throw Error('917 oil dial scale')
        const initial=oil.rotation.z
        sim.throttle=1;sim.rev=1;sim.clock+=80;cabin.update(sim)
        if(oil.rotation.z>=initial||Math.abs(pressure.rotation.z+(132+276*0.82)*Math.PI/180)>1e-6)throw Error('917 hot oil pressure relief')
        const lamps=Array.from({length:5},(_,index)=>cluster.children.find(node=>node.material?.name==='kurzheck-lamp-'+index).material)
        const mask=()=>lamps.reduce((flags,lamp,index)=>lamp.emissive.getHex()?flags|(1<<index):flags,0)
        const heat=sim.wheels.map(wheel=>wheel.brakeTemp)
        for(const wheel of sim.wheels)wheel.brakeTemp=42
        sim.wheels[0].brakeTemp=sim.setup.brakes.fade;sim.clock+=1;cabin.update(sim)
        if(mask()!==12)throw Error('917 brake lamp before fade')
        const fuel=sim.fuel
        sim.fuel={enabled:true,capacity:100,litres:12};cabin.update(sim)
        if(mask()!==14)throw Error('917 fuel reserve not shown')
        sim.fuel.litres=70;cabin.update(sim)
        if(mask()!==12)throw Error('917 reserve lamp after refuelling')
        sim.fuel=fuel
        sim.wheels[0].brakeTemp+=0.1;sim.clock+=1;cabin.update(sim)
        if(mask()!==13)throw Error('917 brake and rev lamps')
        sim.wheels[0].brakeTemp=42;sim.clock+=2200;cabin.updateWipers(sim,false)
        sim.rev=0.02;sim.clock+=1;cabin.updateWipers(sim,true);cabin.update(sim)
        if(mask()!==18)throw Error('917 fuel and oil lamps')
        sim.resetSerial=(reset??0)+1;sim.rev=0.5;sim.clock+=1;cabin.update(sim)
        if(mask()!==0)throw Error('917 lamp reset')
        sim.wheels.forEach((wheel,index)=>{wheel.brakeTemp=heat[index]})
        sim.resetSerial=reset
        Object.assign(sim,previous,{throttle});sim.clock+=0.6;cabin.update(sim)
        checkDialLighting(cabin,sim,car,3)
        return 3
      }
      const camera=view.clone(),readout=cabin.root.getObjectByName('steering-readout')
      const steer=sim.steer,steering=cabin.root.getObjectByName('steering-wheel')
      steering.updateWorldMatrix(true,true)
      const direction=Math.sign(cabin.root.getObjectByName('gauge-1').position.x)
      sim.steer=0.01;cabin.update(sim)
      const turning=direction*0.72*sim.steer/steering.rotation.z
      const context=readout.material.map.image.getContext('2d'),draw=context.fillText
      let text
      context.fillText=function(label,...args){if(args[1]===48)text=label;draw.call(this,label,...args)}
      try{
        // Wet and dry passes reuse the same instrument texture. First make
        // a different speed visible so a cached identical line cannot hide
        // the unit conversion being sampled by the fillText hook.
        sim.steer=turning;sim.speed=40;cabin.update(sim)
        text=undefined;sim.speed=51.25;cabin.update(sim)
        if(!text?.endsWith(mph?'115 mph':'185 km/h'))throw Error('Mechanical readout units on '+car.name+' '+text)
        const version=readout.material.map.version
        cabin.update(sim)
        if(readout.material.map.version!==version)throw Error('Unchanged mechanical readout repainted on '+car.name)
      }finally{delete context.fillText}
      for(const [input,lift,reach,fov,visible] of [[0,0,0,65,false],[turning,0,0,65,true],[-turning,0,0,65,false],[turning,0,0,50,false],[0,0.09,-0.06,65,true],[0,0,0,65,false]]){
        camera.position.set(0,lift,reach);camera.rotation.x=lift?5*Math.PI/180:0;camera.fov=fov;camera.updateProjectionMatrix()
        sim.steer=input;cabin.renderMirror(renderer,rearScene,view,vehicle,330,camera.position,camera);cabin.update(sim)
        if(readout.visible!==visible)throw Error('Mechanical dial visibility on '+car.name+' at '+input+' '+lift+' '+fov)
        if(input&&fov>=60){
          const speed=cabin.root.getObjectByName('gauge-1'),ray=new T.Raycaster(),sample=new T.Vector3()
          steering.updateWorldMatrix(true,true);speed.updateWorldMatrix(true,true)
          let blocked=0
          for(let index=0;index<=36;index++){
            const angle=Math.PI*(0.77+1.46*index/36)
            sample.set(Math.cos(angle),-Math.sin(angle),0).multiplyScalar(speed.userData.radius*0.89).applyMatrix4(speed.matrixWorld).sub(camera.position)
            ray.far=sample.length()-0.00025;ray.set(camera.position,sample.normalize())
            if(ray.intersectObject(steering).length)blocked++
          }
          if(visible?blocked<8:blocked>0)throw Error('Misjudged spoke obstruction on '+car.name)
        }
      }
      const motion={started:sim.started,lateral:sim.lateral,accel:sim.accel,heave:sim.heave,roll:sim.roll,pitch:sim.pitch}
      Object.assign(sim,{started:true,lateral:direction*14,accel:-13,heave:0.02,roll:direction*0.035,pitch:0.03})
      try{
        for(let frame=0;frame<8;frame++){sim.clock+=1/30;cabin.update(sim)}
        for(const input of [turning,-turning]){
          sim.steer=input;cabin.update(sim)
          if(readout.visible!==(input===turning))throw Error('Mechanical readout while braking on '+car.name)
        }
        sim.steer=0;camera.rotation.x=0.38;cabin.update(sim)
        if(!readout.visible)throw Error('Mechanical dial clipping on '+car.name)
      }finally{
        camera.rotation.x=0;Object.assign(sim,motion)
      }
      sim.steer=steer
      Object.assign(sim,previous);sim.clock+=0.6;cabin.update(sim)
      checkDialLighting(cabin,sim,car,fractions.length)
      return fractions.length
    }
    function checkGlassParallax(cabin,car,view){
      const pane=cabin.root.getObjectByName('windscreen-plane')
      if(!pane)return
      const sheen=cabin.root.getObjectByName('dashboard-reflection')
      const pivot=new T.Vector3(0,-.235,-.973),camera=new T.PerspectiveCamera(65,16/9,.01,4)
      const samples=[[-.37,-.2],[0,.1],[.34,.29]].map(([x,y])=>new T.Vector3(x,y,-.973))
      const actual=new T.Vector3(),expected=new T.Vector3()
      function compare(){
        expected.applyMatrix4(cabin.root.matrixWorld).project(camera)
        actual.project(camera)
        if(Math.hypot(expected.x-actual.x,expected.y-actual.y)>1e-6||Math.abs(actual.z)>1)throw Error('Windscreen parallax on '+car.name)
      }
      for(const [lift,reach,yaw,pitch] of [[.09,-.06,.62,.24],[-.04,.12,-.62,-.24],[.065,.03,0,0],[0,0,0,0]]){
        camera.position.set(0,lift,reach).add(cabin.headOffset(yaw,pitch))
        camera.rotation.set(pitch,yaw,0,'YXZ')
        cabin.renderMirror(renderer,rearScene,view,vehicle,1900,camera.position,camera)
        cabin.root.updateMatrixWorld(true);camera.updateMatrixWorld(true)
        for(const sample of samples){
          expected.copy(sample).sub(pivot).applyQuaternion(pane.quaternion).add(pivot)
          actual.copy(sample).applyMatrix4(pane.matrixWorld)
          compare()
        }
        if(sheen){
          const vertices=sheen.geometry.attributes.position
          for(const i of [130,268,397]){
            expected.fromBufferAttribute(vertices,i)
            actual.copy(expected).applyMatrix4(sheen.matrixWorld)
            compare()
          }
        }
      }
      cabin.renderMirror(renderer,rearScene,view,vehicle,1980)
    }
    function checkMirrors(cabin,sim,car,mounts,actualView=view){
      const view=actualView.clone()
      const physical=[28,33,34,60,61].includes(car.id)
      const radius=car.id===28?1.47:car.id===34?1.62:1.55
      sim.clock+=0.3;cabin.update(sim)
      cabin.root.position.set(0,0,0);cabin.root.rotation.set(0,0,0)
      view.aspect=16/9;view.updateProjectionMatrix()
      if(view.aspect!==actualView.aspect)cabin.renderMirror(renderer,rearScene,view,vehicle,390)
      const calls=[],original=renderer.render
      const prototype=car.type==='P'?prototypeBody(car):null
      const threeMirrors=!!prototype||car.id===23
      let initialRain
      renderer.render=function(scene,camera){
        calls.push({target:this.getRenderTarget(),camera,aim:camera.getWorldDirection(new T.Vector3())})
        return original.call(this,scene,camera)
      }
      try{
        for(const [index,quality] of [1,1.5,1].entries()){
          sim.settings.quality=quality;cabin.update(sim)
          calls.length=0
          const now=500+index*100
          cabin.renderMirror(renderer,rearScene,view,vehicle,now)
          cabin.renderMirror(renderer,rearScene,view,vehicle,now+16)
          // Residual head motion after releasing the look key is smaller
          // than a lens UV update and must not force a full track redraw.
          cabin.renderMirror(renderer,rearScene,view,vehicle,now+25,cabin.headOffset(.00005,0))
          const expected=quality<1.5?1:threeMirrors?3:2
          if(calls.length!==expected||new Set(calls.map(call=>call.target)).size!==expected)throw Error('Mirror count on '+car.name)
          if(quality>1&&[6,33,44].includes(car.id)){
            const released=new Set(),record=event=>released.add(event.target)
            for(const {target} of calls)target.addEventListener('dispose',record)
            cabin.root.userData.releaseMirrorTargets()
            for(const {target} of calls)target.removeEventListener('dispose',record)
            if(released.size!==expected)throw Error('Unreleased mirror on '+car.name)
            calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,now+17)
            if(calls.length!==expected||calls.some(({target})=>!released.has(target)))throw Error('Stale mirror after recovery on '+car.name)
          }
          const sides=calls.filter(call=>Math.abs(call.aim.x)>0.1)
          if(sides.some(({camera,aim})=>Math.sign(camera.position.x)!==Math.sign(aim.x)||aim.z<=0))throw Error('Reversed camera on '+car.name)
          if(quality>1&&mounts&&car.id!==31)for(const {camera,aim} of sides){
            const spec=mounts[Math.sign(aim.x)]
            const expected=new T.Vector3(...spec.lens)
            if(physical){
              const distance=expected.distanceTo(new T.Vector3(cabin.eyeOffset,cabin.eyeHeight,cabin.eyeDepth))
              expected.applyQuaternion(vehicle.quaternion).addScaledVector(aim,-1/(1/distance+2/radius))
            }else expected.applyQuaternion(vehicle.quaternion)
            if(camera.position.distanceTo(expected)>0.0001)throw Error('Mirror camera alignment on '+car.name)
          }
          if(quality>1&&prototype){
            const panes=cabin.root.getObjectsByProperty('name','fender-mirror-lens')
            const frame=cabin.root.getObjectByName('endurance-surround')
            frame.updateWorldMatrix(true,true)
            if(sides.length!==2||panes.length!==2)throw Error('Endurance mirrors on '+car.name)
            for(const side of [-1,1]){
              const pane=panes.find(node=>Math.sign(node.parent.position.x)===side)
              const lens=new T.Vector3(...prototype.mirrorAt(side).lens)
              const camera=sides.find(call=>call.target.texture===pane?.material.map)?.camera
              if(!camera||camera.position.distanceTo(lens.clone().applyQuaternion(vehicle.quaternion))>0.0001)throw Error('Fender camera on '+car.name)
              const mount=lens.add(cabin.root.getObjectByName('endurance-bonnet').position)
              if(mount.distanceTo(pane.parent.position)>0.0001)throw Error('Fender support on '+car.name)
              const ray=new T.Raycaster(new T.Vector3(),mount.clone().normalize(),0.01,mount.length())
              if(ray.intersectObject(frame).length)throw Error('Pillar blocks fender mirror on '+car.name)
            }
          }else if(quality>1&&car.id!==31&&car.type!=='F'&&car.id!==23){
            const right=cabin.eyeOffset>0
            if(sides.length!==1||(sides[0].aim.x>0)!==right)throw Error('Wrong driver side on '+car.name)
          }
          const textures=new Set(calls.map(call=>call.target.texture))
          const central=cabin.root.getObjectByName('interior-mirror-lens')
          if(central){
            const {width,height}=central.geometry.parameters,{uv}=central.geometry.attributes
            const seen=calls.find(call=>call.target.texture===central.material.map)
            let left=1,right=0,bottom=1,top=0
            for(let vertex=0;vertex<uv.count;vertex++){
              left=Math.min(left,uv.getX(vertex));right=Math.max(right,uv.getX(vertex))
              bottom=Math.min(bottom,uv.getY(vertex));top=Math.max(top,uv.getY(vertex))
            }
            if(!seen||!physical&&Math.abs((right-left)*seen.camera.aspect/(top-bottom)-width/height)>0.0001)throw Error('Interior mirror aspect on '+car.name)
            const span=(top-bottom)*Math.tan(seen.camera.fov*Math.PI/360)
            if(physical){
              // The projected outline of a tilted mirror is a trapezoid. Check
              // the reflected directions, including the actual camera roll.
              const center=central.position.clone().applyQuaternion(central.parent.quaternion).add(central.parent.position)
              const aim=seen.aim.clone().applyQuaternion(vehicle.quaternion.clone().invert())
              const normal=center.clone().normalize().sub(aim).normalize()
              const point=new T.Vector3(),positions=central.geometry.attributes.position
              const toCamera=seen.camera.quaternion.clone().invert().multiply(vehicle.quaternion)
              for(let i=0;i<positions.count;i++){
                point.fromBufferAttribute(positions,i).applyQuaternion(central.parent.quaternion).add(center)
                point.reflect(normal).applyQuaternion(toCamera).applyMatrix4(seen.camera.projectionMatrix)
                if(Math.abs(point.x+1-2*uv.getX(i))>.00001||Math.abs(point.y+1-2*uv.getY(i))>.00001)throw Error('Incorrect reflected ray on '+car.name)
              }
            }else if(prototype&&car.id!==11){
              const tail=new T.Vector3(0,car.height*0.82,car.length*0.5-0.084).applyQuaternion(vehicle.quaternion).add(vehicle.position)
              if(!central.userData.electronic||seen.camera.position.distanceTo(tail)>1e-6)throw Error('Rear camera on '+car.name)
              if(Math.abs(Math.hypot(width,height)-7*0.0254)>0.00001||Math.abs(width/height-800/480)>0.0001||Math.abs(span*width/height-Math.tan(39*Math.PI/180))>0.0001)throw Error('Rear monitor dimensions on '+car.name)
              if(quality>=1.5&&(Math.round(seen.target.width*(right-left))!==800||Math.round(seen.target.height*(top-bottom))!==480))throw Error('Rear monitor resolution on '+car.name)
              const hdr=quality>=1.5&&renderer.extensions.has('EXT_color_buffer_float')
              if(central.material.map.type!==(hdr?T.HalfFloatType:T.UnsignedByteType))throw Error('Rear screen HDR mode on '+car.name)
            }else if(Math.abs(span-Math.tan(21*Math.PI/360))>0.0001)throw Error('Interior mirror FOV on '+car.name)
          }
          let surfaces=0
          cabin.root.traverseVisible(node=>{
            if(!node.isMesh||!textures.has(node.material.map))return
            const {position,uv}=node.geometry.attributes
            let min=0,max=0
            for(let vertex=0;vertex<position.count;vertex++){
              if(![uv.getX(vertex),uv.getY(vertex)].every(value=>value>=-0.00001&&value<=1.00001)&&quality===1)throw Error('Shared mirror UV outside frame on '+car.name)
              if(position.getX(vertex)<position.getX(min))min=vertex
              if(position.getX(vertex)>position.getX(max))max=vertex
            }
            if((uv.getX(min)-uv.getX(max))*node.scale.x<=0)throw Error('Mirror UV on '+car.name)
            surfaces++
          })
          if(surfaces!==(threeMirrors?3:2))throw Error('Mirror surface missing on '+car.name)
          const wet=cabin.root.getObjectsByProperty('name','mirror-droplets').filter(item=>item.visible)
          const count=!sim.settings.wet||[23,31].includes(car.id)?0:car.type==='F'||prototype?2:1
          if(wet.length!==count)throw Error('Wrong number of wet mirrors on '+car.name)
          const rain=wet.map(item=>{
            if(!textures.has(item.parent.material.map)||!item.geometry.drawRange.count)throw Error('Detached drops on '+car.name)
            item.onBeforeRender()
            const {rearImage,mirrorTint,lensProjection}=item.material.uniforms
            if(!item.material.defines.MIRROR_WATER||rearImage.value!==item.parent.material.map||mirrorTint.value!==item.parent.material.color)throw Error('Stale mirror refraction on '+car.name)
            const {position,lensUv}=item.geometry.attributes,projected=new T.Vector3()
            if(lensProjection.value.equals(new T.Matrix3())!==(quality>1))throw Error('Wrong rain projection on '+car.name)
            for(let vertex=0;vertex<item.geometry.drawRange.count;vertex++){
              projected.set(lensUv.getX(vertex)-0.5,lensUv.getY(vertex)-0.5,1).applyMatrix3(lensProjection.value)
              if(!(Math.max(Math.abs(projected.x),Math.abs(projected.y))<=Math.max(0.12,projected.z)*0.501))throw Error('Rain misses reflection on '+car.name)
              if(!(lensUv.getZ(vertex)<0&&lensUv.getW(vertex)>0))throw Error('Reversed mirror refraction on '+car.name)
              if(physical){
                // The two axes of a convex door lens are coupled. Trace each
                // drop into the rear camera instead of testing signs about .5.
                const pane=item.parent,mount=pane.parent,shot=calls.find(call=>call.target.texture===pane.material.map)
                const surface=new T.Vector3().fromBufferAttribute(position,vertex);surface.z-=.0005
                const normal=surface.clone();normal.z+=radius;normal.normalize().applyQuaternion(mount.quaternion)
                surface.applyQuaternion(mount.quaternion).add(mount.position).reflect(normal).applyQuaternion(vehicle.quaternion)
                surface.applyQuaternion(shot.camera.quaternion.clone().invert()).applyMatrix4(shot.camera.projectionMatrix)
                if(Math.abs(surface.x-2*projected.x/projected.z)>.0001||Math.abs(surface.y-2*projected.y/projected.z)>.0001)throw Error('Mirror rain ray on '+car.name)
              }else if(!((lensUv.getX(vertex)-.5)*position.getX(vertex)<=0&&(lensUv.getY(vertex)-.5)*position.getY(vertex)>=0))throw Error('Reversed mirror rain on '+car.name)
              if(prototype&&Math.hypot(position.getX(vertex)/0.064,position.getY(vertex)/0.03)>1)throw Error('Drops outside oval mirror on '+car.name)
              const [halfWidth,halfHeight]=item.parent.userData.radii??[car.type==='F'?0.096:0.068,0.032]
              if(Math.abs(position.getX(vertex))>halfWidth||Math.abs(position.getY(vertex))>halfHeight)throw Error('Drops outside mirror on '+car.name)
            }
            return [item.id,item.geometry.drawRange.count,position.version].join(',')
          }).join('|')
          if(index&&initialRain!==rain)throw Error('Mirror quality reset rain on '+car.name)
          initialRain=rain
          if(physical&&wet.length&&quality>1){
            const {position,lensUv}=wet[0].geometry.attributes
            const version=position.version,initial=lensUv.array.slice(0,4)
            const raised=new T.Vector3(0,.04,.01)
            cabin.renderMirror(renderer,rearScene,view,vehicle,now+35,raised)
            if(position.version!==version||initial.every((v,i)=>v===lensUv.array[i]))throw Error('Stale rain on raised mirror '+car.name)
            cabin.renderMirror(renderer,rearScene,view,vehicle,now+46)
            if(initial.some((v,i)=>Math.abs(v-lensUv.array[i])>1e-6))throw Error('Rain projection drift on '+car.name)
          }
        }
        calls.length=0
        const narrow=view.clone();narrow.aspect=1
        cabin.renderMirror(renderer,rearScene,narrow,vehicle,1100)
        if(calls.length)throw Error('Narrow view mirror cost on '+car.name)
        cabin.renderMirror(renderer,rearScene,view,vehicle,1200)
        if([2,6,7,8,9,10,23,31,36,44].includes(car.id)){
          const electronic=index=>car.id===23||prototype&&car.id!==11&&!index
          sim.settings.quality=1.5;cabin.update(sim)
          const seat=new T.Vector3(),elevated=view.clone()
          calls.length=0;cabin.renderMirror(renderer,rearScene,elevated,vehicle,1400,seat)
          const base=calls.map(call=>call.aim)
          seat.set(0,0.065,0.034);elevated.position.add(seat.clone().applyQuaternion(vehicle.quaternion))
          calls.length=0;cabin.renderMirror(renderer,rearScene,elevated,vehicle,1416,seat)
          if(calls.length!==base.length)throw Error('Stale seated mirror on '+car.name)
          calls.forEach(({aim},index)=>{
            if(electronic(index)?aim.distanceTo(base[index])>0.0001:aim.y>base[index].y-0.019)throw Error('Seat parallax on '+car.name)
          })
          if(car.id===36||car.id===44){
            const central=cabin.root.getObjectByName('interior-mirror-lens')
            const center=central.position.clone().applyQuaternion(central.parent.quaternion).add(central.parent.position)
            const shot=calls.find(call=>call.target.texture===central.material.map)
            const expected=Math.tan(21*Math.PI/360)*center.length()/center.distanceTo(seat)
            if(!shot||Math.abs(Math.tan(shot.camera.fov*Math.PI/360)-expected)>0.0001)throw Error('Raised seat mirror FOV on '+car.name)
          }
          const adjusted=calls.map(call=>call.aim)
          cabin.root.position.x-=0.014
          calls.length=0;cabin.renderMirror(renderer,rearScene,elevated,vehicle,1510,seat)
          cabin.root.position.x+=0.014
          if(calls.length!==base.length||calls.some(({aim},index)=>electronic(index)?aim.distanceTo(adjusted[index])>0.0001:aim.distanceTo(adjusted[index])<0.003))throw Error('Driver motion parallax on '+car.name)
          sim.settings.quality=1;cabin.update(sim)
          cabin.renderMirror(renderer,rearScene,view,vehicle,1550,new T.Vector3())
        }
        const damage=sim.damage,enabled=sim.settings.damage
        const visible=()=>cabin.root.getObjectsByProperty('name','mirror-fracture').filter(glass=>glass.visible)
        const seals=new Map(cabin.root.getObjectsByProperty('name','mirror-seal').map(seal=>[seal,seal.geometry.attributes.position.array.slice()]))
        function checkSeal(glass){
          const seal=glass.parent.getObjectByName('mirror-seal')
          if(!seal&&!glass.userData.radii&&glass.name!=='fender-mirror-lens')return
          if(!seal)throw Error('Missing mirror seal on '+car.name)
          const columns=seal.geometry.userData.gridColumns,edge=seal.geometry.attributes.position
          const lens=glass.geometry.attributes.position,rim=new T.Vector3(),point=new T.Vector3()
          for(let index=0;index<columns;index++){
            rim.fromBufferAttribute(edge,edge.count-columns+index)
            point.fromBufferAttribute(lens,glass.name==='fender-mirror-lens'?lens.count-columns+index:lens.count-1-index)
            if(rim.distanceTo(point.applyQuaternion(glass.quaternion).add(glass.position))>0.000002)throw Error('Detached mirror edge on '+car.name)
          }
          if(edge.array.subarray(0,3*columns).some((value,index)=>value!==seals.get(seal)[index]))throw Error('Detached mirror housing on '+car.name)
        }
        sim.settings.damage=true
        if([2,6,44].includes(car.id)){
          const lens=cabin.root.getObjectByName(car.id===2?'formula-mirror-lens':prototype?'fender-mirror-lens':'door-mirror-lens')
          const samples=(seat,time)=>{
            calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,time,seat,null,sim)
            if(calls.length!==1)throw Error('Shared mirror render count '+calls.length+' on '+car.name)
            const projection=calls[0].camera.projectionMatrix.elements
            return lens.geometry.attributes.uv.array.map((value,index)=>(2*value-1)/projection[index%2?5:0])
          }
          const seat=new T.Vector3()
          sim.damage={left:0,right:0};cabin.update(sim)
          const clear=samples(seat,1640),lift=samples(new T.Vector3(0,0.065,0.035),1650)
          if(!lift.some((value,index)=>Math.abs(value-clear[index])>0.002))throw Error('Shared mirror seat parallax on '+car.name)
          sim.damage={left:0.88,right:0.88}
          const tilted=samples(seat,1660);cabin.update(sim)
          if(!tilted.some((value,index)=>Math.abs(value-clear[index])>0.014))throw Error('Shared mirror impact on '+car.name)
          sim.damage={left:0,right:0}
          const reset=samples(seat,1670);cabin.update(sim)
          if(reset.some((value,index)=>Math.abs(value-clear[index])>0.0001))throw Error('Shared mirror reset on '+car.name)
        }
        for(const side of [-1,1]){
          sim.damage={front:0,left:side<0?0.88:0,right:side>0?0.88:0,rear:0,total:0.88};cabin.update(sim)
          const right=cabin.eyeOffset>0
          const expected=![23,31].includes(car.id)&&(car.type==='F'||!!prototype||(side>0)===right)
          const panes=visible()
          if(panes.length!==Number(expected)||panes.some(glass=>glass.userData.side!==side))throw Error('Incorrect mirror impact on '+car.name)
          if(panes.some(glass=>Math.abs(glass.parent.rotation.y+side*0.047)>1e-5||Math.abs(glass.parent.rotation.x-0.023)>1e-5))throw Error('Missing mirror deflection on '+car.name)
          for(const pane of panes){
            checkSeal(pane.parent)
            const rain=pane.parent.getObjectByName('mirror-droplets')
            if(pane.position.lengthSq()||!pane.material.polygonOffset||sim.settings.wet&&!(rain?.renderOrder>pane.renderOrder))throw Error('Misaligned mirror overlays on '+car.name)
            if(sim.settings.wet){
              const {junctions}=pane.material.map.userData,{trapped}=rain.userData
              const [halfWidth,halfHeight]=pane.parent.userData.radii??(prototype?[0.064,0.03]:[0.068,0.032])
              if(!(trapped>0&&trapped<=junctions.length))throw Error('No water trapped on cracked mirror on '+car.name)
              const drops=rain.geometry.attributes.position
              for(let index=rain.geometry.drawRange.count-trapped;index<rain.geometry.drawRange.count;index++){
                if(!junctions.some(([east,up])=>Math.hypot(2*halfWidth*east-drops.getX(index),2*halfHeight*up-drops.getY(index))<1e-6))throw Error('Water detached from mirror cracks on '+car.name)
              }
            }
            const shader={...T.ShaderLib.basic,uniforms:{}}
            pane.material.onBeforeCompile(shader);pane.onBeforeRender()
            const {rearImage,shardOffsets}=shader.uniforms,texture=pane.material.map.image
            if(pane.geometry.attributes.reflectionUv!==pane.parent.geometry.attributes.uv||rearImage.value!==pane.parent.material.map)throw Error('Disconnected mirror fragment reflection on '+car.name)
            if(shardOffsets.value.image.width!==texture.width||shardOffsets.value.image.height!==texture.height)throw Error('Misaligned mirror fragment mask on '+car.name)
            if(!shader.vertexShader.includes('vReflectionUv=reflectionUv')||!shader.fragmentShader.includes('texture2D(rearImage,'))throw Error('Missing mirror fragment shader on '+car.name)
            if(car.id===44){
              const clock=sim.clock,seal=pane.parent
              sim.settings.quality=1.5;cabin.update(sim)
              calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,1671)
              if(calls.length!==2)throw Error('Missing high quality rear view on '+car.name)
              sim.damage.mirrorStrikes={[side]:{clock,pulse:.88,resetSerial:sim.resetSerial}}
              sim.clock=clock+.024;cabin.update(sim);checkSeal(seal)
              calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,1674)
              cabin.renderMirror(renderer,rearScene,view,vehicle,1675)
              if(calls.length!==1||calls[0].target.texture!==seal.material.map)throw Error('Rebound refreshed unaffected mirror on '+car.name)
              if(-side*seal.rotation.y<.054||pane.material.opacity!==1)throw Error('Missing mirror rebound or drifting damage on '+car.name)
              sim.settings.quality=1;cabin.update(sim)
              cabin.renderMirror(renderer,rearScene,view,vehicle,1676)
              const reflection=seal.geometry.attributes.uv.array.slice()
              sim.clock=clock+.072;cabin.update(sim);checkSeal(seal)
              calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,1677)
              if(calls.length||!reflection.some((value,index)=>Math.abs(value-seal.geometry.attributes.uv.array[index])>.002))throw Error('Shared rebound lost cached mirror projection on '+car.name)
              if(-side*seal.rotation.y>.045)throw Error('Mirror rebound did not reverse on '+car.name)
              sim.clock=clock+.33;cabin.update(sim);checkSeal(seal)
              if(Math.abs(seal.rotation.y+side*.047)>1e-5)throw Error('Mirror rebound did not settle on '+car.name)
              delete sim.damage.mirrorStrikes;sim.clock=clock;sim.settings.quality=1;cabin.update(sim)
              cabin.renderMirror(renderer,rearScene,view,vehicle,1678)
              const shared=rearImage.value
              for(const quality of [1.5,1]){
                sim.settings.quality=quality;cabin.update(sim)
                cabin.renderMirror(renderer,rearScene,view,vehicle,1680+(quality===1?20:0));pane.onBeforeRender()
                if((rearImage.value===shared)!==(quality===1)||rearImage.value!==pane.parent.material.map||shader.uniforms.mirrorTint.value!==pane.parent.material.color)throw Error('Stale mirror fragment reflection on '+car.name)
              }
              const retired=new Set(),lens=pane.parent
              for(const resource of [pane.material,pane.material.map,pane.geometry,shardOffsets.value])resource.addEventListener('dispose',()=>retired.add(resource))
              sim.damage.mirrorHits={[side]:0.88,pattern:{[side]:{seed:9376}}};cabin.update(sim)
              const replacement=visible()[0]
              if(retired.size!==4||pane.geometry.attributes.reflectionUv||replacement?.geometry.attributes.reflectionUv!==lens.geometry.attributes.uv)throw Error('Broken mirror fragment replacement on '+car.name)
            }
          }
        }
        sim.settings.damage=false;cabin.update(sim)
        if(visible().length)throw Error('Disabled mirror damage on '+car.name)
        if(cabin.root.getObjectsByProperty('name','mirror-droplets').some(rain=>rain.visible&&rain.userData.trapped))throw Error('Repaired mirror retained trapped water on '+car.name)
        for(const [seal,rest] of seals)if(rest.some((value,index)=>value!==seal.geometry.attributes.position.array[index]))throw Error('Unrepaired mirror seal on '+car.name)
        for(const pane of cabin.root.getObjectsByProperty('name','mirror-fracture')){
          if(pane.parent.rotation.x||pane.parent.rotation.y)throw Error('Mirror did not realign on '+car.name)
        }
        sim.damage=damage;sim.settings.damage=enabled;cabin.update(sim)
        if(visible().length)throw Error('Mirror repair on '+car.name)
        if(car.id===44){
          sim.settings.quality=1.5;sim.settings.damage=true;cabin.update(sim)
          const sample=(time,amount)=>{
            sim.damage={front:0,left:amount,right:0,total:amount}
            calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,time,null,null,sim);cabin.update(sim)
            return calls.find(call=>call.aim.x< -0.1)?.aim
          }
          const aligned=sample(1560,0),damaged=sample(1570,0.87),reset=sample(1580,0)
          if(!aligned||!damaged||!reset||aligned.angleTo(damaged)<0.05||aligned.distanceTo(reset)>1e-6)throw Error('Impact mirror camera on '+car.name)
          sim.damage=damage;sim.settings.damage=enabled;cabin.update(sim)
        }
        if(car.id===13){
          const passenger=cabin.root.getObjectByName('passenger-mirror'),wide=view.clone()
          wide.aspect=844/390;wide.updateProjectionMatrix()
          if(!passenger||passenger.visible||passenger.position.x>=0)throw Error('GT40 passenger mirror placement')
          sim.settings.quality=1.5;cabin.update(sim)
          calls.length=0;cabin.renderMirror(renderer,rearScene,wide,vehicle,1650);cabin.update(sim)
          if(!passenger.visible||calls.length!==3||!calls.some(call=>call.aim.x< -0.1)||!calls.some(call=>call.aim.x>0.1))throw Error('GT40 phone mirrors')
          if(sim.settings.wet&&!passenger.getObjectByName('mirror-droplets')?.visible)throw Error('GT40 missing phone mirror rain')
          calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,1666);cabin.update(sim)
          if(passenger.visible||calls.length!==2||passenger.getObjectByName('mirror-droplets')?.visible)throw Error('GT40 passenger mirror culling')
          sim.settings.quality=1;cabin.update(sim)
        }
        if([38,44].includes(car.id)){
          const passenger=cabin.root.getObjectByName('passenger-mirror'),wide=view.clone()
          if(!passenger||passenger.visible||Math.sign(passenger.position.x)===Math.sign(cabin.eyeOffset))throw Error('Passenger mirror placement on '+car.name)
          wide.aspect=32/9
          sim.settings.quality=1.5;cabin.update(sim)
          calls.length=0;cabin.renderMirror(renderer,rearScene,wide,vehicle,1650)
          if(!passenger.visible||calls.length!==3||!calls.some(call=>call.aim.x>0.1)||!calls.some(call=>call.aim.x< -0.1))throw Error('Panoramic mirrors on '+car.name)
          const lens=passenger.getObjectByName('door-mirror-lens')
          const camera=calls.find(call=>call.target.texture===lens.material.map)?.camera
          const position=lens.geometry.attributes.position
          const expected=22+4*Math.asin((lens.userData.radii?.[1]??0.032)/1.2)*180/Math.PI
          if(!camera||Math.abs(camera.fov-expected)>0.0001)throw Error('Passenger camera coverage on '+car.name)
          for(let vertex=0;vertex<position.count;vertex++){
            const radius=Math.hypot(position.getX(vertex),position.getY(vertex),1.2+position.getZ(vertex))
            if(Math.abs(radius-1.2)>0.00001)throw Error('Convex passenger mirror on '+car.name)
          }
          sim.settings.damage=true;sim.damage={left:0.87,right:0.87,front:0,total:0.87};cabin.update(sim)
          if(visible().length!==2||sim.settings.wet&&!passenger.getObjectByName('mirror-droplets')?.visible)throw Error('Passenger glass on '+car.name)
          checkSeal(lens)
          if(sim.settings.wet){
            const beads=passenger.getObjectByName('mirror-droplets').geometry
            const drops=beads.attributes.position
            for(let vertex=0;vertex<beads.drawRange.count;vertex++){
              const radius=Math.hypot(drops.getX(vertex),drops.getY(vertex),1.1995+drops.getZ(vertex))
              if(Math.abs(radius-1.2)>0.00001)throw Error('Detached convex mirror drops on '+car.name)
            }
          }
          sim.damage=damage;sim.settings.damage=enabled;cabin.update(sim)
          calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,1666)
          if(passenger.visible||calls.length!==2)throw Error('Passenger mirror culling on '+car.name)
          sim.settings.quality=1;cabin.update(sim)
          if(passenger.getObjectByName('mirror-droplets')?.visible)throw Error('Hidden passenger drops on '+car.name)
          calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,1682)
          if(calls.length!==1)throw Error('Delayed mirror quality switch on '+car.name)
        }
        if(car.id===44){
          const saved={speed:sim.speed,rivals:sim.rivals,yawRate:sim.yawRate,progress:sim.progress,road:sim.road,index:sim.index,x:sim.x,y:sim.y,z:sim.z,yaw:sim.yaw,side:sim.side}
          placeOnCenterline(sim,3)
          sim.settings.quality=1.5;sim.speed=35;sim.yawRate=0;sim.rivals=[];cabin.update(sim)
          const seatView=view.clone()
          const priorSteer=sim.steer;sim.steer=0.46
          for(const [time,fov,aspect,expected] of [[1690,10,16/9,0],[1700,65,1,1],[1710,65,16/9,2],[1720,110,16/9,3],[1730,10,16/9,0],[1740,65,16/9,2]]){
            seatView.aspect=aspect;seatView.fov=fov;seatView.updateProjectionMatrix()
            calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,time,seatView.position,seatView)
            if(calls.length!==expected)throw Error('Expected '+expected+' rear passes at '+fov+' degrees and '+aspect+' got '+calls.length)
            cabin.update(sim)
            if(cabin.root.getObjectByName('steering-readout').visible!==(fov>=60))throw Error('Steering readout duplicates external HUD')
          }
          sim.steer=priorSteer
          seatView.rotation.x=-0.33
          calls.length=0;cabin.renderMirror(renderer,rearScene,view,vehicle,1750,seatView.position,seatView)
          if(calls.length!==1||Math.abs(calls[0].aim.x)<0.1)throw Error('Tilted mirror culling')
          const refresh=time=>cabin.renderMirror(renderer,rearScene,view,vehicle,time,null,null,sim)
          calls.length=0;refresh(1800)
          refresh(1850)
          if(calls.length!==2)throw Error('Unnecessary rear-view refresh')
          const distance=sim.path.track.length-8,road=sim.path.get(Math.round(distance/sim.path.step))
          sim.rivals=[{speed:0,side:sim.side,distance,road}];cabin.update(sim)
          refresh(1851)
          if(calls.length!==4)throw Error('Rear-view refresh across finish line')
          sim.rivals=[];sim.yawRate=0.7;cabin.update(sim)
          refresh(1896)
          if(calls.length!==6)throw Error('Rear-view refresh while turning')
          sim.settings.reducedCabin=true
          refresh(1900)
          if(calls.length!==7)throw Error('Adaptive rear camera did not share both visible panes')
          refresh(1945)
          if(calls.length!==8)throw Error('Adaptive rear camera lost the fast turning response')
          delete sim.settings.reducedCabin
          refresh(1950)
          if(calls.length!==10)throw Error('Independent rear cameras did not recover')
          sim.settings.quality=1;Object.assign(sim,saved);cabin.update(sim)
        }
        if(car.id===2){
          const aborted=new Error('Mirror interruption')
          const active=renderer.getRenderTarget(),visible=vehicle.visible,automatic=renderer.shadowMap.autoUpdate
          let interrupted=false
          renderer.render=()=>{throw aborted}
          try{cabin.renderMirror(renderer,rearScene,view,vehicle,1300)}
          catch(error){if(error!==aborted)throw error;interrupted=true}
          if(!interrupted||renderer.getRenderTarget()!==active||vehicle.visible!==visible||renderer.shadowMap.autoUpdate!==automatic)throw Error('Interrupted mirror leaked renderer state')
        }
        checkGlassParallax(cabin,car,view)
      }finally{
        renderer.render=original
        if(view.aspect!==actualView.aspect){
          cabin.renderMirror(renderer,rearScene,actualView,vehicle,2000)
          cabin.update(sim)
        }
      }
    }
    const manualCars=[3,5,11,12,13,14,31,38,39,40,41,42,43,46,55]
    const mirrorCars=[0,2,3,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,28,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,50,51,55,56,57,58,59,60,61]
    function checkFov(cabin,car){
      const desktop=cabin.fov(16/9),portrait=cabin.fov(9/16)
      const wide=cabin.fov(844/390),gt3=[33,60,61].includes(car.id),ferrari=[28,34].includes(car.id)
      if(!(desktop>=65&&desktop<=(gt3?78:ferrari?73:70)&&wide>=65&&wide<=(gt3?73:65)&&Math.abs(portrait-Math.atan(0.58*16/9)*360/Math.PI)<1e-6))throw Error('Cabin framing on '+car.name)
      const point=new T.Vector3(),projection=new T.Matrix4(),camera=view.clone()
      cabin.root.updateMatrixWorld()
      const mirrors=['door-mirror-lens','formula-mirror-lens','fender-mirror-lens'].flatMap(name=>cabin.root.getObjectsByProperty('name',name)).filter(lens=>lens.parent.visible)
      const seat={}
      for(const lift of [-4,0,9])for(const reach of [-6,0,12])for(const tilt of [-5,0,5]){
        Object.assign(seat,{lift,reach,tilt})
        camera.position.set(0,lift/100,reach/100);camera.rotation.x=tilt*Math.PI/180;camera.updateMatrixWorld()
        if(cabin.fov(9/16,seat)!==portrait)throw Error('Portrait changed on '+car.name)
        for(const aspect of [16/9,844/390]){
          camera.aspect=aspect;camera.fov=cabin.fov(aspect,seat);camera.updateProjectionMatrix()
          if(!(camera.fov>=65&&camera.fov<=78))throw Error('Seat FOV on '+car.name)
          for(const lens of mirrors){
            const {position}=lens.geometry.attributes
            projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(lens.matrixWorld)
            if((gt3||car.id===34)&&camera.fov===78){
              // A real door mirror can reach beyond the capped lens. Require a
              // visible centre at rest and the entire glass with a small glance.
              point.set(0,0,0).applyMatrix4(projection)
              if(Math.abs(point.x)>(reach<0?1.04:1)||Math.abs(point.y)>1)throw Error('Missing driver mirror centre on '+car.name)
              const glance=camera.clone(),yaw=-Math.sign(point.x)*.16
              glance.rotateY(yaw);glance.position.add(cabin.headOffset(yaw));glance.updateMatrixWorld()
              projection.multiplyMatrices(glance.projectionMatrix,glance.matrixWorldInverse).multiply(lens.matrixWorld)
            }
            for(let index=0;index<position.count;index++){
              point.fromBufferAttribute(position,index).applyMatrix4(projection)
              if(Math.abs(point.x)>1||Math.abs(point.y)>1)throw Error('Cropped driver mirror on '+car.name+' '+JSON.stringify(seat)+' at '+camera.fov+'°')
            }
          }
        }
      }
      if(cabin.fov(16/9)!==desktop)throw Error('Seat reset on '+car.name)
    }
    if(probe){
      checkCameraExposure(cars[7])
      checkAntiGlare(cars[44])
      checkSpray(cars[2])
      checkSprayFilm(cars[44])
      let total=0,mirrors=0,singleWipers=0,dualWipers=0
      function checkResources(car){
        const model=buildVehicle(car,car.color),bonnet=model.body.userData.bonnet,cabin=cockpit(car,bonnet)
        if(car.id===12||car.id===14){
          const fallback=cockpit(car)
          const actual=cabin.root.getObjectsByProperty('name','door-mirror-lens')
          const spare=fallback.root.getObjectsByProperty('name','door-mirror-lens')
          if(actual.length!==2||spare.length!==2)throw Error('Incomplete classic mirror pair on '+car.name)
          for(const [index,glass] of spare.entries()){
            const fitted=actual[index]
            if(!glass.userData.radii||glass.userData.radii.some((radius,axis)=>radius!==fitted.userData.radii[axis])||glass.parent.position.distanceTo(fitted.parent.position)>0.0001)throw Error('Classic mirror alignment on '+car.name)
          }
          checkDialVisibility(fallback,new Drive(path,car,{assist:true,wet:false}))
          dispose(fallback.root);fallback.dispose()
        }
        if(cabin.root.getObjectByName('cabin-trim-detail'))throw Error('Eager trim allocation on '+car.name)
        checkSuit(cabin,bonnet,car)
        checkFov(cabin,car)
        if(car.id===10)checkLapAllowance(cabin,car)
        if(car.type!=='F'){
          if(!bonnet?.screenSample||!cabin.root.getObjectByName('windscreen-plane'))throw Error('Missing glass profile on '+car.name)
          if(cabin.wiperBlades.length===1)singleWipers++
          else if(cabin.wiperBlades.length===2)dualWipers++
          else throw Error('Invalid wiper count on '+car.name)
        }
        const drops=cabin.root.getObjectByName('windshield-droplets'),sheet=cabin.root.getObjectByName('windshield-spray')
        for(const wet of [false,true]){
          const sim=new Drive(path,car,{assist:true,stability:true,wet})
          sim.clock=2;cabin.updateWipers(sim,false)
          if(drops.geometry.attributes.position||sheet.geometry.index)throw Error('Exterior allocated wet geometry on '+car.name)
          cabin.updateWipers(sim,true);cabin.update(sim)
          const positions=drops.geometry.attributes.position,indices=sheet.geometry.index
          if(!!positions!==wet||indices||sheet.geometry.attributes.position||sheet.geometry.attributes.layer||sheet.visible)throw Error('Rain-only geometry lifecycle on '+car.name)
          checkWindscreen(cabin,sim,bonnet)
          if(wet&&[6,13,38,44].includes(car.id))checkBladeSync(cabin,sim,model.body.userData.wipers)
          checkCabinTrim(cabin,sim)
          checkDialVisibility(cabin,sim)
          checkLiveDials(cabin,sim)
          if(car.type==='F')checkWishbones(cabin,sim,car,bonnet)
          if(car.type==='G')checkGT(cabin,sim,car)
          if(manualCars.includes(car.id))checkGrip(cabin,sim,car)
          if([3,5].includes(car.id))checkHistoricVisor(cabin,bonnet,sim)
          if(car.id===3)checkMP44(cabin,sim)
          if(car.id===28||car.id===26)checkColumn(cabin,sim)
          if(car.type==='C'||[5,11].includes(car.id))checkDials(cabin,sim,car,model)
          if(car.id===38)checkNsxDials(cabin,sim)
          if(car.id===39)checkRoadsterDials(cabin,sim)
          checkWheelView(cabin,sim,car)
          if(allCars||mirrorCars.includes(car.id)){checkMirrors(cabin,sim,car,bonnet?.mirrors);mirrors++}
          if(wet){
            if(car.type==='F'){
              const lenses=cabin.root.getObjectsByProperty('name','mirror-droplets')
              if(lenses.length!==2||lenses[0].material!==lenses[1].material||lenses[0].material===drops.material||lenses[0].material.uniforms.backgroundFrame!==drops.material.uniforms.backgroundFrame)throw Error('Helmet and side glass projection on '+car.name)
            }
            sim.settings.wet=false;cabin.update(sim)
            sim.settings.wet=true;sim.clock+=0.1;cabin.update(sim)
            if(positions!==drops.geometry.attributes.position||indices!==sheet.geometry.index)throw Error('Repeated wet geometry allocation on '+car.name)
          }
          total++
        }
        dispose(cabin.root);cabin.dispose();dispose(model.root)
      }
      const sample=[1,2,6,29,32,33,34,36,44,48,51,57,58,59,60,61,...manualCars]
      const requested=process.argv.find(arg=>arg.startsWith('--car='))
      const selected=requested?cars.filter(car=>car.id===Number(requested.slice(6))):sample.map(index=>cars[index])
      if(!allCars&&!selected.length)throw Error('Unknown car for resource checks: '+requested)
      for(const car of allCars?cars:selected){checkResources(car);globalThis.gc?.()}
      return {mode:'Node geometry only',total,mirrors,singleWipers,dualWipers}
    }
    if(INTERIOR_RACE)window.race=async({carId,trackId,wet,cracked,distance,drs,gallery})=>{
      const {racetrack}=await import('./world.js')
      const path=route(tracks.find(track=>track.id===trackId)),car=cars[carId]
      const settings={quality:1.5,wet,damage:true,assist:true,stability:true,race:true,line:false,wear:true,reflections:true}
      const sim=new Drive(path,car,settings),rig=buildVehicle(car,car.color)
      const world=racetrack(path,{...settings,speeds:sim.limits}),cabin=cockpit(car,rig.body.userData.bonnet)
      const camera=new T.PerspectiveCamera(65,view.aspect,0.06,2600)
      view.fov=cabin.fov(view.aspect);view.updateProjectionMatrix()
      renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.09
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
      scene.environment=world.environment;scene.background=null;scene.add(cabin.root)
      const place=(model,road,side,yaw=road.yaw)=>{
        const frame=roadFrame(road,yaw,{})
        model.root.position.set(road.x+road.rx*side,road.y+0.008-road.bank*side,road.z+road.rz*side)
        model.root.rotation.set(frame.pitch,-yaw,frame.roll,'YXZ')
        if(model.root.parent!==world)world.add(model.root)
      }
      const rolling=wet||drs||distance!==undefined
      if(distance!==undefined&&!(distance>=0&&distance<path.track.length))throw Error('Invalid station on '+trackId)
      const end=Math.round((distance??0)/path.step)
      const pace=distance===undefined?50:Math.min(50,sim.limits[end%path.count]*0.77)
      const start=end-(rolling?Math.round(0.6*pace/path.step):0),road={...path.get(start)},progress=start*path.step
      const steer=distance===undefined?0:Math.atan(car.base*road.curve)
      Object.assign(sim,{road,index:(start+path.count)%path.count,totalIndex:start,progress,side:0,x:road.x,y:road.y,z:road.z,yaw:road.yaw,clock:35,time:35,lap:2,speed:pace,gear:Math.max(1,Math.round(pace/12)),rev:0.82,started:true,steer,yawRate:distance===undefined?0:road.curve*pace})
      if(cracked){
        const damageModel=deformation(rig.body,car)
        for(const [right,front] of [[-0.46,0.6],[0.52,0.93]]){
          Object.assign(sim.damage,{front,total:front,contact:{right,forward:car.length*0.5,speed:22}})
          damageModel.dent(sim.damage,sim)
        }
      }
      aeroLoads(sim,sim,0.612*sim.speed**2)
      place(rig,road,0);rig.root.visible=false
      const positions=[[-4,-2.6,64],[-8,2.7,54],[6,-1.9,49],[11,2,51],[17,-0.8,50]]
      const opponents=sim.rivals.map((rival,index)=>{
        const [station,side,speed]=positions[index],point={...path.get(start+station)}
        Object.assign(rival,{road:point,side,distance:progress+path.step*station,speed:speed*pace/50,heading:0,sideSpeed:0})
        const model=buildVehicle(car,['#e7b118','#145ae9','#af2016','#f7f3ed','#23a187'][index],true)
        place(model,point,side);return model
      })
      function follow(){
        positionSun(world,sim.x+Math.sin(sim.yaw)*15,sim.y,sim.z-Math.cos(sim.yaw)*15)
        world.userData.update?.(sim)
        camera.position.set(cabin.eyeOffset,cabin.eyeHeight,cabin.eyeDepth).applyQuaternion(rig.root.quaternion).add(rig.root.position)
        camera.quaternion.copy(rig.root.quaternion);camera.rotateX(Math.atan2(0.22-cabin.eyeHeight,32+cabin.eyeDepth))
        camera.fov=64+Math.min(1,sim.speed/82)*9;camera.updateProjectionMatrix()
      }
      follow()
      let spray=0,reflections
      if(rolling){
        const {rainReflections}=await import('./reflections.js'),{effects}=await import('./effects.js')
        const particles=effects(world,path,settings,rig,opponents)
        const controls={throttle:0.35,brake:0,steer:0,wheelSteer:distance!==undefined}
        if(drs)controls.drs=true
        for(let frame=0;frame<18;frame++){
          for(let step=0;step<4;step++){
            if(controls.wheelSteer){
              const target=path.get(sim.index+Math.max(2,Math.round(sim.speed*0.42/path.step)))
              const east=target.x-sim.x,south=target.z-sim.z
              const cross=east*Math.cos(sim.yaw)+south*Math.sin(sim.yaw)
              controls.steer=Math.atan2(2*car.base*cross,east*east+south*south)/steeringLock(car)
            }
            sim.tick(1/120,controls)
          }
          place(rig,sim.road,sim.side,sim.yaw)
          for(const [index,rival] of sim.rivals.entries()){
            const model=opponents[index]
            place(model,rival.road,rival.side,rival.road.yaw+rival.heading)
            model.animate(0,rival.steer,rival.braking,rival.wheels,rival.trim,rival.airbrake??0,rival.speed,0,sim.clock)
          }
          follow();cabin.updateWipers(sim);particles.update(sim,camera,1/30);cabin.update(sim,opponents)
          const mist=sampledWash(sim)
          if(mist)spray=Math.max(spray,mist.left,mist.right)
        }
        if(!(sim.progress>progress+pace*0.3&&Math.abs(sim.side)<sim.road.width))throw Error('Rolling sample left the road on '+car.name)
        if(wet){
          if(!sim.wheels.every(wheel=>wheel.water>0))throw Error('Missing water on tyres on '+car.name)
          reflections=rainReflections(renderer,[rig,...opponents],path)
          reflections.render(world,camera,sim.clock,sim.progress,sim.speed,sim)
        }else renderer.render(world,camera)
      }else renderer.render(world,camera)
      cabin.update(sim,opponents);cabin.renderMirror(renderer,world,camera,rig.root,100,view.position,view);cabin.update(sim,opponents)
      renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,view)
      if(gallery){
        const shell=world.getObjectByName('monaco-tunnel-shell')
        if(!shell||world.getObjectByName('monaco-tunnel-lamps')?.count!==80)throw Error('Missing tunnel shell or lamp strips')
        const centers=shell.geometry.getAttribute('galleryCenter'),counts=[0,0,0,0,0]
        if(centers?.count!==shell.count||!centers.array.every(Number.isFinite))throw Error('Invalid gallery panel positions')
        for(let index=0;index<centers.count;index++)counts[centers.getX(index)]++
        if(counts.slice(1).join(',')!=='40,40,40,80')throw Error('Incorrect gallery panel counts '+counts)
        const lit=shell.material,plain=lit.clone()
        const snapshot=document.createElement('canvas')
        snapshot.width=innerWidth;snapshot.height=innerHeight
        const context=snapshot.getContext('2d',{willReadFrequently:true})
        function renderShell(material){
          shell.material=material
          renderer.autoClear=true
          if(reflections)reflections.render(world,camera,sim.clock,sim.progress,sim.speed,sim)
          else renderer.render(world,camera)
          renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,view)
          context.drawImage(renderer.domElement,0,0)
          return context.getImageData(0,0,innerWidth,innerHeight).data
        }
        const before=renderShell(plain)
        window.galleryBefore=snapshot.toDataURL('image/png')
        const after=renderShell(lit)
        window.galleryAfter=snapshot.toDataURL('image/png')
        function withoutPanel(kind){
          const placements=centers.array.slice()
          for(let index=0;index<centers.count;index++)if(centers.getX(index)===kind)centers.setX(index,0)
          centers.needsUpdate=true
          try{return renderShell(lit)}finally{centers.array.set(placements);centers.needsUpdate=true}
        }
        const withoutPillars=withoutPanel(3),withoutRails=withoutPanel(4)
        const restored=renderShell(plain)
        let roof=0,wall=0,pillars=0,rails=0,drift=0,brighter=0,darker=0
        for(let offset=0;offset<before.length;offset+=4){
          const delta=after[offset+1]-before[offset+1]
          if(Math.abs(after[offset+1]-withoutPillars[offset+1])>=4)pillars++
          if(Math.abs(after[offset+1]-withoutRails[offset+1])>=4)rails++
          if(Math.abs(restored[offset+1]-before[offset+1])>2)drift++
          if(Math.abs(delta)<4)continue
          const across=(offset/4%innerWidth)/innerWidth,down=Math.floor(offset/4/innerWidth)/innerHeight
          if(across>.36&&across<.64&&down>.16&&down<.4)roof++
          if(across>.62&&across<.8&&down>.34&&down<.5)wall++
          if(delta>0)brighter++;else darker++
        }
        window.galleryStats={roof,wall,pillars,rails,drift,brighter,darker}
        if(Math.min(roof,wall,pillars,rails)<100||drift>10)throw Error('Gallery contrast or state drift '+JSON.stringify(window.galleryStats))
        renderShell(lit);plain.dispose()
      }
      const sample=view.clone(),frame=new T.WebGLRenderTarget(128,54)
      sample.setViewOffset(innerWidth,innerHeight,innerWidth*0.35,innerHeight*0.63,innerWidth*0.3,innerHeight*0.37)
      function drawCockpit(){
        const pixels=new Uint8Array(128*54*4)
        renderer.clear();renderer.render(scene,sample)
        renderer.readRenderTargetPixels(frame,0,0,128,54,pixels)
        return pixels
      }
      const originalSteer=sim.steer,wheel=cabin.root.getObjectByName('steering-wheel')
      const initialAngle=wheel.rotation.z
      renderer.setRenderTarget(frame)
      const straight=drawCockpit()
      sim.steer=originalSteer+(originalSteer>0?-0.063:0.063);cabin.update(sim,opponents)
      const change=Math.abs(initialAngle-wheel.rotation.z)
      const turned=drawCockpit()
      sim.steer=originalSteer;cabin.update(sim,opponents)
      renderer.setRenderTarget(null);frame.dispose()
      if(!(change>0.01)||Math.abs(wheel.rotation.z-initialAngle)>1e-7)throw Error('Steering angle did not respond and reset on '+car.name)
      let movement=0
      for(let index=0;index<straight.length;index+=4){
        for(let channel=index;channel<index+3;channel++)if(Math.abs(straight[channel]-turned[channel])>15){movement++;break}
      }
      if(movement<24)throw Error('Steering did not move cockpit pixels on '+car.name)
      const display=cabin.root.getObjectByName('rear-traffic')
      if(display&&!rolling&&!display.visible)throw Error('No rivals shown at the start')
      return {car:car.name,track:path.track.title,station:sim.progress,side:sim.side,speed:sim.speed*3.6,movement,markers:display?.geometry.drawRange.count/3||0,cracks:sim.damage.windshieldHits?.length??0,spray}
    }
    window.check=({all,exteriors,cracked,carId})=>{
      if(all||carId===39)checkWiperFlow(cars[39])
      if(all){checkVisor(cars[2]);checkSpray(cars[2]);checkSprayFilm(cars[44]);checkTunnel(cars[13]);checkTunnel(cars[44]);checkTunnelFinish(cars[6]);checkCameraExposure(cars[7]);checkAntiGlare(cars[44]);checkVentReflection(cars[33]);checkDisplayReflection(cars[2])}
      let total=0,drawCalls=0,triangles=0,shifts=0,displays=0,gauges=0,mirrors=0
      for(const car of all?cars:[cars[carId]]){
        if([3,5,11,12,13,14,29,31,36,39,41,42,43].includes(car.id))checkRimReflection(car)
        const calibrated=[6,7,8,9,10,11,15,16,17,18,19,20,21,22,28,33,34,36,38,39,40,41,42,43,60,61].includes(car.id)
        const model=exteriors||car.type==='F'||calibrated||[6,13,15,23,25,34,40,42,44,47,54,58].includes(car.id)||car.id===carId?buildVehicle(car,car.color):null
        const bonnet=model?.body.userData.bonnet,cabin=cockpit(car,bonnet)
        checkFov(cabin,car)
        if(car.id===10)checkLapAllowance(cabin,car)
        if([1,2,4].includes(car.id)){
          const braces=cabin.root.getObjectsByProperty('name','mirror-braces')
          if(braces.length!==2)throw Error('Missing formula mirror braces on '+car.name)
          for(const brace of braces){
            const spec=bonnet.mirrors[Math.sign(brace.parent.position.x)],point=new T.Vector3()
            const {position}=brace.children[0].geometry.attributes
            for(const mount of [spec.anchor,spec.support,...spec.brace]){
              const target=new T.Vector3(...mount).sub(new T.Vector3(...spec.lens))
              let closest=Infinity
              for(let index=0;index<position.count;index++){
                point.fromBufferAttribute(position,index).applyQuaternion(brace.parent.quaternion)
                closest=Math.min(closest,point.distanceTo(target))
              }
              if(closest>0.00001)throw Error('Missing mirror support endpoint on '+car.name)
            }
          }
        }
        const exterior=model?.body.userData.wipers
        if(exterior){
          const slope=cabin.root.getObjectByName('windshield-droplets').userData.screenShape
          if(!slope||!Number.isFinite(slope.sweep)||!(slope.airflow>0)||!(slope.gravity>0))throw Error('Windscreen slope on '+car.name)
          for(const [level,section] of [[0.16,slope.lower],[0.84,slope.upper]]){
            const surveyed=exterior.sample(new T.Vector3(),0.68,level)
            if(surveyed.distanceTo(new T.Vector3(...section))>0.0001)throw Error('Windscreen section on '+car.name)
          }
          const single=['P','C'].includes(car.type)||[0,23].includes(car.id),direction=cabin.eyeOffset>0?-1:1
          if(exterior.pivots.length!==(single?1:2)||Boolean(cabin.root.getObjectByName('wiper-1'))===single)throw Error('Wiper count mismatch on '+car.name)
          for(const [index,scale] of exterior.scale.entries()){
            const arm=cabin.root.getObjectByName('wiper-'+index)
            if(Math.sign(scale)!==direction||Math.abs(arm.rotation.z+direction*exterior.startAngle)>1e-6)throw Error('Wiper direction mismatch on '+car.name)
          }
        }
        const impactModel=[33,44].includes(car.id)?deformation(model.body,car):null
        const road=model&&!['F','P','C'].includes(car.type)&&![33,60,61].includes(car.id)
        if(road&&!bonnet?.cap)throw Error('Missing exterior profile on '+car.name)
        const centered=car.type==='F'||car.id===31,rightHand=[6,8,10,11,12,13,14,38].includes(car.id)
        if(!Number.isFinite(cabin.eyeOffset)||Math.abs(cabin.eyeOffset)>car.width*0.25||Math.sign(cabin.eyeOffset)!==(centered?0:rightHand?1:-1))throw Error('Driver seat on '+car.name)
        if([33,60,61].includes(car.id)&&Math.abs(cabin.eyeOffset+0.362)>0.001)throw Error('911 seat alignment')
        if(calibrated)checkDriverEye(cabin,model.body,car)
        else if(cabin.eyeHeight!==car.height*.801||cabin.eyeDepth!==-.24)throw Error('Unexpected eye profile on '+car.name)
        scene.add(cabin.root)
        const tweeters=cabin.root.getObjectsByProperty('name','dash-tweeter')
        if(tweeters.length&&cabin.eyeOffset&&car.id!==23){
          const glass=cabin.root.getObjectByName('door-mirror-lens')
          glass.updateWorldMatrix(true,false)
          const {position}=glass.geometry.attributes,origin=new T.Vector3(),point=new T.Vector3()
          const ray=new T.Raycaster()
          const opaque=cabin.root.children.filter(node=>node.isMesh&&!node.material.transparent)
          for(const surface of opaque)surface.updateWorldMatrix(true,false)
          const radius=glass.userData.radii?.[0]??0.068
          for(const portion of [-0.68,0,0.68]){
            point.set(radius*portion,0,0).applyMatrix4(glass.matrixWorld)
            const distance=point.length()
            // The angle and the short turn needed at the capped FOV were
            // tested against every lens vertex in checkFov. Test occlusion here.
            ray.far=distance;ray.set(origin,point.normalize())
            const blocker=ray.intersectObjects(opaque)[0]
            if(blocker)throw Error('Mirror blocked on '+car.name+' at '+blocker.point.toArray()+' across '+portion)
          }
          for(const tweeter of tweeters)tweeter.updateWorldMatrix(true,true)
          for(let vertex=0;vertex<position.count;vertex+=7){
            point.fromBufferAttribute(position,vertex).multiplyScalar(0.9).applyMatrix4(glass.matrixWorld)
            ray.far=point.length();ray.set(origin,point.normalize())
            if(ray.intersectObjects(tweeters,true).length)throw Error('Dashboard speaker blocks driver mirror on '+car.name)
          }
        }
        if([13,44].includes(car.id))checkDriver(cabin,car)
        cabin.renderMirror(renderer,rearScene,view,vehicle,125)
        if(!vehicle.visible||renderer.getRenderTarget()!==null||!renderer.shadowMap.autoUpdate)throw Error('Mirror pass leaked state')
        for(const wet of [false,true]){
          const sim=new Drive(path,car,{assist:true,stability:true,wet})
          for(let step=0;step<215;step++)sim.tick(1/120,{throttle:0.95,brake:0,steer:0})
          for(const speed of [0,61.27,-3,94]){
            sim.clock+=0.075;sim.speed=speed;sim.gear=speed>70?6:3;sim.rev=speed>70?0.98:0.6
            aeroLoads(sim,sim,0.612*sim.speed**2)
            cabin.update(sim)
          }
          if([1,2,4].includes(car.id)){checkSteering(cabin,sim,car);displays++}
          if(!wet){checkRange(cabin,sim,car);checkSuit(cabin,bonnet,car)}
          if(car.type==='F'){checkWishbones(cabin,sim,car,bonnet);checkHalo(cabin,car,bonnet,wet)}
          if(car.type==='F'&&sim.wiperPhase!==0)throw Error('Unexpected wiper on '+car.name)
          if(car.type==='G')checkGT(cabin,sim,car)
          if(car.type==='P'&&car.id!==11)checkEndurance(cabin,sim,car)
          if(car.type==='G'||car.type==='P'&&car.id!==11||car.id===40)checkShoulders(cabin,sim,car)
          if([6,15,40,45,52].includes(car.id))checkPressures(cabin,sim,car)
          if(car.id===44)checkPressureLamp(cabin,sim)
          checkWindscreen(cabin,sim,bonnet)
          checkCabinTrim(cabin,sim)
          checkDialVisibility(cabin,sim)
          checkLiveDials(cabin,sim)
          if(car.id===38)checkNsxDials(cabin,sim)
          if(car.id===39)checkRoadsterDials(cabin,sim)
          checkWheelView(cabin,sim,car)
          if(manualCars.includes(car.id)){checkGrip(cabin,sim,car);shifts++}
          if(car.type==='R'){
            const book=cabin.root.getObjectByName('rally-roadbook')
            const page=book.children.find(node=>node.material.map?.image.width===880).material.map
            const version=page.version,progress=sim.progress
            sim.clock+=0.11;sim.progress=sim.path.track.length-3;cabin.update(sim)
            if(page.version===version)throw Error('Roadbook lap transition on '+car.name)
            sim.clock+=0.11;sim.progress=progress;cabin.update(sim)
          }
          if([3,5].includes(car.id))checkHistoricVisor(cabin,bonnet,sim)
          if(car.id===3)checkMP44(cabin,sim)
          if(car.type==='C'||[5,11].includes(car.id))gauges+=checkDials(cabin,sim,car,model)
          if(car.id===28||car.id===26)checkColumn(cabin,sim)
          if(car.id===44)checkFracture(cabin,sim,car,bonnet.screenSample)
          if([33,60,61].includes(car.id)){
            checkFlatSix(cabin,sim,car.id)
            const tach=cabin.root.getObjectByName('tach-needle')
            if(!tach||Math.abs(tach.rotation.z+Math.PI*(0.875+sim.rev*1.125))>1e-5)throw Error('Flat six tachometer on '+car.name)
            const seconds=cabin.root.getObjectByName('lap-seconds')
            if(!seconds||Math.abs(seconds.rotation.z+Math.PI*(sim.time%60)/30)>1e-5)throw Error('Lap timer on '+car.name)
          }
          if([1,2,4,13,44].includes(car.id))checkSignals(cabin,sim)
          if([32,50].includes(car.id)){
            for(const name of ['center-console','passenger-display','instrument-cluster'])if(!cabin.root.getObjectByName(name))throw Error('Missing '+name+' on '+car.name)
            const wheel=cabin.root.getObjectByName('steering-wheel'),inset=wheel.getObjectByName('wheel-display')
            if((car.id===50)!==Boolean(inset))throw Error('Wheel instrumentation on '+car.name)
          }
          if(mirrorCars.includes(car.id)){checkMirrors(cabin,sim,car,bonnet?.mirrors);mirrors++}
          if([58,59].includes(car.id)&&cabin.root.getObjectByName('shift-lights'))throw Error('Unexpected shift lights on CVT')
          const dimensions={
            28:[['instrument-cluster',12.3]],33:[['center-console',10.9]],
            35:[['instrument-cluster',12.3],['center-console',8.4],['passenger-display',9.1]],
            36:[['center-console',8]],37:[['center-console',8.8]],39:[['center-console',8.8]],
            44:[['instrument-cluster',12.3],['center-console',14.9]],
            45:[['instrument-cluster',12.3],['center-console',10.1],['lower-console',8.6]],
            47:[['instrument-cluster',7.1],['center-console',16.1]],
            48:[['instrument-cluster',16.8],['center-console',10.9],['lower-console',8.4]],
            51:[['instrument-cluster',12.3],['center-console',12.3]],
            55:[['center-console',9]],56:[['instrument-cluster',10.3]],57:[['instrument-cluster',9.4]],
            58:[['center-console',7]],59:[['center-console',8]],60:[['center-console',10.9]],61:[['center-console',10.9]]
          }
          for(const [name,expected] of dimensions[car.id]??[]){
            const monitor=cabin.root.getObjectByName(name)
            let inches=0
            monitor.traverse(node=>{
              if(!node.material?.isMeshBasicMaterial||!node.material.map||node.material.map.image.width<256)return
              node.geometry.computeBoundingBox()
              const size=node.geometry.boundingBox.getSize(new T.Vector3())
              if(car.id===44||car.id===48&&name==='instrument-cluster'){
                if(size.z<0.004)throw Error('Missing display curve on '+car.name)
                const {position,uv}=node.geometry.attributes
                const top=new Map()
                for(let vertex=0;vertex<uv.count;vertex++)if(uv.getY(vertex)===1)top.set(uv.getX(vertex),new T.Vector3().fromBufferAttribute(position,vertex))
                const samples=[...top.keys()].sort((first,second)=>first-second).map(key=>top.get(key))
                size.x=0
                for(let index=1;index<samples.length;index++)size.x+=samples[index].distanceTo(samples[index-1])
              }
              size.multiply(monitor.scale)
              inches=(car.id===57?size.x:Math.hypot(size.x,size.y))/0.0254
            })
            if(Math.abs(inches-expected)>0.08)throw Error(car.name+' display size '+inches)
          }
          cabin.root.updateMatrixWorld()
          cabin.root.traverse(object=>{
            if(!object.matrixWorld.elements.every(Number.isFinite))throw Error(car.name)
          })
          const visibleCracks=()=>cabin.root.children.filter(item=>item.name==='windshield-fracture'&&item.visible)
          const hood=cabin.root.getObjectByName(car.type==='F'?'formula-nose':car.type==='P'?'endurance-bonnet':car.type==='C'?'classic-bonnet':road?'road-bonnet':'flat-six-bonnet')?.children.find(mesh=>mesh.material.isMeshPhysicalMaterial)
          const surface=hood?.geometry.attributes.position.array,initial=surface?.slice()
          if(car.type==='F'){
            if(!surface||!surface.every(Number.isFinite)||hood.parent.children.length<3)throw Error('Formula nose assembly on '+car.name)
            hood.geometry.computeBoundingBox()
            const expected=bonnet.nose??-car.length/2+0.028
            if(Math.abs(hood.geometry.boundingBox.min.z-expected)>0.001)throw Error('Formula nose position on '+car.name)
          }
          if(road){
            if(!surface||!surface.every(Number.isFinite))throw Error('Invalid road bonnet on '+car.name)
            if(['G','R'].includes(car.type)&&hood.parent.children.length<5)throw Error('Missing competition vents on '+car.name)
            hood.geometry.computeBoundingBox()
            const bounds=hood.geometry.boundingBox
            const front=-bonnet.fixed+(bonnet.nose+bonnet.fixed)*bonnet.forward
            if(Math.abs(bounds.min.z-front)>0.001||bounds.max.x-bounds.min.x<car.width*0.84)throw Error('Road bonnet dimensions on '+car.name)
            if(car.id===38){
              const grille=hood.parent.children.find(mesh=>mesh.material.customProgramCacheKey()==='hexagonal-grille-xy-62')
              const paint=hood.material,screen=grille?.material
              if(!screen||!bonnet.hoodVent)throw Error('Missing NSX-R radiator grille')
              bonnet.hoodVent((finish,columns,rows,sample)=>{
                const [east,up,depth]=sample(Math.floor(columns/2)/columns,1-Math.floor(rows/2)/rows)
                const south=depth<-bonnet.fixed?-bonnet.fixed+(depth+bonnet.fixed)*bonnet.forward:depth
                const {position}=finish===paint?hood.geometry.attributes:grille.geometry.attributes
                for(let index=0;index<position.count;index++){
                  if(Math.abs(position.getX(index)-east)<1e-6&&Math.abs(position.getY(index)-up)<1e-6&&Math.abs(position.getZ(index)-south)<1e-6)return
                }
                throw Error('NSX-R radiator duct does not share the exterior surface or its wet paint')
              },paint,screen)
            }
          }
          if(car.type==='P'||car.type==='C'){
            if(!surface||!surface.every(Number.isFinite))throw Error('Invalid front fairings on '+car.name)
            hood.geometry.computeBoundingBox()
            const bounds=hood.geometry.boundingBox
            if(bounds.max.x-bounds.min.x<car.width*(car.type==='P'?0.97:0.96)||bounds.max.y<0.76||bounds.max.y>0.87)throw Error('Front fairing dimensions on '+car.name)
          }
          if(visibleCracks().length)throw Error('Unexpected damage on '+car.name)
          Object.assign(sim.damage,{front:0.94,right:0.67,total:0.99});cabin.update(sim)
          if(surface&&!surface.some((value,index)=>Math.abs(value-initial[index])>0.01))throw Error('Bonnet impact missing on '+car.name)
          if(visibleCracks().length!==(car.type==='F'?0:2))throw Error('Damage state for '+car.name)
          for(const pane of visibleCracks()){
            const trapped=pane.getObjectByName('fracture-droplets')
            if(trapped?.visible!==wet||wet!==Boolean(trapped.geometry.drawRange.count))throw Error('Water trapped in damage on '+car.name)
          }
          const capture=()=>{
            const drops=cabin.root.getObjectByName('windshield-droplets'),uniforms=drops.material.uniforms
            const detail=sim.settings.quality
            sim.settings.quality=1.5;cabin.update(sim)
            renderer.render(scene,view)
            const image=uniforms.backgroundFrame.value?.image
            if(wet&&(!uniforms.refraction.value||image?.width!==innerWidth||image.height!==innerHeight))throw Error('Missing droplet refraction on '+car.name)
            if(!wet&&image)throw Error('Unexpected dry windshield texture')
            drawCalls=renderer.info.render.calls;triangles=renderer.info.render.triangles
            sim.settings.quality=1;cabin.update(sim)
            if(uniforms.refraction.value||uniforms.backgroundFrame.value)throw Error('Wet texture survived quality change')
            sim.settings.quality=detail
          }
          if(impactModel){
            sim.damage.contact={right:-0.46,forward:car.length*0.5,speed:22}
            if(car.id===33)sim.damage.front=0.6
            impactModel.dent(sim.damage,sim);cabin.update(sim)
            const hit=sim.damage.windshieldHits?.[0]
            if(!hit||visibleCracks().length!==1)throw Error('Missing mapped windshield contact')
            if(hit.rays?.length&&visibleCracks()[0].userData.rays!==hit.rays)throw Error('Mismatched windshield branches on '+car.name)
            const target=new T.Vector3(...bonnet.screenSample(hit.across,hit.height)).add(new T.Vector3(-cabin.eyeOffset,-cabin.eyeHeight,-cabin.eyeDepth))
            if(visibleCracks()[0].position.distanceTo(target)>0.00001)throw Error('Bonnet crack origin mismatch')
            if(car.id===33){
              sim.damage.contact={right:0.52,forward:car.length*0.5,speed:25};sim.damage.front=0.93
              impactModel.dent(sim.damage,sim);cabin.update(sim)
              if(visibleCracks().length!==2||visibleCracks()[0].position.distanceTo(target)>0.00001)throw Error('Secondary impact moved GT3 fracture')
            }
          }
          if(car.id===carId&&cracked){
            aeroLoads(sim,sim,0.612*sim.speed**2)
            sim.clock+=0.1;cabin.update(sim);capture()
          }
          impactModel?.restore()
          sim.settings.damage=false;cabin.update(sim)
          if(surface&&surface.some((value,index)=>value!==initial[index]))throw Error('Bonnet reset on '+car.name)
          if(visibleCracks().length)throw Error('Disabled damage on '+car.name)
          sim.settings.damage=true;Object.assign(sim.damage,{front:0,right:0,total:0});cabin.update(sim)
          if(visibleCracks().length)throw Error('Reset damage on '+car.name)
          if(car.id===carId&&!cracked)capture()
          total++
        }
        if(model)dispose(model.root)
        dispose(cabin.root);cabin.dispose();cabin.root.removeFromParent()
      }
      return {total,triangles,drawCalls,shifts,displays,gauges,mirrors}
    }
}

async function inspect(){
  if(process.argv.includes('--resources')){
    console.log(await resources(process.argv.includes('--all')))
    return
  }
  const {chromium}=require('playwright-core'),{buildSync}=require('esbuild')
  const race=process.argv.includes('--race')
  const mobile=process.argv.includes('--mobile')
  const bundle=buildSync({stdin:{contents:`
    import * as T from 'three'
    import {cars,tracks,route} from './catalog.js'
    import {Drive} from './drive.js'
    import {aeroLoads} from './aero.js'
    import {roadFrame} from './road-frame.js'
    import {positionSun} from './sun-shadow.js'
    import {cockpit} from './cockpit.js'
    import {classicGauges,classicGaugeLayout} from './coachkit.js'
    import {deformation} from './crumple.js'
    import {finishMoisture} from './vehicle-finish.js'
    import {prototypeBody} from './prototypes.js'
    import {steeringLock,steeringTravel} from './steering.js'
    import {sampleSpray,sampledWash,releaseWater,coveredSection,rainfallWind} from './weather-cover.js'
    import {vehicle as buildVehicle,dispose} from './models.js'
    ${cabinChecks}
    cabinChecks({T,cars,tracks,route,Drive,aeroLoads,roadFrame,cockpit,classicGauges,classicGaugeLayout,deformation,finishMoisture,prototypeBody,steeringLock,steeringTravel,sampleSpray,sampledWash,releaseWater,buildVehicle,dispose},innerWidth,innerHeight)
  `,resolveDir:__dirname},define:{INTERIOR_RACE:String(race)},bundle:true,write:false,target:'es2022'}).outputFiles[0].text
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1536,height:864},hasTouch:mobile})
    page.on('console',entry=>{if(entry.type()==='error'){process.exitCode=1;console.error(entry.text())}})
    await page.addScriptTag({content:bundle})
    const carId=Number(process.argv.find(arg=>arg.startsWith('--car='))?.split('=')[1]??27)
    const trackId=process.argv.find(arg=>arg.startsWith('--track='))?.split('=')[1]??'BE'
    const station=process.argv.find(arg=>arg.startsWith('--distance='))?.split('=')[1]
    const distance=station===undefined?undefined:Number(station)
    const options={all:process.argv.includes('--all'),exteriors:process.argv.includes('--exteriors'),cracked:process.argv.includes('--cracked'),wet:process.argv.includes('--wet'),drs:process.argv.includes('--drs'),carId,trackId,race,distance}
    options.gallery=process.argv.includes('--gallery')
    console.log(await page.evaluate(options=>options.race?window.race(options):window.check(options),options))
    if(options.gallery){
      console.log(await page.evaluate(()=>window.galleryStats))
      for(const state of ['Before','After']){
        const png=await page.evaluate(state=>window['gallery'+state].split(',')[1],state)
        require('node:fs').writeFileSync('gallery-'+state.toLowerCase()+'.png',Buffer.from(png,'base64'))
      }
    }
    const prefix=carId===27?'chiron':'cabin-'+carId
    const variant=race?'-race-'+trackId+(distance===undefined?'':'-'+distance)+(options.wet?'-rain':'')+(options.cracked?'-glass':'')+(options.drs?'-drs':''):options.cracked?'-glass':'-seat'
    const frame=await page.evaluate(()=>{
      const canvas=document.querySelector('canvas'),sample=document.createElement('canvas')
      sample.width=96;sample.height=54
      const context=sample.getContext('2d');context.drawImage(canvas,0,0,96,54)
      const colors=new Set(),pixels=context.getImageData(0,0,96,54).data
      for(let offset=0;offset<pixels.length;offset+=4)colors.add((pixels[offset]>>4)*256+(pixels[offset+1]>>4)*16+(pixels[offset+2]>>4))
      if(colors.size<10||canvas.clientWidth!==innerWidth||canvas.clientHeight!==innerHeight)throw Error('Empty or misframed cockpit')
      return {width:canvas.width,height:canvas.height,colors:colors.size}
    })
    console.log(frame)
    await page.screenshot({path:prefix+variant+(mobile?'-mobile':'')+'.jpg',quality:94})
  }finally{await browser.close()}
}
inspect().catch(error=>{console.error(error);process.exitCode=1})
