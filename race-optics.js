import * as T from 'three'
import {bindOptics,readOptics} from './race-optics-controls.js'
import * as fx from './race-optics-shaders.js'
import {materialFor} from './race-optics-material.js'
import {rgbRadiance} from './native-radiance.js'
import {consumed} from './gpu-features.ts'
import {exposureContext,exposureMeter} from './race-optics-exposure.js'
import {colourTable} from './race-optics-grade.js'
import {sceneLens} from './race-optics-lens.js'
import {frameResponse,jitterVelocity,motionBlurScale,motionVehicles,temporalHistoryScale} from './race-optics-motion.js'

const tone={aces:T.ACESFilmicToneMapping,natural:T.ACESFilmicToneMapping,neutral:T.NeutralToneMapping,agx:T.AgXToneMapping}
const jitter=[[1,-3],[-1,3],[5,1],[-3,-5],[-5,5],[-7,-1],[3,7],[7,-7]]
const centered=[0,0]
function configure(opts,{cam,settings,reducedMotion,scale=1,scene},native){
  const o={...opts}
  const wet=settings.wet&&settings.reflections
  if(reducedMotion)o.blur=o.fringe=o.rain=o.heat=o.defocus=0
  if(settings.wet)o.heat=0
  if(!settings.wet||cam===4)o.rain=0
  // Volumetric weather already owns the aerial-perspective fog update for the
  // scene and all of its off-screen passes. Running the post-stack air kernel
  // as well doubles haze and washes out distant track detail.
  if(scene?.userData?.volumetricWeather)o.air=0
  if(wet&&['ssaa','msaa'].includes(o.aa))o.aa='smaa'
  // r170 cannot sample a multisampled WebGPU depth attachment. Keep full
  // four-sample color and leave depth effects to other AA modes.
  if(native&&o.aa==='msaa'){o.ao='off';o.air=o.heat=o.blur=o.defocus=0}
  if(scale<.9){o.air=o.heat=o.blur=o.defocus=0;if(o.ao==='gtao'||o.ao==='bounce')o.ao='ssao';if(o.aa==='ssaa'||o.aa==='msaa'||o.mode==='realism')o.aa='fxaa'}
  if(scale<.75){o.bloom=o.rain=0;o.ao='off';o.aa='fxaa'}
  // Keep the inexpensive meter live through resolution changes. Under
  // pressure omit the detail filter and the long edge search together.
  if(scale<.55){o.vignette=o.fringe=o.grain=0;o.lut='neutral'}
  if(scale<.55||o.mode==='natural'&&scale<.75){o.sharpen=0;o.shortEdge=true}
  // Dropping temporal accumulation must not enlarge the scene target. The
  // FXAA finish can upscale the same reduced source directly to the display.
  o.upscale=opts.aa==='upscale'
  o.temporal=o.aa==='taa'||o.aa==='upscale'
  o.multisample=o.aa==='msaa'
  o.cabin=native&&cam===4
  return o
}
function pipeline(renderer,multisample,natural,resolvedWet){
  const native=!!renderer.isWebGPURenderer,Target=native?T.RenderTarget:T.WebGLRenderTarget
  const scene=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2))
  const quad=new T.Mesh(geometry,null);quad.frustumCulled=false;scene.add(quad)
  const targets=new Map(),materials=new Map(),pix=new WeakMap(),tables=new Map()
  const mat=()=>new T.Matrix4(),v4=()=>new T.Vector4()
  const size=new T.Vector2(),depthPixel=new T.Vector2(),invProj=mat(),proj=mat(),prev=mat(),current=mat(),prevClip=mat()
  const sun=v4(),solarRay=v4(),upAxis=v4(),timing=v4(),meterTime=v4(),lens=v4(),grade=v4(),direction=new T.Vector3()
  let sceneEffects,trackVehicles
  const jitterDelta=new T.Vector2()
  const priorView=mat(),priorProjection=mat()
  // The wet pass owns world depth. Its resolve is a fullscreen triangle,
  // so this intermediate needs only color. Wet weather without reflections
  // still draws the actual road here and must retain a depth attachment.
  const source=new Target(1,1,{type:T.HalfFloatType,samples:multisample?4:0,depthBuffer:!resolvedWet,
    depthTexture:resolvedWet||natural||multisample&&native?null:new T.DepthTexture(1,1,T.UnsignedIntType)})
  // This source is read exclusively as linear RGB by the meter and finish.
  // Alpha classification stays in the separate RGBA16F wet-road buffer.
  // The display/cockpit attachment and optional temporal history are also
  // independent targets. Neither one's alpha is packed away here.
  if(native&&natural)rgbRadiance(renderer,source)
  const packed=source.texture.internalFormat==='rg11b10ufloat'
  let turn=0,lastTime=-1,lastCam=-1,lastSim=null,lastDraw=-1,lastReset=-1,lastTemporal=false,lastExposure=false,lastShape=''
  let lastCameraSerial
  let lastReflections,lastWet,lastHistoryWidth=0,lastHistoryHeight=0,lastAA
  const forgetHistory=()=>{lastSim=null;lastTemporal=lastExposure=false}
  if(!native)renderer.domElement.addEventListener('webglcontextrestored',forgetHistory)
  function target(key,w,h,byte=false){
    if(!targets.has(key))targets.set(key,{rt:new Target(1,1,{depthBuffer:false,type:byte?T.UnsignedByteType:T.HalfFloatType}),used:turn,byte})
    const entry=targets.get(key),{rt}=entry
    entry.used=turn;rt.setSize(Math.ceil(w),Math.ceil(h));return rt
  }
  function pixelOf(rt){
    if(!pix.has(rt))pix.set(rt,new T.Vector2())
    return pix.get(rt).set(1/rt.width,1/rt.height)
  }
  function pass(name,inputs,kernel,destination,mapping){
    // Texture identity matters after a resize, a wet-pipeline replacement or
    // history ping-pong. The same program and target survive camera switches.
    let key=name+'/'+(mapping??0)
    for(const field in inputs)if(inputs[field].isTexture)key+='/'+inputs[field].id
    let entry=materials.get(key)
    if(!entry){
      const material=materialFor(renderer,name,inputs,typeof kernel==='function'?kernel():kernel,mapping)
      entry={material,used:turn}
      materials.set(key,entry)
    }else entry.used=turn
    const {material}=entry
    renderer.setRenderTarget(destination)
    scene.userData.nativePresentation=native&&!destination
    quad.material=material
    renderer.render(scene,screen)
    return destination
  }
  function reclaim(sw,sh){
    const stale=[]
    let bytes=sw*sh*(multisample?60:(packed?4:8)+(resolvedWet?0:4))
    for(const [key,entry] of targets){
      const cost=entry.rt.width*entry.rt.height*(entry.byte?4:8)
      bytes+=cost
      if(entry.used!==turn)stale.push({key,entry,cost})
    }
    let released=false
    // Retain small scratch textures for quick mode changes. Under pressure
    // discard inactive allocations immediately, preserving live history.
    for(const {key,entry,cost} of stale.sort((a,b)=>a.entry.used-b.entry.used)){
      if(bytes<192*1048576&&entry.used>turn-120)break
      entry.rt.dispose();targets.delete(key);bytes-=cost;released=true
    }
    if(released||materials.size>52||turn%120===0){
      for(const [key,{material,used}] of materials){
        if((released&&used!==turn)||used<turn-120||materials.size>52&&used<turn-4){material.dispose();materials.delete(key)}
      }
    }
  }
  function draw({camera,sim,scene:world,cam,rig,opponents=[],reflections,settings},o){
    renderer.getDrawingBufferSize(size)
    const {x:w,y:h}=size
    if(w<2||h<2)return false
    const area=w*h
    const factor=o.upscale?Math.min(.75,Math.sqrt(3_700_000/area)):o.aa==='ssaa'?Math.min(2,Math.sqrt(14_750_000/area),
      (native?renderer.backend.device.limits.maxTextureDimension2D:renderer.capabilities.maxTextureSize)/Math.max(w,h)):1
    const historyFactor=Math.min(1,Math.sqrt(7_400_000/area))
    const hw=Math.round(w*historyFactor),hh=Math.round(h*historyFactor)
    const sw=Math.round(w*factor),sh=Math.round(h*factor),elapsed=sim.clock-lastTime,now=performance.now()
    // Three usually updates this during its first scene draw. Set it before
    // building a jittered matrix or capturing the inverse for depth effects.
    const changedBackend=camera.coordinateSystem!==renderer.coordinateSystem
    if(changedBackend){camera.coordinateSystem=renderer.coordinateSystem;camera.updateProjectionMatrix()}
    camera.updateWorldMatrix(true,false)
    const old=priorView.elements,nowView=camera.matrixWorld.elements
    const travel=(nowView[12]-old[12])**2+(nowView[13]-old[13])**2+(nowView[14]-old[14])**2
    const facing=old[8]*nowView[8]+old[9]*nowView[9]+old[10]*nowView[10]
    const previousLens=priorProjection.elements,currentLens=camera.projectionMatrix.elements
    const cut=changedBackend||travel>(8+Math.max(0,elapsed)*150)**2||facing<.72||
      Math.abs(previousLens[5]-currentLens[5])>.32||Math.abs(previousLens[8]-currentLens[8])>.12||Math.abs(previousLens[9]-currentLens[9])>.12
    const continuous=!cut&&lastSim===sim&&lastReset===sim.resetSerial&&lastCam===cam&&lastCameraSerial===sim.cameraSerial&&
      lastReflections===reflections&&lastWet===settings.wet
    // The EV reducer always uses the same normalized 15 x 9 footprint and
    // 1 x 1 history. Only per-pixel history needs a reset after resizing.
    const {valid:recent,meter,temporal,shutter}=frameResponse(continuous,elapsed,now-lastDraw)
    const valid=recent&&source.width===sw&&source.height===sh
    // The scaled color target can round to the same dimensions across a
    // one-pixel resize while the full-resolution history is reallocated.
    const keepTemporal=valid&&lastTemporal&&lastAA===o.aa&&lastHistoryWidth===hw&&lastHistoryHeight===hh
    const keepExposure=meter&&lastExposure
    const read=turn%2,write=1-read
    const lut=o.lut==='neutral'?null:(tables.get(o.lut)??tables.set(o.lut,colourTable(o.lut)).get(o.lut))
    const {autoClear,toneMapping}=renderer
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    proj.copy(camera.projectionMatrix)
    try{
      // The source target is an HDR working buffer. Scene materials must not
      // tone-map it before the selectable finish pass runs.
      renderer.toneMapping=T.NoToneMapping;renderer.autoClear=true
      const j=o.temporal?jitter[turn%8]:centered
      jitterVelocity(jitterDelta,valid?(lastTemporal?jitter[(turn+7)%8]:centered):j,j,sw,sh,native)
      if(o.temporal){
        camera.projectionMatrix.elements[8]+=j[0]/(8*sw)
        camera.projectionMatrix.elements[9]+=j[1]/(8*sh)
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      }
      invProj.copy(camera.projectionMatrixInverse)
      // Leaving the cabin returns to direct WebGPU presentation. The
      // deferred 4x HDR cockpit target can be much larger than the road.
      if(native&&!o.cabin&&renderer.releaseFrameBuffer&&renderer._textures.has(renderer._frameBufferTarget))renderer.releaseFrameBuffer()
      source.setSize(sw,sh)
      renderer.setRenderTarget(source)
      if(reflections)reflections.render(world,camera,sim.clock,sim.progress,sim.speed,sim)
      else renderer.render(world,camera)
      const zBuf=reflections?.sceneDepth??source.depthTexture
      current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      if(!valid)prev.copy(current)
      prevClip.multiplyMatrices(prev,camera.matrixWorld)
      timing.set(keepTemporal?temporal*temporalHistoryScale(settings,sim):0,shutter,sim.clock%1000,o.grain*.0015)
      const exposure=exposureContext(settings,sim)
      meterTime.set(+keepExposure,keepExposure?elapsed:0,exposure.visibility,exposure.adaptation)
      grade.set(o.sharpen*.012,o.bloom*.005,o.exposure*.01,o.vignette*.005)
      lens.set(o.blur*.01*motionBlurScale(settings,sim),o.heat*.01,o.rain*.01,o.fringe*.01)
      if(o.air||o.heat){const m=camera.matrixWorld.elements;upAxis.set(m[1],m[5],m[9],0)}
      if(o.air){
        direction.copy(world.userData.sunOffset??direction.set(.1,1,-.1)).transformDirection(camera.matrixWorldInverse)
        const facing=direction.z<-.05
        direction.applyMatrix4(camera.projectionMatrix)
        const visible=facing&&Math.max(Math.abs(direction.x),Math.abs(direction.y))<1
        sun.set(direction.x*.5+.5,direction.y*(native?-.5:.5)+.5,visible?o.air*.01:0,o.air*.01)
      }
      const inputs={grade,lens,timing}
      const src={frameTex:source.texture,pixel:pixelOf(source)}
      if(o.ao!=='off'||o.air||o.heat||o.defocus)Object.assign(inputs,{zBuf,invProj})
      if(o.air||o.heat)inputs.upAxis=upAxis
      if(o.air)inputs.sun=sun
      if(o.heat||o.rain||o.defocus)sceneEffects??=sceneLens()
      if(o.heat)Object.assign(inputs,sceneEffects.updateHeat(camera,sim,rig,opponents,cam,native))
      if(o.rain)inputs.water=sceneEffects.updateWater(sim,cam)
      if(o.defocus)inputs.focus=sceneEffects.updateFocus(o,sim)
      if(lut)inputs.lutTex=lut
      if(o.ao!=='off'){
        const bounce=o.ao==='bounce'
        const step=Math.max(2,Math.sqrt(sw*sh/(bounce?640_000:1_900_000)))
        const ao=target('ao',sw/step,sh/step)
        const zPixel=depthPixel.set(1/zBuf.image.width,1/zBuf.image.height)
        if(bounce){
          const light=world.userData.sun
          direction.copy(world.userData.sunOffset??direction.set(.1,1,-.1)).transformDirection(camera.matrixWorldInverse)
          const intensity=light?.visible===false?0:Math.min(1,Math.max(0,(light?.intensity??0)*.4))
          solarRay.set(direction.x,direction.y,direction.z,intensity)
          inputs.aoTex=pass('ContactLight',{zBuf,invProj,pixel:zPixel,frameTex:source.texture,solarRay},()=>fx.contactLight(native),ao).texture
        }else inputs.aoTex=pass(o.ao==='gtao'?'GroundTruthAO':'Ambient',{zBuf,invProj,pixel:zPixel},()=>fx.ambient(native,o.ao==='gtao'),ao).texture
        inputs.aoPixel=pixelOf(ao)
      }
      let frame=source
      if(o.temporal||o.blur){
        trackVehicles??=motionVehicles()
        const {count,inputs:motionInputs}=trackVehicles(camera,current,prev,sim,rig,opponents,cam,turn,valid)
        const speedMap=pass('Motion'+count,{zBuf,invProj,prevClip,jitterDelta,...motionInputs},()=>fx.motion(native,count),target('motion',sw,sh)).texture
        if(o.blur)inputs.speedMap=speedMap
        if(o.temporal){
          const history=target('history'+read,hw,hh)
          if(!keepTemporal){renderer.setRenderTarget(history);renderer.clear(true,false,false)}
          frame=pass('Temporal',{...src,speedMap,timing,history:history.texture,historyPixel:pixelOf(history)},fx.temporal,target('history'+write,hw,hh))
        }
      }
      if(o.exposure){
        const meterGrid=pass('MeterGrid',{frameTex:frame.texture},()=>fx.meterGrid(native),
          target('meterGrid',exposureMeter.columns,exposureMeter.rows))
        const lastMeter=target('meter'+read,1,1)
        if(!keepExposure){renderer.setRenderTarget(lastMeter);renderer.clear(true,false,false)}
        inputs.meterTex=pass('Meter',{meterTex:meterGrid.texture,lastMeter:lastMeter.texture,timing:meterTime},fx.meter,target('meter'+write,1,1)).texture
      }
      if(o.bloom){
        let prior=source
        for(let i=0;i<3;i++){
          const width=sw/(4<<i),height=sh/(4<<i)
          const light=pass('Glow'+i,{frameTex:prior.texture,pixel:pixelOf(prior)},()=>fx.downsample(!i),target('light'+i,width,height))
          const temp=pass('BlurH'+i,{frameTex:light.texture,pixel:pixelOf(light)},()=>fx.blurAxis(true),target('temp'+i,width,height))
          prior=pass('BlurV'+i,{frameTex:temp.texture,pixel:pixelOf(temp)},()=>fx.blurAxis(false),light)
          inputs['glow'+i]=prior.texture
        }
      }
      if(o.aa==='smaa'){
        const edgeTex=pass('Edges',src,fx.edges,target('edges',sw,sh,true)).texture
        inputs.weightsTex=pass('Areas',{edgeTex,pixel:src.pixel},fx.areas,target('areas',sw,sh,true)).texture
      }
      const mapping=tone[o.tone]
      if(!native)renderer.toneMapping=mapping
      renderer.setRenderTarget(previous,face,level)
      const destination=o.cabin?renderer._getFrameBufferTarget():previous
      const shape=Number(o.sharpen>0)+Number(o.air>0)*2+Number(o.heat>0)*4+Number(o.rain>0)*8+Number(o.blur>0)*16+Number(o.fringe>0)*32+Number(o.bloom>0)*64+
        Number(o.exposure>0)*128+Number(o.defocus>0)*256+Number(o.grain>0)*512+Number(!!lut)*1024
      // Natural shares the final ACES conversion but has a distinct linear
      // shoulder and edge resolve. Never reuse an ordinary ACES material.
      const finish='Finish'+o.aa+(o.ao==='off'?'Plain':o.ao==='bounce'?'Bounce':'AO')+(o.tone==='natural'?o.shortEdge?'NaturalLite':'Natural':'')+shape
      // Preserve linear color in the cabin framebuffer. Its overlay pass
      // performs a single tone map and output conversion for both layers.
      pass(finish,{...inputs,frameTex:frame.texture,pixel:pixelOf(frame)},()=>fx.finish(native,o),destination,destination?null:mapping)
      if(packed&&!turn)consumed(renderer.backend.device,'rg11b10ufloat-renderable','自然驾驶 HDR 画面')
      if(lastShape!==finish||turn%30===0)reclaim(sw,sh)
      priorView.copy(camera.matrixWorld);priorProjection.copy(proj)
      prev.copy(current);lastDraw=now;lastTime=sim.clock;lastCam=cam;lastSim=sim;lastReset=sim.resetSerial
      lastCameraSerial=sim.cameraSerial
      lastReflections=reflections;lastWet=settings.wet;lastHistoryWidth=hw;lastHistoryHeight=hh;lastAA=o.aa
      lastTemporal=o.temporal;lastExposure=o.exposure>0;lastShape=finish;turn++
      return true
    }finally{
      renderer.toneMapping=toneMapping;renderer.autoClear=autoClear
      renderer.setRenderTarget(previous,face,level)
      camera.projectionMatrix.copy(proj);camera.projectionMatrixInverse.copy(proj).invert()
    }
  }
  return {draw,renderer,dispose(){
    if(!native)renderer.domElement.removeEventListener('webglcontextrestored',forgetHistory)
    for(const {material} of materials.values())material.dispose()
    for(const {rt} of targets.values())rt.dispose()
    for(const lut of tables.values())lut.dispose()
    source.dispose();geometry.dispose();scene.clear()
  }}
}
let active,key,failed,displayed,cabinMapping,stamp=0
function indicate(renderer,value){
  if(displayed===value&&renderer.domElement.dataset.optics===value)return
  displayed=value;renderer.domElement.dataset.optics=value
}
function release(){active?.dispose();active=key=failed=cabinMapping=null}
export const raceOptics={bind:bindOptics,release,renderCabin(renderer,draw){
  if(!cabinMapping||!renderer.isWebGPURenderer)return draw()
  const original=renderer.toneMapping
  try{renderer.toneMapping=cabinMapping;return draw()}finally{renderer.toneMapping=original}
},render(frame){
  cabinMapping=null
  const {settings,renderer,scale=1}=frame
  if(!settings.raceOptics||settings.raceOptics.mode==='off'||renderer.getRenderTarget()){
    if(active||failed)release()
    indicate(renderer,'off')
    return false
  }
  const native=!!renderer.isWebGPURenderer
  if(!native&&!renderer.extensions.has('EXT_color_buffer_float')){release();indicate(renderer,'unsupported');return false}
  const o=configure(readOptics(settings),frame,native)
  if(o.mode==='off'){release();indicate(renderer,'off');return false}
  if(failed?.renderer===renderer&&failed.id===JSON.stringify(o))return false
  try{
    const natural=o.mode==='natural',resolvedWet=!!frame.reflections?.sceneDepth
    // Switching to the lean path must release any cached film-sized
    // history and bloom immediately, even at small display resolutions.
    const attachments=Number(o.multisample)+Number(natural)*2+Number(resolvedWet)*4
    if(!active||active.renderer!==renderer||key!==attachments){
      release();active=pipeline(renderer,o.multisample,natural,resolvedWet);key=attachments
    }
    const rendered=active.draw(frame,o)
    if(rendered){
      cabinMapping=o.cabin?tone[o.tone]:null
      indicate(renderer,[o.mode,o.aa,o.ao,frame.cam===4?'cabin':'road',frame.reflections?.sceneDepth?'wet-depth':'scene-depth'].join('/'))
      if(renderer.domElement.hasAttribute('data-optics-monitor')){
        renderer.domElement.dataset.opticsEffects=['sharpen','exposure','bloom','air','heat','rain','defocus','blur','fringe','vignette','grain'].filter(field=>o[field]>0).join(',')
        renderer.domElement.dataset.opticsMonitor=String(++stamp)
      }
    }
    return rendered
  }catch(error){
    release();failed={renderer,id:JSON.stringify(o)};indicate(renderer,'failed')
    console.warn('赛道后处理不可用，已恢复原生画面',error)
    return false
  }
}}
