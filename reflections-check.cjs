const assert=require('node:assert/strict')
const {build}=require('esbuild')
const {chromium}=require('playwright-core')

function exercise({fleet,byte,edge,surface,probeCost,finish,barrier,headlights}){
  const {THREE,cars,tracks,route,racetrack,vehicle,dispose,deformation,rainReflections,paintProbe,roadWater}=window.modules
  const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true})
  if(byte){
    const has=renderer.extensions.has.bind(renderer.extensions)
    renderer.extensions.has=name=>name!=='EXT_color_buffer_float'&&has(name)
  }
  renderer.setPixelRatio(2)
  renderer.setSize(240,140,false)
  const camera=new THREE.PerspectiveCamera(38,240/140,.06,2600)
  const context=renderer.getContext()
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshBasicMaterial({color:0x363636}))
  floor.rotation.x=-Math.PI/2
  const wetMask={value:.15}
  floor.material.onBeforeCompile=shader=>{
    shader.uniforms.wetMask=wetMask
    shader.fragmentShader='uniform float wetMask;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=wetMask;')
  }
  const studio=new THREE.Scene()
  studio.add(floor)
  const result={}
  function pixels(scene,reflection,time=4,progress){
    if(reflection)reflection.render(scene,camera,time,progress)
    else renderer.render(scene,camera)
    const {drawingBufferWidth:width,drawingBufferHeight:height}=context
    const frame=new Uint8Array(width*height*4)
    context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,frame)
    const error=context.getError()
    if(error||context.isContextLost())throw Error('WebGL error '+error)
    return frame
  }
  function delta(before,after){
    if(before.length!==after.length)throw Error('Frame dimensions differ')
    let changed=0,red=0,bright=0
    for(let index=0;index<before.length;index+=4){
      const diffRed=after[index]-before[index],diffGreen=after[index+1]-before[index+1],diffBlue=after[index+2]-before[index+2]
      if(Math.max(Math.abs(diffRed),Math.abs(diffGreen),Math.abs(diffBlue))>3)changed++
      if(diffRed>8&&diffRed>2*diffGreen&&diffRed>2*diffBlue)red++
      if(Math.min(diffRed,diffGreen,diffBlue)>8)bright++
    }
    return {changed,red,bright}
  }
  function aim(){
    camera.position.set(0,1.6,6)
    camera.lookAt(0,0,4.12)
  }
  aim()
  if(probeCost){
    const root=new THREE.Group()
    const probe=paintProbe(renderer,{root,finish:[]},2)
    const update=studio.updateMatrixWorld.bind(studio)
    const state={clock:0}
    let clock=0,matrices=0,faces=0
    studio.add(root)
    studio.updateMatrixWorld=(...args)=>{matrices++;update(...args)}
    studio.onBeforeRender=()=>{faces++}
    Object.defineProperty(performance,'now',{value:()=>clock,configurable:true})
    const sample=(key,elapsed,force=false)=>{
      clock+=elapsed
      faces=0;matrices=0
      probe.update(studio,force,state)
      result[key]={faces,matrices,textures:renderer.info.memory.textures}
      if(!studio.matrixWorldAutoUpdate||!root.visible)throw Error('Probe left scene updates or car disabled')
    }
    try{
      sample('initial',0)
      sample('frozen',3200)
      state.clock=1
      sample('resumed',200)
      state.clock=1.4;root.position.x=9
      sample('movement',400)
      state.clock=1.8;root.position.x=18
      sample('reused',400)
      sample('forced',20,true)
      state.road={width:5.5,rx:1,rz:0};state.side=6.3
      state.clock=2.1;root.position.x+=1.2
      sample('nearWall',250)
      state.clock=2.2;state.side+=.05;root.position.x+=.05
      sample('smallShift',250)
      state.rivals=[{road:{x:root.position.x,y:0,z:-3,rx:1,rz:0,bank:0},side:2.5}]
      state.clock=2.45
      sample('arriving',20)
      state.rivals[0].road.z+=3
      state.clock=2.64
      sample('limited',190)
      state.clock=2.7
      sample('alongside',60)
      state.clock=3.2
      sample('stationary',500)
      state.rivals[0].road.z+=14
      state.clock=3.5
      sample('departed',300)
      studio.onBeforeRender=()=>{throw Error('capture failure')}
      try{sample('failure',500,true)}catch(error){if(error.message!=='capture failure')throw error}
      if(!studio.matrixWorldAutoUpdate||!root.visible||renderer.getRenderTarget())throw Error('Capture failure leaked state')
      studio.onBeforeRender=()=>{faces++}
      sample('retry',10)
    }finally{
      probe.dispose()
      delete performance.now
    }
    if(renderer.info.memory.textures)throw Error('Probe leaked render targets')
    renderer.dispose()
    return result
  }
  if(surface){
    studio.background=new THREE.Color(0)
    camera.position.set(0,1.6,6);camera.lookAt(0,1.6,0)
    const empty={root:new THREE.Group(),body:new THREE.Group(),finish:[]}
    const capturePass=rainReflections(renderer,[empty]),localProbe=paintProbe(renderer,empty,2)
    const localColor=(color,time=4)=>{
      studio.background=new THREE.Color(color)
      localProbe.update(studio,true,{clock:4})
      studio.background.set(0)
      return pixels(studio,capturePass,time)
    }
    const untouched=pixels(studio,capturePass)
    result.capturedSky=delta(localColor(0x0000ff),localColor(0xff0000))
    result.staleSky=delta(pixels(studio,capturePass,5),localColor(0x0000ff,5))
    function wallSky(distance){
      const width=18,level=(distance-1.2)*.22-.5
      const get=index=>Object.assign(new THREE.Vector3(index*3,level,-distance+width+5.52),{rx:0,rz:1,bank:0,width})
      const pass=rainReflections(renderer,[empty],{track:{id:'GB',width,length:3000},count:1000,step:3,get})
      const sky=color=>{
        studio.background.set(color)
        localProbe.update(studio,true,{clock:4})
        studio.background.set(0)
        return pixels(studio,pass)
      }
      const blue=sky(0x0000ff),red=sky(0xff0000)
      let energy=0
      for(let row=45;row<55;row++)for(let column=220;column<260;column++){
        const offset=(row*480+column)*4
        energy+=red[offset]-blue[offset]
      }
      pass.dispose()
      return energy
    }
    result.wallSky={near:wallSky(8),middle:wallSky(14),edge:wallSky(17),far:wallSky(21)}
    const glenBridge=tracks.find(track=>track.id==='US5').glenBridge
    for(const [id,station,label=id] of [['FR',759],['CA',1740],['AE',4340],['CN',126],['SG',450],['US2',750],['JP',2610],['IT',3027],['GB',1430],['US9',27.9],['US9',932.9,'Monterey'],['US9',1412.1,'Laguna'],['US9',1842.2,'Perimeter'],['US9',2609.2,'Corkscrew'],['US5',glenBridge,'Truss'],['US5',450,'Gallery']]){
      const width=5.5,count=2000,track={id,width,length:6000,glenBridge},center=Math.round(station/3)
      track.landmarks=Array.from({length:12},()=>({entry:station+68,distance:station,exit:401}))
      const points=Array.from({length:count},(_,index)=>Object.assign(new THREE.Vector3(0,0,(center-index)*3-10),{rx:1,rz:0,width,bank:0,yaw:0,wallInsetLeft:-60,wallInsetRight:-60}))
      const get=index=>points[(index+count)%count]
      if(id==='JP')Object.assign(get(Math.round(4691/3)),{x:0,y:9.8,z:-10,grade:.003})
      const profile={track,step:3,count,points,get}
      const pass=rainReflections(renderer,[empty],profile)
      const uncovered=rainReflections(renderer,[empty],{...profile,track:{...track,id:'none'}})
      camera.rotation.x=id==='SG'||id==='CN'?-.79:-.35
      result[label+'Bridge']=delta(pixels(studio,uncovered,4,station),pixels(studio,pass,4,station))
      if(id==='JP'){
        const lower=pixels(studio,pass,4,station)
        const upper=get(Math.round(4691/3))
        upper.grade=-.085
        result.jpUpper=delta(pixels(studio,uncovered,4,4691),pixels(studio,pass,4,4691))
        result.jpGrade=delta(lower,pixels(studio,pass,4,station))
        function bridgeEnd(offset){
          upper.grade=0
          upper.x=Math.cos(.610865)*offset
          upper.z=-10+Math.sin(.610865)*offset
          pixels(studio,pass,4,4691)
          camera.rotation.x=-Math.atan2(9.8-.76+1.6,16)
          const absent=pixels(studio,uncovered,4,station),visible=pixels(studio,pass,4,station)
          let changed=0
          for(let row=138;row<142;row++)for(let column=236;column<244;column++){
            const pixel=(row*480+column)*4
            if(Math.abs(absent[pixel]-visible[pixel])>3)changed++
          }
          return changed
        }
        result.jpCantilever={before:bridgeEnd(-29.5),after:bridgeEnd(29.5),beyond:bridgeEnd(35)}
      }
      if(id==='GB'){
        function panel(reverse){
          camera.position.z=reverse?-26:6
          camera.rotation.set(-Math.atan2(7.775,12.7),reverse?Math.PI:0,0,'YXZ')
          const visible=pixels(studio,pass,4,station),absent=pixels(studio,uncovered,4,station)
          let change=0
          for(let row=138;row<142;row++)for(let column=234;column<246;column++){
            const offset=(row*480+column)*4
            change+=Math.abs(visible[offset]-absent[offset])
          }
          return change
        }
        result.gbSign={front:panel(false),rear:panel(true)}
        camera.position.z=6
        camera.rotation.set(0,0,0,'XYZ')
      }
      if(id==='SG'||id==='US2'){
        const beam=id==='SG'?17.59:7.2,slab=id==='SG'?19.895:8.465,center=id==='SG'?20.14:8.98
        function opening(range,level=beam,reverse=false){
          camera.rotation.set(-Math.atan2(level+1.6,range),reverse?Math.PI:0,0,'YXZ')
          const upper=pixels(studio,uncovered,4,station),lower=pixels(studio,pass,4,station)
          let difference=0
          for(let row=138;row<142;row++)for(let column=234;column<246;column++){
            const offset=(row*480+column)*4
            for(let channel=0;channel<3;channel++)difference+=Math.abs(upper[offset+channel]-lower[offset+channel])
          }
          return difference
        }
        const deckView=opening(11)
        camera.position.z=-1
        const flank=id==='SG'?9.52:9.5
        const front={deck:deckView,oblique:opening(9),side:opening(flank,slab)}
        camera.position.z=-4
        result[id+'Slot']={gap:opening(6,center),...front}
        camera.position.z=-19
        const reverse={deck:opening(5,beam,true),oblique:opening(9,beam,true),side:opening(flank,slab,true)}
        camera.position.z=-16
        result[id+'Reverse']={gap:opening(6,center,true),...reverse}
        camera.position.z=6
        camera.rotation.set(0,0,0,'XYZ')
      }
      camera.rotation.x=0
      pass.dispose();uncovered.dispose()
    }
    localProbe.dispose()
    result.releasedSky=delta(untouched,pixels(studio,capturePass))
    renderer.setPixelRatio(1)
    const lowProbe=paintProbe(renderer,empty,2)
    function balanced(color){
      studio.background=new THREE.Color(color)
      lowProbe.update(studio,true,{clock:4})
      studio.background.set(0)
      return pixels(studio,capturePass)
    }
    result.lowSky=delta(balanced(0x0000ff),balanced(0xff0000))
    lowProbe.dispose();capturePass.dispose()
    renderer.setPixelRatio(2)
    camera.fov=40;camera.updateProjectionMatrix()
    camera.position.set(0,2.1,0);camera.lookAt(0,2.1,-1)
    floor.geometry.dispose();floor.material.dispose()
    floor.geometry=new THREE.PlaneGeometry(220,220)
    const wet=roadWater({track:{length:5000,width:6},step:3,get:()=>({grade:.17,bank:0})})
    wet.bindRoad(floor.geometry)
    floor.material=new THREE.MeshStandardMaterial({color:0,roughness:.26})
    floor.material.onBeforeCompile=wet
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(100,24),new THREE.ShaderMaterial({
      uniforms:{bars:{value:1}},
      vertexShader:'varying float height;void main(){height=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying float height;uniform float bars;void main(){float stripe=smoothstep(-.16,.16,sin(height*10.));gl_FragColor=vec4(vec3(mix(1.,stripe,bars)),1.);}'
    }))
    panel.position.set(0,12,-42)
    studio.add(panel)
    const pass=rainReflections(renderer)
    function measure(roughness){
      floor.material.roughness=roughness
      const frame=pixels(studio,pass)
      let brightness=0,detail=0
      for(let row=47;row<108;row++)for(let column=140;column<340;column++){
        const offset=(row*480+column)*4,value=frame[offset]
        brightness+=value
        detail+=Math.abs(frame[offset+480*4]-frame[offset-480*4])
      }
      return {brightness,contrast:detail/Math.max(1,brightness)}
    }
    result.asphalt=measure(.26)
    result.rubber=measure(.195)
    result.puddle=measure(.097)
    panel.position.z=-7
    camera.position.y=.62
    const rings=pixels(studio,pass,4)
    result.rainMotion=delta(rings,pixels(studio,pass,4.16))
    result.rainFrozen=delta(rings,pixels(studio,pass,4))
    result.rainLongSession=delta(rings,pixels(studio,pass,4+256*1800/1.85))
    const canopy={track:{id:'CA',length:3000,width:6},step:3,count:1000,get:index=>({x:0,y:0,z:1737-index*3,rx:1,rz:0,bank:0,yaw:0})}
    const shelteredPass=rainReflections(renderer,[],canopy)
    result.rainUnderCover=delta(pixels(studio,shelteredPass,4,1740),pixels(studio,shelteredPass,4.16,1740))
    shelteredPass.dispose()
    panel.position.z=-42
    camera.position.y=2.1
    const stripes=panel.material
    const foreground=new THREE.Mesh(new THREE.PlaneGeometry(40,24),new THREE.MeshBasicMaterial({color:0xff0000}))
    foreground.position.set(-20,12,-27)
    panel.material=new THREE.MeshBasicMaterial({color:0x0000ff})
    studio.add(foreground)
    floor.material.roughness=.26
    const split=pixels(studio,pass)
    let nearRed=0,farBlue=0,mixed=0
    for(let row=47;row<108;row++)for(let column=210;column<270;column++){
      const offset=(row*480+column)*4
      if(split[offset]>18)nearRed++
      if(split[offset+2]>18)farBlue++
      if(Math.min(split[offset],split[offset+2])>5)mixed++
    }
    result.splitDepth={nearRed,farBlue,mixed}
    studio.remove(foreground)
    foreground.geometry.dispose();foreground.material.dispose();panel.material.dispose()
    panel.material=stripes;floor.material.roughness=.097
    panel.position.z=-105;panel.material.uniforms.bars.value=0
    camera.position.y=7.2
    const distant=pixels(studio,pass)
    const band=station=>{
      const row=Math.floor(140-7.2*140/(station*Math.tan(20*Math.PI/180)))
      let total=0
      for(let column=190;column<290;column++)total+=distant[(row*480+column)*4]
      return {brightness:total/100}
    }
    for(const station of [52,63,74,92])result['distance'+station]=band(station)
    const path={track:{length:5000,width:6},step:3,get:()=>({grade:.01,bank:.04})}
    const sim={settings:{wet:true,wear:false},path,progress:0,speed:55,yawRate:0}
    const wheel={looseShare:0,paverShare:0,front:true,treadWidth:.27}
    const sample=new THREE.PlaneGeometry(2,2),texture=sample.attributes.uv
    for(let index=0;index<texture.count;index++)texture.setY(index,texture.getY(index)*20)
    const meter=new THREE.MeshStandardMaterial({color:0xcccccc,roughness:.26})
    const waterLayer=roadWater(path,false)
    waterLayer.bindRoad(sample)
    meter.onBeforeCompile=waterLayer
    const gauge=new THREE.Scene(),square=new THREE.OrthographicCamera(-1,1,1,-1,.01,5)
    square.position.z=1
    gauge.add(new THREE.Mesh(sample,meter),new THREE.AmbientLight(0xffffff,Math.PI))
    function waterPixels(){
      renderer.render(gauge,square)
      const frame=new Uint8Array(480*280*4)
      context.readPixels(0,0,480,280,context.RGBA,context.UNSIGNED_BYTE,frame)
      return frame
    }
    const measured=waterPixels()
    let shallow=0,deep=0,dryLevel=0,wetLevel=0
    for(let row=0;row<280;row++)for(let column=0;column<480;column++){
      const offset=(row*480+column)*4
      window.modules.wetGrip(sim,wheel,path.get(0),240*(row+.5)/280,12*(column+.5)/480-6)
      if(wheel.water<.45){shallow++;dryLevel+=measured[offset]}
      if(wheel.water>1.8){deep++;wetLevel+=measured[offset]}
    }
    result.lightAsphalt={count:shallow,brightness:dryLevel/shallow}
    result.lightPool={count:deep,brightness:wetLevel/deep}
    const wetCar={progress:-2,road:{yaw:0,curve:0},yaw:0,side:0,speed:50,
      wheels:[-.8,.8].map(offset=>({offset,arm:0,treadWidth:.32,load:4,staticLoad:4,looseShare:0,water:1,hydro:0}))}
    waterLayer.update(0,wetCar)
    wetCar.progress=4
    waterLayer.update(.12,wetCar)
    const displaced=waterPixels()
    result.displaced=delta(measured,displaced)
    result.repeated=delta(measured.subarray(8*480*4),displaced.subarray(8*480*4))
    waterLayer.update(0,wetCar)
    result.refilled=delta(measured,waterPixels())
    for(let index=0;index<texture.count;index++)texture.setY(index,(1581+texture.getY(index)*11.4)/12)
    texture.needsUpdate=true
    const exposed=waterPixels()
    path.track.id='MC'
    waterLayer.bindRoad(sample)
    const sheltered=waterPixels()
    result.sheltered=delta(exposed,sheltered)
    meter.dispose();sample.dispose()
    pass.dispose();renderer.dispose()
    return result
  }
  const car=cars.find(entry=>entry.id===33)
  const rig=vehicle(car,'#2672df',false)
  if(barrier){
    const profile=new THREE.Scene(),road={width:5.5,rx:1,rz:0}
    const sky=new THREE.DataTexture(new Uint8Array(64*32*4),64,32)
    sky.mapping=THREE.EquirectangularReflectionMapping
    sky.needsUpdate=true
    profile.environment=sky
    const wall=new THREE.Mesh(new THREE.PlaneGeometry(16,4),new THREE.ShaderMaterial({
      uniforms:{color:{value:new THREE.Color(0xff1709)}},
      vertexShader:'varying vec2 wallUV;void main(){wallUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform vec3 color;varying vec2 wallUV;void main(){float stripe=step(0.,sin(wallUV.x*77.));gl_FragColor=vec4(color*(.09+.91*stripe),1.);}'
    }))
    const sample=new THREE.Mesh(new THREE.PlaneGeometry(3,1.1),rig.finish[0])
    sample.position.set(0,1,0);rig.root.add(sample);rig.body.visible=false
    profile.add(wall,rig.root)
    const opponents=[],probe=paintProbe(renderer,rig,2,opponents)
    for(const direction of [-1,1]){
      const name=direction>0?'right':'left'
      wall.position.set(direction*3,2,0)
      wall.rotation.y=-direction*Math.PI/2
      sample.rotation.y=direction*Math.PI/4
      camera.position.set(0,1,3);camera.lookAt(0,1,0)
      probe.update(profile,true,{road,side:direction*8.02})
      wall.visible=false
      const corrected=pixels(profile)
      wall.visible=true
      const inset=direction>0?'wallInsetRight':'wallInsetLeft'
      road[inset]=1
      probe.update(profile,true,{road,side:direction*7.02})
      wall.visible=false
      result[name+'Inset']=delta(corrected,pixels(profile))
      wall.visible=true
      road[inset]=0
      probe.update(profile,true,{road,side:0})
      wall.visible=false
      const centered=pixels(profile)
      wall.visible=true
      result[name]=delta(centered,corrected)
      road.curve=.032*direction
      probe.update(profile,true,{road,side:direction*8.02})
      wall.visible=false
      result[name+'Curve']=delta(corrected,pixels(profile))
      wall.visible=true
      road.curve=0
      const track={id:'GB',width:5.5,length:3000}
      const points=Array.from({length:1000},(_,index)=>({width:5.5,[inset]:(100-index)*.9}))
      const path={track,points,count:points.length,step:3,get:index=>points[index]}
      probe.update(profile,true,{road,side:direction*8.02,path,progress:300})
      wall.visible=false
      const tapered=pixels(profile)
      result[name+'Taper']=delta(corrected,tapered)
      wall.visible=true
      const norm=Math.hypot(1,.3)
      probe.update(profile,true,{road:{...road,rx:1/norm,rz:direction*.3/norm},side:direction*(11.02-3/norm)})
      wall.visible=false
      result[name+'Rotation']=delta(tapered,pixels(profile))
      wall.visible=true
    }
    wall.position.set(0,7.07,0)
    wall.rotation.set(Math.PI*.5,0,0)
    wall.scale.set(1,4,1)
    sample.rotation.set(-Math.PI*.25,0,0)
    const tunnel={path:{track:{id:'MC',length:3337}},road,side:0}
    const ceiling=progress=>{
      wall.visible=true
      probe.update(profile,true,{...tunnel,progress})
      wall.visible=false
      return pixels(profile)
    }
    const ordinary=ceiling(1200)
    result.ceiling=delta(ordinary,ceiling(1680))
    result.afterPortal=delta(ordinary,ceiling(2020))
    const laguna={track:{id:'US9',length:3600},step:3,get:index=>({x:0,y:0,z:27.9-index*3,rx:1,rz:0,yaw:0})}
    const bridgePaint=(progress,side=0)=>{
      laguna.get=index=>({x:side,y:0,z:27.9-index*3,rx:1,rz:0,yaw:0})
      wall.visible=true
      probe.update(profile,true,{path:{...laguna},progress,road,side:0})
      wall.visible=false
      return pixels(profile)
    }
    result.bridgePaint=delta(ordinary,bridgePaint(27.9))
    result.pastBridge=delta(ordinary,bridgePaint(130))
    result.beyondSpan=delta(ordinary,bridgePaint(27.9,60))
    for(const [id,yaw] of [['US2',.23],['SG',-.159]]){
      const track={id,length:3000,landmarks:Array.from({length:12},()=>({entry:368,distance:300}))}
      const points=Array.from({length:1000},(_,index)=>({x:0,y:0,z:300-index*3,yaw}))
      function centerShift(distance){
        points[100].z=distance
        wall.visible=true
        probe.update(profile,true,{path:{track,points,count:1000,step:3,get:index=>points[index]},progress:300,road,side:0})
        wall.visible=false
        const image=pixels(profile)
        let energy=0
        for(let row=139;row<=140;row++)for(let column=213;column<267;column++){
          const offset=(row*480+column)*4
          energy+=Math.abs(image[offset]-ordinary[offset])
        }
        return energy
      }
      result[id+'Paint']={slot:centerShift(0),deck:centerShift(8)}
    }
    const glenBridge=tracks.find(track=>track.id==='US5').glenBridge
    for(const [id,station,label=id] of [['IT',3027],['JP',2610],['FR',759],['US5',glenBridge,'Truss'],['US5',450,'Gallery']]){
      const track={id,length:6000,width:5.5,landmarks:[{exit:401}],glenBridge}
      const points=Array.from({length:2000},(_,index)=>({x:0,y:0,z:station-index*3,yaw:0}))
      if(id==='JP')Object.assign(points[Math.round(4691/3)],{y:9.8,z:0,grade:.08})
      const deck=progress=>{
        wall.visible=true
        probe.update(profile,true,{path:{track,points,count:2000,step:3,get:index=>points[index]},progress,road,side:0})
        wall.visible=false
        return pixels(profile)
      }
      result[label+'BridgePaint']=delta(ordinary,deck(station))
      if(id==='JP')result.jpUpperPaint=delta(ordinary,deck(4691))
      if(label==='Gallery'){
        sample.rotation.x=-Math.PI/8
        const blank=deck(1000)
        function sideFace(offset){
          points[Math.round(station/3)].z=offset+3.17
          const image=deck(station)
          let energy=0
          for(let row=138;row<142;row++)for(let column=200;column<280;column++){
            const pixel=(row*480+column)*4
            energy+=Math.abs(image[pixel]-blank[pixel])
          }
          return energy
        }
        result.glenFace={under:sideFace(5),side:sideFace(6.3),beyond:sideFace(9)}
      }
    }
    sample.rotation.set(Math.PI/8,0,0)
    wall.position.set(0,0,0)
    wall.rotation.set(-Math.PI/2,0,0)
    const pavementView=(rise,roll,lap=0)=>{
      const track={id:'GB',width:5.5,length:3000}
      const points=Array.from({length:1000},(_,index)=>({width:5.5,bank:(index-100)*roll,grade:(index-100)*rise,curve:0,rx:1,rz:0}))
      const path={track,points,count:points.length,step:3,get:index=>points[(index+1000)%1000]}
      wall.visible=true
      probe.update(profile,true,{path,progress:300+lap*track.length,road:points[100],side:0})
      wall.visible=false
      return pixels(profile)
    }
    const levelRoad=pavementView(0,0),valley=pavementView(.09,0),hill=pavementView(-.09,0)
    result.roadDip=delta(levelRoad,valley)
    result.roadRise=delta(levelRoad,hill)
    result.roadTwist=delta(levelRoad,pavementView(0,.07))
    result.roadLap=delta(valley,pavementView(.09,0,1))
    result.roadFlat=delta(levelRoad,pavementView(0,0))
    sample.rotation.set(0,Math.PI*.25,0)
    wall.rotation.set(0,-Math.PI*.5,0)
    const traffic={road:{x:0,y:0,z:12,rx:1,rz:0,bank:0},side:2.8}
    const sim={clock:0,road,side:0,rivals:[traffic]}
    let now=0
    const passing=(elapsed,position,force=false)=>{
      now+=elapsed
      sim.clock=now*.001
      traffic.road.z=position
      wall.position.set(traffic.side,1,position)
      wall.visible=Math.abs(position)<10
      probe.update(profile,force,sim)
      wall.visible=false
      return pixels(profile)
    }
    wall.scale.set(.26,.32,1)
    Object.defineProperty(performance,'now',{value:()=>now,configurable:true})
    try{
      const uncorrected=passing(0,0,true)
      sim.car={length:4.4,width:1.9,height:1.31}
      const solo=passing(0,0,true)
      result.trafficParallax=delta(uncorrected,solo)
      const flank={road:{...traffic.road},side:-2.1}
      sim.rivals=[traffic,flank]
      result.flanked=delta(solo,passing(0,0,true))
      sim.rivals=[flank,traffic]
      result.reordered=delta(solo,passing(0,0,true))
      flank.side=-2.51
      result.isolated=delta(solo,passing(35,0))
      sim.rivals=[traffic]
      const clear=passing(0,12,true)
      const first=passing(245,0)
      result.newBlend=delta(clear,first)
      const beside=passing(100,0)
      result.beside=delta(clear,beside)
      const shifted=passing(15,-.31)
      result.follow=delta(beside,shifted)
      traffic.heading=.19
      result.turn=delta(shifted,passing(15,-.31))
      traffic.heading=Math.PI
      result.spin=delta(beside,passing(5,-.31))
      traffic.heading=Math.PI*2
      result.wrapped=delta(shifted,passing(5,-.31))
      traffic.heading=0
      traffic.pitch=.045;traffic.roll=-.065;traffic.heave=-.033
      result.suspension=delta(shifted,passing(5,-.31))
      traffic.pitch=traffic.roll=traffic.heave=0
      result.unloaded=delta(shifted,passing(5,-.31))
      result.hold=delta(beside,passing(10,-2))
      passing(100,-12)
      result.departure=delta(clear,passing(100,-12))
      passing(0,0,true)
      traffic.road.y=3.8
      result.climbed=delta(uncorrected,passing(20,0))
      traffic.road.y=0
      result.returned=delta(solo,passing(20,0))
      sim.rivals=[]
      result.removed=delta(uncorrected,passing(20,0))
      sim.rivals=[traffic]
      traffic.road.y=3.8
      result.upperDeck=delta(uncorrected,passing(0,0,true))
      traffic.road.y=0
      sim.progress=1680
      sim.path=tunnel.path
      sim.side=road.width+5.52-1.475-1.32
      const screened=passing(0,0,true)
      sim.rivals=[]
      result.screened=delta(screened,passing(0,0,true))
      sim.rivals=[traffic];sim.side=0;sim.path=undefined;sim.car=car
      const nose=1.76
      const ellipsoid=passing(0,nose,true)
      const model=vehicle(car,'#ffaf17',true),damage=deformation(model.body,car)
      model.root.updateMatrixWorld()
      opponents.push(model)
      const clean=passing(0,nose,true)
      result.profile=delta(ellipsoid,clean)
      traffic.damage={total:1,front:1,rear:0,left:1,right:0}
      damage.dent(traffic.damage)
      result.dentBefore=delta(clean,passing(245,nose))
      result.dent=delta(clean,passing(100,nose))
      damage.restore();traffic.damage=null
      passing(145,nose)
      result.restored=delta(clean,passing(100,nose))
      const flap=model.body.userData.flap
      sample.position.y=flap.position.y
      camera.position.y=flap.position.y;camera.lookAt(0,flap.position.y,0)
      traffic.side=4.25;traffic.heading=Math.PI*.5
      wall.scale.set(.42,.52,1)
      const wingView=(trim,elapsed=0)=>{
        model.animate(0,0,false,null,trim)
        model.root.updateMatrixWorld()
        return passing(elapsed,0,!elapsed)
      }
      const standard=wingView(0)
      result.waitWing=delta(standard,wingView(1,245))
      result.openWing=delta(standard,wingView(1,100))
      wingView(0,145)
      result.closedWing=delta(standard,wingView(0,100))
      flap.visible=false
      result.noWing=delta(standard,wingView(0))
      traffic.side=2.8;traffic.heading=0
      flap.visible=true
      sample.visible=false;rig.body.visible=true
      const lighting=new THREE.HemisphereLight(0xffffff,0x7a8085,2.5)
      profile.add(model.root,lighting)
      model.root.position.set(traffic.side,.008,0)
      camera.position.set(4,1.15,4.7);camera.lookAt(0,.65,0)
      const opponentPaint=(color,steer=0)=>{
        model.paint(color)
        model.animate(0,steer,false)
        model.root.visible=true
        probe.update(profile,true,sim)
        model.root.visible=false
        return pixels(profile)
      }
      const blue=opponentPaint('#0156fe')
      result.actualTint=delta(blue,opponentPaint('#ff1101'))
      result.actualWheel=delta(blue,opponentPaint('#0156fe',.49))
      result.actualRestored=delta(blue,opponentPaint('#0156fe'))
      const playerDamage=deformation(rig.body,car)
      playerDamage.dent({total:1,front:1,rear:.81,left:1,right:.8})
      const damagedBlue=opponentPaint('#0156fe')
      result.damagedTint=delta(damagedBlue,opponentPaint('#ff1101'))
      const activeSlots=surface=>{
        const {program}=renderer.properties.get(surface).currentProgram
        const count=context.getProgramParameter(program,context.ACTIVE_UNIFORMS)
        let vectors=0,traffic=0
        for(let index=0;index<count;index++){
          const {type,size,name}=context.getActiveUniform(program,index)
          const rows=type===context.FLOAT_MAT4?4:type===context.FLOAT_MAT3?3:type===context.FLOAT_MAT2?2:1
          vectors+=size*rows
          if(name.startsWith('traffic'))traffic+=size*rows
        }
        return {vectors,traffic}
      }
      result.paintSlots=activeSlots(rig.finish[1])
      result.glassSlots=activeSlots(rig.finish[0])
      playerDamage.restore()
      profile.remove(lighting)
      sample.visible=true;rig.body.visible=false
      camera.position.set(0,.38,3)
      dispose(model.root)
      const formula=cars.find(entry=>entry.id===1)
      sim.car=formula
      const racer=opponents[0]=vehicle(formula,'#d82818',true)
      const front=racer.root.children.find(child=>child.isGroup&&child.position.x<0&&child.position.z<0)
      wall.scale.set(.4,.52,1)
      sample.position.y=.38
      camera.position.y=.38;camera.lookAt(0,.38,0)
      const tyreView=(steer,elapsed=0)=>{
        racer.animate(0,steer,false)
        racer.root.updateMatrixWorld()
        return passing(elapsed,formula.base*.5,!elapsed)
      }
      const wheel=tyreView(0)
      result.waitWheel=delta(wheel,tyreView(.48,245))
      result.turnedWheel=delta(wheel,tyreView(.48,100))
      tyreView(0,145)
      result.straightWheel=delta(wheel,tyreView(0,100))
      front.visible=false
      result.noWheel=delta(wheel,tyreView(0))
      dispose(racer.root)
    }finally{
      delete performance.now
    }
      probe.dispose();renderer.dispose()
    return result
  }
  if(finish){
    const [glass,paint]=rig.finish
    const sample=new THREE.Mesh(new THREE.PlaneGeometry(1,1),paint)
    const light=new THREE.DirectionalLight(0xffffff,.65)
    light.position.set(.1,.22,1)
    const panel=new THREE.Scene()
    panel.add(sample,light,new THREE.HemisphereLight(0xffffff,0x323a4b,.55))
    function compare(material,distance){
      camera.position.set(0,0,distance)
      camera.lookAt(0,0,0)
      const base=material.clone()
      sample.material=base
      const reference=pixels(panel)
      sample.material=material
      const filtered=pixels(panel)
      base.dispose()
      let total=0
      for(let index=0;index<reference.length;index+=4)total+=Math.abs(reference[index]-filtered[index])
      return {...delta(reference,filtered),total}
    }
    result.coating=compare(paint,.42)
    paint.clearcoat=0
    result.metal=compare(paint,.42)
    paint.clearcoat=1
    result.remote=compare(paint,8)
    result.window=compare(glass,.62)
    result.repeated=delta(pixels(panel),pixels(panel))
    function sampleFinish(material,distance){
      sample.material=material
      camera.position.z=distance
      return pixels(panel)
    }
    const dryCoat=sampleFinish(paint,.42),dryGlass=sampleFinish(glass,.62),dryFar=sampleFinish(paint,8)
    const rain=rainReflections(renderer,[rig],route(tracks.find(track=>track.id==='MC')))
    const wetCoat=sampleFinish(paint,.42)
    result.wetCoat=delta(dryCoat,wetCoat)
    result.wetGlass=delta(dryGlass,sampleFinish(glass,.62))
    result.wetFar=delta(dryFar,sampleFinish(paint,8))
    function wetSample(pass,clock,progress){
      pass.render(panel,camera,clock,progress)
      return sampleFinish(paint,.42)
    }
    wetSample(rain,0,1540)
    result.shortCover=delta(dryCoat,wetSample(rain,1,1615))
    const coveredCoat=wetSample(rain,6,1770)
    result.longCover=delta(dryCoat,coveredCoat)
    const secondView=rainReflections(renderer,[rig],route(tracks.find(track=>track.id==='MC')))
    rain.dispose()
    result.retainedWet=delta(coveredCoat,wetSample(secondView,6,1840))
    result.afterCover=delta(dryCoat,wetSample(secondView,7,1880))
    result.resetWet=delta(wetCoat,wetSample(secondView,0,0))
    secondView.dispose()
    const droplets=rainReflections(renderer,[rig],route(tracks.find(track=>track.id==='MC')),false)
    result.noRoad=delta(wetCoat,wetSample(droplets,0,0))
    const sliding=wetSample(droplets,.4,20)
    result.gravity=delta(wetCoat,sliding)
    result.held=delta(sliding,wetSample(droplets,.4,20))
    const flatPanel=sample.geometry
    sample.geometry=flatPanel.clone().rotateY(Math.PI*.5)
    sample.rotation.y=-Math.PI*.5
    droplets.render(panel,camera,0,0,42)
    const moving=sampleFinish(paint,.42)
    droplets.render(panel,camera,.18,8,42)
    result.wind=delta(moving,sampleFinish(paint,.42))
    sample.geometry.dispose()
    sample.geometry=flatPanel
    sample.rotation.y=0
    function crossflow(yaw,lat=0,station=0){
      const motion={yaw,lat}
      droplets.render(panel,camera,0,station,0,motion)
      droplets.render(panel,camera,.8,station,0,motion)
      return sampleFinish(glass,.42)
    }
    const eastWind=crossflow(0)
    result.reverseGust=delta(eastWind,crossflow(Math.PI))
    result.sideslip=delta(eastWind,crossflow(0,12))
    result.crossReset=delta(eastWind,crossflow(0))
    sample.geometry=flatPanel.clone().rotateY(Math.PI*.5)
    sample.rotation.y=-Math.PI*.5
    const windHeading=Math.atan2(.7,2.215)
    result.headwind=delta(crossflow(windHeading+Math.PI*.5),crossflow(windHeading-Math.PI*.5))
    result.tunnelWind=delta(crossflow(windHeading+Math.PI*.5,0,1695),crossflow(windHeading-Math.PI*.5,0,1695))
    sample.geometry.dispose()
    sample.geometry=flatPanel
    sample.rotation.y=0
    const rival={road:{x:0,y:0,z:-7,rx:1,rz:0,bank:0,yaw:0},side:-1.1,heading:0,speed:55,distance:7,
      wheels:Array.from({length:4},(_,index)=>({front:index<2,load:1000,staticLoad:1000,water:2.5,hydro:0}))}
    const spray={clock:0,settings:{wet:true},x:0,z:0,yaw:0,progress:0,car,path:{track:{length:3337,city:true}},rivals:[rival]}
    function sprayPanel(material,distance,side){
      droplets.render(panel,camera,0,0,51)
      if(side!==null)rival.side=side
      droplets.render(panel,camera,.4,0,51,side===null?{yaw:spray.yaw}:spray)
      return sampleFinish(material,distance)
    }
    function glassExposure(lateral){
      sample.geometry=flatPanel.clone().translate(lateral,0,0)
      sample.position.x=-lateral
      const clean=sprayPanel(glass,.42,null)
      function change(side){
        const frame=sprayPanel(glass,.42,side)
        let total=0
        for(let offset=0;offset<frame.length;offset+=4){
          for(let channel=0;channel<3;channel++)total+=Math.abs(frame[offset+channel]-clean[offset+channel])
        }
        return total
      }
      const exposure={left:change(-1.1),right:change(1.1)}
      sample.geometry.dispose()
      sample.geometry=flatPanel
      sample.position.x=0
      return exposure
    }
    result.port=glassExposure(-.36);result.starboard=glassExposure(.36)
    result.sprayCoat=delta(sprayPanel(paint,.42,null),sprayPanel(paint,.42,-1.1))
    result.sprayFar=delta(sprayPanel(glass,8,null),sprayPanel(glass,8,-1.1))
    const arms=rig.body.userData.wipers
    const wipedPanel=flatPanel.clone()
    const mapped=wipedPanel.getAttribute('uv').clone()
    for(let index=0;index<mapped.count;index++)mapped.setX(index,mapped.getX(index)*2-1)
    wipedPanel.setAttribute('windshieldUV',mapped)
    function stroke(material,geometry,angle){
      sample.geometry=geometry
      sample.material=material
      arms.update(0)
      droplets.render(panel,camera,0,0)
      arms.update(angle)
      droplets.render(panel,camera,.25,0)
      return sampleFinish(material,.42)
    }
    result.unwipedPanel=delta(stroke(glass,flatPanel,0),stroke(glass,flatPanel,1))
    result.unwipedPaint=delta(stroke(paint,wipedPanel,0),stroke(paint,wipedPanel,1))
    const parked=stroke(glass,wipedPanel,0)
    result.midStroke=delta(parked,stroke(glass,wipedPanel,.5))
    const cleared=stroke(glass,wipedPanel,1)
    result.fullStroke=delta(parked,cleared)
    result.parkedAgain=delta(parked,stroke(glass,wipedPanel,0))
    panel.background=new THREE.Color(0xffffff)
    panel.remove(light)
    const coveredPane=sampleFinish(glass,3.2)
    stroke(glass,wipedPanel,1)
    const cleanPane=sampleFinish(glass,3.2)
    let gain=0
    for(let index=0;index<cleanPane.length;index+=4)gain+=cleanPane[index]-coveredPane[index]
    result.mistCleared={...delta(coveredPane,cleanPane),gain}
    stroke(glass,wipedPanel,0)
    result.mistRestored=delta(coveredPane,sampleFinish(glass,3.2))
    panel.background=null
    panel.add(light)
    sample.geometry=flatPanel
    wipedPanel.dispose()
    droplets.dispose()
    result.dryCoat=delta(dryCoat,sampleFinish(paint,.42))
    result.dryGlass=delta(dryGlass,sampleFinish(glass,.62))
    panel.background=new THREE.Color(0xffffff)
    panel.remove(light)
    const transmission=angle=>{
      sample.rotation.y=angle*Math.PI/180
      const image=sampleFinish(glass,1.2)
      let total=0
      for(let row=135;row<145;row++)for(let column=235;column<245;column++)total+=image[(row*480+column)*4]
      return total/100
    }
    result.glassAngle={front:transmission(0),oblique:transmission(79)}
    sample.geometry.dispose();renderer.dispose()
    return result
  }
  const damage=deformation(rig.body,car)
  studio.add(rig.root)
  if(fleet){
    studio.remove(rig.root)
    camera.position.set(0,1.35,7)
    camera.lookAt(0,0,3)
    const warm=rainReflections(renderer,[rig])
    pixels(studio,warm)
    for(const entry of cars){
      for(const low of [false,true]){
        const model=vehicle(entry,entry.color,low)
        model.root.traverse(part=>part.layers.set(1))
        studio.add(model.root)
        const pass=rainReflections(renderer,[model])
        const rain=entry.type==='F'?Array.from({length:4},()=>({wetTyre:true})):undefined
        model.animate(0,0,false,rain,0,0,0,0,.25)
        const released=pixels(studio,pass)
        model.animate(0,0,true,rain,0,0,0,0,.5)
        const key=entry.brand+' '+entry.name
        const profile=window.modules.reflectionHulls([model])
        profile.update(camera)
        const bounds=profile.uniforms.vehicleHulls.value[0]
        const {hubs:wheels,headlamps}=bounds
        const bins=new Float32Array(50),point=new THREE.Vector3()
        for(const mesh of model.body.children){
          if(!model.finish.includes(mesh.material))continue
          const points=mesh.geometry.attributes.position
          for(let vertex=0;vertex<points.count;vertex++){
            point.fromBufferAttribute(points,vertex).applyMatrix4(mesh.matrix)
            if(point.y-.26*point.z>bounds.diffHigh.w+.00001||point.y+.17*point.z>bounds.sumHigh.w+.00001)throw Error('Reflection clips roof on '+key)
            if(point.y-.3*point.x>bounds.diffLow.w+.00001||point.y+.3*point.x>bounds.sumLow.w+.00001)throw Error('Reflection clips side windows on '+key)
            const station=(point.z-bounds.low.z)/(bounds.high.z-bounds.low.z)
            const section=Math.min(49,Math.max(0,Math.floor(station*50)))
            bins[section]=Math.max(bins[section],point.y)
          }
        }
        let before=0,after=0,samples=0
        for(let section=0;section<50;section++){
          if(!bins[section])continue
          const depth=bounds.low.z+(bounds.high.z-bounds.low.z)*(section+.5)/50
          const height=Math.min(bounds.high.y,bounds.sumHigh.x-depth,bounds.diffHigh.x+depth)
          before+=Math.max(0,height-bins[section])
          after+=Math.max(0,Math.min(height,bounds.sumHigh.w-.17*depth,bounds.diffHigh.w+.26*depth)-bins[section])
          samples++
        }
        if(!samples||after>before+.00001)throw Error('Invalid roof on '+key)
        if(!headlamps.every(lamp=>entry.type==='F'?lamp.w===0:lamp.w>0&&lamp.z<0))throw Error('Incorrect front lights for '+key)
        if(!wheels.every(hub=>hub.w>.22&&Math.abs(hub.w-hub.y)<.011))throw Error('Incorrect tyre envelope for '+key)
        for(const hub of wheels){
          const mount=model.root.children.find(part=>part.isGroup&&Math.abs(part.position.z-hub.z)<.01&&Math.abs(part.position.x-hub.x)<.01)
          if(!mount)throw Error('Missing wheel mount for '+key)
          const fit=mount.userData.brakeFit
          const rim=hub.z<0?bounds.low.w:bounds.high.w
          if(Math.abs(rim-(fit?.rim??hub.w*.54))>.001||rim>=hub.w)throw Error('Incorrect rim radius for '+key)
          if(bounds.headHeight.w%32!==(fit?.spokes??0))throw Error('Incorrect spoke count for '+key)
        }
        result[key]??={}
        result[key][low?'rival':'player']=delta(released,pixels(studio,pass)).red
        result[key][low?'rivalRoofGainMM':'playerRoofGainMM']=Math.round((before-after)*1000/samples)
        if(entry.type!=='F'){
          const front=model.body.children.find(part=>part.material?.isMeshBasicMaterial&&part.material.color.getHex()===0xf3feff)
          model.root.rotation.y=Math.PI
          const lit=pixels(studio,pass)
          front.visible=false
          const gain=delta(pixels(studio,pass),lit).bright
          result[key][low?'rivalHead':'playerHead']=gain
        }else{
          model.animate(0,0,true,rain,0,0,0,0,.7)
          result[key][low?'rivalAfter':'playerAfter']=delta(released,pixels(studio,pass)).changed
        }
        pass.dispose()
        studio.remove(model.root)
        dispose(model.root)
      }
    }
    warm.dispose();renderer.dispose()
    return result
  }
  const reflection=rainReflections(renderer,[rig])
  if(headlights){
    const lens=rig.body.children.find(part=>part.material?.isMeshBasicMaterial&&part.material.color.getHex()===0xf3feff)
    function bulbs(on,pass=reflection){
      lens.visible=on
      return pixels(studio,pass)
    }
    rig.root.rotation.y=Math.PI
    result.direct=delta(bulbs(false,null),bulbs(true,null))
    rig.root.traverse(part=>part.layers.set(1))
    const dark=bulbs(false),lit=bulbs(true)
    result.headlamps=delta(dark,lit)
    lens.material.userData.beamTilt=new THREE.Vector4(-.145,.105,.145,.105)
    result.aimShift=delta(lit,bulbs(true))
    delete lens.material.userData.beamTilt
    result.aimReset=delta(lit,bulbs(true))
    damage.dent({total:1,front:1,rear:0,left:1,right:0})
    result.damaged=delta(lit,bulbs(true))
    result.damagedLamps=delta(bulbs(false),bulbs(true))
    damage.restore()
    result.repaired=delta(lit,bulbs(true))
    rig.root.rotation.y=0
    result.back=delta(bulbs(false),bulbs(true))
    reflection.dispose()
    rig.root.rotation.y=Math.PI
    rig.root.position.z=-5.4
    camera.position.set(0,.25,8);camera.lookAt(0,0,5)
    camera.fov=20;camera.updateProjectionMatrix()
    const rival=vehicle(car,'#f4d420',true)
    rival.root.traverse(part=>part.layers.set(1))
    studio.add(rival.root)
    const convoy=rainReflections(renderer,[rival,rig])
    result.occluded=delta(bulbs(false,convoy),bulbs(true,convoy))
    rival.root.visible=false
    result.uncovered=delta(bulbs(false,convoy),bulbs(true,convoy))
    convoy.dispose()
    rig.root.position.z=0
    camera.position.set(0,.5,8);camera.lookAt(0,0,5)
    function wallPass(id,side,distance,level=0){
      const width=5.5,span=width+5.52-(id==='MC'?1.475:id==='US7'||id==='US8'?.075:0)
      const get=index=>Object.assign(new THREE.Vector3((index-561)*3,level,distance-side*span),{rx:0,rz:1,bank:0,width})
      const pass=rainReflections(renderer,[rig],{track:{id,width,length:3337},count:1112,step:3,get})
      const signal=delta(bulbs(false,pass),bulbs(true,pass))
      if(id==='MC'&&distance>0&&side===-1){
        rig.root.visible=false
        const wall=pixels(studio,pass)
        const empty=rainReflections(renderer)
        const blank=pixels(studio,empty)
        empty.dispose()
        const strip=frame=>frame.subarray(480*100*4,480*190*4)
        result.rail=delta(strip(blank),strip(wall))
        rig.root.visible=true
      }
      pass.dispose()
      return signal
    }
    result.noWall=wallPass('MC',-1,-4)
    result.steel=wallPass('GB',-1,3)
    result.speedway=wallPass('US7',1,3)
    result.speedwayInner=wallPass('US7',-1,3,-.65)
    result.speedwayOuter=wallPass('US7',1,3,-.65)
    result.speedwayMesh=wallPass('US7',1,3,-1)
    result.martinsvilleInner=wallPass('US8',-1,3,-.65)
    result.martinsvilleOuter=wallPass('US8',1,3,-.65)
    result.concretePanel=wallPass('US9',1,3)
    result.concreteMesh=wallPass('US9',1,3,-1)
    result.window=wallPass('MC',-1,4.35)
    result.concrete=wallPass('MC',1,4.35)
    function crestPass(rise,shift=0,direction=1){
      const get=index=>Object.assign(new THREE.Vector3(0,index===500-direction?rise:0,(500-index)*3*direction+shift),{rx:direction,rz:0,bank:0,width:5.5})
      const pass=rainReflections(renderer,[rig],{track:{id:'GB',width:5.5,length:3000},count:1000,step:3,get})
      const signal=delta(bulbs(false,pass),bulbs(true,pass))
      pass.dispose()
      return signal
    }
    result.level=crestPass(0)
    result.crest=crestPass(.89)
    result.crestSlope=crestPass(1.25,-1.8)
    result.reverseCrest=crestPass(1.25,-1.8,-1)
    result.pastCrest=crestPass(1.25,-5.8)
    function curvedPass(inset,level=0,open=false){
      const get=index=>Object.assign(new THREE.Vector3(0,level,(500-index)*3+(level?1.3:0)),{rx:1,rz:0,bank:0,width:5.5,
        wallInsetRight:9.85+(index===499||open&&index<499?inset:0)})
      const pass=rainReflections(renderer,[rig],{track:{id:'GB',width:5.5,length:3000},count:1000,step:3,get})
      const off=bulbs(false,pass),on=bulbs(true,pass)
      const energy=[0,0]
      for(let index=0;index<on.length;index+=4){
        const half=index/4%context.drawingBufferWidth<context.drawingBufferWidth*.5?0:1
        energy[half]+=Math.max(0,on[index+2]-off[index+2])
      }
      pass.dispose()
      return {left:energy[0],right:energy[1]}
    }
    result.straightRail=curvedPass(0)
    result.bentRail=curvedPass(1.12)
    result.openMesh=curvedPass(.94,-1.35,true)
    result.doubleMesh=curvedPass(.94,-1.35)
    const aero=rainReflections(renderer,[rig])
    rig.root.rotation.y=0
    floor.material.color.setHex(0x868686)
    camera.position.set(3.5,.85,6);camera.lookAt(1.95,0,4.2)
    camera.fov=38;camera.updateProjectionMatrix()
    rig.animate(0,0,false)
    const resting=pixels(studio,aero)
    rig.animate(0,0,false,undefined,1)
    result.wingDeployed=delta(resting,pixels(studio,aero))
    rig.animate(0,0,false)
    result.wingClosed=delta(resting,pixels(studio,aero))
    camera.position.set(5.2,.68,0);camera.lookAt(0,0,0)
    const tyreState=(water,dirt)=>{
      rig.animate(0,0,false,Array.from({length:4},()=>({water,dirt})))
      return pixels(studio,aero)
    }
    const clean=tyreState(0,0),wet=tyreState(1,0)
    result.rubberWet=delta(clean,wet)
    const mud=tyreState(1,1)
    result.rubberSoil=delta(wet,mud)
    result.drySoil=delta(mud,tyreState(0,1))
    result.rubberClean=delta(clean,tyreState(0,0))
    const rimDust=(brakeDust,brakeTemp=80)=>{
      rig.animate(0,0,false,Array.from({length:4},()=>({brakeDust,brakeTemp})))
      return pixels(studio,aero)
    }
    const dusty=rimDust(1)
    result.brakeDust=delta(clean,dusty)
    result.dustHeat=delta(dusty,rimDust(1,1100))
    result.brakeWash=delta(clean,rimDust(0))
    const scraped=(spin,rimDamage)=>{
      rig.animate(spin,0,false,Array.from({length:4},()=>({rimDamage})))
      return pixels(studio,aero)
    }
    const rimScuff=scraped(0,1)
    result.scuffedLip=delta(clean,rimScuff)
    result.turnedLip=delta(rimScuff,scraped(Math.PI,1))
    result.intactLip=delta(clean,scraped(0,0))
    const rolling=[]
    for(const pivot of rig.root.children)if(pivot.isGroup&&pivot!==rig.body)pivot.traverse(part=>{
      const corner=(pivot.position.z>0?2:0)+(pivot.position.x>0?1:0)
      if(part.material?.userData.deflection?.radius)rolling[corner]=part.material.userData.deflection.radius-.018
    })
    if(rolling.filter(Number.isFinite).length!==4)throw Error('Low pressure reflection requires all four tyres')
    const loaded=pressureLoss=>{
      rig.animate(0,0,false,rolling.map(rollingRadius=>({rollingRadius,pressureLoss,contactLength:.18,load:3000,staticLoad:3000})))
      return pixels(studio,aero)
    }
    const normal=loaded(0)
    const deflated=loaded(.84)
    result.lowPressure=delta(normal,deflated)
    result.inflated=delta(normal,loaded(0))
    rig.body.rotation.z=.063
    const normalLean=loaded(0),flatLean=loaded(.84)
    result.lean=delta(normalLean,flatLean)
    const pressureChange=(baseline,flat)=>Int16Array.from(baseline,(channel,index)=>flat[index]-channel)
    result.contactChange=delta(pressureChange(normal,deflated),pressureChange(normalLean,flatLean))
    rig.body.rotation.z=0
    aero.dispose()
    studio.remove(rig.root)
    const prototype=cars.find(entry=>entry.id===6)
    const rainCar=vehicle(prototype,prototype.color,false)
    rainCar.root.traverse(part=>part.layers.set(1))
    studio.add(rainCar.root)
    const tread=rainReflections(renderer,[rainCar])
    const channels=wetTyre=>{
      rainCar.animate(0,0,false,Array.from({length:4},()=>({water:1,wetTyre})))
      return pixels(studio,tread)
    }
    camera.position.set(.8,.24,3.7);camera.lookAt(.8,0,2.4)
    camera.fov=11;camera.updateProjectionMatrix()
    const smooth=channels(false)
    result.wetChannels=delta(smooth,channels(true))
    result.dryReset=delta(smooth,channels(false))
    camera.position.set(.8,1.1,18);camera.lookAt(.8,0,5)
    result.farChannels=delta(channels(false),channels(true))
    tread.dispose();dispose(rainCar.root)
    renderer.dispose()
    return result
  }
  const capture=(brake,pass=reflection)=>{
    rig.animate(0,0,brake)
    return pixels(studio,pass)
  }
  if(edge){
    for(let step=0;step<=20;step++){
      const pitch=25+step*.6
      camera.rotation.x=-pitch*Math.PI/180
      const released=capture(false),active=capture(true)
      let energy=0,count=0
      for(let index=0;index<active.length*.78;index+=4){
        const gain=active[index]-released[index]
        if(gain>0)energy+=gain
        if(gain>8)count++
      }
      result[pitch.toFixed(1)]={direct:delta(capture(false,null),capture(true,null)).changed,count,energy}
    }
    reflection.dispose();renderer.dispose()
    return result
  }
  result.direct=delta(capture(false,null),capture(true,null))
  const release=capture(false),braking=capture(true)
  result.braking=delta(release,braking)
  const redEnergy=(dark,lit)=>{
    let total=0
    for(let index=0;index<lit.length;index+=4)total+=Math.max(0,lit[index]-dark[index])
    return total
  }
  wetMask.value=.24
  const roughEnergy=redEnergy(capture(false),capture(true))
  wetMask.value=.15
  result.lampEnergy={rough:roughEnergy,smooth:redEnergy(release,braking)}
  rig.root.visible=false
  const empty=rainReflections(renderer)
  result.cockpit=delta(pixels(studio,empty),capture(true))
  empty.dispose()
  rig.root.visible=true
  result.chase=delta(braking,capture(true))
  rig.root.traverse(part=>part.layers.set(1))
  const before=capture(true)
  damage.dent({total:1,rear:1,left:0,right:0,front:0})
  const dented=capture(true)
  result.dented=delta(before,dented)
  damage.restore()
  result.repaired=delta(before,capture(true))
  damage.dent({total:1,rear:.69,left:1,right:0,front:0})
  const lampPower=rig.body.userData.stopLens.userData.tailLight
  const broken=capture(true)
  lampPower.x=1
  const relit=capture(true)
  const gain=[0,0]
  for(let index=0;index<broken.length;index+=4){
    const side=index/4%context.drawingBufferWidth<context.drawingBufferWidth*.5?0:1
    gain[side]+=Math.max(0,relit[index]-broken[index])
  }
  result.leftLens={left:gain[0],right:gain[1]}
  damage.restore()
  camera.position.set(2.8,1.25,6)
  camera.lookAt(0,0,3.2)
  const intactAngle=capture(true)
  damage.dent({total:1,rear:.69,left:0,right:1,front:0})
  const rightSide=rig.body.userData.stopLens.userData.tailLight
  const damagedAngle=capture(true)
  rightSide.y=1
  const restoredAngle=capture(true)
  result.angularLens=delta(damagedAngle,restoredAngle)
  damage.restore()
  result.angularRepair=delta(intactAngle,capture(true))
  camera.position.set(5.2,.68,0)
  camera.lookAt(0,0,0)
  const brakeView=temperature=>{
    rig.animate(0,0,false,Array.from({length:4},()=>({brakeTemp:temperature})))
    return pixels(studio,reflection)
  }
  const cold=brakeView(110),hot=brakeView(1030)
  result.discHeat=delta(cold,hot)
  result.discCooled=delta(cold,brakeView(110))
  const alloys=[]
  rig.root.traverse(part=>{
    if(part.material?.name==='wheel-alloy')alloys.push({color:part.material.color,original:part.material.color.clone()})
  })
  for(const {color} of alloys)color.setHex(0x2074fc)
  result.alloyTint=delta(cold,brakeView(110))
  for(const {color,original} of alloys)color.copy(original)
  result.alloyRestored=delta(cold,brakeView(110))
  aim()
  camera.position.x=2
  camera.lookAt(0,0,3)
  result.shift=delta(before,capture(true))
  aim()
  result.returned=delta(before,capture(true))
  renderer.setPixelRatio(.8)
  result.low=delta(capture(false),capture(true))
  damage.dent({total:1,rear:1,left:0,right:0,front:0})
  renderer.setPixelRatio(2)
  result.cachedDamage=delta(dented,capture(true))
  damage.restore()
  result.quality=delta(before,capture(true))
  reflection.dispose()
  camera.position.set(0,.25,8);camera.lookAt(0,0,5)
  camera.fov=20;camera.updateProjectionMatrix()
  const opponents=[[-2.6,0],[2.6,0],[-2.6,-5.4],[2.6,-5.4],[0,-5.4]].map(([east,south])=>{
    const rival=vehicle(car,'#f4d420',true)
    rival.root.traverse(part=>part.layers.set(1))
    rival.root.position.set(east,0,south)
    studio.add(rival.root)
    return rival
  })
  const convoy=[rig,...opponents]
  const pack=rainReflections(renderer,convoy)
  const tail=opponents.at(-1)
  function distantBrake(brake){
    tail.animate(0,0,brake)
    return pixels(studio,pack)
  }
  result.occluded=delta(distantBrake(false),distantBrake(true))
  rig.body.visible=false
  result.uncovered=delta(distantBrake(false),distantBrake(true))
  rig.body.visible=true
  const expected=distantBrake(true)
  const overlap=pipeline=>{
    const origin=opponents[0].root.position.clone()
    rig.root.position.y=.035
    opponents[0].root.position.set(.005,.045,-.003)
    const frame=pixels(studio,pipeline)
    opponents[0].root.position.copy(origin)
    rig.root.position.y=0
    return frame
  }
  const contact=overlap(pack)
  pack.dispose()
  const alternate=rainReflections(renderer,convoy.reverse())
  result.contactOrder=delta(contact,overlap(alternate))
  result.reverse=delta(expected,pixels(studio,alternate))
  const galleryTrack={id:'CN',length:6000,width:5.5}
  const galleryPoints=Array.from({length:2000},(_,index)=>Object.assign(new THREE.Vector3(0,0,(42-index)*3-10),{rx:1,rz:0,width:galleryTrack.width,bank:0,yaw:0}))
  const idleTextures=renderer.info.memory.textures
  const gallery=rainReflections(renderer,convoy,{count:2000,track:galleryTrack,step:3,points:galleryPoints,get:index=>galleryPoints[(index+2000)%2000]})
  const captureConvoy=()=>pixels(studio,gallery,4,126)
  const full=captureConvoy()
  const program=context.getParameter(context.CURRENT_PROGRAM)
  const active=context.getProgramParameter(program,context.ACTIVE_UNIFORMS)
  let vectors=0,vehicles=0
  for(let index=0;index<active;index++){
    const uniform=context.getActiveUniform(program,index)
    const vehicle=uniform.name.match(/^vehicleHulls\[(\d+)\]\.sphere$/)
    if(vehicle)vehicles++
    if(!['projectionMatrix','modelViewMatrix'].includes(uniform.name))vectors+=uniform.size*(uniform.type===context.FLOAT_MAT4?4:1)
  }
  result.galleryBudget={vectors,vehicles,available:context.getParameter(context.MAX_FRAGMENT_UNIFORM_VECTORS)}
  result.galleryStatic=delta(full,captureConvoy())
  const liveTextures=renderer.info.memory.textures
  for(const ratio of [1.35,.8,2,.8,1.35,2]){
    renderer.setPixelRatio(ratio)
    const view=captureConvoy()
    if(renderer.info.memory.textures!==liveTextures)throw Error('Frame buffers accumulated during quality changes')
    if(ratio===2&&delta(full,view).changed)throw Error('Six-car reflections failed to recover at full quality')
  }
  gallery.dispose()
  if(renderer.info.memory.textures!==idleTextures)throw Error('Six-car reflections leaked a render target')
  for(const rival of opponents)rival.root.visible=false
  result.solo=delta(pixels(studio,alternate),expected)
  alternate.dispose()
  for(const rival of opponents)studio.remove(rival.root)
  floor.geometry.dispose();floor.material.dispose()
  rig.root.traverse(part=>part.layers.set(0))
  const path=route(tracks.find(track=>track.id==='MC'))
  const scene=racetrack(path,{wet:true,reflections:true,quality:.8,line:false,race:false,grid:false})
  scene.add(rig.root)
  const point=path.get(Math.round(1680/path.step))
  rig.root.position.set(point.x,point.y+.008,point.z)
  rig.root.rotation.set(point.grade,-point.yaw,-point.bank,'YXZ')
  const forward=new THREE.Vector3(point.rz,point.grade,-point.rx)
  camera.fov=64;camera.updateProjectionMatrix()
  camera.position.copy(point).addScaledVector(forward,-5.8)
  camera.position.y+=2.1
  camera.lookAt(point.clone().addScaledVector(forward,3))
  const tunnel=rainReflections(renderer,[rig],path)
  const generic=rainReflections(renderer,[rig])
  result.tunnel=delta(pixels(scene,generic),pixels(scene,tunnel))
  const animated=pass=>delta(pixels(scene,pass),pixels(scene,pass,4.29))
  result.noCover=animated(generic)
  result.covered=animated(tunnel)
  renderer.setPixelRatio(1.35)
  result.medium=delta(pixels(scene,generic),pixels(scene,tunnel))
  renderer.setPixelRatio(.8)
  result.lowTunnel=delta(pixels(scene,generic),pixels(scene,tunnel))
  result.lowRain=animated(generic)
  generic.dispose();tunnel.dispose()
  renderer.setPixelRatio(2)
  const entryProbe=paintProbe(renderer,rig,2)
  let portalTime=0
  function approach(station,elapsed,force=false){
    const near=path.get(Math.round(station/path.step))
    portalTime+=elapsed
    rig.root.position.set(near.x,near.y+.008,near.z)
    rig.root.rotation.set(near.grade,-near.yaw,-near.bank,'YXZ')
    const direction=new THREE.Vector3(near.rz,near.grade,-near.rx)
    camera.position.copy(near).addScaledVector(direction,-5.8)
    camera.position.y+=2.1
    camera.lookAt(near.clone().addScaledVector(direction,3))
    entryProbe.update(scene,force,{path,progress:station})
    return pixels(scene)
  }
  Object.defineProperty(performance,'now',{value:()=>portalTime,configurable:true})
  try{
    approach(1570,0)
    const entering=approach(1581,160)
    const inside=approach(1581,80)
    result.entered=delta(entering,inside)
    result.inside=delta(inside,approach(1581,0,true))
    approach(1809,400)
    const leaving=approach(1821,160)
    const outside=approach(1821,80)
    result.exited=delta(leaving,outside)
    result.outside=delta(outside,approach(1821,0,true))
  }finally{
    delete performance.now
    entryProbe.dispose()
  }
  studio.add(rig.root)
  rig.root.position.set(0,0,0);rig.root.rotation.set(0,0,0)
  studio.environment=scene.environment
  studio.background=new THREE.Color(0x291e15)
  camera.position.set(3,1.9,5);camera.lookAt(0,.65,0)
  camera.fov=40;camera.updateProjectionMatrix()
  renderer.setPixelRatio(2)
  const baseline=pixels(studio)
  const originalPaint=rig.finish.find(surface=>surface.isMeshPhysicalMaterial)
  const originalCompile=originalPaint.onBeforeCompile,originalKey=originalPaint.customProgramCacheKey
  const probe=paintProbe(renderer,rig,2)
  function reflectSky(color){
    studio.background.set(color)
    probe.update(studio,true)
    studio.background.set(0x291e15)
    return pixels(studio)
  }
  const blue=reflectSky(0x0033ff)
  result.sky=delta(blue,reflectSky(0xff1100))
  damage.dent({total:.8,rear:.8})
  result.scuffed=delta(reflectSky(0x0033ff),reflectSky(0xff1100))
  damage.restore()
  result.restoredProbe=delta(blue,reflectSky(0x0033ff))
  probe.dispose()
  result.releasedProbe=delta(baseline,pixels(studio))
  damage.dent({total:.8,rear:.8})
  const photoProbe=paintProbe(renderer,rig,2)
  photoProbe.update(studio,true)
  damage.restore()
  studio.background.set(0x0033ff)
  photoProbe.update(studio,true)
  studio.background.set(0x291e15)
  result.repairAfterProbe=delta(blue,pixels(studio))
  photoProbe.dispose()
  result.releasedPhoto=delta(baseline,pixels(studio))
  renderer.setPixelRatio(.8)
  damage.dent({total:.8,rear:.8})
  const lowDamage=pixels(studio)
  damage.restore()
  const lowClean=pixels(studio),textures=renderer.info.memory.textures
  const qualityProbe=paintProbe(renderer,rig,2)
  for(let cycle=0;cycle<2;cycle++){
    renderer.setPixelRatio(2)
    studio.background.set(0x0033ff)
    qualityProbe.update(studio)
    studio.background.set(0x291e15)
    result['highCycle'+cycle]=delta(blue,pixels(studio))
    damage.dent({total:.8,rear:.8})
    renderer.setPixelRatio(.8)
    qualityProbe.update(studio)
    result['lowDamage'+cycle]=delta(lowDamage,pixels(studio))
    damage.restore()
    result['lowClean'+cycle]=delta(lowClean,pixels(studio))
    if(renderer.info.memory.textures!==textures)throw Error('Probe textures remain after lowering quality')
  }
  qualityProbe.dispose()
  renderer.setPixelRatio(2)
  const motionProbe=paintProbe(renderer,rig,2)
  let clock=100
  function advance(milliseconds,position,color,force=false){
    clock+=milliseconds
    rig.root.position.x=position
    camera.position.x=3+position
    studio.background.set(color)
    motionProbe.update(studio,force)
    studio.background.set(0x291e15)
    return pixels(studio)
  }
  Object.defineProperty(performance,'now',{value:()=>clock,configurable:true})
  try{
    advance(0,0,0x0033ff)
    const initial=advance(300,8,0xff1100)
    const first=advance(100,8,0xff1100)
    const mid=advance(90,8,0xff1100)
    const last=advance(210,8,0xff1100)
    result.first=delta(initial,first)
    result.fadeIn=delta(first,mid)
    result.fadeOut=delta(mid,last)
    result.completed=delta(last,advance(0,8,0xff1100,true))
    const moved=advance(16,-48,0x0033ff)
    result.reset=delta(moved,advance(0,-48,0x0033ff,true))
    result.teleport=delta(moved,advance(0,-48,0xff1100,true))
  }finally{
    delete performance.now
    motionProbe.dispose()
  }
  if(renderer.info.memory.textures!==textures)throw Error('Dual capture textures not released')
  if(originalPaint.onBeforeCompile!==originalCompile||originalPaint.customProgramCacheKey!==originalKey)throw Error('An inactive probe callback remains attached')
  renderer.dispose()
  return result
}

async function checkTiming(){
  const THREE=await import('three')
  const {paintProbe,rainReflections,roadWater}=await import('./reflections.js')
  const {deformation}=await import('./crumple.js')
  const {lampPower}=await import('./scrape.js')
  const {cars,tracks,route}=await import('./catalog.js')
  const {vehicleFinish,wetFinish,updateWetFinish}=await import('./vehicle-finish.js')
  const {reflectionHulls}=await import('./reflection-hulls.js')
  const {wetGrip}=await import('./tyres.js')
  const {gravelContact}=await import('./weather-cover.js')
  const monaco=route(tracks.find(track=>track.id==='MC'))
  const section=new THREE.BufferGeometry()
  const roadUV=new THREE.BufferAttribute(new Float32Array(monaco.count*2),2)
  for(let station=0;station<monaco.count;station++)roadUV.setXY(station,.5,station*monaco.step/(2*monaco.track.width))
  section.setAttribute('uv',roadUV)
  roadWater(monaco).bindRoad(section)
  const frontTyre={looseShare:0,front:true,treadWidth:.27}
  const preview={settings:{wet:true,wear:false},path:monaco,speed:55,yawRate:0}
  const uncovered={...preview,path:{track:{...monaco.track,id:'open'}}}
  for(let station=0;station<monaco.count;station++){
    preview.progress=station*monaco.step
    const point=monaco.get(station)
    wetGrip(preview,frontTyre,point,0,0)
    const water=frontTyre.water
    wetGrip(uncovered,frontTyre,point,0,0,preview.progress)
    assert.ok(Math.abs(water/frontTyre.water-section.attributes.pavementGradient.getZ(station))<1e-6,'Tunnel water depth should track front tyre exposure')
  }
  section.dispose()
  const wakeLayer=roadWater({track:{length:5000,width:6}})
  const wakeShader={uniforms:{},vertexShader:'',fragmentShader:''}
  wakeLayer(wakeShader)
  const wakeTexture=wakeShader.uniforms.tyreDisplacement.value
  const wakeFrame=wakeShader.uniforms.wakeFrame.value,wakeData=wakeTexture.image.data
  const wakeWheel={load:4,staticLoad:4,water:1,treadWidth:.29,arm:0,offset:0,looseShare:0,hydro:0}
  const wakeCar={progress:4998,road:{yaw:0,curve:0},yaw:0,side:0,speed:40,wheels:[wakeWheel]}
  const wakeAt=(position,side=0)=>wakeData[(Math.floor(position*4)&255)*192+96+side*16]
  wakeCar.rivals=[{wheels:[{...wakeWheel}],distance:-2,side:1,speed:40,heading:0,road:wakeCar.road}]
  wakeLayer.update(0,wakeCar)
  wakeCar.progress=5002;wakeCar.rivals[0].distance=2
  wakeLayer.update(.1,wakeCar)
  assert.equal(wakeFrame.z,2)
  for(const station of [4999,5000,5001]){
    assert.ok(wakeAt(station)>100&&wakeAt(station,1)>100,'Both vehicles should drain the surface across the lap line')
    assert.equal(wakeAt(station,-1),0)
  }
  const wakeVersion=wakeTexture.version,startWake=wakeAt(5000)
  wakeLayer.update(.1,wakeCar)
  assert.equal(wakeTexture.version,wakeVersion,'Photo mode should leave the texture frozen')
  wakeWheel.load=0;wakeCar.progress=5006
  wakeLayer.update(.2,wakeCar)
  assert.equal(wakeAt(5004),0,'A lifted wheel must not displace water')
  assert.ok(wakeAt(5000)>0&&wakeAt(5000)<startWake,'Rain should restore the water film')
  wakeWheel.load=4;wakeCar.speed=-12
  wakeLayer.update(.3,wakeCar)
  wakeCar.progress=5004
  wakeLayer.update(.5,wakeCar)
  assert.ok(wakeAt(5005)>100,'Reversing should displace water')
  wakeLayer.update(0,wakeCar)
  assert.equal(wakeFrame.w,0)
  assert.equal(wakeData.some(Boolean),false,'Restart should clear all tracks')
  const temporary=wakeCar.rivals[0]
  wakeCar.rivals=[]
  wakeLayer.update(.04,wakeCar)
  temporary.distance=4
  wakeCar.rivals=[temporary]
  wakeLayer.update(.08,wakeCar)
  assert.equal(wakeAt(5003,1),0,'Returning traffic should not displace water while absent')
  wakeCar.rivals=[]
  for(const fps of [15,24,30,60,120,240]){
    wakeCar.speed=40;wakeCar.progress=4998
    wakeLayer.update(0,wakeCar)
    wakeCar.progress=5002
    wakeLayer.update(.1,wakeCar)
    const initial=wakeAt(5000)
    assert.ok(wakeAt(4999)<initial&&wakeAt(5001)>initial,'Water should begin to return before the wheel reaches the end of a frame')
    wakeCar.speed=0
    for(let step=1;step<=fps;step++)wakeLayer.update(.1+step/fps,wakeCar)
    assert.ok(Math.abs(wakeAt(5000)-initial*Math.exp(-2.4))<2,'Water displaced by a tyre should recover consistently at '+fps+' FPS')
  }
  wakeTexture.dispose()
  const hood=new THREE.MeshPhysicalMaterial({clearcoat:1}),hoodRig={finish:[hood]}
  vehicleFinish(hood)
  const hoodShader={vertexShader:'',fragmentShader:'',uniforms:{}}
  hood.onBeforeCompile(hoodShader)
  wetFinish([hoodRig],true)
  updateWetFinish(hoodRig,0,0,30)
  updateWetFinish(hoodRig,1,0,30,{left:1,right:0})
  assert.ok(hoodShader.uniforms.finishSpray.value[0]>.9&&hoodShader.uniforms.finishFlow.value[1]>0)
  wetFinish([hoodRig],false)
  assert.equal(hoodShader.uniforms.finishWet.value,0)
  hood.dispose()
  const paint=new THREE.MeshPhysicalMaterial(),glass=new THREE.MeshStandardMaterial()
  const root=new THREE.Group(),body=new THREE.Group(),rig={root,body,finish:[glass,paint]}
  root.add(body)
  const shell=new THREE.Mesh(new THREE.BoxGeometry(1.8,1,4),paint)
  const canopy=new THREE.Mesh(new THREE.SphereGeometry(.45,9,7),glass)
  canopy.position.set(.17,.63,.21);canopy.rotation.x=.39
  body.add(shell,canopy)
  const lamp=new THREE.BoxGeometry(.3,.08,.04).translate(.68,.64,1.99)
  const tail=new THREE.Mesh(lamp,new THREE.MeshBasicMaterial({color:0xff3611}))
  body.userData.stopLens=tail.material
  body.add(tail)
  const headlamp=new THREE.BoxGeometry(.3,.08,.04,2).translate(.68,.64,-1.99)
  body.add(new THREE.Mesh(headlamp,new THREE.MeshBasicMaterial({color:0xf3feff})))
  const underside=new THREE.BoxGeometry(1.6,.04,3.6).translate(0,.08,0).toNonIndexed()
  body.add(new THREE.Mesh(underside,new THREE.MeshStandardMaterial()))
  const pivot=new THREE.Group(),axle=new THREE.Group()
  root.add(pivot);pivot.add(axle)
  const mount=new THREE.Group(),tyre=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.23,24),glass)
  tyre.rotation.z=Math.PI/2;mount.add(tyre)
  axle.add(mount,new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,.19,24).rotateZ(Math.PI/2),glass))
  vehicleFinish(paint,glass)
  const shader={vertexShader:'',fragmentShader:'',uniforms:{}}
  paint.onBeforeCompile(shader)
  const wet=shader.uniforms.finishWet,camera=new THREE.PerspectiveCamera(),results=[]
  let frames=0
  const lightPass=rainReflections({render(){frames++}},[rig],{track:{length:3337,id:'MC'}},false)
  lightPass.render(null,null,0,1100,53)
  lightPass.render(null,null,1,1153,53)
  const forward=wet.flow.value.slice()
  assert.ok(forward[1]>0&&forward[2]>0)
  lightPass.render(null,null,1,1153,-53)
  assert.deepEqual(wet.flow.value,forward,'Pausing should preserve drop position')
  lightPass.render(null,null,2,1100,-53)
  assert.ok(Math.abs(wet.flow.value[1])<1e-6&&wet.flow.value[2]<0,'Reverse motion should move drops in the opposite direction')
  updateWetFinish(rig,0,0,0,null,null,{yaw:0})
  updateWetFinish(rig,1,0,0,null,null,{yaw:0})
  const drift=wet.crossflow.value[0]
  assert.ok(drift>0,'The rain should move rightward when facing north')
  assert.ok(wet.flow.value[1]>0,'When stationary facing north, prevailing southerly drift should move drops rearward')
  updateWetFinish(rig,2,0,0,null,null,{yaw:Math.PI})
  assert.ok(Math.abs(wet.crossflow.value[0])<1e-7,'Rotating the car should reverse the lateral drift')
  assert.ok(Math.abs(wet.flow.value[1])<1e-7,'Rotating the car should reverse the longitudinal drift')
  updateWetFinish(rig,2.1,1,0,null,null,{yaw:0})
  assert.equal(wet.crossflow.value[1],0,'A tunnel should cut off the external wind')
  assert.equal(wet.flow.value[2],0,'A tunnel should also shelter the roof from longitudinal wind')
  updateWetFinish(rig,2.2,1,0,null,null,{yaw:0,lat:5})
  assert.ok(wet.crossflow.value[1]<0,'Sideslip should still move droplets in a tunnel')
  root.rotation.set(.13,1.52,0,'YXZ')
  updateWetFinish(rig,2.3,1,0)
  assert.ok(Math.abs(wet.flow.value[2]-.53*Math.sin(.13)/2.8)<1e-6,'Climbing a grade should move drops toward the rear')
  root.rotation.set(0,1.52,.21,'YXZ')
  const fall=wet.flow.value[0]
  updateWetFinish(rig,2.4,1,0)
  assert.ok(Math.abs(wet.crossflow.value[1]+.53*Math.sin(.21)/2.8)<1e-6,'Road banking should pull drops downhill')
  assert.ok(Math.abs(wet.flow.value[0]-fall+(wet.crossflow.value[2]-.53*Math.cos(.13)/2.8)*.14)<1e-6,'The droplet shape should follow its downward motion')
  body.rotation.z=-.21
  updateWetFinish(rig,2.5,1,0)
  assert.ok(Math.abs(wet.crossflow.value[1])<1e-6,'Suspension roll should counteract road banking')
  root.quaternion.identity();body.quaternion.identity()
  updateWetFinish(rig,2.6,1,0,null,null,{accel:-9.81,lateral:9.81})
  assert.ok(Math.abs(wet.flow.value[2]+.53/2.8)<1e-6,'Braking should move water forward')
  assert.ok(Math.abs(wet.crossflow.value[1]+.53/2.8)<1e-6,'Cornering should push water toward the outside of a turn')
  updateWetFinish(rig,2.7,1,0,null,null,{accel:1000,lateral:-1000})
  assert.ok(Math.hypot(wet.crossflow.value[1],wet.flow.value[2])<.55,'An impact should not produce an unbounded water velocity')
  updateWetFinish(rig,2,0,42)
  assert.equal(frames,4)
  updateWetFinish(rig,2.5,0,42,{left:1,right:.02})
  const wash=wet.spray.value.slice()
  assert.ok(wash[0]>.9&&wash[1]<.03)
  updateWetFinish(rig,2.5,0,42,{left:0,right:1})
  assert.deepEqual(wet.spray.value,wash,'Pausing should freeze the spray pattern')
  updateWetFinish(rig,3.5,0,42)
  assert.ok(wet.spray.value[0]>.2&&wet.spray.value[0]<.5,'Passing spray should fade gradually')
  updateWetFinish(rig,0,0)
  assert.ok(wet.spray.value.every(value=>value===0),'Restart should remove old spray')
  lightPass.dispose()
  assert.equal(wet.value,0)
  assert.ok(wet.flow.value.every(value=>value===0))
  let now=0,faces=0
  const renderer={domElement:new EventTarget(),shadowMap:{},xr:{enabled:false},coordinateSystem:THREE.WebGLCoordinateSystem,
    getPixelRatio:()=>2,extensions:{has:()=>false},getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},render(){faces++}}
  const scene=new THREE.Scene(),probe=paintProbe(renderer,rig,2)
  function vectors(value){
    if(Array.isArray(value))return value.reduce((sum,item)=>sum+vectors(item),0)
    if(value?.isMatrix4)return 4
    if(value?.constructor===Object)return vectors(Object.values(value))
    return 1
  }
  let uniformBudget=0
  const tunnelRenderer={...renderer,getDrawingBufferSize:size=>size.set(800,400),render(view){
    if(view===scene)return
    const {defines,uniforms}=view.children[0].material
    assert.equal(defines.VEHICLE_COUNT,6)
    assert.equal(defines.MONACO_TUNNEL,1)
    uniformBudget=vectors(Object.values(uniforms).map(entry=>entry.value))
  }}
  const tunnel=rainReflections(tunnelRenderer,Array(6).fill(rig),route(tracks.find(track=>track.id==='MC')))
  tunnel.render(scene,camera,0,1695,0)
  tunnel.dispose()
  assert.ok(uniformBudget>0&&uniformBudget<=222,'WebGL2 fragment uniform budget exceeded')
  let lens
  const perspective=new THREE.PerspectiveCamera(42,1.8,.06,2600)
  perspective.setViewOffset(1920,1080,253,112,1024,768)
  const orthographic=new THREE.OrthographicCamera(-3,4,2,-3,.05,340)
  const projectionPass=rainReflections({...tunnelRenderer,render(view){
    if(view===scene)return
    const {inverseScreen,inverseDepth}=view.children[0].material.uniforms
    const screen=inverseScreen.value,depth=inverseDepth.value
    for(const sample of [[.35,-.41,-.9],[-.6,.25,.95],[.4,.67,.9995]]){
      const [east,up,range]=sample
      const expected=new THREE.Vector3(...sample).applyMatrix4(lens.projectionMatrixInverse)
      const actual=new THREE.Vector3(screen.x*east+screen.z,screen.y*up+screen.w,depth.x*range+depth.z).divideScalar(depth.y*range+depth.w)
      assert.ok(actual.distanceTo(expected)<1e-8,'Compressed camera parameters should preserve off-axis depth')
    }
  }})
  for(lens of [perspective,orthographic])projectionPass.render(scene,lens,0)
  projectionPass.dispose()
  assert.equal(wet.value,0,'Wet finish retained after all six vehicle references were released')
  const course=route(tracks.find(track=>track.id==='GB'))
  let highPoints=0
  const profile=rainReflections({...tunnelRenderer,render(view){
    if(view===scene)return
    const {defines,uniforms}=view.children[0].material
    const count=defines.WALL_COUNT,start=Math.round(uniforms.wallFrame.value.x/course.step)
    const sections=uniforms.wallSegments.value
    for(const side of [-1,1])for(let slot=0;slot<count;slot++){
      const offset=slot+(side<0?0:count+1)
      const first=sections[offset],next=sections[offset+1],middle=course.get(start+2*slot+1)
      const expected=middle.y-side*(Math.min(middle.width,course.track.width)+5.52)*middle.bank
      assert.ok(Math.abs((first.y+next.y)*.5+first.w-expected)<1e-7,'Banked wall midpoint should match the road profile')
      const position=slot+(side<0?0:count)
      const code=Math.fround(uniforms.wallBends.value[position>>2].getComponent(position%4))
      const east=(first.x+next.x)*.5+(code%4096-2048)/1024
      const south=(first.z+next.z)*.5+(Math.floor(code/4096)-2048)/1024
      const span=(middle.width+5.52)*side
      assert.ok(Math.hypot(east-middle.x-middle.rx*span,south-middle.z-middle.rz*span)<.0007,'Curved wall midpoint should match the track')
      if(first.w>.012)highPoints++
    }
  }},[],course)
  const survey=new THREE.PerspectiveCamera()
  for(let station=0;station<course.count;station+=16){
    survey.position.copy(course.get(station))
    profile.render(scene,survey,0)
  }
  profile.dispose()
  assert.ok(highPoints>0,'Expected banked crests along the test circuit')
  let reads=0,station=0
  const bridge=route(tracks.find(track=>track.id==='JP'))
  const aligned=rainReflections({...tunnelRenderer,render(view){
    if(view===scene)return
    const {defines,uniforms}=view.children[0].material
    const expected=THREE.MathUtils.euclideanModulo(Math.round(station/bridge.step),bridge.count)
    assert.equal(uniforms.wallFrame.value.x,(expected-expected%2-defines.WALL_COUNT)*bridge.step,'Wall samples must follow the active lap and road deck')
    if(Math.abs(expected*bridge.step-2610)<4){
      const upper=bridge.get(Math.round(4691/bridge.step))
      assert.equal(uniforms.wallFrame.value.z,upper.y,'Suzuka deck should use upper road height')
      assert.equal(uniforms.wallFrame.value.w,28)
      assert.deepEqual(uniforms.rainExit.value.toArray(),[upper.x,upper.z,upper.grade,upper.width+5.83])
      const plane=uniforms.rainEntrance.value
      assert.ok(Math.hypot(plane.z+upper.rx,plane.w+upper.rz)<1e-6,'Suzuka crossing should follow the upper road normal')
    }else assert.equal(uniforms.wallFrame.value.w,0,'A distant overpass should stop occluding the wet road')
  }},[],{...bridge,get(index){reads++;return bridge.get(index)}})
  for(const position of [2609,2610,-45,bridge.track.length+24,bridge.track.length*3+2609]){
    station=position
    reads=0
    aligned.render(scene,survey,0,station)
    assert.ok(reads<=38,'Known progress should not search other track sections')
  }
  assert.equal(reads,35,'The bridge should refresh both walls and shelter planes')
  aligned.dispose()
  const monza=route(tracks.find(track=>track.id==='IT'))
  const crossing=monza.get(Math.round(3027/monza.step))
  const skewed=rainReflections({...tunnelRenderer,render(view){
    if(view===scene)return
    const {rainEntrance,rainExit,wallFrame}=view.children[0].material.uniforms
    const entrance=rainEntrance.value,exit=rainExit.value
    assert.equal(wallFrame.value.z,crossing.y+6.135,'Monza bridge reflection should meet its supporting ribs')
    const span=(exit.x-entrance.x)*entrance.z+(exit.y-entrance.y)*entrance.w
    assert.ok(Math.abs(span-15)<1e-6,'Bridge planes should preserve the true deck width')
    assert.ok(Math.abs(entrance.z*crossing.rx+entrance.w*crossing.rz+Math.sin(.19))<1e-6,'Rain rings should follow the bridge angle')
  }},[],monza)
  skewed.render(scene,survey,0,3027)
  skewed.dispose()
  const laguna=route(tracks.find(track=>track.id==='US9'))
  for(const [turn,side] of [[8,1],['8A',-1],[11,1]]){
    const station=laguna.track.landmarks.find(bend=>bend.turn===turn).distance
    let widest=0
    const walls=rainReflections({...tunnelRenderer,render(view){
      if(view===scene)return
      const {uniforms,defines}=view.children[0].material
      const count=defines.WALL_COUNT,start=Math.round(uniforms.wallFrame.value.x/laguna.step)
      for(let slot=0;slot<=count;slot++){
        const point=laguna.get(start+2*slot),wall=uniforms.wallSegments.value[slot+(side<0?0:count+1)]
        const inset=side<0?point.railInsetLeft:point.railInsetRight
        const span=side*(point.width+5.52-inset)
        widest=Math.max(widest,-inset)
        assert.ok(Math.hypot(wall.x-point.x-span*point.rx,wall.z-point.z-span*point.rz)<1e-6,'Laguna Seca runoff width at '+turn)
        assert.ok(Math.abs(wall.y-point.y+point.bank*span)<1e-6,'Laguna Seca runoff slope at '+turn)
      }
    }},[],laguna)
    walls.render(scene,survey,0,station)
    walls.dispose()
    assert.ok(widest>4,'Expected a gravel bed at turn '+turn)
  }
  for(const share of [0,.01,.5,1]){
    const wheel={arm:1,offset:.7,gravelShare:share}
    assert.equal(gravelContact(laguna,{curve:share?0:-.1},800,10,wheel,0,1),share>0)
  }
  const interpolate=(distance,key)=>{
    const sample=distance/laguna.step,index=Math.floor(sample)
    return THREE.MathUtils.lerp(laguna.get(index)[key],laguna.get(index+1)[key],sample-index)
  }
  for(const [location,left,right,turn,depth] of [
    [27.9,19.8,15.6,0,3.92],[932.9,21,20,.01,3.16],[1412.1,20.1,21.3,.007,3.42],
    [1842.2,19.4,16.3,.145,8.74],[2609.2,23.8,22.6,-.013,5.42]
  ]){
    const paddock=location<100,start=laguna.get(0)
    const heading=paddock?start.yaw:Math.atan2(interpolate(location,'rz'),interpolate(location,'rx'))-turn
    const east=Math.sin(heading),south=-Math.cos(heading)
    const centerX=paddock?start.x+location*start.rz:interpolate(location,'x')
    const centerZ=paddock?start.z-location*start.rx:interpolate(location,'z')
    const underside=paddock?(interpolate(location-2,'y')+interpolate(location+2,'y'))*.5+6.7525:interpolate(location,'y')+6.54
    let checked=0
    const crossing=rainReflections({...tunnelRenderer,render(view){
      if(view===scene)return
      const {rainEntrance,rainExit,wallFrame}=view.children[0].material.uniforms
      assert.ok(Math.abs(wallFrame.value.z-underside)<1e-6,'Laguna Seca bridge height at '+location)
      assert.equal(wallFrame.value.w,(left+right)*.5)
      for(const [plane,along] of [[rainEntrance.value,-depth*.5],[rainExit.value,depth*.5]]){
        const deltaX=plane.x-centerX,deltaZ=plane.y-centerZ
        assert.ok(Math.abs(deltaX*east+deltaZ*south-along)<1e-6,'Laguna Seca deck depth at '+location)
        assert.ok(Math.abs(deltaZ*east-deltaX*south-(right-left)*.5)<1e-6,'Laguna Seca deck offset at '+location)
        assert.ok(Math.hypot(plane.z-east,plane.w-south)<1e-6,'Laguna Seca bridge rotation at '+location)
      }
      checked++
    }},[],laguna)
    crossing.render(scene,survey,0,location)
    crossing.render(scene,survey,0,paddock?-3:location+laguna.track.length+6)
    crossing.dispose()
    assert.equal(checked,2)
  }
  const glen=tracks.find(track=>track.id==='US5')
  for(const [code,at,depth,turn,level,half,across=0] of [
    ['FR',759,6,0,-3.5,null],['CA',1740,14.9,0,6.305,47],['AE',4340,13.4,0,8.315,null],
    ['SG',null,34.63,-.159,17.59,126],['US2',null,41.2,.23,7.2,80.5],
    ['US5',glen.glenBridge,3.6,0,6.64,28.05,1.85],['US5',glen.landmarks[0].exit+49,7.35,0,6.028,glen.width+12.2],
    ['CN',-9.5,23.91,0,16.58,null],['CN',10.5,23.91,0,16.58,null]
  ]){
    const track=tracks.find(candidate=>candidate.id===code),profile=route(track)
    const bay=Math.round(12/profile.step)*profile.step
    const location=code==='SG'?track.landmarks[0].entry-68:code==='US2'?track.landmarks[11].distance:code==='CN'?at*bay:at
    const site=profile.get(code==='CN'?0:Math.round(location/profile.step))
    const east=Math.sin(site.yaw-turn),south=-Math.cos(site.yaw-turn)
    const advance=code==='CN'?location:0
    const base=code==='CN'?(profile.get(Math.round((location-bay)/profile.step)).y+profile.get(Math.round((location+bay)/profile.step)).y)*.5:site.y
    const width=half??(code==='CN'?track.width+29.42:site.width+(code==='FR'?6.86:11.22))
    let checked=false
    const crossing=rainReflections({...tunnelRenderer,render(view){
      if(view===scene)return
      const {rainEntrance,rainExit,wallFrame}=view.children[0].material.uniforms
      const near=rainEntrance.value,far=rainExit.value
      assert.ok(Math.abs(wallFrame.value.z-base-level)<1e-6,code+' overhead deck should use model elevation')
      assert.ok(Math.abs(wallFrame.value.w-width)<1e-6,code+' overhead deck should use model width')
      for(const [plane,offset] of [[near,advance-depth*.5],[far,advance+depth*.5]]){
        assert.ok(Math.hypot(plane.x-site.x-offset*east+across*south,plane.y-site.z-offset*south-across*east)<1e-6,code+' deck edge should meet its model')
        assert.ok(Math.hypot(plane.z-east,plane.w-south)<1e-6,code+' deck edge should follow its crossing angle')
      }
      checked=true
    }},[],profile)
    crossing.render(scene,survey,0,location)
    crossing.dispose()
    assert.ok(checked,code+' bridge was not rendered')
  }
  Object.defineProperty(performance,'now',{value:()=>now,configurable:true})
  try{
    probe.update(scene,false,{clock:0})
    paint.onBeforeCompile(shader)
    now=400;root.position.x=9
    probe.update(scene,false,{clock:.4})
    now=450;root.position.x=10
    probe.update(scene,false,{clock:.45})
    const fraction=shader.uniforms.probeMix.value
    assert.ok(fraction>0&&fraction<1,'Expected a partial reflection blend')
    const originalRender=renderer.render
    let shared
    renderer.getDrawingBufferSize=size=>size.set(800,400)
    renderer.render=view=>{if(view!==scene)shared=view.children[0].material.uniforms}
    const roadPass=rainReflections(renderer,[rig])
    roadPass.render(scene,camera,.45)
    assert.equal(shared.localAfter.value,shader.uniforms.probeAfter.value,'Wet road should reuse paint capture')
    assert.equal(shared.localBefore.value,shader.uniforms.probeBefore.value,'Wet road should reuse previous paint capture')
    assert.equal(shared.currentEye.value.x,9,'Correction should start at the capture position, not the live vehicle')
    assert.equal(shared.priorEye.value.x,0)
    assert.equal(shared.currentEye.value.w,fraction)
    assert.equal(shared.priorEye.value.w,1-fraction)
    roadPass.render(scene,camera,.46)
    assert.equal(shared.currentEye.value.w,0,'Inactive exterior camera must not retain a stale capture')
    assert.equal(shared.localAfter.value,null)
    roadPass.dispose()
    renderer.render=originalRender
    now=4500
    probe.update(scene,false,{clock:.45})
    assert.equal(shader.uniforms.probeMix.value,fraction,'Frozen frames should hold the same reflection blend')
    assert.equal(faces,12,'Paused frame triggered another environment capture')
    now=5000
    probe.update(scene,true,{clock:.45,speed:100})
    now=5320;root.position.x+=32
    probe.update(scene,false,{clock:.77,speed:100})
    assert.equal(shader.uniforms.probeMix.value,0,'Continuous 360 km/h motion should retain a brief transition')
    now=5340;root.position.x+=2
    probe.update(scene,false,{clock:.79,speed:100})
    assert.ok(shader.uniforms.probeMix.value>0&&shader.uniforms.probeMix.value<1)
    now=5660;root.position.x+=32
    probe.update(scene,false,{clock:1.11,speed:0})
    assert.equal(shader.uniforms.probeMix.value,1,'Repositioned vehicles should reset the probe immediately')
    const rival={road:{x:root.position.x,y:0,z:-10,rx:1,rz:0,bank:0},side:2.6}
    const frames=[]
    for(let elapsed=0;elapsed<=1700;elapsed+=20){
      const before=faces
      now=6000+elapsed
      rival.road.z=-10+elapsed*.015
      probe.update(scene,!elapsed,{clock:2+elapsed*.001,rivals:[rival]})
      if(faces>before)frames.push(elapsed)
    }
    assert.deepEqual(frames,[0,240,480,720,960,1200],'A passing opponent should refresh the reflection during approach and departure')
    const before=faces
    rival.road.z=2.3
    now=7900
    probe.update(scene,true,{clock:3.9,rivals:[rival]})
    for(let elapsed=0;elapsed<=1000;elapsed+=20){
      now=7900+elapsed
      root.position.z=elapsed*.005
      rival.road.z=2.3+elapsed*.005
      probe.update(scene,false,{clock:3.9+elapsed*.001,rivals:[rival]})
    }
    root.position.z=0
    assert.equal(faces-before,6,'Matching vehicle speeds should not trigger extra captures')
    const draw=renderer.render
    now=9350
    renderer.render=()=>{throw Error('probe interrupted')}
    assert.throws(()=>probe.update(scene,true,{clock:5.35}),/probe interrupted/)
    renderer.render=draw
    now+=10
    probe.update(scene,false,{clock:5.35})
    assert.equal(faces-before,12,'Failed capture should retry even with a frozen simulation')
    const beforeRestore=faces
    renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
    probe.update(scene,false,{clock:5.35})
    assert.equal(faces-beforeRestore,6,'The restored graphics context needs a fresh capture even while paused')
    assert.equal(shader.uniforms.probeMix.value,1,'The restored context must not use an old texture for blending')
    probe.update(scene,false,{clock:5.35})
    assert.equal(faces-beforeRestore,6,'The restored capture should be reused until simulation resumes')
    function lightFrames(longitudinal,yaw,heading,impact=null,type='G',rotation=0,wetTyre=false,damage=true){
      const frames=[]
      const start=now+1000
      const other={side:0,heading,wheels:[{wetTyre}],road:{x:root.position.x+longitudinal*Math.sin(yaw),y:0,z:-longitudinal*Math.cos(yaw),rx:Math.cos(yaw),rz:Math.sin(yaw),bank:0,yaw}}
      for(let elapsed=0;elapsed<=1200;elapsed+=20){
        const count=faces
        now=start+elapsed
        const active=elapsed>=200&&elapsed<760
        other.braking=!impact&&!rotation&&active
        other.heading=heading+(active?rotation:0)
        other.damage=impact&&(active||damage==='toggle')?impact:null
        const settings={damage:damage==='toggle'?!active:damage}
        probe.update(scene,!elapsed,{clock:elapsed*.001,rivals:[other],car:{type,length:4.4},settings})
        if(faces>count)frames.push(elapsed)
      }
      return frames
    }
    assert.deepEqual(lightFrames(6,0,0),[0,240,760],'Following at a constant gap should capture brake onset and release')
    assert.deepEqual(lightFrames(6,Math.PI/2,.13),[0,240,760],'Brake reflections should follow the road heading')
    assert.deepEqual(lightFrames(-6,0,0),[0],'A trailing car should not trigger captures for its brake lights')
    assert.deepEqual(lightFrames(6,0,Math.PI),[0],'A car facing the player should not trigger captures for its brake lights')
    assert.deepEqual(lightFrames(10,0,0),[0],'Distant brake lights should use the regular capture rate')
    const leftRear={total:.9,left:.9,rear:.8},rightFront={total:.9,right:.9,front:.8}
    assert.deepEqual(lightFrames(6,0,0,leftRear),[0,240,760],'Visible tail light damage and repair should update the probe')
    assert.deepEqual(lightFrames(6,0,0,leftRear,'G',0,false,false),[0],'Disabled damage should not change the reflected lamp power')
    assert.deepEqual(lightFrames(6,0,0,leftRear,'G',0,false,'toggle'),[0,240,760],'Disabling and restoring an existing lamp impact should refresh the probe')
    assert.deepEqual(lightFrames(-6,0,0,rightFront),[0,240,760],'A following car losing a headlight should update the probe')
    assert.deepEqual(lightFrames(6,0,Math.PI,rightFront),[0,240,760],'Head-on damage should follow the opponent heading')
    assert.deepEqual(lightFrames(6,0,0,rightFront),[0],'Hidden front damage should wait for regular capture')
    assert.deepEqual(lightFrames(-6,0,0,leftRear),[0],'Hidden rear damage should wait for regular capture')
    assert.deepEqual(lightFrames(6,0,0,leftRear,'F'),[0],'Formula cars should skip road-car lens damage')
    assert.deepEqual(lightFrames(6,0,0,null,'F'),[0],'Formula braking alone does not light the rain lamp')
    assert.deepEqual(lightFrames(6,0,0,null,'F',0,true),[0,240,500,740,1000],'Formula rain lights should flash in the paint reflection')
    assert.deepEqual(lightFrames(-6,0,0,null,'F',0,true),[0],'Trailing rain lamps should wait for regular capture')
    assert.deepEqual(lightFrames(6,0,0,{total:.6,rear:.6,left:.2}),[0],'Small changes in lens power should wait for regular capture')
    assert.deepEqual(lightFrames(6,0,0,null,'G',.25),[0,240,760],'A nearby rotating opponent should refresh even at a fixed distance')
    assert.deepEqual(lightFrames(6,0,0,null,'G',.08),[0],'Minor heading corrections should wait for regular capture')
    assert.deepEqual(lightFrames(6,0,Math.PI,null,'G',-2*Math.PI),[0],'Wrapping yaw should not trigger another capture')
    assert.deepEqual(lightFrames(10,0,0,null,'G',.51),[0],'Distant opponents should wait for regular capture')
    const nearby={side:2.6,road:{x:root.position.x,y:0,z:0,rx:1,rz:0,bank:0}}
    const crossing={side:-2.6,road:{...nearby.road,y:5}}
    const opposite={side:-2.6,road:{...nearby.road}}
    now+=1000
    probe.update(scene,true,{clock:now*.001,rivals:[nearby,opposite,crossing]})
    const startFaces=faces
    crossing.road.z=3.5
    for(const rivals of [[crossing,opposite,nearby],[nearby,opposite],[opposite,nearby]]){
      now+=260
      probe.update(scene,false,{clock:now*.001,rivals})
    }
    assert.equal(faces,startFaces,'Moving or removing upper-deck traffic and reordering rivals should not cause extra captures')
    now+=260
    probe.update(scene,false,{clock:now*.001,rivals:[nearby]})
    assert.equal(faces,startFaces+6,'Removing a nearby opponent should invalidate its reflection')
    nearby.road.y=1.7
    probe.update(scene,true,{clock:now*.001,rivals:[nearby]})
    const initial=faces
    for(const elevation of [2.3,2.6,1.7]){
      now+=260
      nearby.road.y=elevation
      probe.update(scene,false,{clock:now*.001,rivals:[nearby]})
    }
    assert.equal(faces,initial+12,'Crossing the same-deck boundary should refresh once per transition')
    const road={rx:Math.cos(.81),rz:Math.sin(.81),grade:.14,bank:-.1}
    const span=Math.sqrt(1-road.grade**2)
    const across=new THREE.Vector3(road.rx,-road.bank,road.rz)
    const uphill=new THREE.Vector3(span*road.rz,road.grade,-span*road.rx)
    for(const slip of [0,.35,Math.PI/2,Math.PI]){
      root.rotation.set(road.grade,-.81-slip,-road.bank,'YXZ')
      probe.update(scene,true,{road})
      const normal=shader.uniforms.roadNormal.value
      assert.ok(Math.abs(normal.dot(across))<1e-12&&Math.abs(normal.dot(uphill))<1e-12,'Road probe normal should not follow a sideways car')
    }
    root.quaternion.identity()
    const banked={...road,yaw:.81,x:root.position.x,y:0,z:0,bank:.60}
    const car={type:'G',width:1.9,length:4.4,height:1.31}
    const tilted={side:3.1,road:banked,heading:.3}
    const sim={road:banked,rivals:[tilted],car,clock:1}
    probe.update(scene,true,sim)
    const pose=shader.uniforms.trafficAfter.value[0],normal=shader.uniforms.roadNormal.value
    const origin=new THREE.Vector3(banked.rx,-banked.bank,banked.rz).multiplyScalar(tilted.side)
    origin.y+=.008
    assert.ok(new THREE.Vector3(0,1,0).applyQuaternion(pose.captured).distanceTo(normal)<1e-9,'Opponent orientation should follow its bank even when sliding')
    assert.ok(pose.origin.distanceTo(origin.addScaledVector(normal,.51*car.height))<1e-9,'Traffic ellipsoid must be centered on the banked body')
    const point=new THREE.Vector3(.9,.31,1.06),saved=point.clone().applyQuaternion(pose.captured)
    const captured=pose.samplePosition.clone()
    tilted.pitch=.061;tilted.roll=-.024;tilted.heave=-.03;tilted.heading=.39
    now+=20;sim.clock+=.02
    probe.update(scene,false,sim)
    assert.ok(saved.applyQuaternion(pose.localFrame).distanceTo(point)>.05,'Body movement should update the opponent frame before the next capture')
    assert.ok(Math.abs(pose.localFrame.lengthSq()-1)<1e-9,'Banked traffic should rotate without stretching its bounds')
    assert.equal(captured.distanceTo(pose.samplePosition),0,'The prior capture position must stay fixed during motion')
    const daytona={track:{id:'US7',length:4023}}
    probe.update(scene,true,{road:{...road,width:7.5},side:0,path:daytona})
    assert.ok(Math.abs(shader.uniforms.barrierFrame.value.w-12.945)<1e-6,'Daytona wall face should follow its banking inset')
    assert.deepEqual(shader.uniforms.barrierLimits.value.toArray(),[.921,1.244,4.54,0])
    assert.deepEqual(shader.uniforms.fenceCoverage.value.toArray(),[0,1])
    for(const [progress,left,right] of [[2500,1,1],[2510,1,0],[2600,0,0],[2655,1,1]]){
      probe.update(scene,true,{road,side:0,path:bridge,progress})
      assert.deepEqual(shader.uniforms.fenceCoverage.value.toArray(),[left,right])
    }
    for(const [turn,channel] of [[8,'y'],['8A','x'],[11,'y']]){
      const apex=Math.round(laguna.track.landmarks.find(mark=>mark.turn===turn).distance/laguna.step)
      let opening=0,closing=0
      for(let index=apex-12;index<apex+12;index++){
        const row=laguna.get(index),progress=index*laguna.step
        let prior
        for(const lap of [-1,0,1]){
          probe.update(scene,true,{road:row,side:0,path:laguna,progress:progress+lap*laguna.track.length})
          const gradient=shader.uniforms.wallTaper.value[channel]
          if(prior!=null)assert.ok(Math.abs(prior-gradient)<1e-9,'A lap change shifted the reflected wall')
          prior=gradient
          opening=Math.max(opening,gradient);closing=Math.min(closing,gradient)
        }
      }
      assert.ok(opening>.02&&closing<-.02,'Laguna Seca turn '+turn+' should reflect both tapered edges of the gravel bed')
    }
    const fitResults=[]
    for(const code of ['US9','US5','JP','DE2','US7']){
      const profile=route(tracks.find(track=>track.id===code))
      let count=0,flat=0,curved=0,peak=0
      for(let index=0;index<profile.count;index+=11)for(const side of [-3,0,3]){
        const row=profile.get(index)
        probe.update(scene,true,{road:row,side,path:profile,progress:index*profile.step})
        const {roadNormal,pavementShape}=shader.uniforms
        const shape=pavementShape.value,normal=roadNormal.value
        for(const delta of [-1,1]){
          const sample=profile.get(index+delta)
          const east=sample.x-row.x+side*(sample.rx-row.rx),south=sample.z-row.z+side*(sample.rz-row.rz)
          const rise=sample.y-row.y-side*(sample.bank-row.bank)
          const along=east*row.rz-south*row.rx,across=east*row.rx+south*row.rz
          const residual=normal.x*east+normal.y*rise+normal.z*south
          const error=Math.abs(residual-along*(shape.x*along+shape.y*across+shape.z))
          flat+=Math.abs(residual);curved+=error;count++;peak=Math.max(peak,error)
        }
      }
      fitResults.push({code,count,planeMM:flat*1000/count,curveMM:curved*1000/count,peakMM:peak*1000})
      assert.ok(curved<flat,code+' local road fit should improve adjacent row height')
    }
    console.table(fitResults)
    const overhead={track:{id:'US9',length:3600},step:3,get:index=>({x:0,y:0,z:27.9-index*3,rx:1,rz:0,yaw:0})}
    for(const side of [0,45]){
      const frames=[]
      root.position.x=side
      now+=1000
      for(let elapsed=0;elapsed<=525;elapsed+=25){
        root.position.z=21-.09*elapsed
        const before=faces
        probe.update(scene,!elapsed,{path:overhead,progress:27.9-root.position.z,clock:now*.001,speed:90})
        if(faces>before)frames.push(elapsed)
        if(side===0&&elapsed===225)assert.equal(shader.uniforms.probeMix.value,1,'Approach blend should finish before the bridge passes overhead')
        now+=25
      }
      assert.deepEqual(frames,side?[0,325]:[0,150,300],'Higher capture frequency should only apply while passing under the deck')
    }
    root.position.z=0
  }finally{
    delete performance.now
    probe.dispose();root.position.x=0
  }
  const damage=deformation(body,cars[33]),compile=paint.onBeforeCompile,cacheKey=paint.customProgramCacheKey
  const targets=new Set()
  renderer.setRenderTarget=target=>{
    if(!target||targets.has(target))return
    targets.add(target)
    target.addEventListener('dispose',()=>targets.delete(target))
  }
  for(let cycle=0;cycle<12;cycle++){
    renderer.getPixelRatio=()=>2
    const capture=paintProbe(renderer,rig,2)
    capture.update(scene,true)
    damage.dent({total:.7,rear:.7})
    capture.update(scene,true)
    renderer.getPixelRatio=()=>.8
    capture.update(scene)
    damage.restore()
    capture.dispose()
    assert.equal(targets.size,0,'Capture targets survived disposal')
    assert.equal(paint.onBeforeCompile,compile,'Released probe callback survived repair')
    assert.equal(paint.customProgramCacheKey,cacheKey,'Released probe cache key survived repair')
  }
  const reflected=reflectionHulls([rig]),rightLamp=reflected.uniforms.vehicleHulls.value[0].lamps[2]
  function checkBounds(){
    const shape=reflected.uniforms.vehicleHulls.value[0]
    const box=new THREE.Box3(),sum=new THREE.Box3(),difference=new THREE.Box3()
    let hood=-Infinity,deck=-Infinity,port=-Infinity,starboard=-Infinity
    const point=new THREE.Vector3(),projection=new THREE.Vector3()
    for(const mesh of [shell,canopy]){
      const vertices=mesh.geometry.attributes.position
      mesh.updateMatrix()
      for(let index=0;index<vertices.count;index++){
        point.fromBufferAttribute(vertices,index).applyMatrix4(mesh.matrix)
        const {x:east,y:height,z:south}=point
        hood=Math.max(hood,height-.26*south);deck=Math.max(deck,height+.17*south)
        port=Math.max(port,height-.3*east);starboard=Math.max(starboard,height+.3*east)
        box.expandByPoint(point)
        sum.expandByPoint(projection.set(height+south,south+east,east+height))
        difference.expandByPoint(projection.set(height-south,south-east,east-height))
      }
    }
    for(const [bounds,low,high] of [[box,shape.low,shape.high],[sum,shape.sumLow,shape.sumHigh],[difference,shape.diffLow,shape.diffHigh]]){
      assert.ok(bounds.min.equals(low)&&bounds.max.equals(high),'Cached reflection hull should match vertex projections')
    }
    assert.equal(shape.diffHigh.w,hood)
    assert.equal(shape.sumHigh.w,deck)
    assert.equal(shape.diffLow.w,port)
    assert.equal(shape.sumLow.w,starboard)
  }
  checkBounds()
  shell.geometry.translate(.13,0,-.09)
  reflected.update(camera,0)
  const wheel=reflected.uniforms.vehicleHulls.value[0]
  assert.ok(Math.abs(wheel.hubs[0].w-.31)<1e-6&&Math.abs(wheel.axes[0].w-.115)<1e-6,'Nested tyre geometry should enclose the rim')
  checkBounds()
  canopy.geometry.translate(-.1,.04,0)
  reflected.update(camera,.1)
  checkBounds()
  const start=rightLamp.z
  lamp.translate(0,0,-.12)
  reflected.update(camera,1)
  assert.ok(Math.abs(rightLamp.z-start+.12)<1e-6,'Independent rear lamp damage should change its reflected position')
  lamp.translate(0,0,.12)
  reflected.update(camera,2)
  assert.ok(Math.abs(rightLamp.z-start)<1e-6,'Repair should restore the reflected lamp')
  const tailPower=()=>{
    reflected.update(camera,2)
    return [wheel.color.w,wheel.lampHeight.w]
  }
  const secondCamera=reflectionHulls([rig])
  secondCamera.update(camera,2)
  tail.visible=false
  assert.deepEqual(tailPower(),[0,0],'Hidden tail lamps should not cast red reflections')
  assert.equal(secondCamera.uniforms.vehicleHulls.value[0].lampHeight.w,1,'An independent camera should retain its own lamp power')
  tail.visible=true;tail.material.visible=false
  assert.deepEqual(tailPower(),[0,0],'Invisible tail lamp material should not glow')
  tail.material.visible=true
  for(const left of [0,1]){
    const impact={total:1,rear:.69,front:.69,left,right:1-left}
    damage.dent(impact)
    assert.deepEqual(tailPower(),[-1,1].map(side=>lampPower(impact,side)),'Reflected lens power should match the damaged side')
    const packed=Math.fround(wheel.headHeight.z)
    const beams=[packed%4096,Math.floor(packed/4096)]
    assert.deepEqual(beams,[-1,1].map(side=>Math.round(lampPower(impact,side,true)*4095)),'Head lamp strength should match front damage')
    damage.restore()
    assert.deepEqual(tailPower(),[1,1],'Repair should restore reflected lens power')
    assert.equal(wheel.headHeight.z,16777215,'Repair should restore both front lamps')
  }
  const front=reflected.uniforms.vehicleHulls.value[0].headlamps
  assert.equal(front[0].w,0,'Absent headlamp should stay dark')
  const normal=front[1].z
  headlamp.translate(0,0,.13)
  reflected.update(camera,2)
  assert.ok(Math.abs(front[1].z-normal-.13)<1e-6,'Front light deformation should move its reflection')
  headlamp.translate(0,0,-.13)
  reflected.update(camera,2)
  assert.ok(Math.abs(front[1].z-normal)<1e-6,'Front light repair should restore its reflection')
  const lensVertices=headlamp.attributes.position
  for(let index=0;index<lensVertices.count;index++)if(lensVertices.getX(index)>.7)lensVertices.setZ(index,lensVertices.getZ(index)+.125)
  lensVertices.needsUpdate=true
  reflected.update(camera,2)
  const lensCode=Math.fround(front[1].w)
  assert.equal(Math.floor(lensCode/262144),25,'A swept lamp should recede by 125 mm at the outer end')
  assert.equal(Math.floor(lensCode/4096)%64,0,'The inner edge should stay at the lens face')
  assert.ok(Math.abs(lensCode%4096/2048-.15)<.000245,'Lens packing should retain the correct span')
  for(let index=0;index<lensVertices.count;index++)if(lensVertices.getX(index)<.6)lensVertices.setZ(index,lensVertices.getZ(index)+.045)
  lensVertices.needsUpdate=true
  reflected.update(camera,2)
  const curved=Math.fround(front[1].w)
  assert.ok(curved%4096>=2048,'The center of a bowed lens should split the two reflecting planes')
  assert.equal(Math.floor(curved/4096)%64,9,'The inner edge should now be recessed by 45 mm')
  const tray=reflected.uniforms.vehicleHulls.value[0].floorBox
  const pristine=tray.clone(),points=underside.attributes.position,original=points.array.slice()
  for(let index=0;index<points.count;index++)if(points.getZ(index)>0)points.setZ(index,points.getZ(index)-.16)
  points.needsUpdate=true
  reflected.update(camera,3)
  assert.ok(Math.abs(tray.z+.08)<1e-6&&Math.abs(tray.y-1.72)<1e-6,'Rear damage should shorten and shift the reflected floor')
  points.array.set(original);points.needsUpdate=true
  reflected.update(camera,4)
  assert.ok(tray.equals(pristine),'Repair should restore the reflected floor')
  const windshield=new THREE.MeshStandardMaterial(),clearcoat=new THREE.MeshPhysicalMaterial()
  const arms={sample(){},sweep:0,pivots:[.116],scale:[.907],pivotHeight:.049,startAngle:.355,angleSpan:2.377,minRadius:.134,maxRadius:.868}
  const coupe={body:{userData:{wipers:arms},children:[]},finish:[windshield,clearcoat]}
  vehicleFinish(clearcoat,windshield)
  const frontShader={uniforms:{},vertexShader:'',fragmentShader:''}
  windshield.onBeforeCompile(frontShader)
  const trace=frontShader.uniforms.bladeTrace.value
  for(const fps of [15,24,30,60,120,240]){
    wetFinish([coupe],true)
    for(let frame=0;frame<=fps;frame++){
      const time=frame/fps,phase=time%1
      arms.sweep=Math.sin(Math.PI*phase)**2
      updateWetFinish(coupe,time,0,0,null,phase)
    }
    for(const [index,clean] of trace.entries()){
      const age=Math.asin(Math.sqrt(index/(trace.length-1)))/Math.PI
      assert.ok(Math.abs(clean-Math.exp(-age*.87))<2e-6,'Wiper stroke lost near end of travel at '+fps+' FPS')
    }
    updateWetFinish(coupe,1.1,0,0,null,.12)
    updateWetFinish(coupe,2,0,0,null,0)
    assert.ok(trace.every(value=>value===0),'A long time gap should park the blades without inventing a full stroke')
    updateWetFinish(coupe,0,0,0,null,.96)
    updateWetFinish(coupe,.16,0,0,null,.12)
    const lastPass=Math.asin(Math.sqrt(4/63))/Math.PI
    assert.ok(Math.abs(trace[4]-Math.exp((lastPass-.12)*.87))<2e-6,'An update spanning two strokes should keep the latest pass')
    assert.equal(trace[15],0,'An update crossing the parked position should leave untouched sectors wet')
    wetFinish([coupe],false)
    assert.ok(trace.every(value=>value===0))
    wetFinish([rig],true)
    for(let frame=0;frame<=6*fps;frame++)updateWetFinish(rig,frame/fps,1,46,{left:.7,right:.02})
    const inside=wet.value
    assert.ok(Math.abs(inside-(.54+.46*Math.exp(-6/3.8)))<1e-12)
    const mist=wet.mist.value
    assert.ok(Math.abs(mist-Math.exp(-6*(1+1.6*Math.tanh(46/41))/2.65))<1e-12,'Fine moisture should clear faster than the paint in a tunnel')
    assert.ok(Math.abs(wet.spray.value[0]-.7)<2e-6&&Math.abs(wet.spray.value[1]-.02)<2e-6)
    for(let frame=1;frame<=fps;frame++)updateWetFinish(rig,6+frame/fps,0,46)
    const outside=wet.value
    assert.ok(Math.abs(wet.mist.value-(1-(1-mist)*Math.exp(-(1+1.6*Math.tanh(46/41))/.64)))<1e-12,'Exiting the tunnel should restore fine moisture with the incident rain')
    const streak=.7*Math.exp(-1/(1.65-.85*Math.tanh(46/41)))
    assert.ok(Math.abs(wet.spray.value[0]-streak)<2e-6,'Spray retention should be frame-rate independent')
    assert.ok(Math.abs(outside-(1-(1-inside)*Math.exp(-1/1.1)))<1e-12)
    wetFinish([rig],false)
    assert.equal(wet.mist.value,0,'Turning off rain should reset the glass mist')
    const hulls=reflectionHulls([rig]),shape=hulls.uniforms.vehicleHulls.value[0]
    function clarity(spin,time){
      axle.rotation.x=spin;root.updateMatrixWorld()
      hulls.update(camera,time)
      return Math.floor(Math.fround(shape.wheelMotion.x)/131072)/126
    }
    assert.equal(clarity(0,0),1)
    const moving=clarity(-25/fps,1/fps),frozen=clarity(-25/fps,1/fps)
    assert.ok(Math.abs(moving-.5)<1e-12)
    assert.equal(frozen,moving,'Frozen photo should preserve reflected wheel motion')
    assert.equal(clarity(-85/fps,2/fps),0)
    assert.equal(clarity(0,0),1)
    wetFinish([rig],true)
    for(let frame=0;frame<=fps;frame++){
      const time=frame/fps
      updateWetFinish(rig,time,1,0,null,null,{accel:-9.81*time,lateral:9.81*(1-2*time)})
    }
    assert.ok(Math.abs(wet.distance+.265)<1e-6,'Ramped brake impulse should be stable at '+fps+' FPS')
    assert.ok(Math.abs(wet.drift)<1e-6,'Opposite cornering impulses should cancel at '+fps+' FPS')
    wetFinish([rig],false)
    glass.userData.drainage={value:new THREE.Vector3()}
    glass.userData.spokeSweep={value:90/360}
    pivot.userData.brakeFit={spokes:12}
    const spinning=reflectionHulls([rig]),tireMotion=spinning.uniforms.vehicleHulls.value[0].wheelMotion
    spinning.update(camera,2)
    assert.equal(Math.floor(Math.fround(tireMotion.x)/131072),0,'Starting a photo at speed must preserve wheel blur')
    glass.userData.spokeSweep.value=0
    spinning.update(camera,2)
    assert.equal(Math.floor(Math.fround(tireMotion.x)/131072),126,'Wheel lock must stop the reflected motion')
    glass.userData.spokeSweep.value=45/360
    spinning.update(camera,2)
    const dense=Math.floor(Math.fround(tireMotion.x)/131072)
    pivot.userData.brakeFit.spokes=5
    const sparse=reflectionHulls([rig])
    sparse.update(camera,2)
    const claritySparse=Math.floor(Math.fround(sparse.uniforms.vehicleHulls.value[0].wheelMotion.x)/131072)
    assert.ok(dense>0&&dense<claritySparse&&claritySparse<126,'A denser wheel should blur faster under identical angular exposure')
    delete pivot.userData.brakeFit
    delete glass.userData.drainage
    delete glass.userData.spokeSweep
    results.push({fps,inside,outside,moving,frozen})
  }
  windshield.dispose();clearcoat.dispose()
  console.table(results)
}

async function checkLamps(){
  const {PerspectiveCamera,Vector3}=await import('three')
  const {wetFinish,updateWetFinish}=await import('./vehicle-finish.js')
  const {cars}=await import('./catalog.js')
  const {deformation}=await import('./crumple.js')
  const {lampPower}=await import('./scrape.js')
  const {headLamps,tailLamps,reflectionHulls}=await import('./reflection-hulls.js')
  const context=new Proxy({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),
    createRadialGradient:()=>({addColorStop(){}})},{get:(target,name)=>target[name]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const {vehicle,dispose}=await import('./models.js')
  const camera=new PerspectiveCamera()
  let models=0,headlights=0,impacts=0,discs=0,wheelChecks=0,screens=0,screenVertices=0,rearScreens=0,rearVertices=0,wings=0
  for(const low of [true,false])for(const car of cars){
    const rig=vehicle(car,car.color,low)
    const damage=deformation(rig.body,car),key=car.name+(low?' rival':' player')
    const wipers=rig.body.userData.wipers
    if(!low){
      const shader={uniforms:{},fragmentShader:'',vertexShader:''}
      rig.finish[0].onBeforeCompile(shader)
      wetFinish([rig],true)
      const trace=shader.uniforms.bladeTrace.value
      updateWetFinish(rig,0,0)
      if(wipers){
        const glass=rig.body.children.find(mesh=>mesh.material===rig.body.userData.glazing)
        const {windshieldUV,position}=glass.geometry.attributes
        const point=new Vector3(),actual=new Vector3()
        const rearWiper=rig.body.userData.rearWiper
        let vertices=0,back=0
        for(let index=0;index<position.count;index++){
          const east=windshieldUV.getX(index),height=windshieldUV.getY(index)
          if(height===0)continue
          if(height<0){rearWiper.sample(point,east,-height);back++}
          else{wipers.sample(point,east,height);vertices++}
          actual.fromBufferAttribute(position,index)
          assert.ok(point.distanceTo(actual)<.0045,key+' wiper path position')
        }
        if(rearWiper){
          assert.ok(back>500,key+' rear wiper coverage')
          assert.ok(Math.abs(shader.uniforms.rearHinge.value[1]*rearWiper.scale[0]-1)<1e-6,key+' rear wiper direction')
          rearScreens++;rearVertices+=back
        }
        assert.ok(vertices>1000,key+' wiper coverage')
        screenVertices+=vertices;screens++
        wipers.update(.5);updateWetFinish(rig,.25,0)
        assert.ok(trace[16]>.8&&trace[48]===0,key+' early wiper stroke')
        wipers.update(1);updateWetFinish(rig,.5,0)
        assert.ok(trace[48]>.8&&trace[16]<trace[48],key+' full wiper stroke')
        const paused=trace.slice()
        wipers.update(0);updateWetFinish(rig,.5,0)
        assert.deepEqual(trace,paused,key+' paused wipers')
        updateWetFinish(rig,.95,0)
        assert.ok(trace[16]>trace[48]&&trace[16]>paused[16],key+' returning wiper stroke')
        updateWetFinish(rig,5,0)
        assert.ok(trace.every(value=>value<.04),key+' rain returns after wipers stop')
        updateWetFinish(rig,0,0)
      }else updateWetFinish(rig,.25,0)
      assert.ok(trace.every(value=>value===0),key+' parked wipers')
      wetFinish([rig],false)
    }
    const sample=()=>[...headLamps(rig.body).lamps,...tailLamps(rig.body).lamps].map(lamp=>lamp.clone())
    rig.root.updateMatrixWorld();rig.animate(0,0,true)
    const pristine=sample(),profile=reflectionHulls([rig])
    const {headlamps,lamps,headHeight,color,lampHeight}=profile.uniforms.vehicleHulls.value[0]
    const front=car.type!=='F'
    function verify(expected,impact){
      profile.update(camera)
      assert.deepEqual(sample(),expected,key+' lamp positions depend on lookup order')
      for(const [slot,lamp] of [...headlamps,...lamps].entries()){
        const source=expected[slot],profile=Math.fround(lamp.w)
        const radius=profile<1?profile:profile%2048/2048
        assert.ok(Math.abs(radius-source.w)<.000245,key+' lens profile half width')
        assert.ok(lamp.x===source.x&&lamp.y===source.y&&lamp.z===source.z,key+' lens profile center')
      }
      assert.ok(headlamps.every(lamp=>front?lamp.w>0:lamp.w===0),key+' headlamp bounds')
      assert.ok(lamps.some(lamp=>lamp.w>0),key+' tail lamp bounds')
      const packed=Math.fround(headHeight.z)
      assert.deepEqual([packed%4096,Math.floor(packed/4096)],[-1,1].map(side=>front?Math.round(lampPower(impact,side,true)*4095):0),key+' headlamp power')
      assert.deepEqual([color.w,lampHeight.w],[-1,1].map(side=>front?lampPower(impact,side):rig.body.userData.stopLens.color.r),key+' tail lamp power')
      for(const [source,heights,spacing] of [[headLamps(rig.body),headHeight,1],[tailLamps(rig.body),lampHeight,2]]){
        for(let side=0;side<2;side++){
          const code=-Math.fround(heights.getComponent(spacing*side)),height=source.heights.getComponent(spacing*side)
          if(!height){assert.equal(-code,0);continue}
          const tilt=source.lens?.material.userData.beamTilt
          const horizontal=code>0?(Math.floor(code/1024)%128-64)/400:0
          const vertical=code>0?(Math.floor(code/131072)-64)/400:0
          assert.ok(Math.abs(horizontal-(tilt?.getComponent(side*2)??0))<=.001251,key+' horizontal lens tilt')
          assert.ok(Math.abs(vertical-(tilt?.getComponent(side*2+1)??0))<=.001251,key+' vertical lens tilt')
          assert.ok(Math.abs((code>0?code%1024/8192:-code)-height)<.000062,key+' reflected lamp height')
        }
      }
    }
    verify(pristine)
    if(!front){
      const resting=color.w
      assert.ok(resting<.1,key+' formula rain lamp should stay dark while braking on dry tyres')
      for(const clock of [0,.12,.21,.49,.5,.68,.81]){
        rig.animate(0,0,false,[{wetTyre:true}],0,0,40,0,clock)
        profile.update(camera,clock)
        assert.equal(color.w,clock%.5<.18?1:resting,key+' rain lamp pulse')
        assert.equal(color.w,lampHeight.w,key+' rain lamp sides')
      }
      rig.animate(0,0,true);profile.update(camera)
    }
    const {brakeGlow,hubs,axes,fromView,wing}=profile.uniforms.vehicleHulls.value[0]
    if(!low&&[1,2,4].includes(car.id)){
      const mode=wetTyre=>{
        rig.animate(0,0,false,Array.from({length:4},()=>({wetTyre,water:1,dirt:.5})))
        profile.update(camera)
        for(const axis of axes){
          const profile=Math.floor(-Math.fround(axis.w)/2048)
          assert.equal(profile%32,31,key+' tyre water')
          assert.equal(Math.floor(profile/32)%32,16,key+' tyre dirt')
          assert.equal(Math.floor(profile/1024),wetTyre?4:car.id===1?2:car.id===2?1:3,key+' reflected tyre band')
        }
      }
      mode(true);mode(false)
      rig.animate(0,0,true);profile.update(camera)
    }
    const {flap,spoiler,formulaWing,activeWing}=rig.body.userData
    const hinge=flap??spoiler??formulaWing?.hinge??activeWing?.hinge
    if(hinge){
      const initial=wing.clone(),angle=hinge.rotation.x
      assert.ok(Math.fround(wing.z)%4096/2048>.2&&wing.w>0,key+' reflected wing span')
      if(flap)assert.ok(Math.floor(Math.fround(wing.z)/4096)/2048>.55,key+' rear deck measurement')
      rig.animate(0,0,true,undefined,1,0,60)
      profile.update(camera)
      const shift=(Math.fround(wing.w)%4096-Math.fround(initial.w)%4096)*.001
      assert.ok(Math.abs(shift+hinge.rotation.x-angle)<.00101,key+' reflected wing rotation')
      if(spoiler)assert.ok(wing.x>initial.x+.065,key+' spoiler height')
      hinge.visible=false;profile.update(camera)
      assert.equal(wing.w,0,key+' hidden wing')
      hinge.visible=true;rig.animate(0,0,true);profile.update(camera)
      assert.deepEqual(wing,initial,key+' wing reset')
      wings++
    }
    const mounts=hubs.map(hub=>rig.root.children.find(part=>part.isGroup&&Math.abs(part.position.z-hub.z)<.01&&Math.abs(part.position.x-hub.x)<.01))
    if(!low){
      const radii=hubs.map(hub=>hub.w)
      const footprint=mounts.map(mount=>{
        let state
        mount.traverse(part=>{if(part.material?.userData.footprint)state=part.material.userData})
        return state
      })
      if(footprint.every(Boolean)){
        const pressures=[]
        footprint.forEach((state,index)=>{
          const pivot=mounts[index]
          const corner=(pivot.position.z>0?2:0)+(pivot.position.x>0?1:0)
          pressures[corner]={pressureLoss:.84,rollingRadius:state.deflection.radius-.005*(index+1),contactLength:.18,load:3000,staticLoad:3000}
        })
        rig.animate(0,0,true,pressures)
        profile.update(camera)
        hubs.forEach((hub,index)=>{
          const packed=Math.fround(hub.w)
          const state=footprint[index].footprint.value
          assert.ok(Math.abs(packed%4096/4096-radii[index])<.000123,key+' reflected radius after pressure loss')
          assert.equal(Math.round(state.w*2000),10*(index+1),key+' pressure state at wheel '+index)
          assert.equal(Math.floor(packed/4096)%64,Math.round(state.w*2000),key+' reflected loss of rolling radius')
          assert.ok(Math.floor(packed/262144)>0,key+' reflected shoulder bulge')
        })
        rig.animate(0,0,true)
        profile.update(camera)
        assert.deepEqual(hubs.map(hub=>hub.w),radii,key+' tyre reinflation')
      }
    }
    rig.animate(0,0,true,Array.from({length:4},()=>({brakeTemp:1100})))
    profile.update(camera)
    hubs.forEach((hub,index)=>{
      const fit=mounts[index]?.userData.brakeFit
      const heat=Math.fround(brakeGlow.getComponent(index))
      const pattern=Math.floor(Math.fround(profile.uniforms.vehicleHulls.value[0].wheelMotion.getComponent(index))/32768)%4
      assert.equal(pattern,fit?.machining?fit.machining.slotted?1:fit.machining.dimpled?3:2:0,key+' reflected disc machining')
      const appearance=Math.fround(headHeight.w)
      assert.equal(appearance%32,fit?.spokes??0,key+' reflected spoke count')
      if(fit?.spokes){
        let color
        mounts[index].traverse(part=>{if(part.material?.name==='wheel-alloy')color=part.material.color})
        assert.ok(color,key+' missing alloy color')
        const channels=[32,2048,131072].map(factor=>(Math.floor(appearance/factor)%64/63)**2)
        color.toArray().forEach((value,channel)=>assert.ok(Math.abs(channels[channel]-value)<.016,key+' alloy color'))
      }
      if(fit?.spokes&&!fit.drum){
        assert.equal(heat%256,Math.round(fit.rotor/fit.rim*255),key+' brake disc radius')
        assert.ok(Math.floor(heat/256)%256>160&&Math.floor(heat/65536)>180,key+' brake disc emission')
        discs++
      }else assert.equal(heat,0,key+' closed wheel should hide brake heat')
    })
    const states=Array.from({length:4},(_,index)=>({bump:(index-1.5)*.018,camber:-.04,steer:index<2?.32:0,spin:index*.44}))
    rig.root.position.set(620,13,-1378)
    rig.root.rotation.set(.038,1.7,-.089,'YXZ')
    rig.body.rotation.set(-.023,0,.037)
    rig.body.position.y=-.015
    rig.animate(0,.32,true,states)
    rig.root.updateMatrixWorld()
    camera.position.set(624,15,-1372)
    camera.lookAt(rig.root.position)
    camera.updateMatrixWorld()
    profile.update(camera,.18)
    mounts.forEach((mount,index)=>{
      assert.ok(mount,key+' missing corner '+index)
      const forward=new Vector3(1,0,0).transformDirection(mount.matrixWorld)
      const reflected=new Vector3().copy(axes[index]).transformDirection(rig.body.matrixWorld)
      assert.ok(forward.distanceTo(reflected)<1e-8,key+' reflected steering and camber')
      const center=mount.getWorldPosition(new Vector3()).applyMatrix4(camera.matrixWorldInverse)
      fromView.forEach((row,component)=>{
        const coordinate=center.dot(row)+row.w
        assert.ok(Math.abs(coordinate-hubs[index].getComponent(component))<1e-8,key+' hub position after suspension travel')
      })
      wheelChecks++
    })
    camera.position.set(0,0,0);camera.quaternion.identity();camera.updateMatrixWorld()
    rig.root.position.set(0,0,0);rig.root.quaternion.identity()
    rig.body.position.y=0;rig.body.quaternion.identity()
    rig.animate(0,0,true)
    rig.root.updateMatrixWorld()
    profile.update(camera)
    brakeGlow.toArray().forEach((value,index)=>{
      const fit=mounts[index]?.userData.brakeFit
      const cold=fit?.spokes&&!fit.drum?Math.round(fit.rotor/fit.rim*255):0
      assert.equal(value,cold,key+' cold brake radius without residual heat')
    })
    for(const left of [0,1]){
      const impact={total:1,front:.72,left,right:1-left,rear:.72}
      damage.dent(impact)
      const shifted=sample()
      verify(shifted,impact)
      if(front)assert.notDeepEqual(shifted.slice(0,2),pristine.slice(0,2),key+' front damage')
      assert.notDeepEqual(shifted.slice(2),pristine.slice(2),key+' rear damage')
      damage.restore();verify(pristine)
      impacts++
    }
    if(front){
      const impact={total:1,front:.52,left:.68,right:.68,rear:.52,corners:[1,0,0,1]}
      damage.dent(impact);verify(sample(),impact)
      assert.ok(color.w>.99&&lampHeight.w<.2,key+' left rear lens must survive front left impact')
      impact.corners=[0,1,1,0]
      damage.dent(impact);verify(sample(),impact)
      assert.ok(color.w<.2&&lampHeight.w>.99,key+' right rear lens must survive front right impact')
      damage.restore();verify(pristine)
      impacts+=2
    }
    dispose(rig.root);models++
    if(front)headlights++
  }
  console.log({models,headlights,impacts,discs,wheelChecks,screens,screenVertices,rearScreens,rearVertices,wings})
}

async function run(){
  if(process.argv.includes('--lamps'))return checkLamps()
  if(process.argv.includes('--timing'))return checkTiming()
  const bundle=await build({stdin:{resolveDir:__dirname,contents:`
    import * as THREE from 'three'
    import {cars,tracks,route} from './catalog.js'
    import {racetrack} from './world.js'
    import {vehicle,dispose} from './models.js'
    import {deformation} from './crumple.js'
    import {rainReflections,paintProbe,roadWater} from './reflections.js'
    import {reflectionHulls} from './reflection-hulls.js'
    import {wetGrip} from './tyres.js'
    window.modules={THREE,cars,tracks,route,racetrack,vehicle,dispose,deformation,rainReflections,paintProbe,roadWater,reflectionHulls,wetGrip}
  `},bundle:true,write:false,target:'es2022'})
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const errors=[]
    const page=await browser.newPage()
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text())})
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const fleet=process.argv.includes('--fleet'),byte=process.argv.includes('--byte'),edge=process.argv.includes('--edge')
    const surface=process.argv.includes('--surface'),probeCost=process.argv.includes('--probe-cost')
    const finish=process.argv.includes('--finish'),barrier=process.argv.includes('--barrier')
    const headlights=process.argv.includes('--headlights')
    const result=await page.evaluate(exercise,{fleet,byte,edge,surface,probeCost,finish,barrier,headlights}).catch(error=>{throw Error([error.message,...errors].join('\n'))})
    console.table(result)
    assert.deepEqual(errors,[])
    if(headlights){
      for(const key of ['direct','repaired','back','aimReset'])assert.equal(result[key].changed,0,key)
      assert.ok(result.aimShift.changed>5,'Lens tilt must alter reflected headlight intensity')
      for(const key of ['headlamps','damagedLamps','uncovered'])assert.ok(result[key].bright>20,key)
      assert.ok(result.damaged.changed>20,'A frontal impact should change the reflection')
      assert.ok(result.occluded.bright<result.uncovered.bright*.1,'Headlights should not bleed through a nearer car')
      assert.ok(result.noWall.bright>30,'Expected visible front light reflections')
      assert.ok(result.speedwayInner.bright>100&&result.speedwayOuter.bright===0,'The inner speedway wall must be lower than the outer barrier')
      assert.ok(result.speedwayMesh.bright>100,'Headlight reflections should remain visible behind an open safety mesh')
      assert.deepEqual(result.martinsvilleInner,result.speedwayInner)
      assert.deepEqual(result.martinsvilleOuter,result.speedwayOuter)
      assert.equal(result.concretePanel.changed,0)
      assert.ok(result.concreteMesh.bright>100)
      assert.ok(result.straightRail.right>100&&result.bentRail.right<result.straightRail.right*.75,'A rail bending across the reflection twice should hide the nearer lamp')
      assert.equal(result.straightRail.left,result.bentRail.left,'A single bend should not darken the opposite lamp')
      assert.ok(result.openMesh.right<result.straightRail.right&&result.doubleMesh.right<result.openMesh.right*.97,'Two mesh crossings should attenuate light twice')
      assert.equal(result.doubleMesh.left,result.straightRail.left,'A second mesh crossing should not darken the unobstructed lamp')
      assert.ok(result.wingDeployed.changed>8,'Active rear wing should move in the reflected silhouette')
      assert.equal(result.wingClosed.changed,0,'Closing the wing should restore the reflected silhouette')
      assert.ok(result.rubberWet.changed>5&&result.rubberSoil.changed>10,'Tyre moisture and dirt should alter the reflection')
      assert.equal(result.rubberClean.changed,0,'Clean dry tyres should restore the initial reflection')
      assert.ok(result.drySoil.changed>300,'Wet mud should darken against dry soil on the reflected wheel')
      assert.ok(result.brakeDust.changed>30&&!result.brakeDust.bright,'Deposits should darken the reflected alloy')
      assert.ok(result.dustHeat.red>30,'A hot disc should still glow behind a dusty rim')
      assert.equal(result.brakeWash.changed,0,'A clean rim should restore its initial finish')
      assert.ok(result.scuffedLip.bright>30,'Scraped alloy should expose the bright outer lip')
      assert.ok(result.turnedLip.bright>30,'The exposed metal should follow the rim when it turns')
      assert.equal(result.intactLip.changed,0,'A repaired rim must lose its scuff mark')
      assert.ok(result.wetChannels.changed>4,'Wet tyres should reveal separate drainage grooves close to the camera')
      assert.ok(result.lowPressure.changed>4,'Reduced pressure should reshape the tyre reflection at the same hub height')
      assert.equal(result.inflated.changed,0,'Restoring pressure must reset the footprint')
      assert.ok(result.lean.changed>4&&result.contactChange.changed<result.lean.changed*.4,'Body roll should preserve most of the tyre contact silhouette')
      assert.equal(result.dryReset.changed,0,'Dry tyres must remove drainage grooves')
      assert.equal(result.farChannels.changed,0,'Distant tyres should suppress subpixel drainage grooves')
      assert.ok(result.level.bright>30&&result.crest.bright<result.level.bright*.1,'Headlight reflections should not cross a nearby road crest')
      assert.ok(result.crestSlope.bright<result.level.bright*.1,'The incline should hide the lamp before the crest reaches it')
      assert.deepEqual(result.reverseCrest,result.crestSlope,'An incline should occlude both directions of travel')
      assert.deepEqual(result.pastCrest,result.level,'A crest beyond the vehicle should leave the lamp visible')
      assert.ok(result.rail.bright>100,'Expected the guardrail behind the open tunnel windows')
      for(const key of ['steel','window','concrete','speedway'])assert.equal(result[key].changed,0,key)
      return
    }
    if(barrier){
      for(const key of ['left','right','beside','ceiling','bridgePaint'])assert.ok(result[key].red>100,key)
      for(const key of ['pastBridge','beyondSpan'])assert.equal(result[key].changed,0,key)
      for(const id of ['FR','IT','JP','Truss','Gallery'])assert.ok(result[id+'BridgePaint'].red>100,id+' bridge geometry should shift reflected paint')
      assert.equal(result.jpUpperPaint.changed,0,'Suzuka upper deck should not reflect its underside in paint')
      assert.ok(result.glenFace.under>100&&result.glenFace.side>100&&result.glenFace.beyond===0,'The solid gallery side must shift reflected paint above the slab underside')
      for(const key of ['roadDip','roadRise','roadTwist'])assert.ok(result[key].changed>100,key+' should shift ground reflections on paint')
      for(const key of ['roadLap','roadFlat'])assert.equal(result[key].changed,0,key+' should restore the same ground reflection')
      for(const id of ['US2','SG']){
        assert.equal(result[id+'Paint'].slot,0,id+' gap should not shift reflections')
        assert.ok(result[id+'Paint'].deck>50,id+' slab should shift reflections')
      }
      for(const key of ['leftCurve','rightCurve'])assert.ok(result[key].changed>30,'Curvature should change the reflected wall on '+key)
      for(const side of ['left','right']){
        assert.ok(result[side+'Taper'].changed>100,'Taper should change the reflected wall on '+side)
        assert.ok(result[side+'Rotation'].changed<10,'Taper should match a rotated straight wall on '+side)
      }
      assert.ok(result.trafficParallax.changed>100,'Passing vehicles should use their own parallax distance')
      assert.ok(result.profile.changed>100,'The projected vehicle body should replace the generic ellipsoid when a model exists')
      assert.equal(result.dentBefore.changed,0,'The first frame of a dent must still use the previous shape')
      assert.ok(result.dent.changed>60,'A dent on the visible nose should change reflected parallax')
      assert.equal(result.restored.changed,0,'The repaired body should match the undamaged reflection')
      assert.equal(result.waitWing.changed,0,'The wing should start blending from the previous capture')
      assert.equal(result.waitWheel.changed,0,'The wheels should start blending from the previous capture')
      assert.ok(result.openWing.changed>100,'Opening the flap should change the reflected section of the wing')
      assert.equal(result.closedWing.changed,0,'Retracting the flap should restore the same reflection')
      assert.ok(result.noWing.changed>100,'Removing the wing should reveal the body underneath it')
      assert.ok(result.actualTint.red>100,'The player finish should reflect the real opponent livery')
      assert.ok(result.actualWheel.changed>10,'The player finish should respond to steering on the other car')
      assert.equal(result.actualRestored.changed,0,'Restoring the livery and steering should restore the original body reflection')
      assert.ok(result.damagedTint.red>100,'The damaged player finish should still reflect the other vehicle')
      for(const material of [result.paintSlots,result.glassSlots]){
        assert.ok(material.vectors<224,'The damaged reflection shader should leave room below WebGL minimum fragment uniform vectors')
        assert.ok(material.traffic>0&&material.traffic<=77,'The four captured traffic poses should use compact orientations')
      }
      assert.ok(result.noWheel.changed>100,'Exposed wheels should affect the reflected Formula car silhouette')
      assert.ok(result.turnedWheel.changed>50,'Steering should rotate the reflected tyre cylinders')
      assert.equal(result.straightWheel.changed,0,'Returning to centre should restore the original tyre reflection')
      assert.ok(result.follow.changed>100&&result.turn.changed>100,'Nearby cars should move and turn between probe captures')
      assert.ok(result.suspension.changed>100,'Suspension motion should shift the sampled reflection')
      assert.equal(result.unloaded.changed,0,'Releasing the suspension should restore the original reflection')
      assert.equal(result.afterPortal.changed,0,'Leaving the tunnel should release the ceiling correction')
      for(const key of ['leftInset','rightInset','newBlend','hold','spin','wrapped','departure','climbed','returned','removed','upperDeck','screened','flanked','reordered','isolated'])assert.equal(result[key].changed,0,key)
      return
    }
    if(finish){
      assert.ok(result.midStroke.changed>100&&result.fullStroke.changed>result.midStroke.changed,'Wiper angle should control cleared area')
      assert.ok(result.mistCleared.changed>100&&result.mistCleared.gain>result.mistCleared.changed*3,'Wipers should restore the light transmitted through unresolved droplets')
      assert.ok(result.reverseGust.changed>50&&result.sideslip.changed>50,'Crosswind and sideslip should affect the moving water beads')
      assert.equal(result.crossReset.changed,0,'Replaying a crosswind should not change the water path')
      assert.ok(result.headwind.changed>50,'At rest, reversing the heading should reverse the wind on the side glass')
      assert.equal(result.tunnelWind.changed,0,'An enclosed tunnel should shield side windows from the outdoor wind')
      assert.equal(result.mistRestored.changed,0,'A newly wet windshield should recover the same mist attenuation')
      for(const key of ['unwipedPanel','unwipedPaint','parkedAgain'])assert.equal(result[key].changed,0,key)
      assert.ok(result.port.left>result.starboard.left*3,'Left spray should mainly affect the left glass')
      assert.ok(result.starboard.right>result.port.right*3,'Right spray should mainly affect the right glass')
      assert.ok(result.sprayCoat.changed>20,'Spray should reach the paint')
      assert.equal(result.sprayFar.changed,0)
      for(const key of ['coating','metal','window'])assert.ok(result[key].total>100,key)
      assert.notEqual(result.coating.total,result.metal.total)
      assert.equal(result.remote.total,0)
      assert.equal(result.repeated.changed,0)
      for(const key of ['wetCoat','wetGlass','gravity','wind'])assert.ok(result[key].changed>100,key)
      for(const key of ['wetFar','retainedWet','resetWet','dryCoat','dryGlass','noRoad','held'])assert.equal(result[key].changed,0,key)
      assert.ok(result.wetCoat.changed>result.shortCover.changed&&result.shortCover.changed>result.longCover.changed&&result.longCover.changed>100,'Droplets should thin gradually without fully drying')
      assert.ok(result.afterCover.changed>result.longCover.changed&&result.afterCover.changed<result.wetCoat.changed,'Droplets should build up again in rain')
      assert.ok(result.glassAngle.front>result.glassAngle.oblique+8,'Less light should pass through near grazing angles')
      return
    }
    if(probeCost){
      for(const key of ['initial','resumed','movement','reused','forced','nearWall','arriving','alongside','departed','retry']){
        assert.equal(result[key].matrices,1,key)
        assert.equal(result[key].faces,6,key)
      }
      assert.equal(result.frozen.faces,0)
      assert.equal(result.smallShift.faces,0)
      assert.equal(result.limited.faces,0)
      assert.equal(result.stationary.faces,0)
      assert.equal(result.frozen.matrices,0)
      assert.equal(result.reused.textures,result.movement.textures)
      return
    }
    if(surface){
      assert.ok(result.rainMotion.changed>100,'The rain ripples should disturb the reflected stripes')
      for(const key of ['rainFrozen','rainLongSession','rainUnderCover'])assert.equal(result[key].changed,0,key)
      assert.ok(result.capturedSky.red>100&&result.capturedSky.changed<480*160,'Offscreen scenery should only appear in the wet road')
      const {near,middle,edge:wallEdge,far:open}=result.wallSky
      assert.ok(near===0&&middle>near&&wallEdge>middle&&open>wallEdge,'Distant walls should gradually reveal the reflected sky')
      for(const code of ['FR','CA','AE','CN','SG','US2','JP','IT','GB','US9','Monterey','Laguna','Perimeter','Corkscrew','Truss','Gallery'])assert.ok(result[code+'Bridge'].changed>100,code+' overhead structure should change the road reflection')
      assert.equal(result.jpUpper.changed,0,'The upper road must not reflect its own underside')
      assert.ok(result.jpGrade.changed>100,'Suzuka reflection should respond to the upper road grade')
      assert.ok(result.jpCantilever.before>20&&result.jpCantilever.after>20&&result.jpCantilever.beyond===0,'Suzuka concrete deck should extend three metres beyond the beams at each end')
      assert.ok(result.gbSign.front>3*result.gbSign.rear,'The footbridge sign should block more sky on the approach')
      for(const code of ['SG','US2'])for(const angle of ['Slot','Reverse']){
        const slot=result[code+angle]
        assert.equal(slot.gap,0,code+' the sky should remain visible between separate decks')
        assert.ok(slot.deck>100,code+' the adjacent span should occlude the sky')
        assert.ok(slot.oblique>100,code+' the taller road slab should eclipse the gap seen at the lower flange')
        assert.ok(slot.side>100,code+' the slab side should eclipse the gap when viewed at a shallow angle')
      }
      for(const key of ['staleSky','releasedSky','lowSky'])assert.equal(result[key].changed,0,key)
      assert.ok(result.lightAsphalt.count>100&&result.lightPool.count>100,'Insufficient wet-grip samples')
      assert.ok(result.lightAsphalt.brightness>result.lightPool.brightness+20,'Deep water should remain visible with reflections disabled')
      assert.ok(result.displaced.changed>4,'Wet tyres should leave short trails through the starting puddle')
      assert.equal(result.repeated.changed,0,'Tyre wakes should not repeat beyond the moving texture')
      assert.equal(result.refilled.changed,0,'Reset should restore the untouched water film')
      assert.ok(result.sheltered.bright>100,'Tunnel protection should lighten the deep puddles')
      assert.ok(result.puddle.brightness>result.rubber.brightness&&result.rubber.brightness>result.asphalt.brightness,'Rougher surfaces should reflect less light')
      assert.ok(result.puddle.contrast>result.rubber.contrast&&result.rubber.contrast>result.asphalt.contrast,'A puddle should preserve more stripe detail')
      assert.ok(result.splitDepth.nearRed>100&&result.splitDepth.farBlue>100,'Both reflected depth planes should remain visible')
      assert.equal(result.splitDepth.mixed,0,'The reflection filter must not mix objects at different depths')
      const far=[52,63,74,92].map(distance=>result['distance'+distance].brightness)
      assert.ok(far[0]>far[1]&&far[1]>far[2]&&far[2]>far[3],'Distant reflections should fade continuously')
      return
    }
    if(edge){
      const frames=Object.values(result)
      assert.ok(frames[0].direct>100&&frames.at(-1).direct===0,'Tail lamps should leave the frame')
      for(const [index,frame] of frames.entries()){
        assert.ok(frame.count>100,'The reflection should persist at frame '+index)
        if(index)assert.ok(Math.abs(frame.energy/frames[index-1].energy-1)<.2,'Abrupt reflection change at frame '+index)
      }
      return
    }
    if(fleet){
      for(const [model,counts] of Object.entries(result)){
        assert.ok(counts.player&&counts.rival,'No brake reflection for '+model)
        if('playerHead' in counts)assert.ok(counts.playerHead&&counts.rivalHead,'No headlight reflection for '+model)
        if('playerAfter' in counts)assert.equal(counts.playerAfter+counts.rivalAfter,0,'Rain lamp reflection persisted after a pulse on '+model)
      }
      return
    }
    for(const key of ['direct','cockpit','chase','repaired','returned','low','quality','cachedDamage','lowTunnel','restoredProbe','releasedProbe','repairAfterProbe','releasedPhoto'])assert.equal(result[key].changed,0,key)
    for(const key of Object.keys(result).filter(name=>/^(highCycle|lowDamage|lowClean)/.test(name)))assert.equal(result[key].changed,0,key)
    for(const key of ['sky','scuffed'])assert.ok(result[key].red>200,'Reflected scene should tint the car at '+key)
    for(const key of ['first','completed','reset'])assert.equal(result[key].changed,0,key)
    for(const key of ['entered','exited'])assert.ok(result[key].changed>100,key)
    for(const key of ['inside','outside'])assert.equal(result[key].changed,0,key)
    for(const key of ['fadeIn','fadeOut'])assert.ok(result[key].red>200,'Probe interpolation at '+key)
    assert.ok(result.teleport.changed>200,'Large position changes should reset the probe immediately')
    assert.ok(result.noCover.changed>10,'Rain should disturb reflections without cover')
    for(const key of ['covered','lowRain'])assert.equal(result[key].changed,0,key)
    assert.ok(result.braking.red>50,'Off-screen brake lights should reflect on the road')
    assert.ok(result.lampEnergy.rough>0&&result.lampEnergy.smooth>result.lampEnergy.rough,'Smoother road should reflect stronger brake lights')
    assert.ok(result.dented.changed>50,'Rear impact should change the reflected silhouette')
    assert.ok(result.leftLens.left>100&&result.leftLens.left>result.leftLens.right*3,'Lens damage should darken the reflection on the impacted side')
    assert.ok(result.angularLens.red>30,'The right light should remain visible at an oblique viewing angle after relighting')
    assert.equal(result.angularRepair.changed,0,'Repair should restore the undamaged rear reflection from the side')
    assert.ok(result.discHeat.red>10,'Hot rotors should reflect through the spoke gaps')
    assert.equal(result.discCooled.changed,0,'Cooled rotors should no longer glow')
    assert.ok(result.alloyTint.changed>10,'Alloy tint should affect the reflected rims')
    assert.equal(result.alloyRestored.changed,0,'Rim color should recover after repainting')
    assert.ok(result.shift.changed>100,'The camera should move the reflection')
    assert.ok(result.uncovered.red>30,'The sixth vehicle should cast a reflection')
    assert.ok(result.occluded.red<result.uncovered.red*.1,'Rear lamp bleed through a nearer vehicle')
    assert.equal(result.reverse.changed,0,'Reflection depends on vehicle order')
    assert.equal(result.contactOrder.changed,0,'Overlapping tyres or floor panels depend on vehicle order')
    assert.equal(result.galleryStatic.changed,0,'A frozen six-car field under a bridge should be stable')
    assert.equal(result.galleryBudget.vehicles,6,'All six vehicle hulls should be active under the bridge')
    assert.ok(result.galleryBudget.vectors<=Math.min(result.galleryBudget.available,224),'Six vehicles plus the bridge must fit the WebGL2 fragment budget')
    assert.ok(result.solo.changed>100,'Hiding rivals should remove their reflections')
    for(const key of ['tunnel','medium'])assert.ok(result[key].bright>20,'Tunnel lighting at '+key)
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1})
