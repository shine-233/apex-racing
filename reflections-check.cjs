const assert=require('node:assert/strict')
const {build}=require('esbuild')
const {chromium}=require('playwright-core')

async function exercise({fleet,byte,edge,edgeCar,surface,probeCost,finish,barrier,headlights,grazingLamps,roofPixels,restore,showroom}){
  const {THREE,cars,tracks,route,racetrack,vehicle,dispose,deformation,rainReflections,paintProbe,roadWater}=window.modules
  const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true})
  function useByteTargets(){
    const has=renderer.extensions.has.bind(renderer.extensions)
    renderer.extensions.has=name=>name!=='EXT_color_buffer_float'&&has(name)
  }
  if(byte)useByteTargets()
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
  async function resetContext(){
    const extension=context.getExtension('WEBGL_lose_context')
    if(!extension)throw Error('WEBGL_lose_context unavailable')
    const waitEvent=name=>new Promise((resolve,reject)=>{
      const deadline=setTimeout(()=>reject(Error('Timed out waiting for '+name)),8000)
      renderer.domElement.addEventListener(name,()=>{clearTimeout(deadline);resolve()},{once:true})
    })
    const lost=waitEvent('webglcontextlost')
    extension.loseContext()
    await lost
    const recovered=waitEvent('webglcontextrestored')
    await new Promise(resolve=>setTimeout(resolve,60))
    extension.restoreContext()
    await recovered
  }
  if(showroom){
    const garage=window.modules.showroom(),mirror=garage.userData.mirror
    const source=garage.environment
    const setTarget=renderer.setRenderTarget.bind(renderer)
    renderer.setRenderTarget=(buffer,...args)=>{
      if(!renderer.extensions.has('EXT_color_buffer_float')&&buffer&&buffer.texture.type!==THREE.UnsignedByteType){
        throw Error('Unsupported showroom render target: '+buffer.texture.type)
      }
      setTarget(buffer,...args)
    }
    const car=cars.find(entry=>entry.id===33),driver=vehicle(car,'#d83607',false)
    const light=garage.children.find(child=>child.isLight&&child.castShadow)
    garage.add(driver.root)
    renderer.shadowMap.enabled=true
    camera.position.set(3,1.8,5);camera.lookAt(0,.45,0)
    const target=mirror.getRenderTarget()
    const status=()=>({textures:renderer.info.memory.textures,shadow:!!light.shadow.map,byte:target.texture.type===THREE.UnsignedByteType,filtered:garage.environment!==source})
    const configure=()=>{
      window.modules.configureShowroomMirror(renderer,garage)
      window.modules.configureEnvironment(renderer,garage)
      const sky=garage.environment
      const rain=new THREE.Scene()
      rain.environment=rain.background=source
      rain.backgroundBlurriness=.11
      window.modules.configureEnvironment(renderer,rain)
      if(rain.environment!==sky||rain.background!==sky)throw Error('Rain and garage must share the prefilter for identical skies')
      window.modules.configureEnvironment(renderer,garage)
      if(garage.environment!==sky)throw Error('Repeated setup should reuse the environment')
    }
    let resets=0,disposed=false
    driver.finish[0].addEventListener('dispose',()=>{disposed=true})
    renderer.domElement.addEventListener('webglcontextlost',()=>window.modules.releaseContextResources(renderer,garage))
    renderer.domElement.addEventListener('webglcontextrestored',()=>{
      if(++resets===1||byte)useByteTargets()
      configure()
    })
    configure()
    const initial=pixels(garage)
    result.original=status()
    mirror.visible=false
    result.mirror=delta(initial,pixels(garage))
    mirror.visible=true
    for(const key of ['limited','recovered']){
      await resetContext()
      const first=pixels(garage)
      result[key]={...status(),...delta(initial,first),repeat:delta(first,pixels(garage)).changed,disposed}
      if(key==='limited'){
        source.dispose()
        const freed=renderer.info.memory.textures
        configure()
        const fresh=pixels(garage)
        result.reallocated={...status(),freed,...delta(first,fresh)}
      }
    }
    dispose(driver.root);mirror.dispose();light.shadow.dispose();source.dispose();dispose(garage)
    result.cleanup={error:context.getError()}
    renderer.dispose()
    return result
  }
  if(restore){
    const canvas=renderer.domElement
    let restored=0,cubeType,roadType
    canvas.addEventListener('webglcontextrestored',()=>{
      restored++
      if(byte||restored===1)useByteTargets()
    })
    studio.onBeforeRender=()=>{
      const target=renderer.getRenderTarget()
      if(!target)return
      if(target.isWebGLCubeRenderTarget)cubeType=target.texture.type
      else roadType=target.texture.type
    }
    const model=cars.find(entry=>entry.id===33),driver=vehicle(model,'#2672df',false)
    const damage=deformation(driver.body,model)
    damage.dent({total:.8,right:.4,rear:.8})
    const sky=new THREE.DataTexture(new Uint8Array(336*256*4),336,256)
    sky.mapping=THREE.CubeUVReflectionMapping
    sky.needsUpdate=true
    studio.environment=sky
    studio.add(driver.root)
    canvas.addEventListener('webglcontextlost',()=>window.modules.releaseContextResources(renderer,studio,null))
    const wetRoad=rainReflections(renderer,[driver]),local=paintProbe(renderer,driver,2)
    const textureCount=()=>renderer.info.memory.textures
    const positionCamera=()=>{
      camera.position.set(3,1.9,5)
      camera.lookAt(0,.65,0)
    }
    const render=(tint,force)=>{
      studio.background=new THREE.Color(tint)
      local.update(studio,force,{clock:4})
      studio.background.set(0)
      positionCamera()
      floor.visible=false
      const paint=pixels(studio)
      floor.visible=true
      driver.root.visible=false
      camera.position.set(0,1.6,6);camera.lookAt(0,1.6,0)
      const road=pixels(studio,wetRoad)
      driver.root.visible=true
      return {paint,road}
    }
    try{
      positionCamera()
      pixels(studio)
      result.before={textures:textureCount()}
      const initial=render(0xff0000,true),nativeType=roadType
      const blue=render(0x0000ff,true)
      result.initialColour=delta(blue.road,initial.road)
      result.carColour=delta(blue.paint,initial.paint)
      result.inUse={textures:textureCount()}
      for(const [key,tint,reference] of [['red',0xff0000,initial],['blue',0x0000ff,blue]]){
        await resetContext()
        cubeType=roadType=null
        const recoveredFrame=render(tint,false)
        const expected=key==='red'?THREE.UnsignedByteType:nativeType
        const format=cubeType===expected&&roadType===expected
        const fresh=render(tint,true)
        result[key]={...delta(fresh.road,recoveredFrame.road),paint:delta(fresh.paint,recoveredFrame.paint).changed,textures:textureCount(),format}
        if(nativeType===expected)for(const layer of ['road','paint']){
          if(delta(reference[layer],recoveredFrame[layer]).changed)throw Error('Matching render formats should recover the original '+layer)
        }
      }
    }finally{
      local.dispose()
      result.disposeProbe={textures:textureCount(),error:context.getError()}
      wetRoad.dispose()
      result.disposed={textures:textureCount(),error:context.getError()}
      damage.restore();dispose(driver.root);sky.dispose();dispose(floor)
      result.cleanup={textures:textureCount(),error:context.getError()}
      renderer.dispose()
    }
    return result
  }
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
    const events=new EventTarget(),restoredRenderer=Object.create(renderer)
    const vehicle={root,body:new THREE.Group(),finish:[]}
    restoredRenderer.domElement=events
    const refreshed=paintProbe(restoredRenderer,vehicle,2),wetRoad=rainReflections(restoredRenderer,[vehicle])
    const has=renderer.extensions.has.bind(renderer.extensions)
    let cubeType,roadType
    studio.onBeforeRender=()=>{
      const target=renderer.getRenderTarget()
      if(target.isWebGLCubeRenderTarget)cubeType=target.texture.type
      else roadType=target.texture.type
    }
    try{
      for(const key of ['native','downgrade','recover']){
        events.dispatchEvent(new Event('webglcontextlost'))
        restoredRenderer.extensions={has:name=>key==='downgrade'&&name==='EXT_color_buffer_float'?false:has(name)}
        events.dispatchEvent(new Event('webglcontextrestored'))
        cubeType=roadType=null
        refreshed.update(studio,false,state)
        pixels(studio,wetRoad,state.clock)
        const expected=restoredRenderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType
        result[key]={cube:cubeType===expected,road:roadType===expected,textures:renderer.info.memory.textures}
      }
    }finally{
      refreshed.dispose();wetRoad.dispose()
    }
    restoredRenderer.extensions={has(){throw Error('Context listener survived disposal')}}
    events.dispatchEvent(new Event('webglcontextrestored'))
    if(renderer.info.memory.textures)throw Error('Restored context leaked render targets')
    renderer.dispose()
    return result
  }
  if(grazingLamps){
    const keys=['frontAngle','rearAngle','frontBlock','rearBlock','frontRange','rearRange','roofBlock','roofRange','faceMip','obliqueMip','stripMip','stripContrast','uprightContrast','outerRotor','innerRotor','leadingSpoke','trailingSpoke','barrelWall','flange','enamel','outboardCasting','inboardCasting','castingEdge','castingGlow','castingDust']
    const columns=12
    const target=new THREE.WebGLRenderTarget(columns,keys.length,{depthBuffer:false})
    const scene=new THREE.Scene(),model=vehicle(cars.find(car=>car.id===27),'#303030',false)
    const {rimAtlas,vehicleHulls}=window.modules.reflectionHulls([model]).uniforms
    const atlas=rimAtlas.value.image
    for(let row=224;row<256;row++)for(let column=0;column<96;column++){
      atlas.data[2*(row*atlas.width+column)+1]=Math.floor(column/16)%2===0?0:255
      atlas.data[2*(row*atlas.width+column+96)+1]=Math.floor(row/8)%2===0?0:255
    }
    const geometry=new Uint8Array(1024*256*2)
    for(let row=16;row<96;row++)for(let column=0;column<1024;column++){
      const offset=2*(row*1024+column)+1
      geometry[offset]=atlas.data[offset]
    }
    for(let tile=0;tile<4;tile++){
      geometry.set([148,133,171,127,tile%2===0?198:173,137,tile%2===0?187:162],512*tile)
      if(tile%2)geometry.set([120,58,165],512*tile+7)
      if(tile%2)for(let row=0;row<80;row++)for(let column=0;column<160;column++){
        const index=2*((row+16)*1024+256*tile+48+column)+1
        geometry[index]=row>=40&&row<60?255:0
        geometry[index+128*2048]=row>=18&&row<38?255:0
      }
      for(let row=108;row<148;row++)for(let column=128;column<184;column++)geometry[2*(row*1024+256*tile+column)]=255
    }
    const blank=new THREE.DataTexture(geometry,1024,256,THREE.RGFormat)
    blank.needsUpdate=true
    const material=new THREE.ShaderMaterial({
      uniforms:{rimAtlas:{value:blank},chiron:rimAtlas,projection:{value:camera.projectionMatrix},casting:{value:-vehicleHulls.value[0].low.w}},
      vertexShader:'void main(){gl_Position=vec4(position,1.);}',
      fragmentShader:`
        #define VEHICLE_COUNT 1
        const vec2 pixelSize=vec2(1./1920.,1./1080.);
        uniform mat4 projection;
        uniform sampler2D chiron;
        uniform float casting;
        ${window.modules.hullIntersection.replace('uniform VehicleHull vehicleHulls','VehicleHull vehicleHulls')}
        void main(){
          int column=int(gl_FragCoord.x),row=int(gl_FragCoord.y);
          if(row==24){
            float side=column<6?-1.:1.;
            float dust=column%6<2?0.:7.;
            float heat=column%6<4?204.:204.+256.*198.+65536.*211.;
            float tread=column%2==0?.14:31.*2048.+26.;
            vec3 point=vec3(side*.14,0.,.17);
            vec3 shade=wheelFinish(point,vec3(-side,0.,0.),vec4(1.,0.,0.,.14),.34,126.*131072.+512.*dust,.254,2097128.,8390656.,5.,heat,tread,false,side,2.,vec2(side>0.?2.:0.,0.));
            gl_FragColor=vec4(vec3((shade.r-.075)*4.),1.);
            return;
          }
          if(row==23){
            float side=column<6?-1.:1.;
            int sampleType=column%3;
            float paint=sampleType==2?0.:2097128.;
            float heat=sampleType==0?204.:204.+256.*198.+65536.*211.;
            vec3 point=vec3(side*.14,0.,.17);
            vec3 look=normalize(vec3(-side,column%6<3?0.:.57,0.));
            vec3 shade=wheelFinish(point,look,vec4(1.,0.,0.,.14),.34,126.*131072.,.254,paint,8390656.,5.,heat,.14,false,side,2.,vec2(side>0.?2.:0.,0.));
            gl_FragColor=vec4(shade,1.);
            return;
          }
          if(row==22){
            float reach=1.12+float(column%6)*.02;
            float strength=castingMask(chiron,vec2(column<6?0.:2.,0.),vec2(4.,1.),vec2(0.,reach),.16,true);
            gl_FragColor=vec4(vec3(strength),1.);
            return;
          }
          if(row>=13){
            float side=column<6?-1.:1.;
            float depth=side*(row==14?-.14:.14);
            vec3 hit=vec3(depth,.11,0.);
            vec3 ray=normalize(vec3(-sign(depth),column%6<2?0.:column%6<4?.55:-.55,0.));
            if(row>=20){
              float face=row==20?1.:-1.;
              float slope=column%6<2?0.:column%6<4?.84:-.84;
              float distanceToCasting=.14-(face>0.?.086:.002);
              float reach=(face>0.?.735:.56)*.254*.8-distanceToCasting*slope;
              vec3 point=vec3(side*face*.14,0.,-reach);
              vec3 look=normalize(vec3(-side*face,0.,-slope));
              float paint=column%2==0?2097128.:0.;
              vec3 shade=wheelFinish(point,look,vec4(1.,0.,0.,.14),.34,126.*131072.,.254,paint,8390656.,5.,204.,.14,true,side,2.,vec2(side>0.?3.:1.,0.));
              gl_FragColor=vec4(shade,1.);
              return;
            }
            if(row==19){
              float paint=column%2==0?casting:2097088.+40.;
              vec3 point=vec3(depth,0.,.17);
              vec3 shade=wheelFinish(point,vec3(-side,0.,0.),vec4(1.,0.,0.,.14),.34,126.*131072.,.254,paint,8390656.,5.,204.,.14,false,side,2.,vec2(side>0.?2.:0.,0.));
              gl_FragColor=vec4(vec3(shade[column%6/2]),1.);
              return;
            }
            if(row==18){
              hit.yz=vec2(.165,.052);
              ray=normalize(vec3(-side,-.57-.12*(float(column%6/2)-1.),0.));
            }else if(row==17){
              hit.y=.147;
              ray=normalize(vec3(-side,.9+.06*(float(column%6/2)-1.),0.));
            }else if(row>=15){
              float slope=column%6<2?0.:column%6<4?.12:.55;
              float edgeSign=row==15?1.:-1.;
              hit.yz=vec2(.118,edgeSign*(.05+(column%2==0?0.:.05)*slope));
              ray=normalize(vec3(-side,0.,-edgeSign*slope));
            }
            float heat=204.+256.*110.;
            float tile=float(column%2)+(side>0.?2.:0.);
            float appearance=row==17?5.+63.*32.:5.;
            vec3 finish=wheelFinish(hit,ray,vec4(1.,0.,0.,.14),.34,126.*131072.,.254,0.,0.,appearance,heat,.14,false,side,2.,vec2(tile,0.));
            gl_FragColor=vec4(finish,1.);
            return;
          }
          if(row==12){
            vec2 radii=vec2(.072,.096);
            vec2 offset=vec2(float(column%3)-1.,(float(column/3)-1.5)*.5)*radii;
            float light=lensCoverage(chiron,vec2(1.,0.),vec2(4.,1.),offset,radii,.024);
            gl_FragColor=vec4(vec3(light),1.);
            return;
          }
          if(row>=10){
            vec2 radii=vec2(.384,.024);
            vec2 offset=vec2(row==10?-39.:8.*float(column)-44.,16.)*radii/vec2(48.,16.);
            float width=row==10?.0015*exp2(float(column/2))*(column%2==0?.999:1.001):.048;
            float light=lensCoverage(chiron,vec2(0.),vec2(4.,1.),offset,radii,width);
            gl_FragColor=vec4(vec3(light),1.);
            return;
          }
          if(row>=8){
            float facing=row==8?1.:.5;
            float width=.003*exp2(float(column/2))*(column%2==0?.999:1.001);
            float path=.5*width*facing*projection[1][1]/pixelSize.y;
            float footprint=lensFootprint(.6,facing,.0001,path-.6);
            vec2 offset=vec2(-46.5,16.)*.003;
            float light=lensCoverage(chiron,vec2(2.,0.),vec2(4.,1.),offset,vec2(.144,.048),footprint);
            gl_FragColor=vec4(vec3(light),1.);
            return;
          }
          bool roof=row>=6,front=!roof&&row%2==0;
          float signZ=front?1.:-1.;
          float edge=front?.28:.25;
          float facing=row<2?edge+.0002*(float(column)-3.5):.6;
          float travel=row==4||row==5||row==7?float(column)+11.:3.;
          float limit=row==2||row==3||row==6?travel+.01*(float(column)-3.):26.;
          vec3 dir=vec3(-sqrt(1.-facing*facing-.01),.1,signZ*facing);
          vec3 center=roof?vec3(0.,1.05,1.8):vec3(.68,.56,-2.*signZ);
          vec3 origin=center-travel*dir;
          VehicleHull hull;
          hull.sphere=vec4(0.,0.,0.,9.);
          hull.rotation=vec4(0.,0.,0.,1.);
          hull.translation=vec4(0.);
          hull.low=vec4(-.98,.1,-2.2,0.);
          hull.high=vec4(.98,1.2,2.2,0.);
          hull.sumLow=hull.diffLow=vec4(-5.,-5.,-5.,5.);
          hull.sumHigh=hull.diffHigh=vec4(5.);
          hull.color=vec4(0.,0.,0.,1.);
          hull.headHeight=vec4(.05,.05,16777215.,0.);
          hull.lampHeight=vec4(.05,0.,.05,1.);
          hull.wing=vec4(0.);
          for(int wheel=0;wheel<4;wheel++)hull.hubs[wheel]=vec4(0.);
          hull.lamps[0]=hull.lamps[1]=hull.headlamps[0]=vec4(0.);
          hull.lamps[2]=hull.headlamps[1]=vec4(center+vec3(0.,0.,-.1*signZ),307.+40.*262144.);
          if(roof){
            hull.lamps[2]=vec4(0.);
            hull.lamps[1]=vec4(center,.15);
            hull.lampHeight.y=60.+256.*384.+524288.*16.;
          }
          vehicleHulls[0]=hull;
          vec3 color=missingReflection(origin,dir,vec3(0.),1.,limit,vec3(0.),roof?.002:0.);
          gl_FragColor=vec4(color,1.);
        }`
    })
    const sheet=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material)
    sheet.frustumCulled=false
    scene.add(sheet)
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    const sample=new Uint8Array(columns*keys.length*4)
    renderer.readRenderTargetPixels(target,0,0,columns,keys.length,sample)
    for(const [row,key] of keys.entries()){
      result[key]=Array.from({length:row<8?8:columns},(_,column)=>sample[(row*columns+column)*4+(key.startsWith('front')?2:0)])
    }
    renderer.setRenderTarget(null)
    blank.dispose();rimAtlas.value.dispose();dispose(model.root);sheet.geometry.dispose();material.dispose();target.dispose();renderer.dispose()
    return result
  }
  if(surface){
    studio.background=new THREE.Color(0)
    const {roadPatterns}=window.modules
    const rimModels=[30,30,26,27,29,47].map((id,index)=>vehicle(cars.find(car=>car.id===id),'#303030',index===1))
    const rimHulls=window.modules.reflectionHulls(rimModels),{rimAtlas}=rimHulls.uniforms
    const rows=22+roadPatterns.length
    const layerTarget=new THREE.WebGLRenderTarget(2,rows,{depthBuffer:false})
    const layerScene=new THREE.Scene()
    const layerSheet=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      vertexShader:'void main(){gl_Position=vec4(position,1.);}',
      uniforms:{
        rimAtlas,
        samples:{value:roadPatterns.map(({ribs})=>new THREE.Vector4(...Array.from({length:4},(_,index)=>ribs[index]??2)))},
        outerSample:{value:roadPatterns.map(({ribs})=>ribs[4]??2)}
      },
      fragmentShader:`${window.modules.hullPlanes}
        ${window.modules.vehicleLayers}
        uniform vec4 samples[${roadPatterns.length}];
        uniform float outerSample[${roadPatterns.length}];
        uniform sampler2D rimAtlas;
        float testRim(float model,float wheel,float angle,float reach,float detail){
          return rimCoverage(rimAtlas,vec2(wheel,model),vec2(4.,6.),angle,reach,.003,detail);
        }
        float archSample(vec2 point,vec3 ray){
          float side=gl_FragCoord.x<1.?-1.:1.;
          vec4 hub=vec4(side*.78,.336,-1.325,.336);
          vec3 start=vec3(side*.9,point.x,point.y-1.325);
          vec3 dir=vec3(-side*ray.x,ray.yz);
          vec2 interval=vec2(.4,2.);
          float profile=2650.+4096.*(39.+64.*51.);
          float shade=fixedArch(start-dir*.4,dir,hub,profile,interval);
          return gl_FragCoord.y>2.?shade:interval.x-.4;
        }
        vec4 loadedTire(float side){
          vec3 up=carrierUp(2048.+4096.*(2048.+side*1228.));
          vec3 outboard=vec3(side,0.,0.);
          vec4 axis=vec4(1.,0.,0.,.1355);
          vec2 entry=vec2(0.,1.),exitSpan=entry,sideSpan=entry,underSpan=entry;
          if(!clipTire(-.4*up,up,axis,.34,entry)||!clipTire(.4*up,-up,axis,.34,exitSpan))return vec4(0.);
          entry=contactPatch(-.4*up,up,up,.34,.24,42.,.12,axis,entry).xy;
          exitSpan=contactPatch(.4*up,-up,up,.34,.24,42.,.12,axis,exitSpan).xy;
          if(entry.x>=entry.y||exitSpan.x>=exitSpan.y)return vec4(0.);
          vec3 flank=.4*outboard-.292*up;
          if(!clipTire(flank,-outboard,axis,.34,sideSpan))return vec4(0.);
          sideSpan=contactPatch(flank,-outboard,up,.34,.24,42.,.12,axis,sideSpan).xy;
          if(sideSpan.x>=sideSpan.y)return vec4(0.);
          vec3 below=.4*outboard-.32*up;
          if(!clipTire(below,-outboard,axis,.34,underSpan))return vec4(0.);
          underSpan=contactPatch(below,-outboard,up,.34,.24,42.,.12,axis,underSpan).xy;
          bool clipped=underSpan.x>=underSpan.y;
          return vec4(32.*(entry.x-.06),32.*(.74-exitSpan.y),32.*(.28-sideSpan.x),clipped?1.:0.);
        }
        void main(){
          float wheel=gl_FragCoord.x<1.?0.:2.;
          if(gl_FragCoord.y>${rows-12}.&&gl_FragCoord.y<${rows-11}.){
            vec2 tile=vec2(2.+wheel*.5,3.),grid=vec2(4.,6.),radii=vec2(.144,.048);
            vec2 pixel=wheel==0.?vec2(2.5,32.):vec2(14.5,0.);
            vec2 offset=(pixel-vec2(48.,16.))*.003;
            gl_FragColor=vec4(vec3(lensCoverage(rimAtlas,tile,grid,offset,radii,.003)),1.);
            return;
          }
          if(gl_FragCoord.y>${rows-11}.&&gl_FragCoord.y<${rows-8}.){
            bool outer=wheel==0.;
            if(gl_FragCoord.y<${rows-10}.){
              vec4 holes;
              for(int row=0;row<4;row++){
                float angle=1.5707963-(float(row)*.18+5.)*6.2831853/28.;
                float radial=.2*(1.-float(row)*.115)-.011;
                holes[row]=rotorMarks(2.,false,outer,angle,radial,.2,.001,1.);
              }
              gl_FragColor=holes;
            }else if(gl_FragCoord.y<${rows-9}.){
              gl_FragColor=vec4(rotorMarks(1.,false,outer,0.,.154,.2,.001,1.),
                                rotorMarks(1.,true,outer,0.,.154,.2,.001,1.),
                                rotorMarks(1.,true,outer,.5235988,.154,.2,.001,1.),
                                rotorMarks(3.,false,outer,1.5707963,.189,.2,.001,1.));
            }else{
              float angle=outer?0.:.1;
              gl_FragColor=vec4(rotorMarks(2.,false,true,angle,.189,.2,.001,0.),
                                rotorMarks(2.,false,true,angle,.178,.2,.001,0.),
                                rotorMarks(1.,false,true,angle,.154,.2,.001,0.),
                                rotorMarks(1.,true,true,angle,.154,.2,.001,0.));
            }
            return;
          }
          if(gl_FragCoord.y>${rows-8}.&&gl_FragCoord.y<${rows-7}.){
            vec2 tile=vec2(2.+wheel*.5,3.),grid=vec2(4.,6.),radii=vec2(.144,.048);
            vec2 pixel=wheel==0.?vec2(1.5,32.):vec2(15.5,0.);
            vec2 offset=(pixel-vec2(48.,16.))*.003;
            gl_FragColor=vec4(lensCoverage(rimAtlas,tile,grid,offset,radii,.002997),lensCoverage(rimAtlas,tile,grid,offset,radii,.003003),
                              lensCoverage(rimAtlas,tile,grid,offset,radii,.005997),lensCoverage(rimAtlas,tile,grid,offset,radii,.006003));
            return;
          }
          if(gl_FragCoord.y>${rows-7}.&&gl_FragCoord.y<${rows-6}.){
            vec2 tile=vec2(.5*wheel,3.),grid=vec2(4.,6.),radii=vec2(.378,.025);
            float mirror=gl_FragCoord.x<1.?1.:-1.;
            vec2 strip=vec2(.5*mirror,-.5)*radii,gap=vec2(.5*mirror,.5)*radii;
            gl_FragColor=vec4(lensCoverage(rimAtlas,tile,grid,strip,radii,.001),lensCoverage(rimAtlas,tile,grid,gap,radii,.001),
                              lensCoverage(rimAtlas,tile,grid,gap,radii,.0385),lensCoverage(rimAtlas,tile,grid,gap,radii,.063));
            return;
          }
          if(gl_FragCoord.y>${rows-1}.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            vec3 axis=vec3(1.,0.,0.),ray=vec3(-side*.8,.6,0.);
            vec3 radial=vec3(0.,.056,-.017);
            vec3 disc=behindRim(radial,axis,ray,side*.14,side*.045);
            vec3 caliper=behindRim(radial,axis,ray,side*.14,side*.081);
            vec3 back=behindRim(radial,axis,-ray,-side*.14,side*.015);
            gl_FragColor=vec4(disc.y*4.,caliper.y*4.,-back.y*4.,abs(disc.z)*32.);
            return;
          }
          if(gl_FragCoord.y>${rows-2}.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            float reach=.154/.254;
            gl_FragColor=vec4(testRim(0.,wheel,side*.078,reach,1.),testRim(0.,wheel,0.,reach,1.),
                              testRim(1.,wheel,side*.078,reach,1.),testRim(1.,wheel,0.,reach,1.));
            return;
          }
          if(gl_FragCoord.y>${rows-3}.){
            gl_FragColor=vec4(testRim(2.,wheel,.36,.154/.254,1.),testRim(2.,wheel+1.,.36,.154/.2667,1.),
                              testRim(2.,wheel+1.,.36,.111/.2667,1.),testRim(2.,wheel+1.,0.,.154/.2667,1.));
            return;
          }
          if(gl_FragCoord.y>${rows-4}.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            float reach=.154/.254;
            gl_FragColor=vec4(testRim(3.,wheel,side*.143,reach,1.),testRim(3.,wheel,-side*.143,reach,1.),
                              testRim(4.,wheel,side*.103,reach,1.),testRim(4.,wheel,0.,reach,1.));
            return;
          }
          if(gl_FragCoord.y>${rows-5}.){
            float depth=gl_FragCoord.x<1.?230.:850.;
            vec4 plate=vec4(.5,1.,.12,395.+4096.*depth);
            vec2 interval=vec2(0.,1.),side=interval,above=interval;
            bool hit=clipFloor(vec3(0.),vec3(0.,1.,0.),plate,interval);
            bool lateral=clipFloor(vec3(.75,.09,0.),vec3(-1.,0.,0.),plate,side);
            bool clear=!clipFloor(vec3(.75,.13,0.),vec3(-1.,0.,0.),plate,above);
            gl_FragColor=vec4(interval.x*10.,(interval.y-interval.x)*10.,lateral?1.:0.,hit&&clear?1.:0.);
            return;
          }
          if(gl_FragCoord.y>${rows-6}.){
            gl_FragColor=loadedTire(gl_FragCoord.x<1.?-1.:1.);
            return;
          }
          if(gl_FragCoord.y>10.){
            int index=int(gl_FragCoord.y)-10;
            float code=16775168.+float(index)*64.+21.;
            float halfWidth=axleSize(vec4(1.,0.,0.,code)).w;
            vec4 probe=samples[index]*.1275;
            if(gl_FragCoord.x>1.){
              float fifth=roadTread(code,outerSample[index]*.1275,halfWidth,.012,0.);
              gl_FragColor=vec4(roadTread(code,0.,halfWidth,.6,0.),halfWidth*4.,fifth,1.);
              return;
            }
            gl_FragColor=vec4(roadTread(code,probe.x,halfWidth,.012,0.),roadTread(code,probe.y,halfWidth,.012,0.),
                              roadTread(code,probe.z,halfWidth,.012,0.),roadTread(code,probe.w,halfWidth,.012,0.));
            return;
          }
          if(gl_FragCoord.y>9.){
            float reach=.154/.254;
            gl_FragColor=vec4(testRim(2.,wheel+1.,.7854,.48,0.),testRim(2.,wheel+1.,0.,.48,0.),
                              testRim(2.,wheel,.36,reach,0.),testRim(2.,wheel+1.,.36,.154/.2667,0.));
            return;
          }
          if(gl_FragCoord.y>8.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            gl_FragColor=vec4(rainChannels(4.,false,.74*.16*side,.16,.001),
                              rainChannels(4.,true,.74*.2*side,.2,.001),
                              rainChannels(5.,false,0.,.145,.29),
                              rainChannels(6.,true,0.,.18,.36));
            return;
          }
          if(gl_FragCoord.y>7.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            float reach=.154/.2667;
            gl_FragColor=vec4(testRim(5.,wheel,0.,reach,1.),testRim(5.,wheel,side*.338,reach,1.),
                              testRim(5.,wheel,side*.628,reach,1.),testRim(5.,wheel,0.,.083/.2667,1.));
            return;
          }
          if(gl_FragCoord.y>6.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            vec4 centers=vec4(-.471,-.153,.158,.425)*.1275;
            float code=${window.modules.roadChannels(37,true,.1275,'road').pattern}.*64.+21.;
            vec3 hit=vec3(centers.x,centers.w,centers.y)*side;
            gl_FragColor=vec4(roadTread(code,hit.x*side,.1275,.010,0.),roadTread(code,hit.y*side,.1275,.010,0.),
                              roadTread(code,hit.z*side,.1275,.010,1.),roadTread(code,-hit.x*side,.1275,.001,0.));
            return;
          }
          if(gl_FragCoord.y>5.){
            bool legacy=gl_FragCoord.x>1.;
            float radius=legacy?.33:.36,rim=legacy?.1651:.2286;
            float inner=legacy?.21375:.26722,outer=legacy?.27535:.31538;
            gl_FragColor=vec4(compoundBand(inner,radius,rim,.001),compoundBand((inner+outer)*.5,radius,rim,.001),
                              compoundBand(outer,radius,rim,.001),compoundBand(outer,radius,rim,.0102));
            return;
          }
          if(gl_FragCoord.y>4.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            vec4 lamp=vec4(.75*side,-(1500.+4096.*(64.+35.*side+128.*15.)),-2.,.12);
            float height=.078;
            float rise=sweepLamp(lamp,height);
            vec2 radii=vec2(lamp.w,height);
            vec2 outer=vec2(side*.822,.792)-lamp.xy;
            vec2 inner=vec2(side*.678,.708)-lamp.xy;
            gl_FragColor=vec4(beamCoverage(outer,radii,rise,0.),beamCoverage(outer*vec2(1.,-1.),radii,rise,0.),
                              beamCoverage(inner,radii,rise,0.),beamCoverage(vec2(0.,.042),radii,rise,0.));
            return;
          }
          if(gl_FragCoord.y>3.){
            float side=gl_FragCoord.x<1.?-1.:1.;
            vec4 lamp=vec4(side*.615,1664.+4096.*(45.+64.*39.),2310.+4096.*(40.+64.*49.),-.201);
            vec4 rings=lampRings(lamp);
            vec2 inner=vec2(side*.494,.832),outer=vec2(side*.718,.858);
            gl_FragColor=1.-step(vec4(0.),vec4(ringDistance(rings,lamp,inner),
              ringDistance(rings,lamp,inner+vec2(0.,.065)),
              ringDistance(rings,lamp,vec2(side*.597,.845)),
              ringDistance(rings,lamp,outer+vec2(0.,.082))));
            return;
          }
          if(gl_FragCoord.y>2.){
            vec3 grazing=vec3(0.,0.,1.);
            gl_FragColor=vec4(archSample(vec2(.15,.374),grazing),
                              archSample(vec2(.15,.375),grazing),
                              archSample(vec2(.15,.376),grazing),
                              archSample(vec2(.15,.39),grazing));
            return;
          }
          if(gl_FragCoord.y>1.){
            gl_FragColor=vec4(archSample(vec2(.15,.374),vec3(1.,0.,0.)),
                              archSample(vec2(.2,0.),vec3(0.,0.,1.)),
                              archSample(vec2(.2,.225),vec3(0.,1.,0.)),
                              archSample(vec2(.336,0.),vec3(0.,.6,.8)));
            return;
          }
          vec4 front=vec4(0.),behind=vec4(0.);
          float first=3.,cutoff=3.;
          vehicleLayer(4.,vec3(1.),1.,front,behind,first,cutoff);
          vehicleLayer(2.5,vec3(0.),1.,front,behind,first,cutoff);
          if(gl_FragCoord.x<1.)vehicleLayer(2.,vec3(0.,1.,0.),1.,front,behind,first,cutoff);
          vehicleLayer(.5,vec3(1.,0.,0.),.25,front,behind,first,cutoff);
          if(gl_FragCoord.x>1.)vehicleLayer(2.,vec3(0.,1.,0.),1.,front,behind,first,cutoff);
          vehicleLayer(.1,vec3(1.),0.,front,behind,first,cutoff);
          gl_FragColor=vec4(vehicleComposite(vec3(0.,0.,1.),front,behind),first);
        }`
    }))
    layerSheet.frustumCulled=false
    layerScene.add(layerSheet)
    try{
      const data=new Uint8Array(rows*8)
      renderer.setRenderTarget(layerTarget)
      renderer.render(layerScene,camera)
      renderer.readRenderTargetPixels(layerTarget,0,0,2,rows,data)
      result.layerOrder=Array.from(data.subarray(0,8))
      result.archDepth=Array.from(data.subarray(8,16))
      result.archEdge=Array.from(data.subarray(16,24))
      result.lampRings=Array.from(data.subarray(24,32))
      result.sweptBeams=Array.from(data.subarray(32,40))
      result.tyreRings=Array.from(data.subarray(40,48))
      result.roadTread=Array.from(data.subarray(48,56))
      result.splitRim=Array.from(data.subarray(56,64))
      result.rainGrooves=Array.from(data.subarray(64,72))
      result.sweptRim=Array.from(data.subarray(72,80))
      result.patterns=roadPatterns.map((layout,index)=>({layout,pixels:Array.from(data.subarray(80+index*8,88+index*8))}))
      result.lensEdge=[data.at(-96),data.at(-92)]
      result.rotorHoles=Array.from(data.subarray(-88,-80))
      result.rotorSlots=Array.from(data.subarray(-80,-72))
      result.rotorSweep=Array.from(data.subarray(-72,-64))
      result.lensMip=Array.from(data.subarray(-64,-56))
      result.tailStrips=Array.from(data.subarray(-56,-48))
      const atlas=rimAtlas.value.image
      result.lensEdgeExpected=[0,1].map(side=>{
        const column=(2+side)*96+(side?14:2),row=4*256-(side?32:1)
        return Math.round(255-.86*atlas.data[2*(row*atlas.width+column)+1])
      })
      result.stripAverage=[0,1].map(side=>{
        const column=96*side+(side?20:68),row=4*256-32
        let unlit=0
        for(let vertical=0;vertical<32;vertical++)for(let across=0;across<8;across++){
          const pixel=2*((row+vertical)*atlas.width+column+across)+1
          unlit+=atlas.data[pixel]
        }
        return Math.round(255-.86*unlit/256)
      })
      result.loadedTire=Array.from(data.subarray(-48,-40))
      result.floorThickness=Array.from(data.subarray(-40,-32))
      result.forkRim=Array.from(data.subarray(-32,-24))
      result.absolutRim=Array.from(data.subarray(-24,-16))
      result.huayraRim=Array.from(data.subarray(-16,-8))
      result.discDepth=Array.from(data.subarray(-8))
      const repair=deformation(rimModels[3].body,cars.find(car=>car.id===27))
      const maskRows=rimModels.length*32
      layerTarget.setSize(384,maskRows)
      layerSheet.material.fragmentShader=`uniform sampler2D rimAtlas;
        void main(){
          ivec2 pixel=ivec2(gl_FragCoord.xy);
          pixel.y+=224*(1+pixel.y/32);
          gl_FragColor=texelFetch(rimAtlas,pixel,0).gggg;
        }`
      layerSheet.material.needsUpdate=true
      const readMask=()=>{
        rimHulls.update(camera,0,renderer)
        renderer.setRenderTarget(layerTarget)
        renderer.render(layerScene,camera)
        const pixels=new Uint8Array(384*maskRows*4),mask=new Uint8Array(384*maskRows)
        renderer.readRenderTargetPixels(layerTarget,0,0,384,maskRows,pixels)
        const {data,width}=rimAtlas.value.image
        for(let index=0;index<mask.length;index++){
          mask[index]=pixels[index*4]
          const row=Math.floor(index/384),source=2*((224+256*Math.floor(row/32)+row%32)*width+index%384)+1
          if(mask[index]!==data[source])throw new Error('Stale lens pixel '+index)
        }
        return mask
      }
      const original=readMask(),version=rimAtlas.value.version
      const compare=(pixels,front)=>pixels.reduce((count,value,index)=>count+(value!==original[index]&&(index%384>=192)===front),0)
      repair.dent({total:1,front:.72,left:1,right:0,rear:.72})
      const bent=readMask()
      if(bent.some((value,index)=>Math.floor(index/(384*32))!==3&&value!==original[index]))throw new Error('A damaged Chiron changed another car’s lamp texture')
      repair.restore()
      const repaired=readMask()
      result.lensDamage={tail:compare(bent,false),head:compare(bent,true),restored:compare(repaired,false)+compare(repaired,true),uploads:rimAtlas.value.version-version}
    }finally{
      for(const model of rimModels)dispose(model.root)
      renderer.setRenderTarget(null)
      layerTarget.dispose();layerSheet.geometry.dispose();layerSheet.material.dispose()
      rimAtlas.value.dispose()
    }
    const testCar=vehicle(cars.find(car=>car.id===33),'#d43603',false)
    const shadow=testCar.root.getObjectByName('underbody-occlusion')
    const patch=testCar.root.getObjectByName('wheel-contact')
    for(const child of testCar.root.children)child.visible=false
    studio.add(testCar.root)
    const contactPass=rainReflections(renderer,[testCar])
    const after=studio.onAfterRender,originalColor=floor.material.color.clone()
    floor.material.color.set(0xdddddd)
    function readGround(mesh,visible){
      let sample
      const {x,z}=mesh.position
      camera.position.set(x,3,z+.01);camera.lookAt(x,0,z)
      mesh.visible=visible
      studio.onAfterRender=()=>{
        const target=renderer.getRenderTarget()
        const half=target.texture.type===THREE.HalfFloatType
        const data=half?new Uint16Array(4):new Uint8Array(4)
        renderer.readRenderTargetPixels(target,target.width>>1,target.height>>1,1,1,data)
        sample=Array.from(data,value=>half?THREE.DataUtils.fromHalfFloat(value):value/255)
      }
      pixels(studio,contactPass)
      mesh.visible=false
      return sample
    }
    try{
      for(const ratio of [1,1.35,2]){
        renderer.setPixelRatio(ratio)
        for(const [name,mesh] of [['shadow',shadow],['patch',patch]]){
          const bare=readGround(mesh,false),covered=readGround(mesh,true)
          result[name+ratio]={darkening:bare[0]-covered[0],maskError:Math.abs(bare[3]-covered[3])}
        }
      }
    }finally{
      studio.onAfterRender=after
      floor.material.color.copy(originalColor)
      studio.remove(testCar.root);contactPass.dispose();dispose(testCar.root)
    }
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
    const maxTextureSize=renderer.capabilities.maxTextureSize
    try{
      for(const limit of [320,240]){
        renderer.capabilities.maxTextureSize=limit
        result['scaledSky'+limit]=delta(localColor(0x0000ff),localColor(0xff0000))
      }
    }finally{
      renderer.capabilities.maxTextureSize=maxTextureSize
    }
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
      if(id==='JP')Object.assign(get(Math.round(4691/3)),{x:0,y:9.8,z:-10,grade:.003,rx:-Math.sin(.610865),rz:Math.cos(.610865)})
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
    result.splitDepth=[]
    for(const ratio of [1,1.35,2]){
      renderer.setPixelRatio(ratio)
      const split=pixels(studio,pass)
      const {drawingBufferWidth:width,drawingBufferHeight:height}=context
      let nearRed=0,farBlue=0,mixed=0
      for(let row=Math.ceil(height*47/280);row<height*108/280;row++)for(let column=Math.ceil(width*7/16);column<width*9/16;column++){
        const offset=(row*width+column)*4
        if(split[offset]>18)nearRed++
        if(split[offset+2]>18)farBlue++
        if(Math.min(split[offset],split[offset+2])>5)mixed++
      }
      result.splitDepth.push({ratio,nearRed,farBlue,mixed})
    }
    panel.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=.2;')
    }
    panel.material.needsUpdate=true
    panel.position.z=-27.01
    for(const ratio of [1,1.35,2]){
      renderer.setPixelRatio(ratio)
      const frame=pixels(studio,pass)
      const {drawingBufferWidth:width,drawingBufferHeight:height}=context
      let red=0,blue=0
      for(let row=Math.ceil(.18*height);row<.37*height;row++)for(let column=Math.floor(width/2)-10;column<width/2+10;column++){
        const offset=(row*width+column)*4
        if(frame[offset]>18){red++;blue=Math.max(blue,frame[offset+2])}
      }
      result['contact'+ratio]={red,blue}
    }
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
    const reliefBand=distance=>{
      for(let index=0;index<texture.count;index++)texture.setY(index,(distance+sample.attributes.position.getY(index)*.75)/12)
      texture.needsUpdate=true
      return waterPixels()
    }
    const startBand=reliefBand(0),finishBand=reliefBand(path.track.length)
    let reliefRange=0,seamError=0
    for(let row=0;row<280;row++){
      let darkest=255,lightest=0
      for(let column=180;column<300;column++){
        const offset=(row*480+column)*4
        darkest=Math.min(darkest,startBand[offset])
        lightest=Math.max(lightest,startBand[offset])
        seamError=Math.max(seamError,Math.abs(startBand[offset]-finishBand[offset]))
      }
      reliefRange+=lightest-darkest
    }
    result.roadRelief={meanRange:reliefRange/280,seamError}
    for(let index=0;index<texture.count;index++)texture.setY(index,(sample.attributes.position.getY(index)+1)*10)
    for(let index=0;index<texture.count;index++)texture.setY(index,(1581+texture.getY(index)*11.4)/12)
    texture.needsUpdate=true
    const exposed=waterPixels()
    path.track.id='MC'
    waterLayer.bindRoad(sample)
    const sheltered=waterPixels()
    result.sheltered=delta(exposed,sheltered)
    const mask=sample.attributes.pavementGradient
    const ambient=gauge.children[1]
    const direct=new THREE.DirectionalLight(0xffffff,Math.PI*.5)
    direct.position.set(0,0,3)
    gauge.add(direct)
    for(const sky of [true,false]){
      ambient.visible=sky;direct.visible=!sky
      const read=amount=>{
        for(let index=0;index<mask.count;index++)mask.setW(index,amount)
        mask.needsUpdate=true
        return waterPixels()
      }
      result[sky?'skyOcclusion':'directOcclusion']=delta(read(.95),read(0))
    }
    meter.dispose();sample.dispose()
    pass.dispose();renderer.dispose()
    return result
  }
  if(roofPixels){
    const utility=cars.find(entry=>entry.id===52)
    const sport=vehicle(utility,utility.color,false)
    sport.root.traverse(part=>part.layers.set(1))
    sport.animate(0,0,true)
    studio.add(sport.root)
    const roofRain=rainReflections(renderer,[sport])
    const strip=window.modules.tailLamps(sport.body).profiles[1]
    camera.fov=11;camera.updateProjectionMatrix()
    function roofDelta(slope,lateral=0){
      camera.position.set(lateral*(strip.y+.55)/slope,.55,strip.z+(strip.y+.55)/slope)
      camera.lookAt(lateral*strip.y/slope,0,strip.z+strip.y/slope)
      const initial=pixels(studio,roofRain),width=strip.w
      strip.w=0
      const disabled=pixels(studio,roofRain)
      strip.w=width
      return delta(disabled,initial)
    }
    result.visibleRoof=roofDelta(.245)
    result.hiddenRoof=roofDelta(.46)
    result.portRoof=roofDelta(.39,-.52)
    result.starboardRoof=roofDelta(.39,.52)
    const highBrake=sport.body.userData.stopLens.userData
    highBrake.tailLight=new THREE.Vector3(.12,.12,utility.length)
    result.recessedRoof=roofDelta(.245)
    highBrake.tailLight.z=utility.length*.8
    result.exposedRoof=roofDelta(.245)
    delete highBrake.tailLight
    result.restoredRoof=roofDelta(.245)
    const paint=sport.finish.find(material=>material.isMeshPhysicalMaterial)
    function coatDelta(height,depth=0,lateral=1,across=5,along=0){
      camera.position.set(lateral+across,along?.18:.58,depth+along)
      camera.lookAt(lateral,-height,depth)
      const rows=frame=>{
        const center=new Uint8Array(56*10*4)
        for(let row=0;row<10;row++){
          const offset=((135+row)*480+212)*4
          center.set(frame.subarray(offset,offset+56*4),row*56*4)
        }
        return center
      }
      paint.color.setHex(0x142ce0)
      const blue=rows(pixels(studio,roofRain))
      paint.color.setHex(0xfa2807)
      const red=rows(pixels(studio,roofRain))
      sport.root.visible=false
      const background=rows(pixels(studio,roofRain))
      sport.root.visible=true
      return {...delta(blue,red),visible:delta(background,red).changed}
    }
    result.paintedDoor=coatDelta(.91)
    result.sideGlass=coatDelta(1.29)
    result.lowerCorner=coatDelta(1.15,-.465)
    result.upperPillar=coatDelta(1.34,-.465)
    camera.fov=3;camera.updateProjectionMatrix()
    result.obliqueWindshield=coatDelta(1.28,-1.335,0,10,-9)
    result.obliqueRear=coatDelta(1.3,2.407,0,-6,4.5)
    result.obliqueSide=coatDelta(1.21,.16,.99,2,-5)
    result.obliqueOpposite=coatDelta(1.21,.16,-.99,-2,5)
    camera.fov=11;camera.updateProjectionMatrix()
    for(const mesh of sport.body.children)if(mesh.geometry?.userData.windowPosts)delete mesh.geometry.userData.windowPosts
    const plain=rainReflections(renderer,[sport])
    function dividerDelta(depth){
      camera.position.set(6,.58,depth)
      camera.lookAt(1,-1.29,depth)
      const middle=frame=>frame.subarray(480*135*4,480*145*4)
      return delta(middle(pixels(studio,roofRain)),middle(pixels(studio,plain)))
    }
    result.dividedWindows=dividerDelta(.35)
    result.quarterWindows=dividerDelta(1.22)
    plain.dispose();roofRain.dispose();dispose(sport.root)
    studio.remove(sport.root)
    const coupe=cars.find(entry=>entry.id===33),porsche=vehicle(coupe,coupe.color,false)
    porsche.root.traverse(part=>part.layers.set(1))
    studio.add(porsche.root)
    const withPost=rainReflections(renderer,[porsche])
    for(const mesh of porsche.body.children)if(mesh.geometry?.userData.windowPosts)delete mesh.geometry.userData.windowPosts
    const withoutPost=rainReflections(renderer,[porsche])
    function postLocation(height){
      camera.position.set(6,.58,.575)
      camera.lookAt(.85,-height,.575)
      const before=pixels(studio,withPost),after=pixels(studio,withoutPost)
      let count=0,center=0
      for(let index=480*135;index<480*145;index++){
        if(after[index*4+2]-before[index*4+2]<4)continue
        center+=index%480;count++
      }
      return {count,center:count?center/count:0}
    }
    result.lowerPost=postLocation(.92)
    result.upperPost=postLocation(1.065)
    withPost.dispose();withoutPost.dispose();dispose(porsche.root)
    renderer.dispose()
    return result
  }
  const car=cars.find(entry=>entry.id===(edge?edgeCar:33))
  if(!car)throw Error('Unknown vehicle ID: '+edgeCar)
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
      const descending=side=>{
        probe.update(profile,true,{road,side})
        wall.visible=false
        const frame=pixels(profile)
        wall.visible=true
        const width=context.drawingBufferWidth,mid=context.drawingBufferHeight/2
        return frame.slice((mid-4)*width*4,(mid+4)*width*4)
      }
      wall.position.x=direction*2
      sample.position.y=1.45
      camera.position.set(0,2.8,3);camera.lookAt(0,1.45,0)
      const distant=descending(0)
      result[name+'Descending']=delta(distant,descending(direction*9.02))
      result[name+'GroundFirst']=delta(distant,descending(direction*3))
      sample.position.y=1
      camera.position.set(0,1,3);camera.lookAt(0,1,0)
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
      const points=Array.from({length:2000},(_,index)=>({x:0,y:0,z:station-index*3,yaw:0,rx:1,rz:0}))
      if(id==='JP')Object.assign(points[Math.round(4691/3)],{y:9.8,z:0,grade:.08,rx:-Math.sin(.610865),rz:Math.cos(.610865)})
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
      const floorHull=window.modules.trafficEnvelope(model).tray.floor
      const originalTray=floorHull.clone()
      const eye=floorHull.w+.035
      sample.position.y=eye
      camera.position.y=eye;camera.lookAt(0,eye,0)
      wall.scale.set(.32,.55,1)
      const underbody=passing(0,0,true)
      floorHull.x=0
      result.openFloor=delta(underbody,passing(0,0,true))
      floorHull.copy(originalTray)
      result.closedFloor=delta(underbody,passing(0,0,true))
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
        let vectors=0,traffic=0,probes=0
        for(let index=0;index<count;index++){
          const {type,size,name}=context.getActiveUniform(program,index)
          const rows=type===context.FLOAT_MAT4?4:type===context.FLOAT_MAT3?3:type===context.FLOAT_MAT2?2:1
          vectors+=size*rows
          if(name.startsWith('traffic'))traffic+=size*rows
          if(type===context.SAMPLER_CUBE&&name.startsWith('probe'))probes+=size
        }
        return {vectors,traffic,probes}
      }
      result.paintSlots=activeSlots(rig.finish[1])
      result.glassSlots=activeSlots(rig.finish[0])
      renderer.setDrawingBufferSize(480/1.35,280/1.35,1.35)
      const photoBlue=opponentPaint('#0156fe')
      result.snapshot=delta(damagedBlue,photoBlue)
      result.photoTint=delta(photoBlue,opponentPaint('#ff1101'))
      result.photoPaint=activeSlots(rig.finish[1])
      result.photoGlass=activeSlots(rig.finish[0])
      renderer.setDrawingBufferSize(600,350,.8)
      result.fastSnapshot=delta(damagedBlue,opponentPaint('#0156fe'))
      renderer.setDrawingBufferSize(240,140,2)
      result.returnRace=delta(damagedBlue,opponentPaint('#0156fe'))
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
    const spray={settings:{wet:true},x:0,z:0,yaw:0,progress:0,car,path:{track:{length:3337,city:true}}}
    function sprayPanel(material,distance,side,clock=.4){
      droplets.render(panel,camera,0,0,51)
      const motion={...spray,clock,rivals:side===null?[]:[{...rival,side}]}
      droplets.render(panel,camera,clock,0,51,motion)
      return sampleFinish(material,distance)
    }
    const beforeArrival=(rival.distance-car.length*.5)/rival.speed*.5
    result.earlySpray=delta(sprayPanel(glass,.42,null,beforeArrival),sprayPanel(glass,.42,-1.1,beforeArrival))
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
          const rimProfile=hub.z<0?bounds.low.w:bounds.high.w
          const rim=rimProfile<0?-rimProfile%64*.00635:rimProfile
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
    function wallPass(id,side,distance,level=0,center=561){
      const width=5.5,span=width+5.52-(id==='MC'?1.475:id==='US7'||id==='US8'?.075:0)
      const get=index=>Object.assign(new THREE.Vector3((index-center)*3,level,distance-side*span),{rx:0,rz:1,bank:0,width})
      const track={...tracks.find(entry=>entry.id===id),id,width,length:6000}
      const pass=rainReflections(renderer,[rig],{track,count:2000,step:3,get})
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
    result.glenInner=wallPass('US5',1,3,-1,1667)
    result.glenOuter=wallPass('US5',-1,3,-1,1667)
    result.glenBothLow=wallPass('US5',-1,3,-1,1301)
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
    const streetTread=wear=>{
      rig.animate(0,0,false,Array.from({length:4},()=>({water:1,wear})))
      return pixels(studio,aero)
    }
    camera.position.set(.8,.24,3.7);camera.lookAt(.8,0,2.08)
    camera.fov=11;camera.updateProjectionMatrix()
    const fresh=streetTread(0)
    function treadDelta(before,after){
      let lighter=0,darker=0
      for(let pixel=0;pixel<before.length;pixel+=4){
        const gain=after[pixel]+after[pixel+1]+after[pixel+2]-before[pixel]-before[pixel+1]-before[pixel+2]
        if(gain>0)lighter++
        if(gain<0)darker++
      }
      return {...delta(before,after),lighter,darker}
    }
    result.wornTread=treadDelta(fresh,streetTread(1))
    result.freshTread=treadDelta(fresh,streetTread(0))
    camera.position.set(.8,1.1,18);camera.lookAt(.8,0,5)
    result.farTread=treadDelta(streetTread(0),streetTread(1))
    aero.dispose()
    studio.remove(rig.root)
    const absolut=cars.find(entry=>entry.id===26)
    camera.position.set(5.2,.68,0);camera.lookAt(0,0,0)
    camera.fov=38;camera.updateProjectionMatrix()
    for(const low of [false,true]){
      const model=vehicle(absolut,absolut.color,low),pass=rainReflections(renderer,[model])
      model.root.traverse(part=>part.layers.set(1))
      studio.add(model.root)
      const heat=front=>{
        model.animate(0,0,false,Array.from({length:4},(_,index)=>({brakeTemp:(index<2)===front?1100:80})))
        return pixels(studio,pass)
      }
      const initial=heat(null),label=low?'rival':'player'
      result[label+'JeskoFront']=delta(initial,heat(true))
      result[label+'JeskoRear']=delta(initial,heat(false))
      result[label+'JeskoCold']=delta(initial,heat(null))
      pass.dispose();studio.remove(model.root);dispose(model.root)
    }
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
      const dark=capture(false,null),lit=capture(true,null)
      let energy=0,count=0,excluded=0
      for(let index=0;index<active.length*.78;index+=4){
        const gain=active[index]-released[index]
        if(lit[index]!==dark[index]){
          excluded+=Math.max(0,gain)
          continue
        }
        if(gain>0)energy+=gain
        if(gain>8)count++
      }
      result[pitch.toFixed(1)]={direct:delta(dark,lit).changed,count,energy,excluded}
    }
    reflection.dispose();renderer.dispose()
    return {id:car.id,name:car.name,frames:result}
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
  function galleryBudget(){
    const program=context.getParameter(context.CURRENT_PROGRAM)
    const active=context.getProgramParameter(program,context.ACTIVE_UNIFORMS)
    let vectors=0,vehicles=0,samplers=0,wallSamples=0
    for(let index=0;index<active;index++){
      const uniform=context.getActiveUniform(program,index)
      if(/^vehicleHulls\[(\d+)\]\.sphere$/.test(uniform.name))vehicles++
      if(uniform.name==='wallSegments[0]')wallSamples=uniform.size
      if(uniform.type===context.SAMPLER_2D||uniform.type===context.SAMPLER_CUBE)samplers+=uniform.size
      if(!['projectionMatrix','modelViewMatrix'].includes(uniform.name))vectors+=uniform.size*(uniform.type===context.FLOAT_MAT4?4:1)
    }
    return {vectors,vehicles,samplers,wallSamples,available:context.getParameter(context.MAX_FRAGMENT_UNIFORM_VECTORS)}
  }
  result.galleryBudget=galleryBudget()
  result.galleryStatic=delta(full,captureConvoy())
  const liveTextures=renderer.info.memory.textures
  const maxSide=renderer.capabilities.maxTextureSize,priorRender=studio.onBeforeRender
  try{
    renderer.capabilities.maxTextureSize=240
    studio.onBeforeRender=()=>{
      const target=renderer.getRenderTarget()
      result.reducedTarget={width:target.width,height:target.height,depthWidth:target.depthTexture.image.width,depthHeight:target.depthTexture.image.height}
    }
    const reduced=captureConvoy()
    result.reducedStatic=delta(reduced,captureConvoy())
    result.reducedDetail=delta(full,reduced)
  }finally{
    renderer.capabilities.maxTextureSize=maxSide
    studio.onBeforeRender=priorRender
  }
  result.restoredTarget=delta(full,captureConvoy())
  for(const ratio of [1.35,.8,2,.8,1.35,2]){
    renderer.setPixelRatio(ratio)
    const view=captureConvoy()
    const key=ratio===2?'galleryBudget':ratio===1.35?'balancedBudget':'fastBudget'
    const slots=galleryBudget()
    if(result[key]&&JSON.stringify(slots)!==JSON.stringify(result[key]))throw Error('Shader resources drifted after switching to '+ratio)
    result[key]=slots
    const expectedTextures=ratio===2?liveTextures:liveTextures-1
    if(renderer.info.memory.textures!==expectedTextures)throw Error('Unexpected wet reflection atlas residency at '+ratio)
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
  const {hasCatchFence,railInset}=await import('./surface.js')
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
  const wakeTrack={length:5000,width:6}
  const wakeLayer=roadWater({track:wakeTrack})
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
  function sweptWake(heading,steer,contactLength,speed=40,lat=0){
    Object.assign(wakeWheel,{steer,contactLength})
    Object.assign(wakeCar,{progress:4998,yaw:heading,speed,lat,side:-wakeWheel.offset*Math.cos(heading)})
    wakeLayer.update(0,wakeCar)
    wakeCar.progress+=4
    wakeLayer.update(.1,wakeCar)
    const start=(Math.floor(5000*4)&255)*192
    const strip=wakeData.subarray(start,start+192)
    return strip.reduce((sum,level)=>sum+level,0)
  }
  const straightWake=sweptWake(0,0,.12)
  for(const sign of [-1,1]){
    const sideways=sweptWake(sign*Math.PI/2,0,.12,0,-sign*40)
    assert.ok(Math.abs(sideways/straightWake-.12/wakeWheel.treadWidth)<.01,'Sideways water displacement should follow the loaded contact length')
    assert.equal(sweptWake(sign*.4,-sign*.4,.12),straightWake,'Countersteering should align the footprint with the road')
    const steered=sweptWake(0,sign*.4,.12)
    assert.ok(steered>sideways&&steered<straightWake,'A turned contact should project both dimensions')
    assert.ok(sweptWake(sign*Math.PI/2,0,.18,0,-sign*40)>sideways,'A longer contact should wet a wider strip during a slide')
  }
  assert.equal(sweptWake(Math.PI,0,.12,-40),straightWake)
  assert.equal(sweptWake(.4,.2,undefined),straightWake)
  wakeWheel.looseShare=1
  assert.equal(sweptWake(0,0,.12),0)
  wakeTrack.city=true
  assert.equal(sweptWake(0,0,.12),straightWake,'Paved street runoff should still displace water')
  wakeWheel.looseShare=0;wakeTrack.city=false
  for(const sign of [-1,1]){
    wakeWheel.offset=sign*.8
    wakeWheel.shoulderBias=.7
    const biased=sweptWake(0,0,.12)
    assert.ok(Math.abs(biased-straightWake)<=3,'Transverse pressure should redistribute the wake without adding water')
    assert.ok(wakeAt(5000,-sign/16)>wakeAt(5000,sign/16),'The loaded inner shoulder should clear more water')
    wakeWheel.shoulderBias=-.7
    sweptWake(0,0,.12)
    assert.ok(wakeAt(5000,-sign/16)<wakeAt(5000,sign/16),'Outer shoulder loading should reverse the wake gradient')
  }
  wakeWheel.offset=wakeWheel.shoulderBias=0
  wakeCar.side=wakeCar.yaw=wakeCar.lat=wakeWheel.steer=0
  for(const fps of [15,24,30,60,90,120,144,165,240]){
    wakeCar.speed=40;wakeCar.progress=4998
    wakeLayer.update(0,wakeCar)
    wakeCar.progress=5002
    wakeLayer.update(.1,wakeCar)
    const initial=wakeAt(5000)
    assert.ok(wakeAt(4999)<initial&&wakeAt(5001)>initial,'Water should begin to return before the wheel reaches the end of a frame')
    wakeCar.speed=0
    const stoppedVersion=wakeTexture.version
    for(let step=1;step<=fps;step++){
      const before=wakeAt(5000),version=wakeTexture.version
      wakeLayer.update(.1+step/fps,wakeCar)
      if(before!==wakeAt(5000))assert.equal(wakeTexture.version,version+1,'Changed tyre marks must reach the renderer immediately')
    }
    assert.equal(wakeTexture.version-stoppedVersion,Math.min(30,fps),'A stopped car should only upload water recovery ticks at '+fps+' FPS')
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
  const headMesh=new THREE.Mesh(headlamp,new THREE.MeshBasicMaterial({color:0xf3feff}))
  body.add(headMesh)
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
  assert.ok(uniformBudget>0&&uniformBudget<=217,'WebGL2 fragment uniform budget exceeded')
  const screen=new THREE.Vector2(),output=new THREE.Vector2(),capabilities={maxTextureSize:4096}
  let selectedRatio=2,currentTarget,disposals=0
  const limited=rainReflections({...tunnelRenderer,capabilities,getPixelRatio:()=>selectedRatio,getDrawingBufferSize:size=>size.copy(screen),
    setRenderTarget(target){
      if(!target)return
      if(!currentTarget){
        currentTarget=target
        target.addEventListener('dispose',()=>disposals++)
      }else assert.equal(target,currentTarget)
      output.set(target.width,target.height)
    },render(view){
      if(view===scene)return
      const {rainFrame}=view.children[0].material.uniforms
      assert.ok(Math.abs(rainFrame.value.x*output.x-1)<1e-8&&Math.abs(rainFrame.value.y*output.y-1)<1e-8,'SSR sampling must follow constrained target dimensions')
      assert.equal(rainFrame.value.w,+!output.equals(screen),'Only scaled targets need filtered surface depth')
    }})
  for(const [width,height,expected] of [[7680,4320,[4096,2304]],[4320,7680,[2304,4096]],[15360,2,[4096,1]],[1920,1080,[1920,1080]]]){
    screen.set(width,height)
    limited.render(scene,camera,0)
    assert.deepEqual(output.toArray(),expected,'Wet roads should fit the texture limit while retaining the viewport aspect ratio')
  }
  capabilities.maxTextureSize=16384
  for(const [ratio,capWidth,capHeight] of [[2,5120,2880],[1.35,3840,2160],[.8,2560,1440],[2,5120,2880]]){
    selectedRatio=ratio
    for(const [width,height] of [[7680,4320],[4320,7680],[8192,2160],[3300,9000],[capWidth,capHeight],[capWidth+1,capHeight],[1920,1080]]){
      screen.set(width,height)
      limited.render(scene,camera,0)
      const pixels=capWidth*capHeight
      assert.ok(output.x*output.y<=pixels,'Colour and depth should honour the selected pixel budget')
      if(width*height<=pixels)assert.deepEqual(output.toArray(),screen.toArray())
      else{
        assert.ok(output.x*output.y>pixels*.999,'Ultra-wide or portrait targets should use their available budget')
        assert.ok(Math.abs(output.x*height-output.y*width)<=Math.max(width,height),'Aspect ratio should remain within one texel')
      }
    }
  }
  screen.set(7680,4320)
  limited.render(scene,camera,0)
  const initialDisposals=disposals
  for(const [width,height,expected] of [[15360,8640,0],[5120,2880,0],[0,0,0],[4320,7680,1],[780,1688,2],[780,1688,2]]){
    screen.set(width,height)
    limited.render(scene,camera,0)
    assert.equal(disposals-initialDisposals,expected,'Supersampling changes should only release the target when the constrained dimensions change')
  }
  limited.dispose()
  assert.equal(disposals-initialDisposals,3,'Closing the wet road must free the final mobile-size target')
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
  station=2609
  aligned.render(scene,survey,0,station)
  assert.ok(reads<100,'Initial shelter sampling should stay within the bridge neighbourhood')
  for(const position of [2610,-45,bridge.track.length+24,bridge.track.length*3+2609]){
    station=position
    reads=0
    aligned.render(scene,survey,0,station)
    assert.ok(reads<=38,'Known progress should not search other track sections')
  }
  assert.equal(reads,34,'Returning to the bridge should refresh both walls and reuse the cached deck planes')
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
  const glenRoute=route(glen)
  for(const path of [bridge,glenRoute]){
    let low=0,high=0
    const rails=rainReflections({...tunnelRenderer,render(view){
      if(view===scene)return
      const {defines,uniforms}=view.children[0].material
      const count=defines.WALL_COUNT,start=Math.round(uniforms.wallFrame.value.x/path.step)
      for(const side of [-1,1]){
        const mask=uniforms.wallSegments.value[side<0?count:count*2+1].w
        assert.equal(mask,Math.fround(mask))
        for(let panel=0;panel<count*2;panel++){
          const distance=(start+panel+.5)*path.step
          const fenced=hasCatchFence(path.track.id,distance,side)
          assert.equal((mask&(1<<panel))===0,fenced,'Wet road fence coverage mismatch at '+distance)
          if(fenced)high++;else low++
        }
      }
    }},[],path)
    for(let row=0;row<path.count;row+=16)rails.render(scene,survey,0,row*path.step)
    rails.dispose()
    assert.ok(low>0&&high>low)
  }
  const galleryStation=glen.landmarks[0].exit+49
  const galleryIndex=Math.round(galleryStation/glenRoute.step),galleryCenter=glenRoute.get(galleryIndex)
  const [leftPier,rightPier]=[-1,1].map(side=>{
    let reach=glen.width+5.52
    for(let index=-2;index<=Math.ceil(23/glenRoute.step);index++){
      const point=glenRoute.get(galleryIndex+index),offset=side*(point.width+5.52-railInset(point,side))
      const east=point.x+offset*point.rx-galleryCenter.x,south=point.z+offset*point.rz-galleryCenter.z
      reach=Math.max(reach,side*(east*galleryCenter.rx+south*galleryCenter.rz))
    }
    return side*(reach+4.12)
  })
  for(const [code,at,depth,turn,level,half,across=0] of [
    ['FR',759,6,0,-3.5,null],['CA',1740,14.9,0,6.305,47],['AE',4340,13.4,0,8.315,null],
    ['SG',null,34.63,-.159,17.59,126],['US2',null,41.2,.23,7.2,80.5],
    ['US5',glen.glenBridge,3.6,0,6.64,28.05,1.85],['US5',galleryStation,7.35,0,6.028,(rightPier-leftPier)*.5+2.56,(rightPier+leftPier)*.5],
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
    const {probeBefore,probeAfter}=shader.uniforms
    for(const supported of [true,false]){
      renderer.extensions.has=()=>supported
      renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
      probe.update(scene,false,{clock:5.35})
      now+=380;root.position.x+=8
      probe.update(scene,false,{clock:5.73})
      assert.notEqual(probeBefore.value,probeAfter.value,'The moving probe must have two distinct texture captures')
      for(const capture of [probeBefore,probeAfter])assert.equal(capture.value.type,supported?THREE.HalfFloatType:THREE.UnsignedByteType,'Both capture targets must follow the restored framebuffer format')
    }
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
    assert.ok(captured.equals(pose.samplePosition),'The prior capture position must stay fixed during motion')
    const daytona={track:{id:'US7',length:4023}}
    probe.update(scene,true,{road:{...road,width:7.5},side:0,path:daytona})
    assert.ok(Math.abs(shader.uniforms.barrierFrame.value.w-12.945)<1e-6,'Daytona wall face should follow its banking inset')
    assert.deepEqual(shader.uniforms.barrierLimits.value.toArray(),[.921,1.244,4.54,0])
    assert.deepEqual(shader.uniforms.fenceCoverage.value.toArray(),[0,1])
    for(const [progress,left,right] of [[2500,1,1],[2510,1,0],[2600,0,0],[2655,1,1]]){
      probe.update(scene,true,{road,side:0,path:bridge,progress})
      assert.deepEqual(shader.uniforms.fenceCoverage.value.toArray(),[left,right])
    }
    for(const [distance,left,right] of [[293,1,1],[294,1,0],[408,1,1],[1296,0,1],[1362,0,0],[1908,1,0],[1920,1,1],
      [3100,1,1],[3200,0,0],[3895,0,0],[4277,0,0],[4279,1,0],[4411,1,1],[5001,1,0],[5100,1,1]]){
      for(const lap of [-1,0,1]){
        probe.update(scene,true,{road,side:0,path:glenRoute,progress:distance+lap*glen.length})
        assert.deepEqual(shader.uniforms.fenceCoverage.value.toArray(),[left,right])
      }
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
  for(const [reach,pattern,level,expected] of [[.08,0,0,2],[.128,22,0,1408],[.128,22,1,16776576],[.2325,31,1,16777215]]){
    const channels={reach,pattern}
    const state={channels,condition:{value:{x:level,y:level}},dirt:{value:level},drainage:{value:{x:0}}}
    const original=tyre.material
    tyre.material=new THREE.MeshStandardMaterial()
    tyre.material.userData=state
    const boundary=reflectionHulls([{...rig}])
    boundary.update(camera,0)
    const code=Math.fround(boundary.uniforms.vehicleHulls.value[0].axes[0].w)
    assert.equal(code,expected,'Packed road tyre profile must remain exact in a float32 uniform')
    assert.equal(reflectedWidth(code),reach)
    tyre.material.dispose()
    tyre.material=original
  }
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
  tail.position.z=-.018
  headMesh.matrixAutoUpdate=false
  headMesh.matrix.makeTranslation(0,0,.025)
  reflected.update(camera,2)
  assert.ok(Math.abs(rightLamp.z-start+.018)<1e-6,'Tail lamp housing motion must update its reflection')
  assert.ok(Math.abs(front[1].z-normal-.025)<1e-6,'Headlight housing motion must respect its local matrix')
  tail.position.z=0
  headMesh.matrixAutoUpdate=true
  reflected.update(camera,2)
  assert.ok(Math.abs(rightLamp.z-start)<1e-6&&Math.abs(front[1].z-normal)<1e-6,'Repaired lamp housings should return to their initial positions')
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
  const insetLens=new THREE.BufferGeometry()
  insetLens.setAttribute('position',new THREE.Float32BufferAttribute([
    .53,.60,-2, .83,.60,-2, .83,.68,-2, .53,.68,-2, .68,.64,-.6
  ],3))
  insetLens.setIndex([0,1,4, 1,2,4, 2,3,4, 3,0,4])
  headMesh.geometry=insetLens
  const patches=[]
  const patchRenderer={copyTextureToTexture(source,target,region,origin){
    assert.equal(source,target)
    assert.deepEqual(region.min,origin)
    patches.push([...region.min.toArray(),...region.max.toArray()])
  }}
  reflected.update(camera,2,patchRenderer)
  reflected.update(camera,2,patchRenderer)
  assert.deepEqual(patches,[[288,224,384,256]],'A single right headlight should update once, without its neighbours')
  const lensMap=reflected.uniforms.rimAtlas.value.image
  const occlusion=(column,row)=>lensMap.data[2*((lensMap.height-32+row)*lensMap.width+288+column)+1]
  for(const row of [8,16,23]){
    for(const column of [2,23,72,92])assert.equal(occlusion(column,row),0,'Retain the visible edges of a recessed lamp')
    for(const column of [24,48,71])assert.equal(occlusion(column,row),255,'Clip the center of the lamp at the front depth plane')
  }
  const insetIndices=insetLens.index.array.slice()
  insetLens.setIndex([0,1,2, 0,2,3, 0,0,0, 0,0,0])
  reflected.update(camera,2,patchRenderer)
  assert.equal(occlusion(48,16),0,'A new index buffer should fill the opening without moving any vertices')
  insetLens.index.array.set(insetIndices)
  insetLens.index.needsUpdate=true
  reflected.update(camera,2,patchRenderer)
  assert.equal(occlusion(48,16),255,'Reindexing the same buffer should restore the recessed lamp')
  assert.equal(patches.length,3,'Each topology change should update the right headlamp exactly once')
  headMesh.geometry=headlamp
  insetLens.dispose()
  reflected.update(camera,2)
  assert.equal(Math.fround(front[1].w),curved,'Restore the original bowed headlamp profile after a lens change')
  const tray=reflected.uniforms.vehicleHulls.value[0].floorBox
  assert.equal(tray.w,600+4096*400,'The 40 mm floor must start 60 mm above ground')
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
    for(const section of [root,body]){
      section.visible=false
      clarity(-4,.1)
      assert.equal(shape.sphere.w,0,'Hidden vehicles must not occlude the road')
      section.visible=true
      assert.equal(clarity(-14,.2),1,'Reappearing wheels must not blur from hidden rotations')
      assert.ok(shape.sphere.w>0,'The first visible frame should include the restored hull')
      clarity(0,0)
    }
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
    axle.rotation.x-=90/fps
    root.updateMatrixWorld()
    spinning.update(camera,2+1/fps)
    assert.equal(Math.floor(Math.fround(tireMotion.x)/131072),126,'A stopped wheel must discard the preceding exposure at '+fps+' FPS')
    assert.equal(Math.fround(tireMotion.x)%512,Math.round(axle.rotation.x*256/Math.PI)&511,'A locked wheel must retain the last phase')
    spinning.update(camera,2+1/fps)
    assert.equal(Math.floor(Math.fround(tireMotion.x)/131072),126,'Pausing at wheel lock must retain its sharp edges')
    glass.userData.spokeSweep.value=45/360
    spinning.update(camera,2+1/fps)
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

function mockCanvas(){
  const context=new Proxy({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),
    getImageData:(left,top,width,height)=>context.createImageData(width,height),
    createRadialGradient:()=>({addColorStop(){}})},{get:(target,name)=>target[name]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
}

function unpackAxle(Vector3,packed){
  const axis=new Vector3().copy(packed)
  if(axis.x>1)axis.x=Math.sqrt(Math.max(0,1-axis.y**2-axis.z**2))
  return axis
}

function reflectedWidth(code){
  if(code>1)return Math.fround(code)%64===0?.128:(Math.fround(code)%64+30)*.0025
  return code<0?-Math.fround(code)%2048/4096:code
}

function inspectEnamel(pivot,packed,key){
  const caliper=pivot.children.find(mesh=>mesh.material?.name==='wheel-caliper')
  const {material,geometry}=caliper
  const enamel=material.color.clone()
  if(material.vertexColors)enamel.multiply(enamel.clone().fromBufferAttribute(geometry.attributes.color,0))
  const channels=[64,2048,65536].map(factor=>(Math.floor(-packed/factor)%32/31)**2)
  enamel.toArray().forEach((value,channel)=>assert.ok(Math.abs(channels[channel]-value)<.033,key+' caliper enamel should match the painted casting'))
}

async function checkCastings(){
  mockCanvas()
  const THREE=await import('three')
  const {cars}=await import('./catalog.js')
  const {vehicle,dispose}=await import('./models.js')
  const {reflectionHulls}=await import('./reflection-hulls.js')
  const cast=new THREE.Raycaster(),hits=[]
  const groups=[0,.24,.58,.96].flatMap(slope=>[1,-1].map(face=>({slope,face,rays:0,former:0,projected:0,double:0,adaptive:0})))
  let wheels=0
  const validation=new Set([6,16,24,34,39,55])
  for(const low of [false,true])for(const id of [27,31,33,47,52,57,...validation,0,3,4,5,12,28,35,38,44,49,59,61]){
    const independent=validation.has(id)
    const car=cars.find(entry=>entry.id===id),model=vehicle(car,car.color,low)
    const {rimAtlas}=reflectionHulls([model]).uniforms
    const {data,width}=rimAtlas.value.image
    const mounts=model.root.children.filter(child=>child.isGroup&&child!==model.body&&child.children[0]?.isGroup)
    for(const [wheel,pivot] of mounts.entries()){
      const panel=pivot.children.find(mesh=>mesh.material?.name==='wheel-caliper')
      const disc=pivot.children[0].children.find(mesh=>mesh.material?.name==='wheel-brake')
      const fit=pivot.userData.brakeFit,side=Math.sign(pivot.position.x),direction=pivot.position.z<0?1:-1
      const span=.4+.03*Math.round(((disc.material.userData.caliperShade?.value.z??.56)-.4)/.03)
      panel.updateWorldMatrix(true,false)
      wheels++
      for(const group of groups){
        const {slope,face}=group,depth=(data[512*wheel+(face>0?2:3)]-128)*.002
        const surface=fit.plane-(face>0?0:fit.thickness)
        const discDepth=(data[512*wheel+(face>0?0:1)]-128)*.002
        const radius=Math.round(fit.rotor/fit.rim*255)*fit.rim/255
        const origin=2*(wheel*256+48+width*(face>0?16:144))+1
        const lookup=(across,reach)=>{
          const column=Math.floor(80+100*across),row=Math.floor(100*reach-40)
          return column>=0&&column<160&&row>=0&&row<80&&data[origin+2*(column+row*width)]>=128
        }
        for(let sample=0;sample<72;sample++){
          const across=((independent?sample*97+wheel*37:sample*83+wheel*23)%144-71.5)*.01
          const reach=.445+(sample*(independent?41:37)%71)*.01
          const angle=(sample+wheel)*2.39996323,vertical=slope*Math.cos(angle),along=slope*Math.sin(angle)
          const start=depth+face*.005,scale=Math.hypot(1,slope)
          cast.ray.origin.set(side*start,radius*across-.005*vertical,direction*(radius*reach-.005*along)).applyMatrix4(pivot.matrixWorld)
          cast.ray.direction.set(-side*face,vertical,direction*along).transformDirection(pivot.matrixWorld)
          cast.far=Math.abs(start-surface)*scale
          hits.length=0
          cast.intersectObject(panel,false,hits)
          const hit=hits.length>0,delta=Math.abs(depth-discDepth)/radius
          const previous=Math.abs(across)<span&&reach>.625&&reach+.45*across*across<1.06
          const test=rate=>lookup(across+rate*vertical*delta,reach+rate*along*delta)
          const interval=Math.min(.8,.017/Math.max(.001,Math.abs(depth-discDepth)))
          group.rays++
          group.former+=Number(previous!==hit)
          group.projected+=Number(test(0)!==hit)
          group.double+=Number((test(.2)||test(.7))!==hit)
          group.adaptive+=Number((test(.15)||test(.15+interval))!==hit)
        }
      }
    }
    rimAtlas.value.dispose();dispose(model.root)
  }
  assert.equal(wheels,192)
  console.table(groups)
  for(const group of groups){
    assert.ok(group.projected<group.former,'The model footprint should improve the fixed housing approximation')
    assert.ok(group.double<=group.projected&&group.double<group.rays*.05,'Paired casting samples should preserve oblique coverage')
    assert.ok(group.adaptive<=group.double&&group.adaptive<group.rays*.025,'Sampling with physical depth should track the casting walls')
  }
}

async function checkOpenings(){
  mockCanvas()
  const THREE=await import('three')
  const {cars}=await import('./catalog.js')
  const {vehicle,dispose}=await import('./models.js')
  const {reflectionHulls}=await import('./reflection-hulls.js')
  const {paintProbe}=await import('./reflections.js')
  const {deformation}=await import('./crumple.js')
  let faces=0
  const renderer={domElement:new EventTarget(),shadowMap:{},xr:{enabled:false},coordinateSystem:THREE.WebGLCoordinateSystem,
    getPixelRatio:()=>2,extensions:{has:()=>false},getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},render(){faces++}}
  const scene=new THREE.Scene(),road={x:0,y:0,z:0,rx:1,rz:0,bank:0}
  const camera=new THREE.PerspectiveCamera(45,16/9,.06,2600)
  camera.position.set(5,.65,0);camera.lookAt(0,.1,0);camera.updateMatrixWorld()
  const low=process.argv.includes('--rival')
  const report=[]
  const gt3=cars.find(car=>car.id===33).wheels.map(wheel=>wheel[2]+.034)
  for(const [id,front,rear,frontLiner,rearLiner] of [[34,.375,.393,.535,.558],[33,...gt3,.465,.536],[6,.387,.387],[38,.329,.348,.456,.456]]){
    const car=cars.find(item=>item.id===id),rig=vehicle(car,car.color,low)
    const paint=new THREE.MeshStandardMaterial(),shader={uniforms:{},vertexShader:'',fragmentShader:''}
    const probe=paintProbe(renderer,{root:new THREE.Group(),finish:[paint]},2,[rig])
    const rival={road,side:2.65},sim={car,road,rivals:[rival],clock:0}
    const profile=reflectionHulls([rig]),hull=profile.uniforms.vehicleHulls.value[0]
    const mounts=rig.root.children.filter(child=>child.isGroup&&child!==rig.body&&child.children[0]?.isGroup)
    assert.equal(mounts.length,4,car.name+' must have four mounted wheel carriers')
    let peak=0,former=0,drift=0,turns=0,samples=0,edgeJump=0
    const initial=[]
    let trayChecks=0
    for(let frame=0;frame<=60;frame++){
      const steer=.44*Math.sin(frame*Math.PI/30),pitch=.052*Math.sin(frame*Math.PI/15)
      rig.body.rotation.set(pitch,0,steer*.13)
      rig.animate(0,0,false,Array.from({length:4},(_,index)=>({steer:index<2?steer:0,camber:-.04,bump:.02*Math.sin(frame*.34+index)})))
      rig.root.updateMatrixWorld(true)
      profile.update(camera,frame/60)
      sim.clock=frame/60
      probe.update(scene,true,sim)
      if(!frame)paint.onBeforeCompile(shader)
      const pose=shader.uniforms.trafficAfter.value[0]
      assert.equal(pose.center.w,2+Math.floor(hull.floorBox.w/4096),'Paint and wet road must use the same measured thickness')
      const lower=Math.fround(pose.low.w),upper=Math.fround(pose.high.w)
      const tray=[lower%4096*.0005,Math.floor(lower/4096)*.001,(upper%4096-2048)*.0005,Math.floor(upper/4096)+4096*(pose.center.w-2)]
      for(const [component,value] of tray.entries())assert.ok(Math.abs(value-hull.floorBox.getComponent(component))<=[.000251,.000501,.000251,0][component],'Paint and wet road must agree on the floor position')
      for(const [index,mount] of mounts.entries()){
        const hub=hull.hubs[index],axis=unpackAxle(THREE.Vector3,hull.axes[index])
        const observed=pose.axes[index]
        assert.equal(observed.x,hull.axes[index].x,'Paint and wet-road reflections must use identical arch shapes')
        assert.ok(axis.distanceTo(unpackAxle(THREE.Vector3,observed))<1e-9,'Reflected steering must follow the same wheel carrier')
        const packed=Math.fround(hull.axes[index].x),radius=hub.w>1?hub.w%4096/4096:hub.w
        assert.ok(packed>1,car.name+' missing arch '+index)
        if(!frame)initial.push(packed)
        assert.equal(packed,initial[index],'Wheel arch must remain fixed to the bodyshell')
        const station=packed%4096*.0005*Math.sign(hub.z),width=radius+(Math.floor(packed/4096)%64)*.001
        const measured=mount.position.z<0?front:rear
        const liner=mount.position.z<0?frontLiner:rearLiner
        if(!low&&liner)assert.ok(Math.abs(.32+Math.floor(packed/262144)*.005-liner)<.002501,car.name+' wheel liner should follow the inner body plane')
        if(!frame)for(const travel of [1,2,4,6]){
          const feather=Math.min(.026,.008+.005*travel)
          let last=1
          for(let step=0;step<=8;step++){
            const separation=width+.004*step
            const weight=THREE.MathUtils.smoothstep(width**2-separation**2,-2*width*feather,0)
            edgeJump=Math.max(edgeJump,Math.abs(weight-last))
            last=weight
          }
          assert.equal(last,0,'Wheel-well shading should end before the broad paint surface')
        }
        const halfWidth=reflectedWidth(hull.axes[index].w)
        assert.ok(Math.abs(halfWidth-reflectedWidth(observed.w))<.000125,'Reflections must agree on tyre width')
        const rim=Math.floor(-Math.fround(observed.w)/2048)*.0001
        assert.ok(Math.abs(rim-mount.userData.brakeFit.rim)<.000051,'Packing the floor dimensions should preserve the rim radius')
        const side=Math.sign(mount.position.x)
        for(const level of [.15,.2,.25,.3])for(const edge of [-1,1]){
          const radialRise=Math.max(0,level-radius)
          const expected=mount.position.z+edge*Math.sqrt(measured**2-radialRise**2)
          const actual=station+edge*Math.sqrt(width**2-radialRise**2)
          peak=Math.max(peak,Math.abs(actual-expected))
          drift=Math.max(drift,Math.abs(hub.z-mount.position.z))
          const offset=new THREE.Vector3(mount.position.x+side*halfWidth-hub.x,level-hub.y,expected-hub.z)
          const axial=offset.dot(axis)
          const gap=offset.addScaledVector(axis,-axial).length()-radius-.027
          if(!frame)former=Math.max(former,gap)
          if(Math.abs(axial)>halfWidth+.078)turns++
          samples++
        }
      }
    }
    assert.ok(peak<.0005&&former>.033&&drift>.012&&turns>0,car.name+' wheel-arch transition')
    assert.ok(edgeJump<.5,'Arch shading should not jump across the lip')
    let now=2000
    Object.defineProperty(performance,'now',{value:()=>now,configurable:true})
    try{
      const pivot=mounts.find(mount=>mount.position.z<0),initialHeight=pivot.position.y
      function advance(time,drop,visible=true,force=false){
        const previous=faces
        now=time;sim.clock=time/1000
        pivot.visible=visible;pivot.position.y=initialHeight-drop
        rig.root.updateMatrixWorld(true)
        probe.update(scene,force,sim)
        return faces-previous
      }
      assert.equal(advance(2000,0,true,true),6)
      assert.equal(advance(2239,.025),0,'Wheel motion must obey the minimum capture interval')
      assert.equal(advance(2240,.025),6,'A loaded flat tyre should refresh the reflection')
      assert.equal(advance(2480,.015),0,'Small bumps should wait for the normal capture')
      assert.equal(advance(2481,0),6,'Returning to normal height should refresh the reflection')
      assert.equal(advance(2721,0,false),6,'A hidden wheel must vacate its reflection')
      assert.equal(advance(2961,.025,false),0,'A hidden wheel must not trigger suspension updates')
      assert.equal(advance(2962,0),6,'Visible wheels should return at the next capture')
      rival.road={...road,z:-5}
      assert.equal(advance(3202,0,true,true),6)
      assert.equal(advance(3442,.025),0,'Front wheel motion on a leading car should wait for the normal capture')
      pivot.position.y=initialHeight
      rival.road=road
      const brakeView=(time,left,right,force=false)=>{
        rig.animate(0,0,false,[{brakeTemp:left},{brakeTemp:right}])
        return advance(time,0,true,force)
      }
      assert.equal(brakeView(3700,80,80,true),6)
      assert.equal(brakeView(3940,80,1100),0,'The opposite wheel must not trigger a capture through the car')
      assert.equal(brakeView(3941,590,1100),0,'Faint disc heat should wait for a regular capture')
      assert.equal(brakeView(3942,1100,1100),6,'A glowing disc on the visible side must refresh the reflection')
      profile.update(camera,3.942)
      const tray=hull.floorBox.clone()
      const originalGlow=hull.brakeGlow.toArray(),rims=[hull.low.w,hull.high.w]
      for(const [index,mount] of mounts.entries()){
        const radius=hull.hubs[index].w
        const caliper=mount.children.find(mesh=>mesh.material?.name==='wheel-caliper')
        if(caliper){
          caliper.visible=false
          profile.update(camera,3.942)
          assert.deepEqual(hull.brakeGlow.toArray(),originalGlow.map((value,slot)=>slot===index?-value:value),'Only the missing caliper should uncover its disc')
          assert.deepEqual([hull.low.w,hull.high.w],rims,'One missing caliper must preserve both axle finishes')
          caliper.visible=true
        }
        const wheel=index%2?mount:mount.children[0]
        wheel.visible=false
        profile.update(camera,3.943)
        assert.ok(hull.hubs[index].w<0&&hull.axes[index].x===initial[index],'The hidden wheel must leave its body opening intact')
        assert.equal(hull.brakeGlow.getComponent(index),0,'Removing a wheel must also remove the reflected disc emission')
        assert.deepEqual(hull.floorBox,tray,'Removing a wheel must leave the floor in place')
        wheel.visible=true
        profile.update(camera,3.944)
        assert.equal(hull.hubs[index].w,radius,'Restoring the wheel must restore its original radius')
        assert.deepEqual(hull.brakeGlow.toArray(),originalGlow,'Restoring the wheel must restore every disc and caliper')
      }
      assert.equal(brakeView(4181,80,80),0,'Disc cooling must obey the minimum interval')
      assert.equal(brakeView(4182,80,80),6,'The cooled disc should no longer illuminate the reflected wheel')
      const pressureView=(time,left,right,camber=0)=>{
        const loaded={load:3000,staticLoad:3000,contactLength:.18}
        rig.animate(0,0,false,[{...loaded,pressureLoss:left,camber},{...loaded,pressureLoss:right}])
        return advance(time,0)
      }
      assert.equal(pressureView(4422,0,.84),0,'Pressure loss behind a vehicle must not refresh its visible side')
      assert.equal(pressureView(4423,.25,0),0,'Minor pressure loss should wait for a regular capture')
      assert.equal(pressureView(4424,.84,0),6,'Visible sidewall collapse should refresh even with no hub travel')
      profile.update(camera,4.424)
      const stationary=shader.uniforms.trafficAfter.value[0].hubs.map(hub=>hub.w)
      assert.deepEqual(stationary,hull.hubs.map(hub=>hub.w),'Both reflection paths should retain the bulge without any hub travel')
      const expanded=stationary.filter(value=>value>=262144)
      assert.equal(expanded.length,1,'Only the deflated tyre should expand laterally')
      assert.equal(Math.floor(expanded[0]/4096)%64,0,'The tyre should keep its original ground height')
      assert.equal(pressureView(4663,0,0),0,'Reinflation must obey the minimum interval')
      assert.equal(pressureView(4664,0,0),6,'The inflated sidewall should replace the flat one')
      assert.equal(pressureView(4904,0,0,-.022),0,'Small camber changes should wait for the next update')
      assert.equal(pressureView(4905,0,0,-.055),6,'A visibly tilted wheel should trigger an earlier capture')
      assert.equal(pressureView(5145,0,0),6,'Repair should restore the original wheel angle')
      const wheelFinish=(time,left,right={})=>{
        rig.animate(0,0,false,[left,right])
        return advance(time,0)
      }
      assert.equal(wheelFinish(5385,{},{dirt:1,rimDamage:1}),0,'Hidden side grime should not affect the capture rate')
      assert.equal(wheelFinish(5386,{dirt:.5,rimDamage:.25}),0,'Light scuffing and soil should wait for the normal capture')
      assert.equal(wheelFinish(5387,{dirt:.91}),6,'Heavy mud on the visible side should refresh the paint reflection')
      assert.equal(wheelFinish(5626,{}),0,'Clean tyres must obey the minimum capture interval')
      assert.equal(wheelFinish(5627,{}),6,'Cleaning should remove the mud from the paint reflection')
      assert.equal(wheelFinish(5867,{rimDamage:.8}),low?0:6,'Only models showing scraped rims should refresh the reflection')
      if(!low)assert.equal(wheelFinish(6107,{}),6,'A repaired rim must return to the paint reflection')
      assert.equal(advance(6350,0,true,true),6)
      assert.equal(wheelFinish(6590,{water:.3},{water:1,wetTyre:true}),0,'Spray and hidden wet tyres should wait for a regular capture')
      assert.equal(wheelFinish(6591,{water:.9}),6,'A soaked wheel should replace the dry reflection')
      assert.equal(wheelFinish(6830,{}),0,'Drying must obey the minimum capture interval')
      assert.equal(wheelFinish(6831,{}),6,'Dry wheels should lose the wet finish')
      assert.equal(wheelFinish(7071,{wetTyre:true}),id===6?6:0,'Only a visible change to rain grooves should trigger a capture')
      assert.equal(wheelFinish(7311,{}),id===6?6:0,'Returning to slicks should remove reflected grooves')
      assert.equal(wheelFinish(7551,{wear:.35,brakeDust:.25},{wear:1,brakeDust:1}),0,'Light dust or hidden tread wear should wait for the usual capture')
      assert.equal(wheelFinish(7552,{wear:.95}),6,'Worn visible rubber should replace the clean reflection')
      assert.equal(wheelFinish(7791,{}),0,'Fresh rubber must obey the minimum interval')
      assert.equal(wheelFinish(7792,{}),6,'New tyres should remove the worn reflection')
      assert.equal(wheelFinish(8032,{brakeDust:.95}),low?0:6,'Only visible disc deposits should trigger a refresh')
      assert.equal(wheelFinish(8272,{}),low?0:6,'A clean rotor should replace visible deposits')
      const wheelDetail=()=>hull.wheelMotion.toArray().map(value=>Math.floor(Math.abs(Math.fround(value))/131072))
      const turning=rig.wheels.map(({rest},index)=>({spin:index*.51,rimSpeed:rest*360,rollingRadius:rest}))
      rig.animate(0,0,false,turning)
      rig.root.updateMatrixWorld(true)
      profile.update(camera,7.4)
      assert.deepEqual(wheelDetail(),[0,0,0,0],car.name+' wheel blur should use current speed after a camera cut')
      turning.forEach((state,index)=>{
        state.spin-=1.45
        if(index===0||index===3)state.rimSpeed=0
      })
      rig.animate(0,0,true,turning)
      rig.root.updateMatrixWorld(true)
      profile.update(camera,7.41)
      assert.deepEqual(wheelDetail(),mounts.map(pivot=>pivot.position.x*pivot.position.z>0?126:0),car.name+' wheel lock should affect only the stopped wheels')
      rig.animate(0,0,false)
      scene.add(rig.root)
      rig.root.position.set(rival.side,.043,0)
      rig.root.rotation.set(.027,0,-.062,'YXZ')
      rig.body.rotation.set(.064,0,-.018)
      rig.body.position.y=-.017
      assert.equal(advance(8500,0,true,true),6)
      const captured=shader.uniforms.trafficAfter.value[0]
      profile.update(camera,8.5)
      assert.equal(captured.samplePosition.w,hull.translation.w,'Paint and water must share the same contact plane orientation')
      const center=()=>new THREE.Vector3(0,.51*car.height,0).applyMatrix4(rig.body.matrixWorld)
      const frame=()=>rig.root.quaternion.clone().multiply(rig.body.quaternion)
      assert.ok(captured.origin.distanceTo(center())<1e-9,'Paint should follow the rendered chassis on a raised kerb')
      assert.ok(captured.captured.angleTo(frame())<1e-7,'Paint should follow the wheelbase slope and suspension roll')
      const saved=captured.samplePosition.clone()
      rig.root.position.y=.021
      rig.root.rotation.x=-.014
      rig.body.rotation.z=.032
      assert.equal(advance(8520,0),0)
      assert.ok(new THREE.Vector3().copy(captured.center).distanceTo(center())<1e-9,'A changing deck should move the live chassis between captures')
      assert.ok(captured.localFrame.angleTo(frame().conjugate())<1e-7,'Live parallax should follow the changing wheelbase attitude')
      assert.ok(saved.equals(captured.samplePosition),'The previous capture must stay anchored')
      const flatTyres=[]
      for(const {index,rest} of rig.wheels)flatTyres[index]={load:3000,staticLoad:3000,contactLength:.18,rollingRadius:rest-.021,pressureLoss:.84}
      rig.animate(0,0,false,flatTyres)
      assert.equal(advance(8750,0,true,true),6)
      profile.update(camera,8.75)
      const compressed=shader.uniforms.trafficAfter.value[0]
      assert.equal(compressed.samplePosition.w,hull.translation.w,'Pressure loss should retain the tilted ground plane')
      for(const [index,hub] of compressed.hubs.entries()){
        assert.equal(hub.w,hull.hubs[index].w,'Paint and water must share the same pressure deformation')
        assert.equal(Math.floor(hub.w/4096)%64,42,'Pressure loss should lower the reflected hub by 21 mm')
        assert.ok(Math.floor(hub.w/262144)>0,'Pressure loss should widen the reflected sidewall')
      }
      const {vertices,indices}=compressed.envelope.tray
      if(vertices){
        const before=compressed.low.w,center=compressed.high.w
        const tailIndices=new Set()
        for(const first of indices)for(let vertex=first;vertex<first+3;vertex++)if(vertices.getZ(vertex)>0)tailIndices.add(vertex)
        const positions=Array.from(tailIndices,vertex=>[vertex,vertices.getZ(vertex)])
        for(const [vertex,station] of positions)vertices.setZ(vertex,station-.16)
        vertices.needsUpdate=true
        rival.damage={total:.8,left:.7,rear:.8}
        assert.equal(advance(9000,0),6)
        const damaged=shader.uniforms.trafficAfter.value[0]
        assert.equal(shader.uniforms.trafficBefore.value[0].low.w,before,'The prior cubemap must retain its intact floor')
        assert.equal(before-damaged.low.w,80*4096,'The next cubemap should shorten the floor half-length by 80 mm')
        assert.equal(center-damaged.high.w,160,'The next cubemap should move the floor forward by 80 mm')
        for(const [vertex,station] of positions)vertices.setZ(vertex,station)
        vertices.needsUpdate=true
        delete rival.damage
        assert.equal(advance(9250,0),6)
        assert.equal(shader.uniforms.trafficAfter.value[0].low.w,before,'Repair should recover the floor length')
        assert.equal(shader.uniforms.trafficAfter.value[0].high.w,center,'Repair should recover the floor position')
        trayChecks++
      }
      rig.animate(0,0,false)
      scene.remove(rig.root)
      rig.root.position.setScalar(0)
      rig.root.quaternion.identity()
      rig.body.position.y=0
      rig.body.quaternion.identity()
      rig.root.updateMatrixWorld(true)
      const impact=deformation(rig.body,car)
      for(const [offset,visible,hidden] of [[0,'rear','front'],[1000,'front','rear']]){
        const start=9600+offset
        rival.road={...road,z:visible==='rear'?-5:5}
        assert.equal(advance(start,0,true,true),6)
        rival.damage={total:.41,[hidden]:.41}
        impact.dent(rival.damage)
        assert.equal(advance(start+240,0),0,'A dent at the hidden end should wait for a regular capture')
        rival.damage={total:.41,[visible]:.41}
        impact.dent(rival.damage)
        assert.equal(advance(start+241,0),6,'A visible dent should refresh the paint even when the lamps keep full output')
        const oldShape=shader.uniforms.trafficBefore.value[0],newShape=shader.uniforms.trafficAfter.value[0]
        const edge=visible==='rear'?'high':'low'
        const pristine=oldShape[edge].z
        assert.ok(Math.abs(pristine-newShape[edge].z)>.005,car.name+' painted silhouette must follow the dented '+visible)
        delete rival.damage
        impact.restore()
        assert.equal(advance(start+480,0),0,'Repair should obey the minimum capture interval')
        assert.equal(advance(start+481,0),6,'The repaired end should replace its dented reflection')
        assert.equal(shader.uniforms.trafficAfter.value[0][edge].z,pristine,'The original edge should be restored')
      }
    }finally{delete performance.now}
    probe.dispose();paint.dispose()
    const damage=deformation(rig.body,car)
    const bodyPaint=rig.body.children.find(mesh=>mesh.isMesh&&mesh.material===rig.finish[1])
    const original=bodyPaint.geometry.attributes.position.array.slice()
    let strikeMM=0
    for(const right of [0,1]){
      damage.dent({total:1,front:.72,rear:.72,right,left:1-right})
      profile.update(camera,2+right)
      const shifted=bodyPaint.geometry.attributes.position.array
      let probes=0
      for(let index=0;index<original.length;index+=3){
        const east=original[index],height=original[index+1],station=original[index+2]
        const [track,,radius]=car.wheels[station<0?0:1]
        if(east*(right?1:-1)<track*.5||height<.14||height>radius)continue
        if(Math.abs(Math.abs(Math.abs(station)-car.base*.5)-radius-.035)>.012)continue
        strikeMM=Math.max(strikeMM,1000*Math.hypot(shifted[index]-east,shifted[index+1]-height,shifted[index+2]-station))
        probes++
      }
      assert.ok(probes>50,'Missing sill edge samples after impact')
      assert.deepEqual(hull.axes.map(axis=>axis.x),initial,'A minor lip displacement must not move the entire wheel arch')
      damage.restore()
      profile.update(camera,2.5+right)
      assert.deepEqual(hull.axes.map(axis=>axis.x),initial,'Repair must leave the arch in its fitted position')
    }
    assert.ok(strikeMM<.5,'A dent moved the lip beyond the fixed arch tolerance')
    report.push({car:car.name,trayChecks,samples,formerShortfallMM:former*1000,hubMotionMM:drift*1000,steeringMisses:turns,peakMM:peak*1000,edgeJump,strikeMM})
    dispose(rig.root)
  }
  console.table(report)
  assert.ok(report.some(row=>row.trayChecks),'At least one car must exercise the undertray deformation path')
}

async function checkPose(){
  mockCanvas()
  const THREE=await import('three')
  const {cars}=await import('./catalog.js')
  const {chassis}=await import('./tyres.js')
  const {vehicle,dispose}=await import('./models.js')
  const {reflectionHulls}=await import('./reflection-hulls.js')
  const camera=new THREE.PerspectiveCamera(64,16/9,.06,2600)
  const report=[]
  const {smoothstep,clamp}=THREE.MathUtils
  const shoulder=rise=>smoothstep(rise,.12,.48)*(1-smoothstep(rise,.56,.93))
  for(let sample=1;sample<100;sample++){
    const rise=sample/100,inner=clamp((rise-.12)/.36,0,1),outer=clamp((rise-.56)/.37,0,1)
    const slope=6*(inner*(1-inner)/.36-outer*(1-outer)/.37)
    const measured=(shoulder(rise+.000001)-shoulder(rise-.000001))/.000002
    assert.ok(Math.abs(slope-measured)<.00002,'The reflected shoulder normal must follow the tyre bulge')
  }
  for(const car of [cars.find(item=>item.name==='458 Italia'),cars.find(item=>item.id===1)]){
    const rig=vehicle(car,car.color,false),profile=reflectionHulls([rig])
    const hull=profile.uniforms.vehicleHulls.value[0]
    const mounts=rig.root.children.filter(child=>child.userData.getContactShadow)
    assert.equal(mounts.length,4)
    assert.equal(mounts.filter(pivot=>pivot.userData.getContactShadow().name==='wheel-contact').length,4)
    const radii=[]
    for(const pivot of mounts){
      const index=(pivot.position.z>0?2:0)+(pivot.position.x>0?1:0)
      pivot.traverse(part=>{if(part.material?.userData.deflection)radii[index]=part.material.userData.deflection.radius})
    }
    assert.equal(radii.filter(Number.isFinite).length,4)
    const {wheels}=chassis(car,true,'US5')
    rig.animate(0,0,false,wheels)
    rig.root.updateMatrixWorld(true)
    camera.position.set(0,2.42,6.85);camera.lookAt(0,0,0);camera.updateMatrixWorld(true)
    profile.update(camera,-1)
    let rawMM=0,clippedMM=0
    for(const [index,hub] of hull.hubs.entries()){
      const {w:width,y:sine}=hull.axes[index]
      const pivot=mounts[index],fit=pivot.userData.brakeFit
      const wheel=hub.z<0?hull.low:hull.high,packedRim=Math.fround(wheel.w)
      const rim=packedRim<0?-packedRim%64*.00635:packedRim
      assert.ok(Math.abs(rim-fit.rim)<.000001,'Reflected rim radius must survive caliper packing')
      assert.equal(packedRim<0,Boolean(fit.spokes&&!fit.drum),'Closed wheel covers should conceal calipers')
      if(packedRim<0)inspectEnamel(pivot,packedRim,car.name)
      const halfWidth=reflectedWidth(width)
      const packed=Math.fround(hub.w)
      assert.ok(packed>1&&packed<4096,'Normal camber requires the contact plane without any pressure loss')
      const radius=packed/4096,depth=radius*Math.sqrt(1-sine*sine)+halfWidth*Math.abs(sine)
      rawMM=Math.max(rawMM,(depth-hub.y)*1000)
      clippedMM=Math.max(clippedMM,Math.abs(Math.min(depth,radius)-hub.y)*1000)
    }
    assert.ok(rawMM>2&&clippedMM<.001,'The cambered tyre shoulder must not protrude below the road')
    const parkedRims=[hull.low.w,hull.high.w]
    rig.animate(0,0,false,wheels.map(wheel=>({...wheel,load:0,contactLength:0})))
    rig.root.updateMatrixWorld(true)
    profile.update(camera,-.5)
    assert.ok(hull.hubs.every(hub=>hub.w>.2&&hub.w<1),'Unloaded tyres should keep a round profile')
    let hubError=0,spokeError=0,tiltError=0,oldError=0,trayError=0,caliperError=0
    for(let frame=0;frame<=120;frame++){
      const turn=frame*Math.PI/60,lean=Math.sin(turn),braking=Math.sin(2*turn)
      rig.root.position.set(250+7*Math.sin(turn),8-2*lean,520+7*Math.cos(turn))
      rig.root.rotation.set(.11*braking,turn,.18*lean,'YXZ')
      rig.body.rotation.set(.068*braking,0,.083*lean)
      rig.body.position.y=.022*Math.cos(2*turn)
      rig.animate(0,0,false,radii.map((radius,index)=>({
        steer:index<2?.41*lean:0,camber:.06*braking,bump:.012*Math.sin(turn+index),spin:turn*(8+index),
        rollingRadius:radius-.018,pressureLoss:.84,contactLength:.18,load:3200,staticLoad:3000
      })))
      rig.root.updateMatrixWorld(true)
      camera.position.set(3*lean,2.42,6.85).applyMatrix4(rig.root.matrixWorld)
      camera.lookAt(rig.root.position);camera.updateMatrixWorld(true)
      profile.update(camera,frame/60)
      assert.deepEqual([hull.low.w,hull.high.w],parkedRims,'Wheel rotation must not change caliper finish or size')
      const bodyToWorld=hull.rotation.clone().invert()
      const translated=point=>point.clone().sub(hull.translation).applyQuaternion(bodyToWorld).applyMatrix4(camera.matrixWorld)
      const direction=point=>point.clone().applyQuaternion(bodyToWorld).applyQuaternion(camera.quaternion)
      const packed=Math.fround(hull.translation.w),code=Math.abs(packed)
      const east=(code%4096-2048)/2047,south=(Math.floor(code/4096)-2048)/2047
      const up=direction(new THREE.Vector3(east,Math.sign(packed)*Math.sqrt(Math.max(0,1-east**2-south**2)),south))
      const reference=new THREE.Vector3(0,1,0).applyQuaternion(rig.root.quaternion)
      tiltError=Math.max(tiltError,reference.angleTo(up))
      const road=new THREE.Vector3(.07*lean,1,.04*braking).normalize().applyQuaternion(rig.root.quaternion)
      oldError=Math.max(oldError,reference.angleTo(road))
      const {floorBox}=hull
      const corner=new THREE.Vector3(floorBox.x,floorBox.w%4096*.0001,floorBox.y+floorBox.z)
      trayError=Math.max(trayError,translated(corner).distanceTo(corner.applyMatrix4(rig.body.matrixWorld)))
      for(const [index,pivot] of mounts.entries()){
        const axle=pivot.children[0],hub=hull.hubs[index],axis=unpackAxle(THREE.Vector3,hull.axes[index])
        const position=translated(new THREE.Vector3().copy(hub))
        assert.ok(hub.w>4096,'A collapsed tyre must carry contact geometry')
        hubError=Math.max(hubError,position.distanceTo(new THREE.Vector3().setFromMatrixPosition(axle.matrixWorld)))
        assert.ok(direction(axis).distanceTo(new THREE.Vector3().setFromMatrixColumn(axle.matrixWorld,0))<1e-8,'Wheel axis should match steering and camber')
        const brakeReference=new THREE.Vector3().setFromMatrixColumn(pivot.matrixWorld,2)
        caliperError=Math.max(caliperError,direction(axis).cross(up).angleTo(brakeReference))
        const phase=(Math.abs(Math.fround(hull.wheelMotion.getComponent(index)))%512)*Math.PI/256
        const forward=new THREE.Vector3(-axis.z,0,axis.x).normalize()
        const spoke=new THREE.Vector3().crossVectors(forward,axis).applyAxisAngle(axis,phase)
        spokeError=Math.max(spokeError,direction(spoke).angleTo(new THREE.Vector3().setFromMatrixColumn(axle.matrixWorld,1)))
      }
    }
    assert.ok(hubError<1e-8&&trayError<1e-8,'Suspension travel should not double the chassis tilt')
    assert.ok(spokeError<=Math.PI/512+1e-7,'Reflected wheel phase should stay within half a quantization step')
    assert.ok(caliperError<.00036,'The stationary caliper must follow steering and pitch independently of wheel spin')
    assert.ok(tiltError<.00036&&oldError>.06,'The contact plane should follow the wheel carrier, not the remote reflection point')
    report.push({car:car.name,frames:121,rawMM,clippedMM,hubError,trayError,spokeDegrees:THREE.MathUtils.radToDeg(spokeError),caliperDegrees:THREE.MathUtils.radToDeg(caliperError),oldDegrees:THREE.MathUtils.radToDeg(oldError),newDegrees:THREE.MathUtils.radToDeg(tiltError)})
    dispose(rig.root)
  }
  console.table(report)
}

async function checkTail(){
  mockCanvas()
  const THREE=await import('three')
  const {cars,tracks,route}=await import('./catalog.js')
  const {Drive}=await import('./drive.js')
  const {roadFrame}=await import('./road-frame.js')
  const {chaseAim,chaseFraming}=await import('./chase-camera.js')
  const {vehicle,dispose}=await import('./models.js')
  const {reflectionHulls}=await import('./reflection-hulls.js')
  const car=cars.find(item=>item.name==='458 Italia'),path=route(tracks.find(track=>track.id==='US5'))
  const sim=new Drive(path,car,{wet:true,race:false,cam:0})
  sim.totalIndex=Math.round(3995/path.step);sim.reset(true)
  const rig=vehicle(car,car.color,false),frame=roadFrame(sim.road,sim.yaw,{})
  rig.root.position.set(sim.x,sim.y+.008,sim.z)
  rig.root.rotation.set(frame.pitch,-sim.yaw,frame.roll,'YXZ')
  rig.root.updateMatrixWorld(true)
  const camera=new THREE.PerspectiveCamera(64,16/9,.06,2600)
  chaseFraming(sim,camera,frame,6.85,6.85,2.42,chaseAim(7,sim),Math.sin(sim.yaw),-Math.cos(sim.yaw),.016,rig.body)
  camera.updateMatrixWorld(true)
  const geometry=reflectionHulls([rig])
  geometry.update(camera)
  const hull=geometry.uniforms.vehicleHulls.value[0]
  const inverse=rig.root.matrixWorld.clone().invert()
  const pavement=[]
  function edge(station,side){
    const point=path.get(station),offset=point.width*side
    return new THREE.Vector3(point.x+point.rx*offset,point.y-point.bank*offset,point.z+point.rz*offset).applyMatrix4(inverse)
  }
  for(let index=sim.index-2;index<=sim.index;index++){
    const left=edge(index,-1),right=edge(index,1),nextLeft=edge(index+1,-1),nextRight=edge(index+1,1)
    pavement.push(new THREE.Triangle(left,right,nextLeft),new THREE.Triangle(right,nextRight,nextLeft))
  }
  const sun=new THREE.Vector3(75,51,-31).applyQuaternion(rig.root.quaternion.clone().invert()).normalize()
  const normal=new THREE.Vector3(),surface=new THREE.Vector3(),vertex=new THREE.Vector3(),ray=new THREE.Vector3()
  const view=new THREE.Ray(camera.position.clone().applyMatrix4(inverse)),orientation=rig.root.quaternion.clone().invert()
  const matrix=new THREE.Matrix4(),lines=[]
  const {floorBox,hubs}=hull
  const contacts=[]
  for(const hub of hubs)contacts.push(new THREE.Vector3(hub.x,hub.y-hub.w,hub.z))
  for(const side of [-1,1])for(const end of [-1,1])contacts.push(new THREE.Vector3(floorBox.x*side,floorBox.w%4096*.0001,floorBox.z+floorBox.y*end))
  const localGround=new THREE.Plane(new THREE.Vector3(0,1,0),.008)
  const readings=[]
  for(const bias of [.022,.044,.088]){
    let shifted=0,corrected=0,drift=0
    for(const contact of contacts){
      const target=localGround.projectPoint(contact,new THREE.Vector3()).multiplyScalar(2).sub(contact)
      view.direction.subVectors(target,view.origin).normalize()
      assert.ok(view.intersectPlane(localGround,surface))
      const reflected=new THREE.Ray(surface.clone().addScaledVector(localGround.normal,bias),view.direction.clone().reflect(localGround.normal))
      shifted=Math.max(shifted,reflected.distanceToPoint(contact))
      const biased=target.clone().addScaledVector(localGround.normal,bias).applyMatrix4(rig.root.matrixWorld).project(camera)
      const truth=target.applyMatrix4(rig.root.matrixWorld).project(camera)
      drift=Math.max(drift,324*Math.abs(biased.y-truth.y))
      reflected.origin.copy(surface).applyMatrix4(rig.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      reflected.origin.set(...reflected.origin.toArray().map(Math.fround))
      reflected.origin.applyMatrix4(camera.matrixWorld).applyMatrix4(inverse)
      corrected=Math.max(corrected,reflected.distanceToPoint(contact))
    }
    assert.ok(shifted>bias*.8&&corrected<.000002,'The depth offset must not move virtual tyre or undertray geometry')
    readings.push({bias,shifted,corrected,drift})
  }
  console.table(readings)
  const planes=[]
  for(const [prefix,axes] of [['',[[1,0,0],[0,1,0],[0,0,1]]],['sum',[[0,1,1],[1,0,1],[1,1,0]]],['diff',[[0,1,-1],[-1,0,1],[1,-1,0]]]]){
    const low=prefix?hull[prefix+'Low']:hull.low,high=prefix?hull[prefix+'High']:hull.high
    axes.forEach((axis,index)=>{
      const normal=new THREE.Vector3(...axis)
      planes.push([normal,high.getComponent(index)],[normal.clone().negate(),-low.getComponent(index)])
    })
  }
  for(const [slope,top] of [[[0,1,-.26],hull.diffHigh.w],[[0,1,.17],hull.sumHigh.w],[[-.3,1,0],hull.diffLow.w],[[.3,1,0],hull.sumLow.w]]){
    planes.push([new THREE.Vector3(...slope),top])
  }
  function coverage(reflected){
    let near=0,far=18
    for(const [normal,offset] of planes){
      const distance=offset-reflected.origin.dot(normal),rate=reflected.direction.dot(normal)
      if(rate<0)near=Math.max(near,distance/rate)
      else if(rate>0)far=Math.min(far,distance/rate)
      else if(distance<0)return null
      if(near>=far)return null
    }
    const middle=reflected.at((near+far)/2,new THREE.Vector3())
    const inset=Math.min(middle.x-hull.low.x,hull.high.x-middle.x,middle.z-hull.low.z,hull.high.z-middle.z)
    const softness=.045+Math.min(.095,near*.012)
    return {
      weight:THREE.MathUtils.smoothstep(Math.min(inset,(far-near)*.5),0,softness),
      former:THREE.MathUtils.smoothstep(far-near,0,.09)
    }
  }
  for(let row=520;row<=600;row+=10){
    view.direction.set(0,1-row/324,.5).unproject(camera).sub(camera.position).applyQuaternion(orientation).normalize()
    const triangle=pavement.find(face=>view.intersectTriangle(face.a,face.b,face.c,false,surface))
    triangle.getNormal(normal)
    if(normal.y<0)normal.negate()
    const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(normal,surface)
    const limits=[Infinity,-Infinity,Infinity,-Infinity]
    rig.root.traverseVisible(mesh=>{
      if(!mesh.isMesh||!mesh.castShadow)return
      const pos=mesh.geometry.attributes.position
      matrix.multiplyMatrices(inverse,mesh.matrixWorld)
      for(let index=0;index<pos.count;index++){
        vertex.fromBufferAttribute(pos,index).applyMatrix4(matrix)
        const height=plane.distanceToPoint(vertex)
        for(let mode=0;mode<4;mode+=2){
          ray.copy(vertex).addScaledVector(mode?normal:sun,mode?-2*height:-height/sun.dot(normal))
          ray.applyMatrix4(rig.root.matrixWorld).project(camera)
          if(Math.abs(324*(1-ray.y)-row)>5)continue
          limits[mode]=Math.min(limits[mode],Math.round(576*(ray.x+1)))
          limits[mode+1]=Math.max(limits[mode+1],Math.round(576*(ray.x+1)))
        }
      }
    })
    const [shadeLeft,shadeRight,mirrorLeft,mirrorRight]=limits
    let hullLeft=Infinity,hullRight=-Infinity,jump=0,prior=0,oldJump=0,oldPrior=0,center=0
    for(let column=420;column<720;column++){
      view.direction.set(column/576-1,1-row/324,.5).unproject(camera).sub(camera.position).applyQuaternion(orientation).normalize()
      if(!view.intersectPlane(plane,surface))continue
      const reflected=new THREE.Ray(surface.clone(),view.direction.clone().reflect(normal))
      const sample=coverage(reflected)
      const weight=sample?.weight??0,former=sample?.former??0
      jump=Math.max(jump,Math.abs(weight-prior))
      oldJump=Math.max(oldJump,Math.abs(former-oldPrior))
      prior=weight;oldPrior=former
      if(column===576)center=weight
      if(!sample)continue
      hullLeft=Math.min(hullLeft,column);hullRight=Math.max(hullRight,column)
    }
    lines.push({row,shadeLeft,shadeRight,mirrorLeft,mirrorRight,hullLeft,hullRight,oldJump,jump,center})
  }
  console.table(lines)
  const flank=lines.filter(line=>line.row>=530&&line.row<=580)
  assert.ok(flank.every(line=>line.mirrorLeft-line.hullLeft>8&&line.hullLeft-line.shadeLeft>15),'The test view should separate the fallback body from the mirror and sun shadow')
  assert.ok(flank.every(line=>line.center===1),'Keep full coverage in the middle of the rear bumper')
  assert.ok(flank.every(line=>line.jump<.3&&line.jump<line.oldJump),'Taper the fallback reflection through the rear corners')
  dispose(rig.root)
}

async function checkLamps(){
  const {Matrix4,PerspectiveCamera,Raycaster,Vector3}=await import('three')
  const {wetFinish,updateWetFinish}=await import('./vehicle-finish.js')
  const {cars}=await import('./catalog.js')
  const {deformation}=await import('./crumple.js')
  const {lampPower}=await import('./scrape.js')
  const {headLamps,tailLamps,reflectionHulls,trafficEnvelope}=await import('./reflection-hulls.js')
  const {roadPatterns,roadChannels}=await import('./roadTyre.js')
  const {brakePackage}=await import('./rims.js')
  assert.ok(roadPatterns.length<=32)
  for(const {ribs,halfGaps,halfGap,depth} of roadPatterns){
    assert.ok(ribs.length<=5&&ribs.every(value=>Math.abs(value)<1))
    if(halfGaps)assert.equal(halfGaps.length,ribs.length)
    assert.ok((halfGaps??[halfGap??.003]).every(width=>width>0&&width<.01))
    assert.ok(depth>.0016&&depth<.02)
  }
  const treads=new Set()
  const treadExamples=new Map()
  if(process.argv.includes('--treads'))for(const car of cars){
    if(car.type==='F'||brakePackage(car.id,true).tyreKind!=='road')continue
    for(const [end,wheel] of car.wheels.entries()){
      const {pattern}=roadChannels(car.id,!end,wheel[1]*.5,'road')
      if(!treadExamples.has(pattern))treadExamples.set(pattern,car.id)
    }
  }
  const sampleCars=new Set(treadExamples.values())
  let treadsChecked=0,rainTyres=0,trenchEdges=0,largestOffset=0,rimTiles=0,rimRays=0,rimErrors=0
  const spokeSamples=[]
  let angledRays=0,angledMisses=0,flatMisses=0,layeredMisses=0,barrelMisses=0,hubMisses=0
  const angles=[.19,.39,.57,.92,1.3].map(slope=>({slope,rays:0,spoke:0,wall:0,hub:0}))
  let tailMasks=0,tailGaps=0,headMasks=0,headGaps=0
  function inspectLenses(group,atlas,key,front){
    const {width,height,data}=atlas.image
    for(const slot of front?[0,1]:[0,2]){
      const lamp=group.profiles[slot]
      const offset=(front?slot+2:slot/2)*96
      let lit=0,gaps=0
      for(let row=height-32;row<height;row++)for(let column=0;column<96;column++){
        const mask=data[2*(row*width+offset+column)+1]
        if(mask===0)lit++
        if(mask>127)gaps++
      }
      if(lamp.w<=0){
        assert.equal(lit,96*32,key+' no wheel data should leak into a missing or circular lamp')
        continue
      }
      assert.ok(lit>0,key+' a lens should not be fully masked')
      if(front){
        headMasks++
        if(gaps>0)headGaps++
      }else{
        tailMasks++
        if(gaps>0)tailGaps++
        if(/Chiron Super Sport|M4 GT3|Jesko Absolut|M3 Competition/.test(key))assert.ok(gaps>100,key+' segmented rear lens should include unlit areas')
      }
    }
  }
  function inspectSpokes(mount,fit,key,atlas,index){
    const axle=mount.children[0],wheel=axle.children.find(part=>part.material?.name==='wheel-alloy')
    const side=Math.sign(mount.position.x),cast=new Raycaster(),hits=[]
    wheel.updateWorldMatrix(true,false)
    cast.ray.direction.set(-side,0,0).transformDirection(axle.matrixWorld)
    function occupied(angle,radius){
      cast.ray.origin.set(side*.35,radius*Math.cos(angle),radius*Math.sin(angle)).applyMatrix4(axle.matrixWorld)
      hits.length=0
      cast.intersectObject(wheel,false,hits)
      return hits.length>0
    }
    const radius=.154,step=.0005/radius
    const {width,height,data}=atlas.image
    assert.equal(width,height*4)
    let errors=0
    const count=90
    for(let sample=0;sample<count;sample++){
      const angle=sample*2.39996323,reach=.27+.64*(sample%17)/16
      const column=Math.floor(height*(.5+.45*reach*Math.cos(angle)))
      const row=Math.floor(height*(.5+.45*reach*Math.sin(angle)))
      const offset=2*(row*width+index*height+column)
      const vertical=(column+.5-height*.5)*fit.rim/(height*.45),across=(row+.5-height*.5)*fit.rim/(height*.45)
      if((data[offset]>=128)!==occupied(Math.atan2(across,vertical),Math.hypot(vertical,across)))errors++
    }
    rimRays+=count;rimErrors+=errors
    assert.ok(errors<=5,key+' rim coverage disagreement '+errors+' of '+count)
    if(!fit.drum){
      const disc=(data[2*height*index]-128)*.002
      const depth=(data[2*height*index+4]-128)*.002
      const barrel=(data[2*height*index+5]+100)*.001
      const back=(data[2*height*index+6]-128)*.002
      const inner=data[2*height*index+7]*.001,outerRadius=data[2*height*index+8]*.001
      const flange=(data[2*height*index+9]-128)*.002
      if(fit.hub){
        assert.ok(Math.abs(inner-fit.hub.inner)<=.000501,key+' reflected hub inner radius')
        assert.ok(Math.abs(outerRadius-fit.hub.outer)<=.000501,key+' reflected hub outer radius')
        assert.ok(Math.abs(flange-fit.hub.plane)<=.001001,key+' reflected hub axial position')
      }else assert.equal(inner,0,key+' no extra hub geometry')
      assert.ok(back<=depth&&back>=fit.plane-.001001,key+' the inner spoke face must be between the disc and the exterior alloy')
      assert.ok(depth>fit.plane&&depth<.255,key+' reflected spokes must be outside the brake disc')
      assert.ok(Math.abs(barrel-fit.barrel)<=.000501,key+' reflected barrel must match the alloy hoop')
      const outer=mount.children[0].children.find(part=>part.material?.userData.drainage)
      if(outer&&!outer.geometry.boundingBox)outer.geometry.computeBoundingBox()
      const flank=outer?.material.userData.channels?.reach??outer?.geometry.boundingBox.max.x
      if(flank>depth+.024&&flank<.3){
        const lookup=(vertical,across)=>{
          const column=Math.floor(height*(.5+.45*vertical/fit.rim))
          const row=Math.floor(height*(.5+.45*across/fit.rim))
          return data[2*(row*width+index*height+column)]>=128
        }
        for(let sample=0;sample<352;sample++){
          const extra=sample>=96,offset=extra?sample-96:sample
          const trial=extra?angles[offset%angles.length]:null
          const angle=(extra?.07:0)+offset*2.39996323,reach=fit.rim*(.47+.28*(offset%17)/16)
          const slope=(offset%2===0?1:-1)*(trial?.slope??.57)
          const vertical=reach*Math.cos(angle),across=reach*Math.sin(angle),entrance=across-(flank-depth)*slope
          if(Math.hypot(vertical,entrance)>=barrel-.012)continue
          cast.ray.origin.set(side*flank,vertical,entrance).applyMatrix4(axle.matrixWorld)
          cast.ray.direction.set(-side,0,slope).transformDirection(axle.matrixWorld)
          cast.far=(flank-fit.plane)*Math.hypot(1,slope)
          hits.length=0
          cast.intersectObject(wheel,false,hits)
          const spoke=lookup(vertical,across)||lookup(vertical,across+(depth-back)*slope)
          const discRadius=Math.hypot(vertical,across+(depth-disc)*slope),wall=discRadius>=barrel
          const hub=discRadius<inner||Math.hypot(vertical,across+(depth-flange)*slope)<outerRadius
          if(trial){
            trial.rays++
            if((spoke||wall||hub)!==Boolean(hits.length))trial.hub++
            if((spoke||wall)!==Boolean(hits.length))trial.wall++
            if(spoke!==Boolean(hits.length))trial.spoke++
            continue
          }
          if((spoke||wall||hub)!==Boolean(hits.length))hubMisses++
          if((spoke||wall)!==Boolean(hits.length))barrelMisses++
          if(spoke!==Boolean(hits.length))layeredMisses++
          if(lookup(vertical,across)!==Boolean(hits.length))angledMisses++
          if(lookup(vertical,entrance)!==Boolean(hits.length))flatMisses++
          angledRays++
        }
        cast.far=Infinity
        cast.ray.direction.set(-side,0,0).transformDirection(axle.matrixWorld)
      }
    }
    if(!['ultra','chiron','spyder','huayra','absolut','blade','swept','ep9','fork','endurance','avant','milled','touring','twin'].includes(fit.shape))return
    if(fit.shape==='absolut'){
      assert.equal(occupied(.36,radius),mount.position.z>0,key+' rear aero panel')
      assert.ok(occupied(0,radius)&&!occupied(.36,.111),key+' solid spokes and exposed rotor center')
      if(mount.position.z>0)return
    }
    const intervals=[]
    let open=null
    for(let angle=0;angle<Math.PI/fit.spokes;angle+=step){
      const hit=occupied(angle,radius)
      if(hit&&open===null)open=angle
      if(!hit&&open!==null){
        intervals.push([open,angle])
        open=null
      }
    }
    assert.ok(intervals.length>0,key+' missing spoke section')
    const inner=intervals[0][0],outer=intervals.at(-1)[1]
    const innerMM=inner*radius*1000,outerMM=outer*radius*1000
    if(fit.shape==='ultra'){
      // Both forgings pass through (150, 53) mm with a 10 mm half-width.
      const position=Math.atan2(53,150)
      const width=.010
      assert.ok(Math.abs(innerMM-(position*radius-width)*1000)<1.5,key+' inner spoke edge')
      assert.ok(Math.abs(outerMM-(position*radius+width)*1000)<1.5,key+' outer spoke edge')
    }
    if(fit.shape==='chiron'){
      // The 22 mm main arm and -2 mm strut mirror together on both LODs.
      const primary=side
      assert.ok(occupied(primary*.143,radius)&&!occupied(-primary*.143,radius),key+' offset Chiron main spoke')
      assert.ok(occupied(-primary*.012,radius)&&!occupied(primary*.053,radius),key+' narrow strut and gap')
    }else if(fit.shape==='spyder'){
      const center=Math.atan2(16,153)
      assert.ok(occupied(center,radius)&&occupied(-center,radius)&&!occupied(0,radius),key+' twin Spyder spokes')
    }else if(fit.shape==='huayra'){
      assert.ok(occupied(.012/radius,radius)&&occupied(-.012/radius,radius)&&!occupied(0,radius),key+' Huayra arm spacing')
      const width=5.3 // 157 mm station, 12 mm from the centreline
      assert.ok(Math.abs(innerMM-12+width)<1&&Math.abs(outerMM-12-width)<1,key+' Huayra arm width')
    }else if(fit.shape==='absolut'){
      assert.ok(innerMM===0&&Math.abs(outerMM-(mount.userData.getContactShadow?18:12.25))<1,key+' Absolut front blade width '+innerMM+' to '+outerMM)
    }else if(['blade','swept'].includes(fit.shape)){
      if(mount.userData.getContactShadow)assert.equal(innerMM,0,key+' missing main spoke')
      if(fit.shape==='blade'&&mount.userData.getContactShadow)assert.ok(outerMM>39,key+' missing offset blade')
    }else if(fit.shape==='ep9'||fit.shape==='avant'){
      // At 154 mm the EP9 carbon bridge and RS 6 Y stem are still solid.
      const fork=fit.shape==='ep9'?.177:.192
      assert.equal(innerMM,0,key+' missing bridge')
      assert.ok(!occupied(0,fork),key+' blocked fork')
    }else assert.ok(innerMM>0,key+' missing fork')
    spokeSamples.push({key,shape:fit.shape,spokes:fit.spokes,rim:fit.rim,innerMM:+innerMM.toFixed(2),outerMM:+outerMM.toFixed(2)})
  }
  function inspectTread(mount,state,radius,centers,widths,depth,key){
    let geometry
    mount.traverse(part=>{if(part.material?.userData===state)geometry=part.geometry})
    const vertices=geometry.attributes.position
    const section=vertices.count/(geometry.parameters.segments+1)
    for(const [index,center] of centers.entries())for(const side of [-1,1]){
      const target=center+side*widths[index]
      const drainage=state.drainage.value
      let gap=Infinity
      for(let sample=0;sample<section;sample++){
        const across=vertices.getY(sample)
        const crown=drainage.z?drainage.y*(across/drainage.z)**2:0
        if(Math.abs(vertices.getZ(sample)+depth+crown-radius)>.00001)continue
        gap=Math.min(gap,Math.abs(across-target))
      }
      assert.ok(gap<.000125,key+' groove edge offset '+gap)
      largestOffset=Math.max(largestOffset,gap)
      trenchEdges++
    }
  }
  mockCanvas()
  const {vehicle,dispose}=await import('./models.js')
  const camera=new PerspectiveCamera()
  const beamReport=[]
  let floorMeshes=0,floorChecks=0
  let models=0,headlights=0,impacts=0,discs=0,wheelChecks=0,openings=0,screens=0,screenVertices=0,rearScreens=0,rearVertices=0,wings=0,rings=0,swept=0,tyreRings=0,roofRays=0
  for(const low of [true,false])for(const car of cars){
    if(process.argv.includes('--rival')&&!low)continue
    if(process.argv.includes('--bands')&&![1,2,4].includes(car.id))continue
    if(process.argv.includes('--treads')&&!sampleCars.has(car.id))continue
    if(process.argv.includes('--rain-tyres')&&![1,2,4,6,7,8,9,10,11,15,16,17,18,19,20,21,22,50].includes(car.id))continue
    if(process.argv.includes('--sweeps')&&![34,38,48,50].includes(car.id))continue
    if(process.argv.includes('--rings')&&![28,33,34,36].includes(car.id))continue
    if(process.argv.includes('--roof-lamps')&&![39,45,52,53].includes(car.id))continue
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
    inspectLenses(tailLamps(rig.body),profile.uniforms.rimAtlas.value,key,false)
    inspectLenses(headLamps(rig.body),profile.uniforms.rimAtlas.value,key,true)
    const lampAtlas=profile.uniforms.rimAtlas.value.image
    const lampBytes=lampAtlas.data.subarray(2*lampAtlas.width*(lampAtlas.height-32))
    const unbent=lampBytes.slice()
    const {headlamps,lamps,headHeight,color,lampHeight}=profile.uniforms.vehicleHulls.value[0]
    const front=car.type!=='F'
    const lampOutput=value=>color.w>1?Math.fround(value)%256/255:value
    function verify(expected,impact){
      const {tray,wheels}=trafficEnvelope(rig)
      const floor=tray.floor
      const lower=Math.fround(Math.round(floor.x*2000)+4096*Math.round(floor.y*1000))
      const upper=Math.fround(2048+Math.round(floor.z*2000)+4096*Math.round(floor.w*10000))
      assert.ok(lower>=0&&upper>=0&&lower<16777216&&upper<16777216,key+' floor dimensions must fit 24 bits')
      assert.ok(Math.abs(lower%4096*.0005-floor.x)<.000251&&Math.abs(Math.floor(lower/4096)*.001-floor.y)<.000501,key+' floor half extents')
      assert.ok(Math.abs((upper%4096-2048)*.0005-floor.z)<.000251&&Math.abs(Math.floor(upper/4096)*.0001-floor.w)<.000051,key+' floor center and ride height')
      for(const {halfWidth,rim} of wheels){
        const section=Math.fround(Math.round(halfWidth*4096)+2048*Math.round(rim*10000))
        assert.ok(Math.abs(section%2048/4096-halfWidth)<.000123&&Math.abs(Math.floor(section/2048)*.0001-rim)<.000051,key+' rim and tyre dimensions')
      }
      floorChecks++
      profile.update(camera)
      const plate=profile.uniforms.vehicleHulls.value[0].floorBox
      assert.deepEqual(plate,floor.clone().setW(Math.round(floor.w*10000)+4096*Math.round(tray.thickness*10000)),key+' both reflection paths should follow the same floor')
      assert.deepEqual(sample(),expected,key+' lamp positions depend on lookup order')
      for(const [slot,lamp] of [...headlamps,...lamps].entries()){
        const source=expected[slot],profile=Math.abs(Math.fround(lamp.w))
        const radius=profile<1?profile:profile%2048/2048
        assert.ok(Math.abs(radius-source.w)<.000245,key+' lens profile half width')
        if(slot===3&&lamp.x>1){
          assert.ok(tailLamps(rig.body).upperCut,key+' recessed roof light coordinates')
          const east=Math.fround(lamp.x),height=Math.fround(lamp.y)
          assert.ok(Math.abs((east%4096-2048)*.0005-source.x)<.000251&&Math.abs(height%4096*.0005-source.y)<.000251,key+' protected roof light position')
          const depth=Math.min(1,Math.max(0,(source.z/car.length-.29)/.09)),exposure=depth*depth*(3-2*depth)
          for(const [index,code] of [east,height].entries()){
            const power=1-exposure*(1-lampPower(impact,index*2-1))
            assert.ok(Math.abs(Math.floor(code/4096)/4095-power)<.000123,key+' recessed lamp must follow the mesh power')
          }
        }else if(lamp.y<0){
          const packed=-Math.fround(lamp.y),center=packed%4096*.0005
          const rise=(Math.floor(packed/4096)%128-64)*.002
          const band=Math.floor(packed/524288)*.002
          assert.ok(slot<2&&lamp.x===source.x&&lamp.z===source.z&&Math.abs(center-source.y)<.000251,key+' swept headlamp center')
          assert.ok(Math.abs(rise)>=.022&&band>=.014&&band<headLamps(rig.body).heights.getComponent(slot),key+' swept headlamp dimensions')
          if(!impact&&[34,38,48,50].includes(car.id))assert.ok(Math.sign(lamp.x)*rise>.035,key+' upward headlamp sweep')
        }else if(lamp.w<0){
          const shape=Math.fround(lamp.y),extent=Math.fround(lamp.z)
          const inside=Math.floor(extent/4096)%64*.002,outside=Math.floor(extent/262144)*.002
          const offset=(Math.floor(shape/4096)%64-32)*.002,hole=Math.floor(shape/262144)/63
          const height=shape%4096*.0005
          assert.ok(slot===2||slot===4,key+' ring only on outer rear lamps')
          assert.ok(lamp.x===source.x&&Math.abs(height-source.y)<.066&&Math.abs(extent%4096*.001-source.z)<.000501,key+' ring placement')
          assert.ok(inside>=.04&&inside+outside<=radius+.002&&hole>=.39&&hole<.91,key+' annular lens dimensions')
          if(!impact&&car.id===36){
            assert.ok(Math.abs(inside-.081)<.003&&Math.abs(outside-.098)<.003,key+' two distinct GT-R ring sizes')
            assert.ok(Math.abs(offset-.026)<.0025,key+' GT-R vertical lamp offset')
          }
          if(!impact&&car.id===34){
            assert.ok(Math.abs(Math.abs(lamp.x)-.736)<.0005&&Math.abs(height-.769)<.0005,key+' Italia ring center')
            assert.ok(Math.abs(inside-.083)<.0011&&outside===0&&Math.abs(inside*hole-.061)<.002,key+' Italia annulus')
          }
        }else assert.ok(lamp.x===source.x&&lamp.y===source.y&&lamp.z===source.z,key+' lens profile center')
      }
      assert.ok(headlamps.every(lamp=>front?lamp.w>0:lamp.w===0),key+' headlamp bounds')
      assert.ok(lamps.some(lamp=>lamp.w!==0),key+' tail lamp bounds')
      if([6,7,15,27,33,38,47,48,50,53,60,61].includes(car.id)){
        const bar=expected[3]
        for(const corner of [expected[2],expected[4]]){
          assert.ok(Math.abs(Math.abs(corner.x-bar.x)-corner.w-bar.w)<.0005,key+' unbroken rear light bar')
          assert.ok(Math.abs(corner.y-bar.y)<.09,key+' lamp bar alignment')
        }
      }
      if([34,36].includes(car.id))assert.ok(expected[4].x-expected[4].w-expected[3].w>.14,key+' leave the separate light clusters apart')
      if(car.id===45){
        const upper=expected[3]
        assert.ok(upper.y>1.34&&upper.y<1.47&&upper.w>.24&&upper.w<.3,key+' full roof brake strip')
        for(const corner of [expected[2],expected[4]]){
          assert.ok(corner.y>.73&&corner.y<.92&&Math.abs(corner.x)>.55,key+' tail lights must exclude the roof strip')
        }
      }
      if(car.id===39||car.id===52){
        const strip=expected[3]
        assert.ok(Math.abs(strip.y-(car.id===39?.853:1.496))<.04,key+' recessed brake strip height')
        assert.ok(Math.abs(strip.w-(car.id===39?.205:.287))<.025,key+' recessed brake strip width')
        assert.ok(strip.z<Math.max(expected[2].z,expected[4].z)-.55,key+' recessed brake strip depth')
      }
      const packed=Math.fround(headHeight.z)
      const simulated=[packed%4096,Math.floor(packed/4096)]
      if(front&&impact){
        const group=headLamps(rig.body),mesh=group.lens,vertices=mesh.geometry.attributes.position
        const point=new Vector3(),nearest=Math.min(...group.lamps.map(lamp=>lamp.z))
        const sums=[0,0],counts=[0,0]
        for(let vertex=0;vertex<vertices.count;vertex++){
          point.fromBufferAttribute(vertices,vertex).applyMatrix4(mesh.matrix)
          const side=Number(point.x>0)
          if(Math.abs(point.x)<.18||point.z>nearest*.65||point.y<.16||point.y>1.25)continue
          if(point.y<group.lamps[side].y-group.heights.getComponent(side)-.02)continue
          const ratio=Math.min(1,Math.max(0,(-vertices.getZ(vertex)/car.length-.29)/.09))
          sums[side]+=ratio*ratio*(3-2*ratio)
          counts[side]++
        }
        for(const [side,code] of simulated.entries()){
          const exposure=sums[side]/counts[side],loss=1-lampPower(impact,side?1:-1,true)
          assert.ok(Math.abs(code/4095-(1-loss*exposure))<.002,key+' reflected headlamp intensity should follow the damaged lens vertices')
        }
      }else assert.deepEqual(simulated,front?[4095,4095]:[0,0],key+' headlamp power')
      for(const [index,value] of [color.w,lampHeight.w].entries()){
        const power=front?lampPower(impact,index*2-1):rig.body.userData.stopLens.color.r
        assert.ok(Math.abs(lampOutput(value)-power)<.001961,key+' tail lamp power')
      }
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
    const tray=trafficEnvelope(rig).tray
    if(tray.vertices)floorMeshes++
    const depth=[1,2,4].includes(car.id)?.023:[3,5].includes(car.id)?.055:car.id>=6&&car.id<=11?.03893:car.id===23?.075055:.085
    assert.ok(Math.abs(tray.thickness-depth)<.00005,key+' actual floor thickness '+tray.thickness)
    if(car.id===43)assert.ok(Math.abs(tray.floor.w-.0915)<.00005,key+' chassis must sit below the cabin floor')
    if(car.id===3||car.id===5){
      assert.equal(tray.sections?.length,2,key+' both sidepod floors')
      const original=tray.floor.clone(),points=tray.vertices
      const reference=car.id===3?[.69652,.951,.233,.083]:[.77416,1.2595,.3015,.054]
      for(const [axis,value] of reference.entries())assert.ok(Math.abs(value-original.getComponent(axis))<.0001,key+' sidepod floor geometry')
      for(const {offset,count} of tray.sections){
        const originalHeight=points.getY(offset)
        assert.ok(count>3&&offset+count<=points.count,key+' sidepod floor range')
        points.setY(offset,original.w-.01);points.needsUpdate=true
        verify(pristine)
        assert.ok(Math.abs(tray.floor.w-original.w+.01)<.000001,key+' individual sidepod drop')
        points.setY(offset,originalHeight);points.needsUpdate=true
        verify(pristine)
        assert.deepEqual(tray.floor,original,key+' sidepod reset')
      }
    }
    if([52,53,54].includes(car.id)){
      assert.ok(Math.abs(tray.floor.x-.456)<.0001,key+' SUV floor width')
      assert.ok(Math.abs(tray.floor.w-[.1685,.1595,.1945][car.id-52])<.0001,key+' SUV floor height')
    }
    const glazing=rig.body.children.find(part=>part.isMesh&&part.material===rig.body.userData.glazing)
    if(glazing){
      glazing.geometry.computeBoundingBox()
      const {min,max}=glazing.geometry.boundingBox.clone().applyMatrix4(glazing.matrix)
      const encoded=[color.x,color.y,color.z].map(Math.fround)
      const envelope=trafficEnvelope(rig)
      const paint=envelope.paint?.color??rig.finish[0].color
      const source=paint.toArray()
      for(const [index,value] of encoded.entries())assert.ok(Math.abs((value%256/255)**2-source[index])<.004,key+' reflected coat tint')
      const lower=encoded.map(value=>Math.floor(value/256)%256),upper=encoded.map(value=>Math.floor(value/65536))
      assert.ok(Math.abs(lower[0]/125-min.y)<=.00401,key+' lower glazing height')
      assert.ok(Math.abs(upper[0]/125-max.y)<=.00401,key+' upper glazing height')
      assert.ok(Math.abs(lower[2]/100-(max.x-min.x))<=.00501,key+' windscreen width')
      if(car.type==='F'||car.id===39){
        assert.deepEqual([lower[1],upper[1],upper[2]],[0,0,0],key+' open cockpit')
      }else{
        const limits=envelope.glass.limits
        const front=(64-lower[1])/128,rear=upper[1]/100
        const frontRise=(upper[2]%16)/32,rearRise=(Math.floor(upper[2]/16)-8)/24
        assert.ok(Math.abs(front-limits.x)<.00391,key+' lower front window edge')
        assert.ok(Math.abs(rear-limits.y)<.00501,key+' lower rear window edge')
        assert.ok(Math.abs(frontRise-(limits.z-limits.x))<.01563,key+' front window rake')
        assert.ok(Math.abs(rearRise-(limits.w-limits.y))<.02084,key+' rear window rake')
        assert.ok(Math.abs(front+frontRise-limits.z)<.01954,key+' upper front window edge')
        assert.ok(Math.abs(rear+rearRise-limits.w)<.02585,key+' upper rear window edge')
        const posts=[color.w,lampHeight.w].map(value=>Math.floor(Math.fround(value)/256))
        const panels=rig.body.children.filter(mesh=>mesh.geometry?.userData.windowPosts)
        assert.equal(posts[0]>0,panels.length>0,key+' center post')
        if(car.id===52){
          for(const [index,code] of posts.entries()){
            assert.ok(Math.abs(code%128/80-[.35,1.225][index])<.02,key+' post depth')
            assert.ok(Math.abs((Math.floor(code/128)%32-6)/14-[.19,1.19][index])<.08,key+' post rake')
            assert.ok(Math.abs(Math.floor(code/4096)*.008-[.118,.076][index])<.009,key+' post width')
          }
        }
        if([33,60,61].includes(car.id)){
          const center=posts[0]%128/80,rake=(Math.floor(posts[0]/128)%32-6)/14
          assert.ok(Math.abs(center-.572)<.014&&Math.abs(rake+.37)<.05,key+' rearward post slope')
        }
        if(car.id===47)assert.ok(Math.floor(posts[1]/4096)*.008<.045,key+' narrow curved quarter glass post')
      }
    }
    const originalRoof=lampHeight.y
    if([39,45,52].includes(car.id)){
      const code=Math.fround(lampHeight.y),center=(Math.floor(code/256)%2048-128)/512
      assert.ok(code>1&&Math.abs(code%256/3000-tailLamps(rig.body).heights.y)<.000167,key+' roof lens size')
      const ray=new Raycaster(),strip=lamps[1]
      const shell=rig.body.children.filter(part=>rig.finish.includes(part.material))
      const depth=profile.uniforms.vehicleHulls.value[0].high.z-strip.z
      function deckSample(offset,row){
        const coord=Math.min(64,Math.max(0,32+offset/.025)),column=Math.floor(coord)
        const pixel=2*((lampAtlas.height-32+row)*lampAtlas.width+384+column)+1
        return lampAtlas.data[pixel]+(lampAtlas.data[pixel+2]-lampAtlas.data[pixel])*(coord-column)
      }
      for(const lateral of [0,-.45,.45])for(const offset of [-.9,-.36,0,.36,.9])for(let step=1;step<=20;step++){
        const pitch=step*.025
        const distance=depth*deckSample(strip.w*offset+lateral*depth,1)/255
        const limit=center+(deckSample(strip.w*offset+lateral*distance,0)-32)*.0005
        ray.ray.origin.set(strip.x+offset*strip.w,strip.y,strip.z).applyMatrix4(rig.body.matrixWorld)
        ray.ray.direction.set(lateral,-pitch,1).transformDirection(rig.body.matrixWorld)
        const occluded=ray.intersectObjects(shell,false).length>0
        assert.equal(pitch>limit,occluded,key+' deck visibility at '+offset+' / '+pitch+' / '+lateral+' threshold '+limit)
        roofRays++
      }
      if(car.id===52){
        const patches=[],versions=[],identity=new Matrix4()
        const record={copyTextureToTexture(source,target,region){
          assert.equal(source,target)
          assert.equal(source.image,lampAtlas)
          patches.push([...region.min.toArray(),...region.max.toArray()])
        }}
        const before=deckSample(.4,0),opposite=deckSample(-.4,0)
        for(const part of shell){
          const vertices=part.geometry.attributes.position
          if(!part.matrix.equals(identity))continue
          versions.push([vertices,vertices.array.slice()])
          for(let index=0;index<vertices.count;index++){
            if(vertices.getX(index)>.25&&vertices.getZ(index)>strip.z+.2)vertices.setY(index,vertices.getY(index)-.018)
          }
          vertices.needsUpdate=true
        }
        profile.update(camera,0,record)
        profile.update(camera,0,record)
        assert.ok(deckSample(.4,0)>before+20,key+' the lower deck should expose more of the right strip')
        assert.equal(deckSample(-.4,0),opposite,key+' the untouched side should keep its original cutoff')
        for(const [vertices,source] of versions){vertices.array.set(source);vertices.needsUpdate=true}
        profile.update(camera,0,record)
        assert.deepEqual(patches,[[384,224,449,226],[384,224,449,226]],key+' only the deck rows should change once per shape')
        assert.deepEqual(lampBytes,unbent,key+' straightening the deck should recover the exact lamp atlas')
      }
    }
    if([34,38,48,50].includes(car.id))assert.ok(headlamps.every(lamp=>lamp.y<0),key+' swept headlight shape')
    if(process.argv.includes('--sweeps')){
      const {lens,lamps,heights}=headLamps(rig.body),point=new Vector3()
      const vertices=lens.geometry.attributes.position
      let samples=0,prior=0,fitted=0
      for(let index=0;index<vertices.count;index++){
        point.fromBufferAttribute(vertices,index).applyMatrix4(lens.matrix)
        const side=Number(point.x>0),center=lamps[side],code=-Math.fround(headlamps[side].y)
        const across=(point.x-center.x)/center.w,vertical=point.y-center.y
        if(Math.abs(across)>1.001||Math.abs(vertical)>heights.getComponent(side)+.01||point.z>=center.z*.65)continue
        const rise=(Math.floor(code/4096)%128-64)*.002
        prior+=vertical*vertical
        fitted+=(point.y-code%4096*.0005-across*rise)**2
        samples++
      }
      assert.ok(samples>100&&fitted<prior*.4,key+' lens sweep should reduce vertical residuals')
      beamReport.push({key,samples,flatRmsMM:Math.sqrt(prior/samples)*1000,fittedRmsMM:Math.sqrt(fitted/samples)*1000})
    }
    swept+=headlamps.filter(lamp=>lamp.y<0).length
    if([28,34,36].includes(car.id))assert.ok(lamps[0].w<0&&lamps[2].w<0,key+' annular taillights')
    if(car.id===33)assert.ok(lamps.every(lamp=>lamp.w>=0),key+' continuous light bar')
    if(car.id===34||car.id===36)assert.ok(Math.abs(lamps[1].y-(car.id===34?.853:1.041))<.001&&lampHeight.y<.02,key+' upper brake strip position')
    for(const lamp of lamps)if(lamp.w<0)rings+=Math.fround(lamp.z)>=262144?2:1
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
    const {brakeGlow,hubs,axes,rotation,translation,wing}=profile.uniforms.vehicleHulls.value[0]
    if([1,2,4].includes(car.id)){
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
    if([1,2,4].includes(car.id))hubs.forEach((hub,index)=>{
      const hull=profile.uniforms.vehicleHulls.value[0]
      const stored=Math.fround(hub.z<0?hull.low.w:hull.high.w)
      const rim=stored<0?-stored%64*.00635:stored
      const badge=(rim+hub.w)*.5-.003,spacing=rim<.2?.055:.043
      let measured
      if(!low)mounts[index].traverse(part=>{
        if(part.material?.userData.lettering)measured=part.material.userData.lettering.layout
      })
      const radius=car.wheels[hub.z<0?0:1][2]
      const center=low?(mounts[index].userData.brakeFit.rim+radius)*.5-.003:measured.x
      const height=low?(car.id===4?.055:.043):measured.y
      for(const sign of [-1,1]){
        const delta=badge-center+sign*.56*(spacing-height)
        assert.ok(Math.abs(delta)<.0002,key+' reflected tyre band position '+delta)
        tyreRings++
      }
    })
    {
      const radii=hubs.map(hub=>hub.w)
      const footprint=mounts.map(mount=>{
        let state
        mount.traverse(part=>{if(part.material?.userData.footprint)state=part.material.userData})
        return state
      })
      if(footprint.every(state=>state?.channels?.crown||state?.lettering)){
        const original=axes.map(axis=>axis.w)
        rig.animate(0,0,false,Array.from({length:4},()=>({water:1,wetTyre:true})))
        profile.update(camera)
        axes.forEach((axis,index)=>{
          const width=car.wheels[hubs[index].z<0?0:1][1]
          const code=Math.fround(axis.w)
          const band=car.type==='F'?4:width>=.32?6:5
          assert.equal(Math.floor(-code/2097152),band,key+' wet tyre profile')
          assert.ok(Math.abs(reflectedWidth(code)-width*.5)<.000125,key+' wet racing tyre span')
          assert.ok(Math.abs(reflectedWidth(original[index])-width*.5)<.000125,key+' slick span')
          if(!low){
            const front=hubs[index].z<0
            const profile=band===4?front?[.17,.52]:[.17,.52,.74]:band===5?[47/215,118/215]:[41/215,104/215,140/215]
            const centers=profile.flatMap(value=>[-value*reflectedWidth(code),value*reflectedWidth(code)])
            const widths=centers.map(()=>(band===4?.019:4/215)*reflectedWidth(code))
            inspectTread(mounts[index],footprint[index],radii[index],centers,widths,band===4?.0065:.006,key)
          }
          rainTyres++
        })
        rig.animate(0,0,true);profile.update(camera)
        assert.deepEqual(axes.map(axis=>axis.w),original,key+' slick reset')
      }else if(footprint.every(state=>Number.isInteger(state?.channels?.pattern))){
        const original=axes.map(axis=>axis.w)
        rig.animate(0,0,false,Array.from({length:4},()=>({water:1,dirt:.5,wear:1})))
        profile.update(camera)
        axes.forEach((axis,index)=>{
          const code=Math.fround(axis.w),channels=footprint[index].channels
          const pattern=Math.floor(code/64)%32
          assert.equal(pattern,channels.pattern,key+' tyre pattern')
          assert.equal(Math.floor(code/2048)%32,31,key+' wet road tyres')
          assert.equal(Math.floor(code/65536)%32,16,key+' road tyre dirt')
          assert.equal(Math.floor(code/2097152),7,key+' road tyre wear')
          assert.ok(Math.abs(reflectedWidth(code)-channels.reach)<.000125,key+' road tyre span')
          assert.deepEqual(roadPatterns[pattern].ribs,channels.centers,key+' asymmetric grooves')
          if(!low){
            const layout=roadPatterns[pattern]
            const centers=layout.ribs.map(value=>value*reflectedWidth(code))
            const widths=layout.halfGaps??centers.map(()=>layout.halfGap??.003)
            inspectTread(mounts[index],footprint[index],radii[index],centers,widths,layout.depth,key)
          }
          treads.add(pattern)
          treadsChecked++
        })
        rig.animate(0,0,true);profile.update(camera)
        assert.deepEqual(axes.map(axis=>axis.w),original,key+' tyre wear reset')
      }
      if(footprint.every(Boolean)){
        const pressures=[]
        footprint.forEach((state,index)=>{
          const pivot=mounts[index]
          const corner=(pivot.position.z>0?2:0)+(pivot.position.x>0?1:0)
          const radius=state.deflection?.radius??car.wheels?.[corner<2?0:1]?.[2]??radii[index]
          pressures[corner]={pressureLoss:.84,rollingRadius:radius-.005*(index+1),contactLength:.18,load:3000,staticLoad:3000}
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
      const motion=Math.fround(profile.uniforms.vehicleHulls.value[0].wheelMotion.getComponent(index))
      const pattern=Math.floor(Math.abs(motion)/32768)%4
      assert.equal(motion<0,fit?.machining?.pairedSlots===6,key+' staggered brake slots')
      assert.equal(pattern,fit?.machining?fit.machining.slotted?1:fit.machining.dimpled?3:2:0,key+' reflected disc machining')
      const appearance=Math.fround(headHeight.w)
      assert.equal(appearance%32,fit?.spokes??0,key+' reflected spoke count')
      if(fit?.spokes){
        rimTiles++
        if(process.argv.includes('--spokes'))inspectSpokes(mounts[index],fit,key,profile.uniforms.rimAtlas.value,index)
        let color
        mounts[index].traverse(part=>{if(part.material?.name==='wheel-alloy')color=part.material.color})
        assert.ok(color,key+' missing alloy color')
        const channels=[32,2048,131072].map(factor=>(Math.floor(appearance/factor)%64/63)**2)
        color.toArray().forEach((value,channel)=>assert.ok(Math.abs(channels[channel]-value)<.016,key+' alloy color'))
      }
      if(fit?.spokes&&!fit.drum){
        const hull=profile.uniforms.vehicleHulls.value[0]
        const packedRim=Math.fround((hub.z<0?hull.low:hull.high).w)
        assert.ok(packedRim<0,key+' exposed brake caliper')
        inspectEnamel(mounts[index],packedRim,key)
        const atlas=profile.uniforms.rimAtlas.value.image,start=2*atlas.height*index
        const planes=Array.from(atlas.data.slice(start,start+4),code=>(code-128)*.002)
        assert.ok(Math.abs(planes[0]-fit.plane)<=.001001,key+' outer disc plane '+planes[0]+' expected '+fit.plane)
        assert.ok(Math.abs(planes[1]-fit.plane+fit.thickness)<=.001001,key+' inner disc plane '+planes[1]+' expected '+(fit.plane-fit.thickness))
        assert.ok(planes[2]>planes[0]&&planes[3]<planes[1],key+' caliper must surround rotor '+planes)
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
      const reflected=unpackAxle(Vector3,axes[index]).transformDirection(rig.body.matrixWorld)
      if(axes[index].x>1){
        assert.notEqual(car.type,'F',key+' open-wheel car should not use a closed wheel arch')
        const packed=Math.fround(axes[index].x)
        assert.ok(Math.abs(packed%4096*.0005-Math.abs(mount.position.z))<.000251,key+' fitted wheel station')
        openings++
      }
      assert.ok(forward.distanceTo(reflected)<1e-8,key+' reflected steering and camber')
      const center=mount.getWorldPosition(new Vector3()).applyMatrix4(camera.matrixWorldInverse)
      center.applyQuaternion(rotation).add(translation)
      assert.ok(center.distanceTo(hubs[index])<1e-8,key+' hub position after suspension travel')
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
      if(/Chiron Super Sport|M4 GT3|Jesko Absolut|M3 Competition/.test(key))assert.ok(lampBytes.some((value,index)=>index%2048<384&&value!==unbent[index]),key+' bent rear lamp shape')
      if(car.id===45){
        const limit=(Math.floor(Math.fround(lampHeight.y)/256)%2048-128)/512
        assert.notEqual(lampHeight.y,originalRoof,key+' roof profile must respond to deck deformation')
        const ray=new Raycaster(),strip=lamps[1]
        const shell=rig.body.children.filter(part=>rig.finish.includes(part.material))
        ray.ray.origin.set(strip.x,strip.y,strip.z).applyMatrix4(rig.body.matrixWorld)
        for(const offset of [-.005,.005]){
          ray.ray.direction.set(0,-limit-offset,1).transformDirection(rig.body.matrixWorld)
          assert.equal(ray.intersectObjects(shell,false).length>0,offset>0,key+' damaged roof cutoff '+limit)
          roofRays++
        }
      }
      if(front)assert.notDeepEqual(shifted.slice(0,2),pristine.slice(0,2),key+' front damage')
      assert.notDeepEqual(shifted.slice(2),pristine.slice(2),key+' rear damage')
      damage.restore();verify(pristine)
      assert.deepEqual(lampBytes,unbent,key+' repaired lamp shape')
      assert.equal(lampHeight.y,originalRoof,key+' restored center light profile')
      impacts++
    }
    if(front){
      const impact={total:1,front:.52,left:.68,right:.68,rear:.52,corners:[1,0,0,1]}
      damage.dent(impact);verify(sample(),impact)
      assert.ok(lampOutput(color.w)>.99&&lampOutput(lampHeight.w)<.2,key+' left rear lens must survive front left impact')
      impact.corners=[0,1,1,0]
      damage.dent(impact);verify(sample(),impact)
      assert.ok(lampOutput(color.w)<.2&&lampOutput(lampHeight.w)>.99,key+' right rear lens must survive front right impact')
      damage.restore();verify(pristine)
      impacts+=2
    }
    dispose(rig.root);models++
    if(front)headlights++
  }
  assert.equal(floorMeshes,models,'Every model should use the floor mesh')
  if(process.argv.includes('--treads'))assert.deepEqual(treads,new Set(treadExamples.keys()),'Every fitted road tread should be sampled')
  if(beamReport.length)console.table(beamReport)
  console.log({models,headlights,impacts,floorMeshes,floorChecks,roofRays,discs,wheelChecks,openings,screens,screenVertices,rearScreens,rearVertices,wings,rings,swept,tyreRings,rimTiles,rimRays,rimErrors,tailMasks,tailGaps,headMasks,headGaps,treadsChecked,patterns:treads.size,rainTyres,trenchEdges,maxTrenchMM:largestOffset*1000})
  if(spokeSamples.length)console.table(spokeSamples)
  if(rimRays>=10000)assert.ok(rimErrors/rimRays<.002,'The wheel atlas should preserve the projected outline of the spokes')
  if(angledRays){
    console.table(angles)
    for(const trial of angles){
      assert.ok(trial.rays>0,'Missing rays at slope '+trial.slope)
      assert.ok(trial.hub<=trial.spoke,'The inner rim and center should preserve or improve coverage at slope '+trial.slope)
    }
    console.log({angledRays,hubMisses,barrelMisses,layeredMisses,angledMisses,flatMisses})
    assert.ok(angledMisses<flatMisses,'Offsetting the spokes behind the sidewall should improve oblique reflections')
    assert.ok(layeredMisses<angledMisses,'The inner spoke face should reduce light leaking through the outer edges')
    assert.ok(barrelMisses<layeredMisses,'The barrel wall should occlude slanted rays before they reach the disc plane')
    assert.ok(hubMisses<barrelMisses,'The hub should occlude slanted rays near the center of the brake disc')
  }
}

async function checkOcclusion(){
  const THREE=await import('three')
  const {tracks,route}=await import('./catalog.js')
  const {roadWater}=await import('./reflections.js')
  function sampleRoad(path,stations){
    const geometry=new THREE.BufferGeometry(),uv=new THREE.BufferAttribute(new Float32Array(stations.length*2),2)
    stations.forEach(([distance,side],index)=>uv.setXY(index,(side+1)*.5,distance/(2*path.track.width)))
    geometry.setAttribute('uv',uv)
    const layer=roadWater(path)
    layer.bindRoad(geometry)
    const shader={...THREE.ShaderLib.standard,uniforms:{}}
    layer(shader)
    assert.ok(shader.fragmentShader.includes('reflectedLight.indirectSpecular*=')&&shader.fragmentShader.includes('reflectedLight.indirectDiffuse*='))
    const values=geometry.attributes.pavementGradient
    const darkness=stations.map((entry,index)=>values.getW(index))
    assert.ok(darkness.every(value=>value>=0&&value<=1))
    if(path.track.id!=='MC')assert.ok(stations.every((entry,index)=>values.getZ(index)===1),'Bridge occlusion must not change standing water')
    geometry.dispose()
    return darkness
  }
  const points=Array.from({length:1000},(_,index)=>({x:0,y:0,z:1740-index*3,rx:1,rz:0,grade:0,bank:0,yaw:0,width:6}))
  const path={track:{id:'CA',length:3000,width:6},count:1000,step:3,points,get:index=>points[index]}
  const stations=[[1740,0],[1740,1],[1749,-1],[1758,0],[1770,1]]
  const predicted=sampleRoad(path,stations)
  function integrate(height,depth,width,center,lateral){
    const area=depth*width/(160*640)
    let integrated=0
    for(let row=0;row<160;row++)for(let column=0;column<640;column++){
      const along=center+depth*((row+.5)/160-.5),across=width*((column+.5)/640-.5)-lateral
      integrated+=area*height**2/(Math.PI*(height**2+along**2+across**2)**2)
    }
    return integrated
  }
  const report=stations.map(([distance,side],index)=>{
    const integrated=integrate(7.08,14.9,94,1740-distance,side*6)
    assert.ok(Math.abs(integrated-predicted[index])<.00002,'Rectangular bridge should match cosine-weighted numerical integration')
    return {distance,side,integrated,predicted:predicted[index]}
  })
  console.table(report)
  for(const [id,height,depth,width,offset] of [['SG',19.895,16.71,252,8.96],['US2',8.465,19.72,161,10.74]]){
    const landmarks=Array.from({length:12},()=>({entry:1808,distance:1740}))
    const [below]=sampleRoad({...path,track:{...path.track,id,landmarks}},[[1740,0]])
    const separate=2*integrate(height,depth,width,offset,0)
    const solid=integrate(height,depth+2*offset,width,0,0)
    assert.ok(Math.abs(below-separate)<.00002&&below<solid-.02,id+' should pass indirect light through the space between both decks')
  }
  const data=[]
  for(const id of ['MC','CA','JP','US2','SG','FR','CN','US5','US9','IT']){
    const course=route(tracks.find(track=>track.id===id))
    const rows=Array.from({length:course.count},(_,row)=>[row*course.step,0])
    const shading=sampleRoad(course,rows),peak=Math.max(...shading)
    const at=station=>shading[Math.round(station/course.step)]
    assert.ok(peak>.15&&peak<=1&&Math.min(...shading)===0,id+' should have sheltered and open pavement')
    if(id==='MC'){
      assert.ok(at(1551)<.04&&at(1575)>.38&&at(1575)<.62&&at(1695)>.99)
      assert.ok(at(1815)>.38&&at(1815)<.62&&at(1839)<.04)
    }
    if(id==='JP')assert.ok(at(2610)>.6&&at(4691)===0,'Only the lower deck should lose sky light')
    data.push({id,peak,distance:Math.round(shading.indexOf(peak)*course.step)})
  }
  console.table(data)
}

async function checkContacts(){
  const THREE=await import('three')
  const {MathUtils,DataUtils}=THREE
  const {underbody}=await import('./underbody.js')
  const {rainReflections}=await import('./reflections.js')
  const root=new THREE.Group(),body=new THREE.Group(),car={width:1.8,length:4.2}
  const chassis=new THREE.Mesh(new THREE.BoxGeometry(1.8,.65,4.2),new THREE.MeshBasicMaterial())
  chassis.position.y=.45
  body.add(chassis);root.add(body)
  underbody(root,body,car)
  const shadow=root.getObjectByName('underbody-occlusion'),contact=shadow.material
  const patches=Array.from({length:3},()=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}))
  for(const material of [...patches,patches[0]]){
    const patch=new THREE.Mesh(shadow.geometry,material)
    patch.name='wheel-contact'
    root.add(patch)
  }
  const world=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),rig={root,body,finish:[]}
  world.add(root)
  const shader={uniforms:{},fragmentShader:THREE.ShaderLib.basic.fragmentShader}
  contact.onBeforeCompile(shader)
  const initial=[contact.blending,contact.blendSrcAlpha,contact.blendDstAlpha]
  const restored=()=>{
    assert.deepEqual([contact.blending,contact.blendSrcAlpha,contact.blendDstAlpha],initial)
    for(const patch of patches)assert.deepEqual([patch.blending,patch.blendSrcAlpha,patch.blendDstAlpha],[THREE.NormalBlending,null,null])
  }
  let ratio=1,failed=false,active=null
  const renderer={domElement:new EventTarget(),extensions:{has:()=>false},getPixelRatio:()=>ratio,
    getDrawingBufferSize:size=>size.set(320,180),getRenderTarget:()=>active,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(target){active=target},render(view){
      if(view!==world){restored();return}
      if(!active){restored();return}
      for(const material of [contact,...patches]){
        assert.equal(material.blending,THREE.CustomBlending)
        assert.equal(material.blendSrc,THREE.SrcAlphaFactor)
        assert.equal(material.blendDst,THREE.OneMinusSrcAlphaFactor)
        assert.equal(material.blendSrcAlpha,THREE.ZeroFactor)
        assert.equal(material.blendDstAlpha,THREE.OneFactor)
      }
      if(failed)throw Error('Interrupted road capture')
    }}
  const pass=rainReflections(renderer,[rig]),bypass=rainReflections(renderer,[rig],null,false)
  for(ratio of [1,1.35,2]){
    pass.render(world,camera,0);restored()
    bypass.render(world,camera,0);restored()
    initial[1]=contact.blendSrcAlpha=THREE.OneFactor
    initial[2]=contact.blendDstAlpha=THREE.OneMinusSrcAlphaFactor
    failed=true
    assert.throws(()=>pass.render(world,camera,1),/Interrupted road capture/)
    assert.equal(active,null);restored();failed=false
    initial[1]=initial[2]=contact.blendSrcAlpha=contact.blendDstAlpha=null
  }
  pass.dispose();bypass.dispose()
  for(const patch of patches)patch.dispose()
  const {width,height,data}=contact.map.image
  const contacts=[]
  for(const [lift,roll,pitch] of [[0,0,0],[.11,0,0],[0,.06,-.025]]){
    body.position.y=lift;body.rotation.set(pitch,0,roll)
    shadow.onBeforeRender()
    const tilt=shader.uniforms.contactLift.value
    let rejected=0,opaque=0
    for(let row=0;row<height;row++)for(let column=0;column<width;column++){
      const rise=tilt.x*((column+.5)/width-.5)+tilt.y*((row+.5)/height-.5)+tilt.z
      const alpha=data[row*width+column]/255*contact.opacity*MathUtils.clamp(1-2.8*rise,.14,1.13)
      const mixed=MathUtils.lerp(.15,1,alpha)
      if(mixed>=.54)rejected++
      if(mixed>.7)opaque++
    }
    contacts.push({lift,roll,pitch,rejected,opaque})
  }
  assert.ok(contacts[0].opaque>0&&contacts[0].rejected>contacts[1].rejected,'Contact opacity should reproduce road mask loss before the separate alpha blend')
  console.table(contacts)
  contact.map.dispose();contact.dispose();shadow.geometry.dispose();chassis.material.dispose();chassis.geometry.dispose()
  const quantize={RGBA8:value=>Math.round(value*255)/255,RGBA16F:value=>DataUtils.fromHalfFloat(DataUtils.toHalfFloat(value))}
  const report=[]
  for(const [format,store] of Object.entries(quantize)){
    let fast=0,balanced=0,filtered=0,phantom=0,classifications=0
    for(const film of [.15,.195,.24]){
      const road=store(film)
      for(let mask=0;mask<16;mask++){
        const samples=[1,2,4,8].map(bit=>mask&bit?1:road)
        const solidEdge=MathUtils.smoothstep(samples.reduce((sum,value)=>sum+value,0)*.25,.246,.34)
        assert.equal(solidEdge,Number(mask!==0),'A scaled normal must reject even a single opaque corner and keep all-road samples')
        classifications++
        for(let horizontal=0;horizontal<=64;horizontal++)for(let vertical=0;vertical<=64;vertical++){
          const across=horizontal/64,along=vertical/64
          const lower=MathUtils.lerp(samples[0],samples[1],across),upper=MathUtils.lerp(samples[2],samples[3],across)
          const alpha=MathUtils.lerp(lower,upper,along),coverage=(1-alpha)/(1-road)
          fast=Math.max(fast,coverage)
          balanced=Math.max(balanced,coverage*MathUtils.smoothstep(alpha,.68,.96))
          filtered=Math.max(filtered,coverage*MathUtils.smoothstep(alpha,.992,1))
          if(alpha<.54){
            const roadDepth=6,tyreDepth=5.5
            const error=roadDepth-1/MathUtils.lerp(1/tyreDepth,1/roadDepth,coverage)
            phantom=Math.max(phantom,error)
            assert.ok(error*(1-solidEdge)<1e-6,'A mixed depth sample must not contribute to wet reflection')
          }
        }
      }
    }
    assert.ok(fast>.99&&balanced>.1&&filtered<.003,'Wet road colour should barely contribute to an opaque reflection tap')
    assert.ok(phantom>.18,'Test setup should expose a false contact plane')
    report.push({format,classifications,fast,balanced,filtered,phantom})
  }
  console.table(report)
}

async function checkBudget(){
  const THREE=await import('three')
  const {rainReflections,paintProbe}=await import('./reflections.js')
  const mib=bytes=>Number((bytes/1048576).toFixed(2))
  function cost(target){
    const {width,height,texture,depthBuffer,depthTexture,isWebGLCubeRenderTarget}=target
    assert.equal(texture.format,THREE.RGBAFormat)
    assert.equal(target.samples,0)
    assert.equal(target.stencilBuffer,false)
    if(depthTexture)assert.equal(depthTexture.type,THREE.UnsignedIntType)
    const faces=isWebGLCubeRenderTarget?6:1
    const channels=texture.type===THREE.HalfFloatType?8:4
    let texels=width*height
    if(texture.generateMipmaps)for(let level=1;Math.max(width,height)>=2**level;level++){
      texels+=Math.max(1,width>>level)*Math.max(1,height>>level)
    }
    return faces*(texels*channels+(depthBuffer?4*width*height:0))
  }
  const report=[]
  for(const [width,height] of [[390,844],[1920,1080],[2560,1440],[3840,2160]])for(const ratio of [.8,1.35,2]){
    const row={view:width+'x'+height,ratio}
    for(const floating of [false,true]){
      const live=new Set(),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera()
      const rig={root:new THREE.Group(),body:new THREE.Group(),finish:[]}
      const renderer={domElement:new EventTarget(),shadowMap:{},xr:{enabled:false},coordinateSystem:THREE.WebGLCoordinateSystem,
        getPixelRatio:()=>ratio,extensions:{has:()=>floating},getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
        getDrawingBufferSize:size=>size.set(Math.floor(width*ratio),Math.floor(height*ratio)),render(){},
        setRenderTarget(target){
          if(!target||live.has(target))return
          live.add(target)
          target.addEventListener('dispose',()=>live.delete(target))
        }}
      const paint=paintProbe(renderer,rig,2),road=rainReflections(renderer,[rig])
      let clock=0
      Object.defineProperty(performance,'now',{configurable:true,value:()=>clock})
      try{
        paint.update(scene,false,{clock:0})
        rig.root.position.x=9;clock=420
        paint.update(scene,false,{clock:.42})
        road.render(scene,camera,.42)
        const targets=Array.from(live)
        assert.equal(targets.length,ratio===2?3:1,'Only detailed motion should use two local captures')
        const field=targets.find(target=>!target.isWebGLCubeRenderTarget)
        row.offscreen=field.width+'x'+field.height
        const full=Math.floor(width*ratio)*Math.floor(height*ratio)
        if(width<=2560)assert.equal(field.width*field.height,full,'The existing 1440p supersampling level should remain available')
        if(width===3840)assert.equal(row.offscreen,ratio===2?'5120x2880':ratio===1.35?'3840x2160':'2560x1440')
        const total=targets.reduce((bytes,target)=>bytes+cost(target),0)
        row[floating?'halfSavedMiB':'byteSavedMiB']=mib((full-field.width*field.height)*(floating?12:8))
        row[floating?'halfMiB':'byteMiB']=mib(total)
        row[floating?'halfRoadMiB':'byteRoadMiB']=mib(cost(field))
      }finally{
        delete performance.now
        paint.dispose();road.dispose()
      }
      assert.equal(live.size,0,'Disposed render targets should all be released')
    }
    assert.ok(row.halfMiB>row.byteMiB)
    report.push(row)
  }
  console.table(report)
  const camera=new THREE.PerspectiveCamera(42,16/9,.06,2600)
  const plane=new THREE.Vector3(.13,1,.08).normalize()
  const inverse=camera.projectionMatrixInverse.elements
  const slope=[]
  for(const [width,height,screenWidth,screenHeight] of [[5120,2880,7680,4320],[3840,2160,5184,2916],[2560,1440,3072,1728],[240,140,480,280]]){
    function sample(column,row){
      const direction=new THREE.Vector3((2*(column+.5)/width-1)*inverse[0],(2*(row+.5)/height-1)*inverse[5],-1)
      direction.multiplyScalar(-1.6/plane.dot(direction))
      const depth=direction.applyMatrix4(camera.projectionMatrix).z
      const quantized=Math.fround(Math.round((depth+1)*.5*16777215)/16777215)
      return Math.fround(Math.fround((2*quantized-1)*Math.fround(inverse[11]))+Math.fround(inverse[15]))
    }
    function position(column,row,filtered){
      const horizontal=(column+.5)/screenWidth,vertical=(row+.5)/screenHeight
      const across=horizontal*width-.5,along=vertical*height-.5
      const left=Math.floor(across),bottom=Math.floor(along)
      const lower=THREE.MathUtils.lerp(sample(left,bottom),sample(left+1,bottom),across-left)
      const upper=THREE.MathUtils.lerp(sample(left,bottom+1),sample(left+1,bottom+1),across-left)
      const weight=filtered?THREE.MathUtils.lerp(lower,upper,along-bottom):sample(Math.round(across),Math.round(along))
      return new THREE.Vector3((horizontal*2-1)*inverse[0],(vertical*2-1)*inverse[5],-1).divideScalar(weight)
    }
    function error(filtered,distant=false){
      let total=0,count=0
      for(let row=8;row<screenHeight*(distant?.52:.35);row+=2){
        const column=2*(row*7%(screenWidth/2-2))
        const origin=position(column,row,filtered)
        if(distant&&(origin.z> -19||origin.z< -86))continue
        const across=position(column+1,row,filtered).sub(origin),along=position(column,row+1,filtered).sub(origin)
        if(distant){
          const ratioX=width/screenWidth,ratioY=height/screenHeight
          const centerX=(Math.floor((column+.5)*ratioX)+.5)/ratioX-.5
          const centerY=(Math.floor((row+.5)*ratioY)+.5)/ratioY-.5
          const center=position(centerX,centerY,false)
          function stabilize(tangent,offsetX,offsetY,scale){
            const left=center.clone().sub(position(centerX-offsetX,centerY-offsetY,false)).multiplyScalar(scale)
            const right=position(centerX+offsetX,centerY+offsetY,false).sub(center).multiplyScalar(scale)
            const difference=Math.max(Math.abs(left.z+right.z-4*tangent.z),Math.abs(left.z-right.z))
            const confidence=1-THREE.MathUtils.smoothstep(difference/Math.max(.003,2*tangent.length()),.12,.42)
            tangent.lerp(left.add(right).multiplyScalar(.25),confidence)
          }
          stabilize(across,2/ratioX,0,ratioX)
          stabilize(along,0,2/ratioY,ratioY)
        }
        total+=THREE.MathUtils.radToDeg(across.cross(along).angleTo(plane))
        count++
      }
      return total/count
    }
    const nearestDegrees=error(false),filteredDegrees=error(true),distantDegrees=error(true,true)
    assert.ok(filteredDegrees<1&&filteredDegrees<nearestDegrees*.05,'Upscaled depth should retain the slope of a banked plane')
    assert.ok(distantDegrees<.06,'Distant slope reconstruction must compensate for the source pixel spacing')
    slope.push({width,height,nearestDegrees,filteredDegrees,distantDegrees})
  }
  console.table(slope)
  const {configureEnvironment,releaseContextResources}=await import('./graphics-recovery.js')
  const skies=[]
  for(const width of [2048,3072])for(const floating of [false,true]){
    let peak=0
    const active=new Set(),scene=new THREE.Scene()
    const usage=()=>Array.from(active).reduce((bytes,target)=>bytes+cost(target),0)
    const renderer={xr:{enabled:true},autoClear:true,compile(){},render(){},extensions:{has:()=>floating},
      getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
      setRenderTarget(target){
        if(!target||active.has(target))return
        active.add(target)
        target.addEventListener('dispose',()=>active.delete(target))
        peak=Math.max(peak,usage())
      }}
    const source=new THREE.CanvasTexture({width,height:width/2})
    source.mapping=THREE.EquirectangularReflectionMapping
    scene.environment=scene.background=source
    scene.backgroundBlurriness=.11
    configureEnvironment(renderer,scene)
    const generator=floating?new THREE.PMREMGenerator(renderer):null
    const filtered=generator?.fromEquirectangular(source)
    const output=filtered?.texture??scene.environment
    assert.equal(output.type,floating?THREE.HalfFloatType:THREE.UnsignedByteType)
    assert.equal(renderer.autoClear,true)
    assert.equal(renderer.xr.enabled,true)
    assert.equal(scene.background,scene.environment)
    assert.equal(active.size,floating?2:1)
    skies.push({source:width+'x'+width/2,format:floating?'RGBA16F':'RGBA8',output:output.image.width+'x'+output.image.height,
      prefilterPeakMiB:mib(peak),retainedMiB:mib(usage())})
    filtered?.dispose()
    generator?.dispose()
    releaseContextResources(renderer,scene)
    assert.equal(active.size,0,'The filtered sky should not retain old WebGL targets')
  }
  console.table(skies)
}

async function checkResourceLifecycle(){
  const THREE=await import('three')
  const {releaseContextResources}=await import('./graphics-recovery.js')
  const counts=new Map()
  function watch(name,resource){
    counts.set(name,0)
    resource.addEventListener('dispose',()=>counts.set(name,counts.get(name)+1))
    return resource
  }
  const garage=new THREE.Scene(),race=new THREE.Scene(),cabin=new THREE.Scene()
  const sky=watch('sky',new THREE.Texture())
  race.background=race.environment=cabin.environment=sky
  const floor=watch('floor map',new THREE.Texture())
  const programMap=watch('shader map',new THREE.Texture())
  const shape=watch('shared geometry',new THREE.BoxGeometry())
  const paint=watch('shared material',new THREE.MeshStandardMaterial({map:floor}))
  const trees=watch('instance buffers',new THREE.InstancedMesh(shape,paint,3))
  const poses=watch('morphs',new THREE.DataTexture(new Uint8Array(4),1,1))
  trees.morphTexture=poses
  trees.visible=false
  race.add(trees)
  garage.add(new THREE.Mesh(shape,paint))
  const lamp=new THREE.DirectionalLight()
  lamp.shadow.map=watch('shadow',new THREE.WebGLRenderTarget(1,1))
  lamp.shadow.mapPass=watch('filtered shadow',new THREE.WebGLRenderTarget(1,1))
  race.add(lamp)
  const mirror=watch('mirror',new THREE.WebGLRenderTarget(1,1))
  watch('mirror colour',mirror.texture)
  const glass=new THREE.Mesh(shape,[paint,new THREE.ShaderMaterial({uniforms:{glass:{value:mirror.texture}}})])
  glass.isReflector=true
  glass.getRenderTarget=()=>mirror
  garage.add(glass)
  const sideMirror=watch('side mirror',new THREE.WebGLRenderTarget(1,1))
  cabin.userData.releaseMirrorTargets=()=>sideMirror.dispose()
  const dashboard=watch('dashboard',new THREE.ShaderMaterial({uniforms:{screens:{value:[floor,sideMirror.texture]}}}))
  cabin.add(new THREE.Mesh(shape,dashboard))
  const uniforms={offset:{value:new THREE.Vector3()},layer:{value:[sky,programMap]}}
  const renderer={properties:{get:surface=>surface===paint?{uniforms}:{}}}
  for(let cycle=1;cycle<=4;cycle++){
    lamp.shadow.needsUpdate=false
    releaseContextResources(renderer,garage,undefined,race,cabin)
    assert.equal(lamp.shadow.needsUpdate,true)
    assert.equal(trees.morphTexture,poses,'The retained instance morph data is needed after recovery')
    assert.equal(trees.parent,race)
    assert.equal(paint.map,floor)
    assert.equal(cabin.environment,sky)
    for(const [name,count] of counts){
      const retained=['shared material','dashboard','mirror colour'].includes(name)
      assert.equal(count,retained?0:cycle,name+' disposal count')
    }
  }
  console.table(Object.fromEntries(counts))
}

async function checkRaceRecovery(){
  const {readFileSync}=require('node:fs')
  const {join}=require('node:path')
  const driving=process.argv.includes('--driving')
  const source=name=>readFileSync(join(__dirname,name),'utf8')
  const output=await build({entryPoints:[join(__dirname,'main.js')],bundle:true,write:false,target:'es2022'})
  const html=source('index.html').replace('STYLES',()=>source('design.css')).replace('SCRIPT',()=>output.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[]
    page.setDefaultTimeout(75000)
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',message=>{if(message.type()==='error'||message.text().includes('INVALID_'))errors.push(message.text())})
    await page.route('http://localhost/game',route=>route.fulfill({status:200,body:html,contentType:'text/html; charset=utf-8'}))
    await page.addInitScript(byte=>{
      const prototype=WebGL2RenderingContext.prototype,original=prototype.getExtension
      if(byte)prototype.getExtension=function(name){
        return name==='EXT_color_buffer_float'||name==='EXT_color_buffer_half_float'?null:original.call(this,name)
      }
      const epochs=new WeakMap()
      let epoch=0
      window.addEventListener('webglcontextrestored',()=>epoch++,true)
      const link=prototype.linkProgram
      window.wetPavement=[]
      prototype.linkProgram=function(program){
        link.call(this,program)
        const shaders=this.getAttachedShaders(program)??[]
        const sources=shaders.map(shader=>this.getShaderSource(shader)??'')
        if(!sources.some(source=>source.includes('tyreDisplacement')&&source.includes('grooves')))return
        const linked=this.getProgramParameter(program,this.LINK_STATUS)
        const lengths=sources.map(source=>source.length)
        window.wetPavement.push({epoch,linked,lengths})
        if(!linked)console.error(JSON.stringify({epoch,lengths,lost:this.isContextLost(),error:this.getError(),
          log:this.getProgramInfoLog(program),stages:shaders.map(shader=>({compiled:this.getShaderParameter(shader,this.COMPILE_STATUS),log:this.getShaderInfoLog(shader)}))}))
      }
      for(const type of ['Texture','Buffer','VertexArray','Renderbuffer','Framebuffer','Program']){
        const create=prototype['create'+type],remove=prototype['delete'+type]
        prototype['create'+type]=function(...args){
          const resource=create.call(this,...args)
          if(resource)epochs.set(resource,epoch)
          return resource
        }
        prototype['delete'+type]=function(resource){
          if(epochs.get(resource)<epoch)console.error(Error('Stale '+type+' deletion').stack)
          return remove.call(this,resource)
        }
      }
    },process.argv.includes('--byte'))
    const inspect=async name=>{
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      const error=await page.locator('#render').evaluate(canvas=>canvas.getContext('webgl2').getError())
      const clock=await page.textContent('#timer')
      console.log(name,'WebGL',error,clock)
      assert.deepEqual(errors,[])
      assert.equal(error,0)
      if(name==='wet track'||name==='active'){
        const stages=await page.evaluate(()=>window.wetPavement)
        console.log('Wet pavement',stages)
        assert.ok(stages.some(stage=>stage.epoch===(name==='active'?1:0)&&stage.linked),'The wet asphalt must link in the current graphics context')
      }
      return clock
    }
    await page.goto('http://localhost/game')
    await page.locator('#loading').waitFor({state:'hidden'})
    await inspect('garage')
    await page.click('#conditions')
    await page.locator('#toggles input').first().check()
    if(driving)await page.selectOption('#pixels','2')
    await page.click('#ok');await page.click('#go')
    await page.waitForSelector('#hud:not([hidden])')
    await inspect('wet track')
    await page.keyboard.press('c')
    await inspect('cockpit')
    if(driving){
      await page.keyboard.down('w')
      await page.waitForFunction(()=>Number(document.querySelector('#velocity').textContent)>6)
      await inspect('moving')
    }
    await page.locator('#render').evaluate(canvas=>{
      window.loss=canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
      window.loss.loseContext()
    })
    await page.waitForSelector('#graphics[open]')
    const parked=await page.textContent('#timer')
    if(driving){
      await page.keyboard.up('w')
      assert.notEqual(parked,'0:00.000')
    }
    await page.waitForTimeout(200)
    await page.evaluate(()=>window.loss.restoreContext())
    await page.waitForSelector('#graphics',{state:'hidden'})
    assert.equal(await inspect('recovered'),parked)
    await page.click('#resume')
    if(driving)await page.waitForFunction(time=>document.querySelector('#timer').textContent!==time,parked)
    await inspect('active')
    await page.keyboard.press('Escape')
    await page.click('#back')
    await inspect('garage again')
    await page.click('#next')
    await inspect('next car')
  }finally{await browser.close()}
}

async function run(){
  if(process.argv.includes('--castings'))return checkCastings()
  if(process.argv.includes('--openings'))return checkOpenings()
  if(process.argv.includes('--pose'))return checkPose()
  if(process.argv.includes('--tail'))return checkTail()
  if(process.argv.includes('--occlusion'))return checkOcclusion()
  if(process.argv.includes('--contacts'))return checkContacts()
  if(process.argv.includes('--resources'))return checkResourceLifecycle()
  if(process.argv.includes('--budget'))return checkBudget()
  if(process.argv.includes('--race-recovery'))return checkRaceRecovery()
  if(['--lamps','--rings','--roof-lamps','--sweeps','--bands','--treads','--rain-tyres','--spokes'].some(mode=>process.argv.includes(mode)))return checkLamps()
  if(process.argv.includes('--timing'))return checkTiming()
  const bundle=await build({stdin:{resolveDir:__dirname,contents:`
    import * as THREE from 'three'
    import {cars,tracks,route} from './catalog.js'
    import {racetrack,showroom} from './world.js'
    import {vehicle,dispose} from './models.js'
    import {deformation} from './crumple.js'
    import {rainReflections,paintProbe,roadWater} from './reflections.js'
    import {releaseContextResources,configureShowroomMirror,configureEnvironment} from './graphics-recovery.js'
    import {reflectionHulls,vehicleLayers,tailLamps,hullPlanes,hullIntersection,trafficEnvelope} from './reflection-hulls.js'
    import {roadChannels,roadPatterns} from './roadTyre.js'
    import {wetGrip} from './tyres.js'
    window.modules={THREE,cars,tracks,route,racetrack,vehicle,dispose,deformation,rainReflections,paintProbe,roadWater,reflectionHulls,vehicleLayers,tailLamps,hullPlanes,hullIntersection,trafficEnvelope,roadChannels,roadPatterns,wetGrip,releaseContextResources,showroom,configureShowroomMirror,configureEnvironment}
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
    const headlights=process.argv.includes('--headlights'),restore=process.argv.includes('--restore')
    const showroom=process.argv.includes('--showroom'),roofPixels=process.argv.includes('--roof-pixels')
    const grazingLamps=process.argv.includes('--grazing-lamps')
    const edgeCar=Number(process.argv.find(arg=>arg.startsWith('--edge-car='))?.slice(11)??33)
    const result=await page.evaluate(exercise,{fleet,byte,edge,edgeCar,surface,probeCost,finish,barrier,headlights,grazingLamps,roofPixels,restore,showroom}).catch(error=>{throw Error([error.message,...errors].join('\n'))})
    if(edge)console.log(result.id,result.name)
    console.table(surface?{...result,patterns:{count:result.patterns.length}}:edge?result.frames:result)
    assert.deepEqual(errors,[])
    if(showroom){
      assert.ok(result.mirror.changed>100,'Showroom mirror must be visible')
      assert.equal(result.limited.byte,true)
      assert.equal(result.recovered.byte,result.original.byte)
      for(const key of ['limited','recovered']){
        const status=result[key]
        assert.equal(status.disposed,false,'The game needs the original materials after recovery')
        assert.equal(status.shadow,true,'The showroom should retain its shadow map')
        assert.equal(status.filtered,status.byte)
        assert.equal(status.textures,result.original.textures+Number(result.original.byte)-Number(status.byte))
        assert.equal(status.repeat,0)
      }
      assert.equal(result.recovered.changed,0,'The restored showroom should match the original frame')
      assert.equal(result.reallocated.changed,0,'Recreating the byte environment must preserve showroom reflections')
      assert.equal(result.reallocated.freed,result.limited.textures-2,'Disposing the original should also release the filtered sky')
      assert.equal(result.reallocated.textures,result.limited.textures,'Filtering the sky again must not allocate permanent extra textures')
      assert.equal(result.cleanup.error,0)
      return
    }
    if(restore){
      assert.ok(result.initialColour.red>100,'The road must reflect the local environment before context loss')
      assert.ok(result.carColour.red>100,'The dented body must reflect the local environment before context loss')
      for(const key of ['red','blue']){
        assert.equal(result[key].changed,0,'Restored road retained an invalid or stale capture')
        assert.equal(result[key].paint,0,'Restored paint retained an invalid or stale capture')
        assert.ok(result[key].format,'Both restored targets should follow the current extension capabilities')
        assert.equal(result[key].textures,result.inUse.textures,'Restore must retain the initial texture budget')
      }
      assert.equal(result.disposeProbe.error,0,'Released paint should not refer to lost WebGL handles')
      assert.equal(result.disposed.error,0,'Released wet roads should not refer to lost WebGL handles')
      assert.equal(result.cleanup.error,0,'Released GT3 and ground should not refer to lost WebGL handles')
      assert.equal(result.inUse.textures,result.before.textures+4,'One cube map, colour, depth and wheel atlas should be allocated')
      assert.equal(result.disposed.textures,result.before.textures,'The restored context leaked reflection textures')
      return
    }
    if(roofPixels){
      assert.ok(result.visibleRoof.red>5,'The roof lamp should reflect over the rear deck at shallow angles')
      assert.ok(result.recessedRoof.red>result.exposedRoof.red&&result.recessedRoof.red<result.visibleRoof.red,'A recessed strip should lose less light than an exposed tail lamp')
      assert.deepEqual(result.restoredRoof,result.visibleRoof,'Repair must restore the protected strip exactly')
      assert.equal(result.hiddenRoof.changed,0,'A steep reflected ray should hit the rear deck before the roof lamp')
      for(const sample of [result.portRoof,result.starboardRoof])assert.ok(sample.red>5&&sample.red<result.visibleRoof.red,'The curved rear deck should expose one edge of the lamp from either side')
      assert.ok(result.paintedDoor.red>500,'The reflected doors should follow the paint below the glazing')
      assert.ok(result.sideGlass.changed<result.paintedDoor.changed*.05,'Repainting the doors must leave the side glass intact')
      assert.ok(result.upperPillar.red>300,'The painted pillar should enter the reflection above the lower corner')
      assert.ok(result.lowerCorner.changed<result.upperPillar.changed*.2,'The lower corner should retain its glass tint')
      for(const key of ['sideGlass','lowerCorner','obliqueWindshield','obliqueRear','obliqueSide','obliqueOpposite']){
        assert.ok(result[key].visible>400,key+' should reflect the car rather than empty sky')
        assert.ok(result[key].changed<result.paintedDoor.changed*.15,key+' should retain its glass tint at oblique angles')
      }
      assert.ok(result.dividedWindows.changed>80,'The B pillar must interrupt the side glass')
      assert.ok(result.quarterWindows.changed>60,'The rear post must separate the quarter window')
      assert.ok(result.lowerPost.count>50&&result.upperPost.count>50,'The 911 window post must cross both heights')
      assert.ok(result.lowerPost.center>result.upperPost.center+5,'The 911 post should slope towards the rear')
      return
    }
    if(grazingLamps){
      assert.deepEqual(result.faceMip,result.obliqueMip,'A lens viewed halfway closer at half the incidence cosine should preserve projected detail')
      assert.ok(result.faceMip[0]<40&&result.faceMip[2]>result.faceMip[0]+20,'The Chiron headlamp should lose subpixel gaps as the optical path increases')
      for(const brightness of [result.faceMip,result.stripMip])for(let index=0;index<brightness.length;index+=2){
        assert.ok(Math.abs(brightness[index]-brightness[index+1])<=1,'Crossing a mip boundary should preserve the reflected lens brightness')
      }
      for(const [column,value] of result.stripContrast.entries()){
        assert.ok(Math.floor(column/2)%2===0?value>190:value<100,'An elongated tail lamp should preserve lateral LED gaps at a distance')
        const upright=result.uprightContrast[column]
        assert.ok(Math.floor(column/3)%2===0?upright>190:upright<100,'A vertical headlamp should preserve gaps even at its outer edges')
      }
      for(const side of ['front','rear','roof']){
        const angle=result[side+'Angle'],block=result[side+'Block'],range=result[side+'Range']
        if(side!=='roof')assert.ok(Math.min(...angle)>10&&Math.max(...angle)-Math.min(...angle)<=4,side+' lamp should fade continuously across grazing incidence')
        assert.ok(block[0]<10&&block[3]===block[0]&&block[7]>50&&block[4]>block[3]&&block[4]<block[7],side+' lamp should fade as an obstruction crosses the lens')
        assert.ok(range[0]>40&&range.at(-1)<5&&range.every((value,index)=>!index||value<=range[index-1]+1),side+' lamp should fall off with distance')
      }
      for(const start of [0,6]){
        const [flush,recessed,flatEdge,deepEdge,flatHub,deepHub]=result.outerRotor.slice(start,start+6)
        assert.ok(Math.max(flush,recessed,flatEdge,flatHub,deepHub)<15&&deepEdge>90,'A slanted ray should see the rotor only through a recessed spoke opening')
        assert.ok(result.innerRotor.slice(start,start+2).every(value=>value>90),'The inner face of the brake disc should occlude the exterior alloy')
        for(const edge of [result.leadingSpoke,result.trailingSpoke]){
          assert.ok(edge.slice(start,start+4).every(value=>value>90),'The rotor should be visible just beyond the spoke')
          assert.ok(edge.slice(start+4,start+6).every(value=>value<15),'The back of the spoke should hide the hot disc at an oblique angle')
        }
        for(const offset of [start,start+1]){
          const wall=result.barrelWall
          assert.ok(wall[offset]<wall[offset+2]&&wall[offset+2]<wall[offset+4],'The reflected alloy should fade in at the inner wall of the rim')
        }
        const flange=result.flange.slice(start,start+6)
        assert.ok(flange[1]>flange[3]&&flange[3]>flange[5]&&flange[4]>flange[5]+40,'The brake glow must fade behind the hub')
        const enamel=result.enamel.slice(start,start+6)
        for(const offset of [0,2,4])assert.ok(enamel[offset]<10&&enamel[offset+1]>45,'Dark Chiron enamel should stay darker than the bare white material')
        const edge=result.castingEdge.slice(start,start+6)
        assert.ok(edge[0]>25&&edge[0]>edge[1]&&edge[1]>edge[2]&&edge[2]>edge[3]&&edge[3]>0&&edge[4]===0&&edge[5]===0,'The coarsest caliper mip should fade out at its boundary')
        const bloom=result.castingGlow.slice(start,start+6)
        for(const offset of [0,3])assert.ok(bloom[offset+1]>bloom[offset]&&bloom[offset+2]>bloom[offset+1]+80,'A hot disc should light the casting without shining through it')
        assert.ok(bloom[4]-bloom[3]>bloom[1]-bloom[0],'The exposed flank should receive more light from the rotor')
        const residue=result.castingDust.slice(start,start+6)
        assert.ok(residue[0]>residue[2]+20&&residue[2]>=residue[3],'Cold dust should darken when damp')
        assert.ok(residue[4]>residue[3]&&residue[4]>=residue[5],'Heat should dry and illuminate the casting')
        for(const side of [result.outboardCasting,result.inboardCasting]){
          const [flat,bare,positive,unpainted,negative,opposite]=side.slice(start,start+6)
          assert.ok(positive>unpainted+25&&flat===bare&&negative===opposite,'Oblique rear rays should find only the correct half of the casting')
        }
      }
      return
    }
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
      assert.deepEqual(result.glenInner,result.glenBothLow,'Unfenced panels must leave the same headlight reflection on either side')
      assert.ok(result.glenInner.bright>result.glenOuter.bright,'Only the outer mesh at Watkins Glen T11 should attenuate high rays')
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
      for(const label of ['player','rival']){
        const front=result[label+'JeskoFront'],rear=result[label+'JeskoRear']
        assert.ok(front.red>20&&rear.red>0&&rear.red<front.red*.65,label+' Jesko rear covers should expose only the inner part of the hot disc')
        assert.equal(result[label+'JeskoCold'].changed,0,label+' Jesko disc cooling should restore both axles')
      }
      assert.equal(result.brakeWash.changed,0,'A clean rim should restore its initial finish')
      assert.ok(result.scuffedLip.bright>30,'Scraped alloy should expose the bright outer lip')
      assert.ok(result.turnedLip.bright>30,'The exposed metal should follow the rim when it turns')
      assert.equal(result.intactLip.changed,0,'A repaired rim must lose its scuff mark')
      assert.ok(result.wetChannels.changed>4,'Wet tyres should reveal separate drainage grooves close to the camera')
      assert.ok(result.wornTread.lighter>100&&result.wornTread.darker===0,'Worn road tyres should reflect shallower grooves')
      assert.equal(result.freshTread.lighter+result.freshTread.darker,0,'Replacing the tyres should restore the original grooves')
      assert.equal(result.farTread.lighter+result.farTread.darker,0,'Distant tread wear should not cause flicker')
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
        assert.ok(result[side+'Descending'].changed>30,'Near wall must displace the road for descending rays on '+side)
        assert.equal(result[side+'GroundFirst'].changed,0,'A wall beyond the ground hit must not affect '+side)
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
      assert.ok(result.photoTint.red>100,'Snapshot sampling should preserve the reflected opponent livery')
      assert.equal(result.snapshot.changed,0,'The single-capture shader should preserve the same still photograph')
      assert.equal(result.fastSnapshot.changed,0,'Fast and balanced photos should use the same parallax at equal resolution')
      assert.equal(result.returnRace.changed,0,'Dynamic capture should resume without retaining the snapshot shader')
      for(const material of [result.paintSlots,result.glassSlots]){
        assert.ok(material.vectors<224,'The damaged reflection shader should leave room below WebGL minimum fragment uniform vectors')
        assert.ok(material.traffic>0&&material.traffic<=77,'The four captured traffic poses should use compact orientations')
        assert.equal(material.probes,2,'Dynamic reflections need both current and previous environment samples')
      }
      for(const material of [result.photoPaint,result.photoGlass]){
        assert.equal(material.probes,1,'A single capture should use only one cubemap sampler')
        assert.ok(material.traffic>0&&material.traffic<=39,'Snapshot mode should drop previous opponent poses')
      }
      assert.ok(result.noWheel.changed>100,'Exposed wheels should affect the reflected Formula car silhouette')
      assert.ok(result.openFloor.changed>20,'Low viewing angles should include the opposing car floor')
      assert.equal(result.closedFloor.changed,0,'Restoring the undertray must recover the low-angle reflection')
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
      assert.equal(result.earlySpray.changed,0,'The spray must travel from the front car before it can reach the glass')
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
      for(const key of ['native','downgrade','recover']){
        assert.ok(result[key].cube&&result[key].road,'Both targets must recheck float texture support after '+key)
        assert.equal(result[key].textures,result.native.textures,'A format transition must reuse the same number of textures')
      }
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
      for(const limit of [320,240]){
        const coverage=result['scaledSky'+limit].red/result.capturedSky.red
        assert.ok(coverage>.9&&coverage<1.1,'Upscaling a flat road should preserve the reflected sky area at '+limit)
      }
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
      assert.ok(result.roadRelief.meanRange>2,'A starting puddle should retain local asphalt relief')
      assert.ok(result.roadRelief.seamError<=1,'Water film texture should be continuous across the lap line')
      assert.ok(result.sheltered.bright>100,'Tunnel protection should lighten the deep puddles')
      assert.ok(result.skyOcclusion.bright>480*270,'A roof should reduce ambient illumination on wet pavement')
      assert.equal(result.directOcclusion.changed,0,'Sky occlusion should not darken direct headlights')
      assert.ok(result.puddle.brightness>result.rubber.brightness&&result.rubber.brightness>result.asphalt.brightness,'Rougher surfaces should reflect less light')
      assert.ok(result.puddle.contrast>result.rubber.contrast&&result.rubber.contrast>result.asphalt.contrast,'A puddle should preserve more stripe detail')
      for(const {ratio,nearRed,farBlue,mixed} of result.splitDepth){
        assert.ok(Math.min(nearRed,farBlue)>25*ratio*ratio,'Both reflected depth planes should remain visible at ratio '+ratio)
        assert.equal(mixed,0,'The reflection filter must not mix objects at different depths at ratio '+ratio)
      }
      assert.deepEqual(result.layerOrder.slice(0,4),result.layerOrder.slice(4),'Reflection layers must not depend on insertion order')
      assert.ok(result.archDepth.every((channel,index)=>Math.abs(channel/255-[.325,.375,.436,.375][index%4])<=1/255),'The wheel opening must clip both sides at the inner liner, sill edge and curved crown')
      assert.ok(result.archEdge.every((channel,index)=>Math.abs(channel-[255,255,248,0][index%4])<=1),'Grazing the sill must not open a bright seam inside the wheel arch')
      assert.deepEqual(result.lampRings,[0,255,0,255,0,255,0,255],'Both sides must retain the unlit lamp cores and the gap between rings')
      assert.ok(result.rotorHoles.every(value=>value===255),'All four drilled rows must line up on both rotor faces')
      assert.deepEqual(result.rotorSlots,[255,255,0,140,0,0,255,0],'Only paired slots should reappear half a pitch later on the back face')
      const sweptBore=Math.round(255*.0084*28/(2*Math.PI*.189))
      const sweptSlot=255*.004*12/(2*Math.PI*.154*Math.cos(.37))
      const coverage=[sweptBore,0,Math.round(sweptSlot),Math.round(sweptSlot/2)]
      assert.deepEqual(result.rotorSweep.slice(0,4),result.rotorSweep.slice(4),'Spinning bore and slot bands should not flicker with phase')
      assert.ok(result.rotorSweep.slice(0,4).every((value,index)=>Math.abs(value-coverage[index])<=1),'Spinning bore and slot bands should retain their angular mean')
      for(const [side,average] of result.stripAverage.entries()){
        const [lit,gap,middle,distant]=result.tailStrips.slice(side*4,side*4+4)
        assert.ok(lit>=254&&gap<=37&&gap<middle&&middle<distant,'Both sides of the Chiron strip should fade from distinct to diffuse')
        assert.ok(Math.abs(distant-average)<=3,'A distant strip should preserve the mean brightness of its own 8x32 texel patch')
      }
      assert.ok(result.lensEdge.every((value,index)=>value>40&&value<80&&Math.abs(value-result.lensEdgeExpected[index])<=1),'Both Chiron lenses should retain the partial coverage of the outermost texels')
      for(const offset of [0,4]){
        const [fineLow,fineHigh,coarseLow,coarseHigh]=result.lensMip.slice(offset,offset+4)
        assert.ok(fineLow<40&&coarseLow>fineLow+20,'The Chiron lens edge must span lit and unlit texels')
        assert.ok(Math.abs(fineLow-fineHigh)<=1&&Math.abs(coarseLow-coarseHigh)<=1,'The reflected headlamp edge should remain continuous across mip levels')
      }
      assert.ok(result.lensDamage.tail>50&&result.lensDamage.head>50&&result.lensDamage.restored===0&&result.lensDamage.uploads===0,'Deformed lenses should refresh in place and restore cleanly')
      assert.deepEqual(result.sweptBeams,[255,0,255,0,255,0,255,0],'Headlamp stripes must rise toward their respective outside edges')
      assert.deepEqual(result.tyreRings,[255,0,255,85,255,0,255,85],'13 and 18 inch sidewall stripes should retain their spacing and subpixel coverage')
      assert.ok(result.roadTread.every((value,index)=>Math.abs(value-[168,47,54,0][index%4])<=1),'Asymmetric road grooves must retain individual widths and fade with tyre wear')
      assert.deepEqual(result.splitRim,[0,255,0,255,0,255,0,255],'U-shaped spokes should separate above their root and leave the rotor exposed')
      assert.deepEqual(result.forkRim,[255,0,255,0,255,0,255,0],'Chiron arms should mirror across sides and Spyder spokes must leave a gap')
      assert.deepEqual(result.huayraRim,[255,0,255,0,255,0,255,0],'Huayra spokes must leave a gap on both axles')
      assert.ok(result.discDepth.every((value,index)=>Math.abs(value/255-[.509,.401,.241,.544][index%4])<=1/255),'Both wheel sides should preserve disc and caliper depth at oblique angles')
      assert.deepEqual(result.absolutRim,[0,255,0,255,0,255,0,255],'Absolut aero panels should mask only the outer rear rotor')
      for(const start of [0,4]){
        const [arm,gap,open,covered]=result.sweptRim.slice(start,start+4)
        assert.ok(arm>0&&gap===arm,'A spinning cover edge should not shimmer as the wheel rotates')
        assert.ok(open<90&&covered>210,'The rear wheel cover should remain opaque at speed')
      }
      assert.ok(result.rainGrooves.every((value,index)=>Math.abs(value-[0,186,14,21][index%4])<=1),'Six-channel rain tyres should retain more coverage than four-channel rain tyres')
      assert.ok(result.loadedTire.every((value,index)=>Math.abs(value/255-[.021*32,.021*32,.0155*32,1][index%4])<=1/255),'Both tilted tyres should flatten by 21 mm, bulge by 15.5 mm and reject rays below the patch')
      assert.ok(result.floorThickness.every((value,index)=>Math.abs(value/255-[.395,.23,0,1,.395,.85,1,1][index])<=1/255),'The horizontal ray at 90 mm must clear the 23 mm floor and strike the 85 mm floor')
      assert.ok(result.patterns.length>=16)
      result.patterns.forEach(({layout:{ribs,halfGaps,halfGap,depth},pixels:rendered},index)=>{
        const widths=ribs.map((_,slot)=>2*(halfGaps?.[slot]??halfGap??.003))
        const fraction=Math.min(1,(depth-.001)/.005)
        const intensity=255*(.19+.54*fraction**2*(3-2*fraction))
        const expected=Array.from({length:4},(_,slot)=>intensity*Math.min(1,(widths[slot]??0)/.012))
        expected.push(intensity*widths.reduce((sum,width)=>sum+width,0)/.6,255*.1275*4,intensity*Math.min(1,(widths[4]??0)/.012),255)
        assert.equal(rendered.length,8)
        assert.ok(rendered.every((value,slot)=>Math.abs(value-expected[slot])<=1),'Tread '+index+' near and far coverage '+rendered+' expected '+expected)
      })
      assert.ok(result.layerOrder.every((channel,index)=>Math.abs(channel-[64,191,0,128][index%4])<=1),'A partially covered vehicle edge should reveal the next surface without background leakage')
      for(const ratio of [1,1.35,2]){
        const {red,blue}=result['contact'+ratio]
        for(const name of ['shadow','patch']){
          const {darkening,maskError}=result[name+ratio]
          assert.ok(darkening>.1,name+' should still darken the road at ratio '+ratio)
          assert.equal(maskError,0,name+' must not overwrite road roughness at ratio '+ratio)
        }
        assert.ok(red>60,'Expected a red object reflection close to the road edge at ratio '+ratio)
        assert.ok(blue<=5,'A wet surface must not bleed blue into a red reflection at ratio '+ratio)
      }
      const far=[52,63,74,92].map(distance=>result['distance'+distance].brightness)
      assert.ok(far[0]>far[1]&&far[1]>far[2]&&far[2]>far[3],'Distant reflections should fade continuously')
      return
    }
    if(edge){
      assert.equal(result.id,edgeCar)
      const frames=Object.values(result.frames)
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
    assert.deepEqual(result.reducedTarget,{width:240,height:140,depthWidth:240,depthHeight:140},'The depth and colour textures must scale together')
    assert.equal(result.reducedStatic.changed,0,'The constrained target should not flicker at a fixed time')
    assert.ok(result.reducedDetail.changed>100,'The smaller texture should affect sampling at native resolution')
    assert.equal(result.restoredTarget.changed,0,'Restoring the texture budget should recover the full framebuffer')
    assert.ok(result.galleryBudget.vectors<=Math.min(result.galleryBudget.available,217),'Six vehicles plus the bridge must fit the WebGL2 fragment budget')
    assert.equal(result.galleryBudget.samplers,5,'Detailed wet roads should reuse the two probe maps and share a wheel atlas')
    for(const mode of ['balancedBudget','fastBudget']){
      const budget=result[mode]
      assert.equal(budget.vehicles,0,'Only detailed roads should upload vehicle hulls')
      assert.equal(budget.samplers,2,'Fallback should only bind the colour and depth textures')
      assert.equal(budget.wallSamples,mode==='fastBudget'?0:18,'Only balanced roads should retain the bridge and wall samples')
      assert.ok(budget.vectors<=(mode==='fastBudget'?13:38),'Fallback shader exceeds the expected uniform budget')
    }
    assert.ok(result.solo.changed>100,'Hiding rivals should remove their reflections')
    for(const key of ['tunnel','medium'])assert.ok(result[key].bright>20,'Tunnel lighting at '+key)
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1})
