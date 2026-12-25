import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {transformSync} from 'esbuild'
import * as T from 'three'
import * as radiance from '../native-radiance.js'

// Exercise the actual target cache, all passes and their bindings without a
// graphics context. Only material compilation and GPU submission are omitted.
const imports={three:T,'./native-radiance.js':radiance,'./gpu-features.ts':{consumed(){}},
  './race-optics-material.js':{materialFor(renderer,name,inputs){return {name,inputs,dispose(){}}}}}
for(const name of ['controls','shaders','exposure','grade','lens','motion']){
  const file='./race-optics-'+name+'.js'
  imports[file]=await import('.'+file)
}
const source=readFileSync(new URL('../race-optics.js',import.meta.url),'utf8')
const {code}=transformSync(source,{format:'cjs',target:'node18'})
const runtime={exports:{}}
new Function('module','exports','require',code)(runtime,runtime.exports,file=>imports[file])
const {raceOptics}=runtime.exports

function fixture(native){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),sim={clock:0}
  const cabin=new T.RenderTarget(),depth=new T.DepthTexture(640,360)
  const size=new T.Vector2(),draws=[]
  let target=null,worldTarget
  const renderer={isWebGPURenderer:native,extensions:{has:()=>true},
    coordinateSystem:native?T.WebGPUCoordinateSystem:T.WebGLCoordinateSystem,
    domElement:{dataset:{},hasAttribute:()=>false,addEventListener(){},removeEventListener(){}},
    getDrawingBufferSize:v=>v.copy(size),getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getRenderTarget:()=>target,setRenderTarget:next=>{target=next},_getFrameBufferTarget:()=>cabin,
    clear(){},render(world){
      if(world===scene){worldTarget=target;return}
      const {name,inputs}=world.children[0].material
      draws.push({name,inputs,target})
    }}
  const wet={sceneDepth:depth,render(){worldTarget=target}}
  const rainOnly={render(){renderer.render(scene,camera)}}
  return function draw(width,height,scale,raceOpticsSettings,weather='dry',cam=0){
    size.set(width,height);cabin.setSize(width,height);draws.length=0;worldTarget=null
    sim.clock+=1/60
    const reflections=weather==='wet'?wet:weather==='rain'?rainOnly:null
    const settings={raceOptics:raceOpticsSettings,wet:!!reflections,reflections:weather==='wet'}
    assert.ok(raceOptics.render({renderer,settings,scene,camera,sim,cam,reflections,scale}))
    assert.equal(target,null)
    const finish=draws.at(-1),motion=draws.find(d=>d.name.startsWith('Motion'))
    const temporal=draws.find(d=>d.name==='Temporal')
    assert.equal(finish.target,native&&cam===4?cabin:null)
    const input=temporal?.target??worldTarget
    assert.equal(finish.inputs.frameTex,input.texture)
    assert.deepEqual(finish.inputs.pixel.toArray(),[1/input.width,1/input.height])
    if(motion)assert.equal(motion.inputs.zBuf,reflections?.sceneDepth??worldTarget.depthTexture)
    if(finish.inputs.zBuf)assert.equal(finish.inputs.zBuf,reflections?.sceneDepth??worldTarget.depthTexture)
    return {worldTarget,temporal,motion,finish}
  }
}

for(const native of [false,true]){
  const draw=fixture(native),upscale={mode:'custom',aa:'upscale'}
  for(const [width,height] of [[2592,1458],[3840,2160],[526,1139]]){
    for(const held of [false,true]){
      let previous=Infinity
      for(const scale of [1,.9,.8,.7,.6,.5,.4,.8]){
        const pixel=held?1:scale,w=Math.floor(width*pixel),h=Math.floor(height*pixel)
        const {worldTarget:src,temporal,motion,finish}=draw(w,h,scale,upscale,held?'wet':'dry',held?4:0)
        const ratio=Math.min(.75,Math.sqrt(3_700_000/(w*h)))
        assert.deepEqual([src.width,src.height],[Math.round(w*ratio),Math.round(h*ratio)])
        if(scale<.8)assert.ok(src.width*src.height<=previous,'FXAA fallback enlarged the source')
        previous=src.width*src.height
        if(scale>=.8){
          const history=Math.min(1,Math.sqrt(7_400_000/(w*h)))
          assert.deepEqual([temporal.target.width,temporal.target.height],[Math.round(w*history),Math.round(h*history)])
          assert.deepEqual([motion.target.width,motion.target.height],[src.width,src.height])
          assert.equal(temporal.inputs.frameTex,src.texture)
          assert.equal(temporal.inputs.speedMap,motion.target.texture)
        }else{
          assert.equal(motion,undefined);assert.equal(temporal,undefined)
          assert.match(finish.name,/^Finishfxaa/)
        }
      }
    }
  }
  for(const mode of ['natural','realism','drive']){
    for(const weather of ['dry','wet','rain','wet']){
      const {worldTarget:src}=draw(1920,1080,1,{mode},weather)
      assert.equal(src.depthBuffer,weather!=='wet')
      assert.equal(!!src.depthTexture,weather!=='wet'&&mode!=='natural')
    }
  }
  const msaa={mode:'custom',aa:'msaa'}
  const wet=draw(1920,1080,1,msaa,'wet')
  assert.match(wet.finish.name,/^Finishsmaa/)
  assert.equal(wet.worldTarget.depthBuffer,false)
  const dry=draw(1920,1080,1,msaa)
  assert.equal(dry.worldTarget.samples,4);assert.equal(dry.worldTarget.depthBuffer,true)
  assert.equal(!!dry.worldTarget.depthTexture,!native)
  raceOptics.release()
}
console.log('Race optics source, temporal, display and wet depth targets passed')
