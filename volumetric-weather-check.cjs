// Numeric scene-hook tests. No canvas or GPU is needed.
const assert=require('node:assert/strict')
const T=require('three')
globalThis.self??=globalThis
globalThis.navigator??={userAgent:''}
const result=require('esbuild').buildSync({bundle:true,write:false,platform:'node',format:'cjs',
  stdin:{resolveDir:__dirname,contents:`
    export {installVolumetricWeather,releaseVolumetricWeather} from './volumetric-weather.ts'
    export {densityFields} from './weather-density.ts'
    export {weatherInputs} from './weather-volume-inputs.js'
    export {cloudBank} from './weather-cells.ts'
    export {cloudShadeNode,sampleCloudLight} from './rain-sky-field.js'
    export {weatherRoofs,maxRoofs} from './weather-roofs.ts'
    export {projectSky} from './sky-sources.js'
    export {acquireSkyLighting,retireSkyLighting,clearSkyLighting} from './sky-lighting-cache.js'
    export {configureEnvironment,releaseContextResources,releaseEnvironment} from './graphics-recovery.js'
    export {route,tracks} from './catalog.js'
  `}})
const scope={exports:{}}
new Function('module','exports','require',result.outputFiles[0].text)(scope,scope.exports,require)
const {installVolumetricWeather,releaseVolumetricWeather,weatherInputs}=scope.exports
const renderer={isWebGLRenderer:true}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-11,a+' vs '+b)

// Real r170 PMREM generator with a no-draw renderer. The generator and the
// visible daylight use one upload. A restart keeps only the filtered target.
{
  const {configureEnvironment,releaseEnvironment,releaseContextResources}=scope.exports
  for(const floating of [true,false]){
    const active=new Set(),source=new T.CanvasTexture({width:3072,height:1536})
    source.mapping=T.EquirectangularReflectionMapping
    source.userData={sunElevation:.47,driveSky:{}}
    const host={xr:{enabled:true},isWebGLRenderer:true,autoClear:true,compile(){},render(){},
      extensions:{has:()=>floating},getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
      setRenderTarget(target){
        if(!target||active.has(target))return
        active.add(target)
        target.addEventListener('dispose',()=>active.delete(target))
      }}
    function race(){
      const scene=new T.Scene(),start=source.source.version
      scene.environment=scene.background=source;scene.userData.sun={}
      configureEnvironment(host,scene,true)
      assert.equal(source.source.version-start,1,'duplicate sky upload')
      assert.equal(active.size,1)
      const target=scene.environment
      releaseEnvironment(scene)
      assert.equal(scene.children.length,0)
      assert.equal(scene.background,source)
      assert.equal(active.size,1)
      return target
    }
    const first=race()
    assert.equal(race(),first)
    source.needsUpdate=true
    assert.notEqual(race(),first)
    source.dispose();assert.equal(active.size,0)
    race();releaseContextResources(host);assert.equal(active.size,0)
  }
}

{
  const {acquireSkyLighting:take,retireSkyLighting:retire,clearSkyLighting:clear}=scope.exports
  const host={isWebGPURenderer:true,backend:{device:{}},isLost:()=>false}
  const sky=()=>{const t=new T.Texture();t.userData.driveSky={};return t}
  const source=sky(),other=sky()
  let releases=0
  const target={width:1536,height:2048,dispose(){releases++}}
  retire(take(host,source),target)
  const restart=take(host,source)
  assert.equal(restart.target,target);assert.equal(releases,0)
  assert.equal(take(host,source).target,null)
  retire(restart,target)
  assert.equal(take(host,other).target,null);assert.equal(releases,1)
  retire(take(host,source),target);host.backend.device={}
  assert.equal(take(host,source).target,null);assert.equal(releases,2)
  retire(take(host,source),{...target,width:1537});assert.equal(releases,3)
  retire(take(host,source),target);host.isLost=()=>true
  assert.equal(take(host,source).target,null);assert.equal(releases,4)
  clear(host);assert.equal(releases,4)
}
console.log('Sky PMREM ownership, restart, weather change and device release agree.')

{
  const {projectSky,cloudBank,cloudShadeNode,sampleCloudLight}=scope.exports
  const night=projectSky(new Uint8Array(1024*256*4),{width:1024,height:512,sunElevation:-.3,horizonColor:{r:7,g:13,b:20}})
  assert.deepEqual(night.circumsolar,night.horizon)
  assert.ok(Object.values(night).flat().every(Number.isFinite))
  const scene=new T.Scene(),start={x:0,y:0,z:0}
  scene.userData.sunOffset=new T.Vector3(75,51,-31)
  scene.userData.sun=new T.DirectionalLight(0xffeedd,2)
  assert.equal(sampleCloudLight(scene,0,0),1)
  const bank=cloudBank(scene,100,start)
  // r170 does not bind filtering samplers to custom WGSL vertex functions.
  const source=cloudShadeNode(scene,{texture:t=>t,uniform:v=>v,wgslFn:code=>()=>code},{})
  assert.match(source,/textureLoad/);assert.doesNotMatch(source,/sampler|textureSample/)
  const {width:size,data}=bank.texture.image
  const sim={x:0,y:8,z:0,settings:{race:true},wind:{east:1.9,south:-2}}
  for(const rain of [0,.43,1])for(let i=0;i<12;i++){
    const cut=.52-.24*rain,density=.64+.36*rain
    sim.x=i*351.5-1970;sim.z=1012-i*194.7;sim.resetSerial=i
    bank.update(sim,i*4,cut,density,rain)
    // Independent repeat addressing, including negative world coordinates.
    const sun=bank.direction,d=(100-sim.y)/sun.y
    const mass=(dx,dz)=>{
      const u=(sim.x+dx+d*sun.x-bank.drift.x)*size/1920-.5
      const v=(sim.z+dz+d*sun.z-bank.drift.y)*size/1920-.5
      let water=0
      for(let x=Math.floor(u);x<=Math.floor(u)+1;x++)for(let z=Math.floor(v);z<=Math.floor(v)+1;z++){
        const p=4*(((z%size+size)%size)*size+((x%size+size)%size))
        water+=(1-Math.abs(x-u))*(1-Math.abs(z-v))*((1-rain)*data[p]+rain*data[p+1])
      }
      return water/255
    }
    const light=m=>1-(.54-.31*rain)*(1-Math.exp(-T.MathUtils.smoothstep(m,cut-.06,cut+.17)*density*(.96-.35*rain)/(.62+sun.y)))
    for(const x of [-28,28])for(const z of [-28,28])close(sampleCloudLight(scene,sim.x+x,sim.z+z),light(mass(x,z)))
    close(scene.userData.sun.intensity/2,light(.48*mass(0,0)+.13*(mass(21,0)+mass(-21,0)+mass(0,21)+mass(0,-21))))
  }
  bank.dispose();assert.equal(sampleCloudLight(scene,sim.x,sim.z),1)
  assert.equal(scene.userData.sun.intensity,2)
}

// Project the actual roof records consumed by the near mist compute pass.
// Cover both portals, the upper and lower roads and the split bridge gap.
{
  const {weatherRoofs,maxRoofs,route,tracks}=scope.exports
  function cover(id){
    const path=route(tracks.find(t=>t.id===id)),write=weatherRoofs(path),data=new Float32Array(20+8*maxRoofs)
    return (station,height=1.3)=>{
      const q=station/path.step,i=Math.floor(q),a=path.get(i),b=path.get(i+1)
      const x=a.x+(b.x-a.x)*(q-i),y=a.y+(b.y-a.y)*(q-i)+height,z=a.z+(b.z-a.z)*(q-i)
      data.set([x,y-height,z,96],4);write(data,16,station,1)
      for(let n=0,p=20;n<data[16];n++,p+=8){
        const dx=x-data[p],dz=z-data[p+1],rx=data[p+4],rz=data[p+5],along=dx*rz-dz*rx
        if(Math.abs(along)<=data[p+7]&&Math.abs(dx*rx+dz*rz)<=data[p+6]&&y<data[p+2]+data[p+3]*along)return true
      }
      return false
    }
  }
  const mc=cover('MC'),jp=cover('JP'),sg=cover('SG')
  for(let s=1576;s<=1814;s++)assert.ok(mc(s)&&!mc(s,10))
  assert.ok(!mc(1574)&&!mc(1816))
  assert.ok(!jp(2588)&&jp(2610)&&!jp(2632)&&!jp(4691))
  assert.ok(sg(161)&&!sg(168)&&sg(175))
}
console.log('Sky projection, cloud transmission, bridge openings and tunnel portals agree.')

function create(base=.002,wet=false){
  const scene=new T.Scene(),point={y:0}
  scene.fog=new T.FogExp2(0x123456,base)
  const settings={quality:1,wet},sim={clock:0,settings,x:1,z:2}
  const input={settings,sim,path:{points:[point],get(){return point}}}
  weatherInputs.set(scene,input)
  const render=scene.onBeforeRender=(_renderer,_world,camera,target)=>{
    if(camera.high)scene.fog.density=base*.91
    if(wet)scene.fog.color.set(target?0x284156:0x193e4a)
  }
  const update=scene.userData.update=()=>{}
  const dispose=scene.userData.dispose=()=>{}
  const handle=installVolumetricWeather(renderer,scene)
  assert.equal(installVolumetricWeather(renderer,scene),handle)
  const mesh=scene.children.find(m=>m.userData.volumetricWeather)
  let releases=0
  for(const item of [mesh.geometry,mesh.material])item.addEventListener('dispose',()=>releases++)
  function draw(high=false,target=null){
    scene.onBeforeRender(renderer,scene,{high},target)
    return [scene.fog.density,...scene.fog.color.toArray()]
  }
  return {scene,sim,draw,cloud:mesh.material.uniforms.density,cleanup(){
    scene.userData.dispose();releaseVolumetricWeather(scene);handle.dispose()
    assert.equal(releases,2);assert.equal(scene.children.length,0)
    assert.equal(scene.onBeforeRender,render);assert.equal(scene.userData.update,update)
    assert.equal(scene.userData.dispose,dispose)
    assert.equal(scene.fog.density,base);assert.equal(scene.fog.color.getHex(),0x123456)
  }}
}
for(const wet of [false,true]){
  const {sim,scene,draw,cleanup}=create(.002,wet),first=draw(),hdr=draw(false,{})
  if(wet)assert.notDeepEqual(hdr,first)
  for(let i=0;i<12;i++){
    scene.userData.update(sim)
    close(draw(true)[0],first[0]*.91)
    assert.deepEqual(draw(false,{}),hdr)
    assert.deepEqual(draw(),first)
  }
  sim.clock=1;scene.userData.update(sim)
  sim.clock=0;scene.userData.update(sim);assert.deepEqual(draw(),first)
  cleanup()
}
function atRate(n){
  const {sim,scene,draw,cloud,cleanup}=create(0,true)
  for(let i=1;i<=n;i++){sim.clock=i/n;scene.userData.update(sim)}
  const density=draw()[0];assert.ok(Number.isFinite(density)&&density>0)
  cleanup();return [density,cloud.value]
}
const low=atRate(10),high=atRate(30)
close(low[0],high[0]);close(low[1],high[1])
console.log('Weather fog stays stable across repeated cameras, direct/HDR draws, rewinds, simulation rates and teardown.')

// Count API calls at the renderer boundary. The GPU executes neither a hidden
// draw nor a synthetic timer. Each stage increments exactly once per dispatch.
globalThis.GPUBufferUsage??={UNIFORM:1,COPY_DST:2,STORAGE:4}
function counters(fail=false){
  const stats={writes:0,submits:0,dispatches:0,buffers:0,textures:0}
  const device={createShaderModule(){},createBuffer(){return {destroy(){stats.buffers++}}},
    createComputePipeline(){if(fail)throw Error('pipeline failed');return {getBindGroupLayout(){}}},
    createBindGroup(){},createCommandEncoder(){return {finish(){},beginComputePass(){return {
      setPipeline(){},setBindGroup(){},dispatchWorkgroups(){stats.dispatches++},end(){}
    }}}},queue:{writeBuffer(){stats.writes++},submit(){stats.submits++}}}
  const renderer={backend:{device,get(){return {texture:{createView(){}}}}},
    _textures:{updateTexture(volume){volume.addEventListener('dispose',()=>stats.textures++)}}}
  return {stats,renderer}
}
const failed=counters(true)
assert.throws(()=>scope.exports.densityFields(failed.renderer),/pipeline failed/)
assert.equal(failed.stats.buffers,2);assert.equal(failed.stats.textures,2)
const gpu=counters(),field=scope.exports.densityFields(gpu.renderer),stats=gpu.stats
field.data.set([96,32,96,112,0,0,0,96,.48,.73,0,0,0,0,24,16])
for(let i=0;i<120;i++)field.dispatch(i===0)
assert.deepEqual(stats,{writes:1,submits:1,dispatches:3,buffers:0,textures:0})
console.log('120 identical weather inputs:',stats.submits,'submissions,',stats.dispatches,'compute dispatches')
for(const index of [4,9,16,field.data.length-1]){field.data[index]++;field.dispatch(false)}
field.dispatch(true);field.dispose();field.dispose();field.dispatch(true)
assert.deepEqual(stats,{writes:6,submits:6,dispatches:14,buffers:2,textures:2})

{
  const host=counters(),gpu=host.renderer,device=gpu.backend.device
  let modules=0,pipelines=0
  device.createShaderModule=()=>{modules++;return {}}
  device.createComputePipeline=()=>{pipelines++;return {getBindGroupLayout(){}}}
  gpu.isWebGPURenderer=true
  const road={x:0,y:0,z:0,rx:1,rz:0}
  for(let i=0;i<3;i++){
    const scene=new T.Scene(),settings={quality:1,wet:true}
    weatherInputs.set(scene,{settings,path:{get:()=>road,points:[road],count:1,step:1},rails:[],stands:[]})
    const weather=installVolumetricWeather(gpu,scene)
    assert.equal(host.stats.submits,i,'empty grid before practice')
    if(i!==2)weather.update({clock:0,x:450,y:0,z:12,settings,road})
    const mesh=scene.children.find(child=>child.userData.volumetricWeather)
    mesh.onBeforeRender({...gpu,getRenderTarget:()=>null},scene,new T.PerspectiveCamera())
    assert.equal(host.stats.submits,i+1,'first frame must have a valid field')
    weather.dispose()
  }
  assert.equal(modules,1);assert.equal(pipelines,3)
  assert.equal(host.stats.buffers,6);assert.equal(host.stats.textures,6)
}

// A moving dry race needs one sky dispatch and no camera-relative volumes.
// The lightweight weather fixture deliberately omits rails and stands. They
// must not be indexed until the weather actually needs a near aerosol field.
for(const wet of [false,true]){
  const host=counters(),scene=new T.Scene(),settings={quality:.55,wet}
  host.renderer.isWebGPURenderer=true
  const road={x:0,y:0,z:0,rx:1,rz:0},sim={clock:0,x:0,y:0,z:0,settings,road}
  scene.fog=new T.FogExp2(0x899ca9,wet?.0041:.00203)
  weatherInputs.set(scene,{settings,sim,path:{get:()=>road,points:[road],count:1,step:1},...(wet?{rails:[],stands:[]}:{})})
  const weather=installVolumetricWeather(host.renderer,scene)
  const mesh=scene.children.find(child=>child.userData.volumetricWeather)
  assert.equal(mesh.geometry.index.count,wet?30:6)
  for(let i=1;i<=10;i++){
    sim.clock=i/10;sim.x=i*2;scene.userData.update(sim)
    scene.onBeforeRender(host.renderer,scene,{},null)
    if(wet)assert.ok(Math.exp(-((scene.fog.density*150)**2))>.70)
  }
  weather.dispose()
  assert.equal(scene.children.length,0)
  assert.deepEqual(host.stats,wet?{writes:11,submits:11,dispatches:23,buffers:2,textures:2}:
    {writes:1,submits:1,dispatches:1,buffers:1,textures:1})
}
